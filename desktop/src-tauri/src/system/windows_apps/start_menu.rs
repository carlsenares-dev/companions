//! The apps installed on a PC with Windows: what the Start menu lists (`shell:AppsFolder`), which has the apps from the Store too.
//! `installed.rs` decides which entries are apps. An entry's name, what it opens and its icon come from the shell.
//!
//! The shell would fetch an icon from wherever a link says it is, also from a network share. So the links in the Start
//! menu's folders are read as well (only what is written in them, nothing is looked for), and an app whose link has
//! something on a share is left out.

use std::collections::HashSet;
use std::ffi::c_void;
use std::fs;
use std::io::Read;
use std::mem::size_of;
use std::os::windows::ffi::OsStringExt;
use std::path::{Path, PathBuf};
use std::thread;

use ::windows::core::{Interface, GUID, HSTRING, PWSTR};
use ::windows::Win32::Foundation::{PROPERTYKEY, SIZE};
use ::windows::Win32::Graphics::Gdi::{DeleteObject, GetDC, GetObjectW, ReleaseDC, BITMAP, HBITMAP};
use ::windows::Win32::Storage::EnhancedStorage::{PKEY_Link_Arguments, PKEY_Link_TargetParsingPath};
use ::windows::Win32::Storage::FileSystem::GetDriveTypeW;
use ::windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    COINIT_DISABLE_OLE1DDE, STGM_READ,
};
use ::windows::Win32::System::Diagnostics::Debug::{SetThreadErrorMode, SEM_FAILCRITICALERRORS};
use ::windows::Win32::System::Environment::ExpandEnvironmentStringsW;
use ::windows::Win32::UI::Shell::{
    BHID_EnumItems, FOLDERID_AppsFolder, FOLDERID_CommonPrograms, FOLDERID_Programs, IEnumShellItems, IShellItem, IShellItem2,
    IShellItemImageFactory, IShellLinkW, SHCreateItemInKnownFolder, SHGetKnownFolderItem, SHGetKnownFolderPath, ShellLink, KF_FLAG_DEFAULT,
    KF_FLAG_DONT_VERIFY, SIGDN_NORMALDISPLAY, SIGDN_PARENTRELATIVEPARSING, SIIGBF_ICONONLY, SLGP_RAWPATH,
};

use super::super::installed::{app_of, icon_in, is_on_this_computer, is_place, without_links, Entry, InstalledApp};
use super::super::picture::{centered, straight};
use super::exe_icon::{bits, to_rgba};

/// `GetDriveTypeW`'s answers for a drive of this computer: a stick, a disk, a CD, a disk in memory. (4 is a network share, 0
/// and 1 are letters it doesn't know: that can be a share that isn't connected just now.)
const DRIVES_HERE: [u32; 4] = [2, 3, 5, 6];
/// Folders in the Start menu's folder are looked into this deep.
const DEEPEST: usize = 6;
const MAX_URL_BYTES: u64 = 64 * 1024;

/// The installed apps but our own (`own`: this copy's identifier), in no order, and some maybe twice.
pub fn installed_apps(own: &str) -> Vec<InstalledApp> {
    let program = std::env::current_exe().map(|exe| exe.to_string_lossy().into_owned()).unwrap_or_default();
    let apps = with_com(|| {
        // SAFETY: on a thread with COM, and nothing of the shell's leaves it.
        let entries = unsafe { entries().unwrap_or_default() };
        entries.iter().filter_map(|entry| app_of(entry, own, &program, may_be_looked_at)).collect()
    });
    apps.unwrap_or_default()
}

/// The icon of an app of that list, by its place: its name in the Start menu's list.
pub fn installed_icon(place: &str, size: u32) -> Option<Vec<u8>> {
    // SAFETY: as above.
    with_com(|| unsafe { icon(place, size.clamp(16, 256)) }).flatten()
}

/// Does `work` on a thread of its own with COM in an apartment (that belongs to a whole thread), as the shell wants it. Windows
/// opens no window there that asks for a disk when a drive is empty.
fn with_com<T: Send>(work: impl FnOnce() -> T + Send) -> Option<T> {
    let on_thread = move || {
        // SAFETY: COM is given back only when this thread got it, after `work` has let go of everything.
        unsafe {
            let _ = SetThreadErrorMode(SEM_FAILCRITICALERRORS, None);
            CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).ok().ok()?;
            let done = work();
            CoUninitialize();
            Some(done)
        }
    };
    thread::scope(|scope| thread::Builder::new().name("companions-installed".into()).spawn_scoped(scope, on_thread).ok()?.join().ok()?)
}

/// What the Start menu lists, without what has something on a network share.
unsafe fn entries() -> ::windows::core::Result<Vec<Entry>> {
    let folder: IShellItem = SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
    let items: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems)?;
    let far = linked_elsewhere();
    let mut entries = Vec::new();
    loop {
        let (mut next, mut count) = ([None], 0);
        if items.Next(&mut next, Some(&mut count)).is_err() || count == 0 {
            break;
        }
        let [Some(item)] = next else { break };
        entries.extend(entry_of(&item, &far));
    }
    Ok(entries)
}

unsafe fn entry_of(item: &IShellItem, excluded: &HashSet<String>) -> Option<Entry> {
    let name = taken(item.GetDisplayName(SIGDN_NORMALDISPLAY).ok()?);
    if excluded.contains(&name.to_lowercase()) {
        return None;
    }
    let says = |key: &PROPERTYKEY| item.cast::<IShellItem2>().and_then(|item| item.GetString(key)).map(|text| taken(text)).unwrap_or_default();
    Some(Entry {
        name,
        id: taken(item.GetDisplayName(SIGDN_PARENTRELATIVEPARSING).ok()?),
        target: says(&PKEY_Link_TargetParsingPath),
        arguments: says(&PKEY_Link_Arguments),
    })
}

/// A text the shell gave us to keep.
unsafe fn taken(text: PWSTR) -> String {
    if text.is_null() {
        return String::new();
    }
    let kept = String::from_utf16_lossy(text.as_wide());
    CoTaskMemFree(Some(text.0 as *const c_void));
    kept
}

// ---------- nothing on a network share ----------

/// Whether a place may be looked at: it is on a drive of this computer, and no folder on the way there is a link to a
/// share. What is no place (a file's name alone, which Windows looks for in its own folders) may be.
fn may_be_looked_at(place: &str) -> bool {
    let place = expanded(place.trim_matches([' ', '"']));
    !is_place(&place) || local_path(Path::new(&place))
}

pub(super) fn local_path(path: &Path) -> bool {
    let here = |at: &Path| is_on_this_computer(&at.to_string_lossy(), is_share);
    here(path) && without_links(path, here, |at| fs::read_link(at).ok()).is_some()
}

/// Whether this drive's letter stands for a network share, as far as Windows can say. It knows that without asking the server.
fn is_share(drive: char) -> bool {
    // SAFETY: the text lives until the call is back.
    !DRIVES_HERE.contains(&unsafe { GetDriveTypeW(&HSTRING::from(format!("{drive}:\\"))) })
}

/// A path with its `%ProgramFiles%` and the like filled in.
fn expanded(path: &str) -> String {
    if !path.contains('%') {
        return path.to_string();
    }
    let path = HSTRING::from(path);
    let mut filled = [0u16; 2048];
    // SAFETY: it writes no more than there is room for, and says how much it needed, with the 0 at the end.
    let length = unsafe { ExpandEnvironmentStringsW(&path, Some(&mut filled)) } as usize;
    match length {
        1..=2048 => String::from_utf16_lossy(&filled[..length - 1]),
        _ => path.to_string(),
    }
}

/// The names (in small letters) of the links in the Start menu's folders that open something on a network share, or have
/// their icon there.
unsafe fn linked_elsewhere() -> HashSet<String> {
    let mut far = HashSet::new();
    let Ok(reader) = CoCreateInstance::<_, IShellLinkW>(&ShellLink, None, CLSCTX_INPROC_SERVER) else { return far };
    let mut folders: Vec<(PathBuf, usize)> = [FOLDERID_Programs, FOLDERID_CommonPrograms].iter().filter_map(|id| Some((folder(id)?, 0))).collect();
    while let Some((folder, depth)) = folders.pop() {
        if !may_be_looked_at(&folder.to_string_lossy()) {
            continue;
        }
        for file in fs::read_dir(&folder).into_iter().flatten().flatten() {
            let path = file.path();
            if file.file_type().is_ok_and(|kind| kind.is_dir()) {
                if depth < DEEPEST {
                    folders.push((path, depth + 1));
                }
                continue;
            }
            let ending = path.extension().unwrap_or_default().to_string_lossy().to_ascii_lowercase();
            let local = match ending.as_str() {
                "lnk" => in_link(&reader, &path).iter().all(|place| may_be_looked_at(place)),
                "url" => local_shortcut(&path),
                _ => continue,
            };
            if !local {
                far.insert(path.file_stem().unwrap_or_default().to_string_lossy().to_lowercase());
            }
        }
    }
    far
}

/// An unreadable or oversized shortcut can't vouch for a local icon. Exclude its
/// shell entry too, even if the part that fits contains no IconFile line.
fn local_shortcut(path: &Path) -> bool {
    if !fs::symlink_metadata(path).is_ok_and(|m| m.is_file()) {
        return false;
    }
    let Ok(file) = fs::File::open(path) else { return false };
    if !file.metadata().is_ok_and(|m| m.is_file() && m.len() <= MAX_URL_BYTES) {
        return false;
    }
    let mut bytes = Vec::new();
    file.take(MAX_URL_BYTES + 1).read_to_end(&mut bytes).is_ok()
        && bytes.len() as u64 <= MAX_URL_BYTES
        && icon_in(&String::from_utf8_lossy(&bytes)).is_none_or(may_be_looked_at)
}

unsafe fn folder(id: &GUID) -> Option<PathBuf> {
    let path = SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, None).ok()?;
    let folder = PathBuf::from(std::ffi::OsString::from_wide(path.as_wide()));
    CoTaskMemFree(Some(path.0 as *const c_void));
    Some(folder)
}

/// What is written in a link: the file it opens and the one its icon is in. It isn't followed (`Resolve` would).
unsafe fn in_link(reader: &IShellLinkW, link: &Path) -> Vec<String> {
    let loaded = reader.cast::<IPersistFile>().and_then(|file| file.Load(&HSTRING::from(link.as_os_str()), STGM_READ));
    if loaded.is_err() {
        return Vec::new();
    }
    let mut places = Vec::new();
    let (mut path, mut at) = ([0u16; 2048], 0);
    if reader.GetIconLocation(&mut path, &mut at).is_ok() {
        places.push(until_zero(&path));
    }
    path.fill(0);
    if reader.GetPath(&mut path, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32).is_ok() {
        places.push(until_zero(&path));
    }
    places
}

fn until_zero(text: &[u16]) -> String {
    String::from_utf16_lossy(text.split(|letter| *letter == 0).next().unwrap_or_default())
}

// ---------- the icon ----------

unsafe fn icon(place: &str, size: u32) -> Option<Vec<u8>> {
    let item: IShellItem = SHCreateItemInKnownFolder(&FOLDERID_AppsFolder, KF_FLAG_DONT_VERIFY, &HSTRING::from(place)).ok()?;
    // (The link can have changed since the list was made.)
    if !may_be_looked_at(&entry_of(&item, &HashSet::new())?.target) {
        return None;
    }
    let side = size as i32;
    let bitmap = item.cast::<IShellItemImageFactory>().ok()?.GetImage(SIZE { cx: side, cy: side }, SIIGBF_ICONONLY).ok()?;
    let pixels = pixels_of(bitmap, size as usize);
    let _ = DeleteObject(bitmap.into());
    pixels
}

unsafe fn pixels_of(bitmap: HBITMAP, size: usize) -> Option<Vec<u8>> {
    let mut about = BITMAP::default();
    if GetObjectW(bitmap.into(), size_of::<BITMAP>() as i32, Some(&mut about as *mut BITMAP as *mut c_void)) == 0 {
        return None;
    }
    let (width, height) = (u32::try_from(about.bmWidth).ok()?, u32::try_from(about.bmHeight).ok()?);
    if width > size as u32 || height > size as u32 {
        return None;
    }
    let dc = GetDC(None);
    let drawn = bits(dc, bitmap, width, height);
    ReleaseDC(None, dc);
    // (Nothing at all on it: that would become black.)
    let drawn = drawn.filter(|pixels| pixels.iter().any(|byte| *byte != 0))?;
    centered(straight(to_rgba(drawn, None)), width as usize, height as usize, size)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_oversized_shortcut_is_skipped_and_its_neighbor_is_still_available() {
        let dir = std::env::temp_dir().join(format!("companions-urls-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let large = dir.join("Large.url");
        let pen = dir.join("Pen.url");
        fs::write(&large, vec![b' '; MAX_URL_BYTES as usize + 1]).unwrap();
        fs::write(&pen, "[InternetShortcut]\r\nIconFile=pen.ico\r\n").unwrap();
        assert_eq!([&large, &pen].into_iter().filter(|path| local_shortcut(path)).collect::<Vec<_>>(), [&pen]);
        fs::write(&large, vec![b' '; MAX_URL_BYTES as usize]).unwrap();
        assert!(local_shortcut(&large));
        assert!(!local_shortcut(&dir));
        assert!(!local_shortcut(&dir.join("Missing.url")));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_letter_without_a_drive_is_not_of_this_computer() {
        // SAFETY: it only says which letters there are.
        let known = unsafe { ::windows::Win32::Storage::FileSystem::GetLogicalDrives() };
        let free = ('A'..='Z').enumerate().find(|(bit, _)| known & (1 << bit) == 0).map(|(_, letter)| letter);
        assert!(!is_share('C') && free.is_none_or(is_share), "{free:?}");
    }

    #[test]
    fn an_empty_drive_opens_no_window_on_the_thread_that_looks() {
        // SAFETY: it only says how the thread is set.
        let set = with_com(|| unsafe { ::windows::Win32::System::Diagnostics::Debug::GetThreadErrorMode() });
        assert_eq!(set.map(|mode| mode & SEM_FAILCRITICALERRORS.0), Some(SEM_FAILCRITICALERRORS.0));
    }

    #[test]
    fn places_of_this_computer_may_be_looked_at_and_shares_not() {
        for place in [r"%SystemRoot%\System32\notepad.exe", r"%windir%\explorer.exe", "imageres.dll", "", r"C:\Windows"] {
            assert!(may_be_looked_at(place), "{place}");
        }
        for place in [r"\\server.invalid\share\pen.exe", r"\\?\UNC\server.invalid\share\pen.exe", "\"\\\\server.invalid\\share\\pen.exe\"", "file://server.invalid/pen.ico"] {
            assert!(!may_be_looked_at(place), "{place}");
        }
        assert_eq!(expanded("%companions_no_such_thing%"), "%companions_no_such_thing%");
    }

    #[test]
    fn what_a_link_says_is_read_and_not_followed() {
        let folder = std::env::temp_dir().join(format!("companions-start-menu-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let link = folder.join("Pen.lnk");
        let places = with_com(|| unsafe {
            let new: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
            new.SetPath(&HSTRING::from(r"C:\Windows\explorer.exe")).unwrap();
            new.SetIconLocation(&HSTRING::from(r"\\server.invalid\share\pen.ico"), 0).unwrap();
            new.cast::<IPersistFile>().unwrap().Save(&HSTRING::from(link.as_os_str()), true).unwrap();
            let reader: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
            in_link(&reader, &link)
        })
        .unwrap();
        assert_eq!(places.len(), 2);
        assert_eq!(places[0], r"\\server.invalid\share\pen.ico");
        assert!(places[1].to_lowercase().ends_with(r"\explorer.exe"), "{}", places[1]);
        assert!(!places.iter().all(|place| may_be_looked_at(place)));
        fs::remove_dir_all(&folder).unwrap();
    }
}
