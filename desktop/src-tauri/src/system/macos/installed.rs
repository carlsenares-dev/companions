//! The apps installed on a Mac: the bundles in the folders for apps and one folder deeper, each with the name Finder
//! shows and what its Info.plist says of it. No permission is needed, and none is asked for: only places that
//! `installed::Places` allows are looked at, also behind links.

use std::ffi::{CStr, OsStr};
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use objc2::rc::autoreleasepool;
use objc2_foundation::{NSFileManager, NSString};
use plist::{Dictionary, Value};

use super::super::installed::{app_name, is_ours, without_links, InstalledApp, Places};
use super::icon::{app_icon, local_app};

/// The folders for apps, besides the person's own.
const FOLDERS: [&str; 2] = ["/Applications", "/System/Applications"];
/// Safari comes with an update of its own and is kept apart. In /Applications there is a link to it, if anything.
const SAFARI: &str = "/System/Cryptexes/App/System/Applications/Safari.app";

/// The installed apps but our own (`own`: this copy's identifier), in no order, and some maybe twice.
pub fn installed_apps(own: &str) -> Vec<InstalledApp> {
    let Some(places) = places() else { return Vec::new() };
    let own_folder = std::env::home_dir().map(|home| home.join("Applications"));
    let folders: Vec<PathBuf> = FOLDERS.into_iter().map(PathBuf::from).chain(own_folder).collect();
    let mut bundles = Vec::new();
    for folder in &folders {
        let (apps, others) = in_folder(&places, folder);
        bundles.extend(apps);
        for other in others {
            bundles.extend(in_folder(&places, &other).0);
        }
    }
    bundles.push(SAFARI.into());
    bundles.iter().filter_map(|bundle| autoreleasepool(|_| app_in(&places, bundle, own))).collect()
}

/// The icon of an app of that list, by its place. Asked for later, the place may be a link by now, which isn't followed.
pub fn installed_icon(place: &str, size: u32) -> Option<Vec<u8>> {
    let real = real(&places()?, Path::new(place))?;
    (real == Path::new(place)).then(|| app_icon(place, size)).flatten()
}

/// What may be looked at. None when the system doesn't say what is mounted: then nothing.
fn places() -> Option<Places> {
    Some(Places::new(std::env::home_dir().as_deref(), mounted_elsewhere()?))
}

fn real(places: &Places, path: &Path) -> Option<PathBuf> {
    without_links(path, |at| places.may(at), |at| std::fs::read_link(at).ok())
}

/// The bundles in a folder, and everything else in it that isn't hidden. Nothing when it can't be read.
fn in_folder(places: &Places, folder: &Path) -> (Vec<PathBuf>, Vec<PathBuf>) {
    let entries = real(places, folder).and_then(|folder| std::fs::read_dir(folder).ok());
    let shown = entries.into_iter().flatten().flatten().filter(|entry| !entry.file_name().as_bytes().starts_with(b"."));
    shown.map(|entry| entry.path()).partition(|path| path.extension() == Some(OsStr::new("app")))
}

fn app_in(places: &Places, bundle: &Path, own: &str) -> Option<InstalledApp> {
    let place = real(places, bundle)?;
    let place = place.to_str().filter(|place| local_app(place))?;
    // An app made for the iPhone has it in the bundle that it wraps.
    let info = ["Contents/Info.plist", "WrappedBundle/Info.plist"].into_iter().find_map(|file| {
        let file = real(places, &Path::new(place).join(file))?;
        Value::from_file(file).ok()?.into_dictionary()
    })?;
    let about = about(&info, own)?;
    let shown = NSFileManager::defaultManager().displayNameAtPath(&NSString::from_str(place)).to_string();
    // (A link has a name of its own.)
    let names = [bundle, Path::new(place)].map(|path| path.file_name().unwrap_or_default().to_string_lossy().into_owned());
    let [listed, file] = names;
    let name = app_name(&shown, &file);
    let files = if listed == file { vec![file] } else { vec![listed, file] };
    Some(InstalledApp { place: place.to_string(), name, category: about.category, files, same: about.identifier })
}

/// What an app's Info.plist says of it.
#[derive(Debug, PartialEq)]
struct About {
    identifier: Option<String>,
    category: Option<String>,
}

/// None for our own app, and for one that nobody ever sees (an app that only has an icon in the menu bar is one that people
/// know).
fn about(info: &Dictionary, own: &str) -> Option<About> {
    let text = |key: &str| info.get(key).and_then(Value::as_string).map(str::trim).filter(|text| !text.is_empty()).map(str::to_string);
    let identifier = text("CFBundleIdentifier");
    let left_out = is_on(info.get("LSBackgroundOnly")) || identifier.as_deref().is_some_and(|identifier| is_ours(identifier, own));
    (!left_out).then(|| About { identifier, category: text("LSApplicationCategoryType") })
}

/// Whether a setting of an Info.plist is on: they are written as true, 1, "1" and "YES".
fn is_on(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Boolean(on)) => *on,
        Some(Value::Integer(number)) => number.as_signed() != Some(0),
        Some(Value::String(text)) => ["1", "yes", "true"].iter().any(|on| text.trim().eq_ignore_ascii_case(on)),
        _ => false,
    }
}

/// Where something is mounted that isn't one of the Mac's own disks, from what the system knows already: no disk or server is
/// asked. None when it doesn't say.
fn mounted_elsewhere() -> Option<Vec<PathBuf>> {
    // SAFETY: without a place to write to, it only counts.
    let count = unsafe { libc::getfsstat(std::ptr::null_mut(), 0, libc::MNT_NOWAIT) };
    // (Something can be mounted in between.)
    let room = usize::try_from(count).ok().filter(|count| *count > 0)? + 16;
    let mut mounted: Vec<libc::statfs> = Vec::with_capacity(room);
    let size = libc::c_int::try_from(room * std::mem::size_of::<libc::statfs>()).ok()?;
    // SAFETY: there is room for `size` bytes, and as many entries are filled in as it says.
    let filled = unsafe { libc::getfsstat(mounted.as_mut_ptr(), size, libc::MNT_NOWAIT) };
    let filled = usize::try_from(filled).ok().filter(|filled| (1..=room).contains(filled))?;
    // SAFETY: as above.
    unsafe { mounted.set_len(filled) };
    let elsewhere = mounted.iter().filter(|disk| disk.f_flags & libc::MNT_LOCAL as u32 == 0);
    Some(elsewhere.map(|disk| {
        // SAFETY: the system ends the name with a 0, within its field.
        let at = unsafe { CStr::from_ptr(disk.f_mntonname.as_ptr()) };
        PathBuf::from(OsStr::from_bytes(at.to_bytes()))
    }).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const OWN: &str = "io.example.companions";

    fn info(entries: &[(&str, Value)]) -> Dictionary {
        entries.iter().map(|(key, value)| (key.to_string(), value.clone())).collect()
    }

    #[test]
    fn an_info_plist_says_what_an_app_is() {
        let pen = info(&[("CFBundleIdentifier", "com.example.pen".into()), ("LSApplicationCategoryType", "public.app-category.utilities".into())]);
        let said = About { identifier: Some("com.example.pen".into()), category: Some("public.app-category.utilities".into()) };
        assert_eq!(about(&pen, OWN), Some(said));
        let silent = info(&[("LSApplicationCategoryType", " ".into())]);
        assert_eq!(about(&silent, OWN), Some(About { identifier: None, category: None }), "one that says nothing is an app all the same");
    }

    #[test]
    fn apps_nobody_sees_and_our_own_are_left_out() {
        for on in [Value::Boolean(true), Value::Integer(1.into()), "1".into(), "YES".into(), "true".into()] {
            assert_eq!(about(&info(&[("LSBackgroundOnly", on.clone())]), OWN), None, "{on:?}");
        }
        for off in [Value::Boolean(false), Value::Integer(0.into()), "0".into(), "NO".into(), "".into()] {
            assert!(about(&info(&[("LSBackgroundOnly", off.clone())]), OWN).is_some(), "{off:?}");
        }
        assert!(about(&info(&[("LSUIElement", Value::Boolean(true))]), OWN).is_some(), "one with an icon in the menu bar");
        for ours in [OWN, "io.example.companions.dev"] {
            assert_eq!(about(&info(&[("CFBundleIdentifier", ours.into())]), OWN), None, "{ours}");
        }
    }

    #[test]
    fn the_disk_of_the_system_is_this_macs_own() {
        let elsewhere = mounted_elsewhere().expect("what is mounted");
        assert!(!elsewhere.iter().any(|at| at == Path::new("/")));
    }

    #[test]
    fn only_bundles_that_say_what_they_are_count_and_links_out_arent_followed() {
        use std::os::unix::fs::symlink;
        let folder = std::fs::canonicalize(std::env::temp_dir()).unwrap().join(format!("companions-installed-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let bundle = |at: &str, info: &str| {
            let contents = folder.join(at).join("Contents");
            std::fs::create_dir_all(&contents).unwrap();
            std::fs::write(contents.join("Info.plist"), info).unwrap();
        };
        let says = |identifier: &str| format!(r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>{identifier}</string></dict></plist>"#);
        bundle("Apps/Pen.app", &says("com.example.pen"));
        bundle("Apps/Broken.app", "no list of anything");
        bundle("Apps/.Hidden.app", &says("com.example.hidden"));
        bundle("Apps/Maker/Brush.app", &says("com.example.brush"));
        bundle("Documents/Private.app", &says("com.example.private"));
        std::fs::create_dir_all(folder.join("Apps/Empty.app")).unwrap();
        std::fs::write(folder.join("Apps/notes.txt"), "").unwrap();
        symlink("Pen.app", folder.join("Apps/Pencil.app")).unwrap();
        symlink("../Documents/Private.app", folder.join("Apps/Out.app")).unwrap();
        symlink("../Documents", folder.join("Apps/OutFolder")).unwrap();
        // (As if Documents were on another disk.)
        let places = Places::new(None, [folder.join("Documents")]);

        let (apps, mut others) = in_folder(&places, &folder.join("Apps"));
        others.sort();
        assert_eq!(others, ["Maker", "OutFolder", "notes.txt"].map(|name| folder.join("Apps").join(name)));
        let inside: Vec<PathBuf> = others.iter().flat_map(|other| in_folder(&places, other).0).collect();
        assert_eq!(inside, [folder.join("Apps/Maker/Brush.app")]);
        let mut found: Vec<InstalledApp> = apps.iter().chain(&inside).filter_map(|bundle| app_in(&places, bundle, OWN)).collect();
        found.sort_by(|a, b| a.files.cmp(&b.files));
        let short: Vec<(&str, Vec<&str>, &str)> =
            found.iter().map(|app| (app.name.as_str(), app.files.iter().map(String::as_str).collect(), app.same.as_deref().unwrap())).collect();
        assert_eq!(short, [
            ("Brush", vec!["Brush.app"], "com.example.brush"),
            ("Pen", vec!["Pen.app"], "com.example.pen"),
            ("Pen", vec!["Pencil.app", "Pen.app"], "com.example.pen"),
        ]);
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
