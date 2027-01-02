//! The apps installed on a Mac: the bundles in the folders for apps and one folder deeper, each with the name Finder
//! shows and what its Info.plist says of it. No permission is needed, and none is asked for: only places that
//! `installed::Places` allows are looked at, also behind links.

use std::ffi::{CStr, OsStr};
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use objc2::rc::autoreleasepool;
use objc2_foundation::{NSData, NSDictionary, NSFileManager, NSNumber, NSPropertyListMutabilityOptions, NSPropertyListSerialization, NSString};
use plist::{Dictionary, Value};

use super::super::installed::{app_name, is_ours, without_links, InstalledApp, Places};
use super::icon::{app_icon, local_app};

/// The folders for apps, besides the person's own.
const FOLDERS: [&str; 2] = ["/Applications", "/System/Applications"];
/// Safari comes with an update of its own and is kept apart. In /Applications there is a link to it, if anything.
const SAFARI: &str = "/System/Cryptexes/App/System/Applications/Safari.app";
/// What a bundle's name and icon are taken from.
const LOOKED_INTO: [&str; 2] = ["Contents/Resources", "WrappedBundle"];
/// An Info.plist with more bytes than this is none.
const LARGEST_INFO: u64 = 1 << 20;
/// And one with more entries than this, each counted as often as something points to it, or with lists deeper in each other.
const MOST_ENTRIES: usize = 100_000;
const DEEPEST: usize = 200;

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
    app_icon(place, size)
}

pub(super) fn may_look_for_icon(file: &str) -> bool {
    places().is_some_and(|places| stays_here(&places, Path::new(file)))
}

/// What may be looked at. None when the system doesn't say what is mounted: then nothing.
fn places() -> Option<Places> {
    Some(Places::new(std::env::home_dir().as_deref(), mounted_elsewhere()?))
}

fn real(places: &Places, path: &Path) -> Option<PathBuf> {
    without_links(path, |at| places.may(at), |at| fs::read_link(at).ok())
}

/// Whether there is no link on the way to a bundle, and none that leads from what is looked into there to a place that may not
/// be looked at: the system follows them all when it is asked for the name or the icon. (Not looked for: links deeper inside,
/// in the folder of a language.)
fn stays_here(places: &Places, bundle: &Path) -> bool {
    let is_link = |entry: &fs::DirEntry| entry.file_type().is_ok_and(|kind| kind.is_symlink());
    let inside = |part: &str| {
        let Some(folder) = real(places, &bundle.join(part)) else { return false };
        fs::read_dir(folder).into_iter().flatten().flatten().filter(is_link).all(|link| real(places, &link.path()).is_some())
    };
    real(places, bundle).as_deref() == Some(bundle) && LOOKED_INTO.into_iter().all(inside)
}

/// The bundles in a folder, and everything else in it that isn't hidden. Nothing when it can't be read.
fn in_folder(places: &Places, folder: &Path) -> (Vec<PathBuf>, Vec<PathBuf>) {
    let entries = real(places, folder).and_then(|folder| fs::read_dir(folder).ok());
    let shown = entries.into_iter().flatten().flatten().filter(|entry| !entry.file_name().as_bytes().starts_with(b"."));
    shown.map(|entry| entry.path()).partition(|path| path.extension() == Some(OsStr::new("app")))
}

fn app_in(places: &Places, bundle: &Path, own: &str) -> Option<InstalledApp> {
    let place = real(places, bundle)?;
    let place = place.to_str().filter(|place| local_app(place) && stays_here(places, Path::new(place)))?;
    // An app made for the iPhone has it in the bundle that it wraps. (With both, the system may take either: none may do harm.)
    let mut infos = Vec::new();
    for file in ["Contents/Info.plist", "WrappedBundle/Info.plist"] {
        let file = real(places, &Path::new(place).join(file))?;
        if file.exists() {
            infos.push(info_in(&file)?);
        }
    }
    let about = about(infos.first()?, own)?;
    let shown = NSFileManager::defaultManager().displayNameAtPath(&NSString::from_str(place)).to_string();
    // (A link has a name of its own.)
    let names = [bundle, Path::new(place)].map(|path| path.file_name().unwrap_or_default().to_string_lossy().into_owned());
    let [listed, file] = names;
    let name = app_name(&shown, &file);
    let files = if listed == file { vec![file] } else { vec![listed, file] };
    Some(InstalledApp { place: place.to_string(), name, category: about.category, files, same: about.identifier })
}

/// What `about` asks an Info.plist for. The system reads it, not the plist crate, which would take the app along when lists are
/// too deep in each other. And nobody reads it before `is_small` has counted: a few hundred bytes can stand for more entries
/// than there is memory. The system writes them all out when it's asked for the app's name, and until that is done nobody on
/// this Mac hears the name of a new app.
/// A known limit: this stops the plain ones. An app made to do harm still gets by (texts that overlap in the file, the files the
/// system reads besides this one, such as `Info-macos.plist` or those of a language), and then the list hangs until the
/// settings window is opened anew. Whoever can put such an app among the installed ones can run code here anyway.
fn info_in(file: &Path) -> Option<Dictionary> {
    // (Opening a pipe would wait for ever.)
    fs::metadata(file).ok().filter(|found| found.is_file() && found.len() <= LARGEST_INFO)?;
    let bytes = fs::read(file).ok().filter(|bytes| is_small(bytes))?;
    // SAFETY: it needn't say which format it was.
    let list = unsafe {
        NSPropertyListSerialization::propertyListWithData_options_format_error(&NSData::with_bytes(&bytes), NSPropertyListMutabilityOptions::Immutable, std::ptr::null_mut())
    };
    let list = list.ok()?.downcast::<NSDictionary>().ok()?;
    let value = |key: &str| match list.objectForKey(&NSString::from_str(key))?.downcast::<NSString>() {
        // (Half a letter can't be written as a text of ours: then it has letters, but no bytes.)
        Ok(text) => (text.length() == 0 || text.len() > 0).then(|| Value::from(text.to_string())),
        Err(other) => other.downcast::<NSNumber>().ok().map(|number| Value::from(number.as_i64())),
    };
    Some(ASKED.into_iter().filter_map(|key| Some((key.to_string(), value(key)?))).collect())
}

/// Whether a list, written out, has no more than `MOST_ENTRIES` entries and isn't deeper than `DEEPEST`. Only Apple's binary
/// form can have more than its file is long: there an entry is a number, and any number of lists can have the same one in them.
fn is_small(bytes: &[u8]) -> bool {
    let mut left = MOST_ENTRIES;
    !bytes.starts_with(b"bplist") || Binary::of(bytes).is_some_and(|list| list.has_room(list.top, DEEPEST, &mut left).is_some())
}

/// A list in Apple's binary form: the entries, a table that says where each one is, and in the last 32 bytes how to read that.
struct Binary<'a> {
    bytes: &'a [u8],
    table: usize,
    top: usize,
    /// How many bytes a place in the table has, and the number of an entry.
    sizes: (usize, usize),
}

impl Binary<'_> {
    fn of(bytes: &[u8]) -> Option<Binary<'_>> {
        let end = bytes.len().checked_sub(32)?;
        let mut list = Binary { bytes, table: 0, top: 0, sizes: (bytes[end + 6].into(), bytes[end + 7].into()) };
        (list.top, list.table) = (list.number(end + 16, 8)?, list.number(end + 24, 8)?);
        Some(list)
    }

    fn number(&self, at: usize, size: usize) -> Option<usize> {
        let bytes = self.bytes.get(at..at.checked_add(size)?).filter(|bytes| (1..=8).contains(&bytes.len()))?;
        bytes.iter().fold(0u64, |number, byte| number << 8 | u64::from(*byte)).try_into().ok()
    }

    /// The number at `at` of those that begin at `start`.
    fn nth(&self, start: usize, at: usize, size: usize) -> Option<usize> {
        self.number(start.checked_add(at.checked_mul(size)?)?, size)
    }

    /// Takes an entry with everything in it from what is `left`. None when that isn't enough, or when it can't be read.
    fn has_room(&self, entry: usize, deeper: usize, left: &mut usize) -> Option<()> {
        *left = left.checked_sub(1)?;
        let deeper = deeper.checked_sub(1)?;
        let at = self.nth(self.table, entry, self.sizes.0)?;
        let kind = *self.bytes.get(at)?;
        let each = match kind >> 4 {
            0xa..=0xc => 1, // an array, a set
            0xd => 2,       // a dictionary: its keys, then what they stand for
            _ => return Some(()),
        };
        // (15: how many there are is a number of its own, 0x10 to 0x13 and then 1, 2, 4 or 8 bytes.)
        let (count, start) = match kind & 0xf {
            0xf => {
                let size = self.bytes.get(at + 1).filter(|kind| **kind >> 4 == 1).map(|kind| 1 << (kind & 0xf))?;
                (self.number(at + 2, size)?, at + 2 + size)
            }
            few => (few.into(), at + 1),
        };
        (0..count.checked_mul(each)?).try_for_each(|n| self.has_room(self.nth(start, n, self.sizes.1)?, deeper, left))
    }
}

const IDENTIFIER: &str = "CFBundleIdentifier";
const CATEGORY: &str = "LSApplicationCategoryType";
const BACKGROUND_ONLY: &str = "LSBackgroundOnly";
const ASKED: [&str; 3] = [IDENTIFIER, CATEGORY, BACKGROUND_ONLY];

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
    let identifier = text(IDENTIFIER);
    let left_out = is_on(info.get(BACKGROUND_ONLY)) || identifier.as_deref().is_some_and(|identifier| is_ours(identifier, own));
    (!left_out).then(|| About { identifier, category: text(CATEGORY) })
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

    /// An empty folder for a test.
    fn empty_folder(name: &str) -> PathBuf {
        let folder = fs::canonicalize(std::env::temp_dir()).unwrap().join(format!("companions-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    fn says_more(identifier: &str, more: &str) -> String {
        format!(r#"<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>{identifier}</string>{more}</dict></plist>"#)
    }

    fn says(identifier: &str) -> String {
        says_more(identifier, "")
    }

    #[test]
    fn only_bundles_that_say_what_they_are_count_and_links_out_arent_followed() {
        use std::os::unix::fs::symlink;
        let folder = empty_folder("installed");
        let bundle = |at: &str, info: &str| {
            let contents = folder.join(at).join("Contents");
            fs::create_dir_all(&contents).unwrap();
            fs::write(contents.join("Info.plist"), info).unwrap();
        };
        bundle("Apps/Pen.app", &says("com.example.pen"));
        bundle("Apps/Broken.app", "no list of anything");
        bundle("Apps/.Hidden.app", &says("com.example.hidden"));
        bundle("Apps/Maker/Brush.app", &says("com.example.brush"));
        bundle("Documents/Private.app", &says("com.example.private"));
        fs::create_dir_all(folder.join("Apps/Empty.app")).unwrap();
        fs::write(folder.join("Apps/notes.txt"), "").unwrap();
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
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_bundle_whose_name_or_icon_would_come_from_elsewhere_is_left_out() {
        use std::os::unix::fs::symlink;
        let folder = empty_folder("installed-links");
        let far = folder.join("Far");
        fs::create_dir_all(far.join("Resources")).unwrap();
        fs::write(far.join("pen.icns"), "").unwrap();
        let places = Places::new(None, [far]);
        // (Where Contents/Resources of the bundle is.)
        for (name, resources, stays) in [("Pen", None, true), ("Near", Some("../../Pen.app/Contents"), true), ("Out", Some("../../Far/Resources"), false)] {
            let bundle = folder.join(name).with_extension("app");
            fs::create_dir_all(bundle.join("Contents")).unwrap();
            fs::write(bundle.join("Contents/Info.plist"), says("com.example.pen")).unwrap();
            if let Some(resources) = resources {
                symlink(resources, bundle.join("Contents/Resources")).unwrap();
            }
            assert_eq!(stays_here(&places, &bundle), stays, "{name}: the icon");
            assert_eq!(app_in(&places, &bundle, OWN).is_some(), stays, "{name}: the list");
        }
        for (name, icon, stays) in [("Drawn", "../../../Pen.app/Contents/Info.plist", true), ("Drawn far", "../../../Far/pen.icns", false)] {
            let bundle = folder.join(name).with_extension("app");
            fs::create_dir_all(bundle.join("Contents/Resources")).unwrap();
            fs::write(bundle.join("Contents/Info.plist"), says("com.example.pen")).unwrap();
            symlink(icon, bundle.join("Contents/Resources/pen.icns")).unwrap();
            assert_eq!(stays_here(&places, &bundle), stays, "{name}: only its icon is a link");
            assert_eq!(app_in(&places, &bundle, OWN).is_some(), stays, "{name}: the list");
        }
        symlink("Pen.app", folder.join("Link.app")).unwrap();
        assert!(!stays_here(&places, &folder.join("Link.app")), "it became a link");
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn both_info_plists_of_a_bundle_have_to_be_good() {
        let folder = empty_folder("installed-both");
        let places = Places::new(None, []);
        for (name, contents, wrapped, identifier) in [
            ("Mac", Some(says("com.example.pen")), None, Some("com.example.pen")),
            ("Phone", None, Some(says("com.example.phone")), Some("com.example.phone")),
            ("Both", Some(says("com.example.pen")), Some(says("com.example.phone")), Some("com.example.pen")),
            ("Bad wrapped", Some(says("com.example.pen")), Some("no list of anything".into()), None),
            ("Bad contents", Some("no list of anything".into()), Some(says("com.example.phone")), None),
            ("None", None, None, None),
        ] {
            let bundle = folder.join(name).with_extension("app");
            for (part, info) in [("Contents", contents), ("WrappedBundle", wrapped)] {
                fs::create_dir_all(bundle.join(part)).unwrap();
                if let Some(info) = info {
                    fs::write(bundle.join(part).join("Info.plist"), info).unwrap();
                }
            }
            assert_eq!(app_in(&places, &bundle, OWN).and_then(|app| app.same).as_deref(), identifier, "{name}");
        }
        fs::remove_dir_all(&folder).unwrap();
    }

    /// A list in Apple's binary form with the identifier, and `lists` lists of which each holds the next one, made by `list` from
    /// its number. The last one is a text.
    fn binary(lists: u8, list: impl Fn(u8) -> Vec<u8>) -> Vec<u8> {
        let text = |text: &str| [&[0x5f, 0x10, text.len() as u8], text.as_bytes()].concat();
        let mut objects = vec![vec![0xd2, 1, 2, 3, 4], text(IDENTIFIER), text("Lists"), text("com.example.pen")];
        objects.extend((5..5 + lists).map(list));
        objects.push(text("end"));
        let (mut written, mut places) = (b"bplist00".to_vec(), Vec::new());
        for object in &objects {
            places.extend((written.len() as u16).to_be_bytes());
            written.extend(object);
        }
        let table = written.len() as u64;
        written.extend(places);
        written.extend([0, 0, 0, 0, 0, 0, 2, 1]);
        for number in [objects.len() as u64, 0, table] {
            written.extend(number.to_be_bytes());
        }
        written
    }

    /// (Only read here, never in a bundle whose name is asked for: the system would work on them, too.)
    #[test]
    fn an_info_plist_made_to_do_harm_is_none() {
        let folder = empty_folder("installed-harm");
        let file = folder.join("Info.plist");
        let read = |written: &[u8]| {
            fs::write(&file, written).unwrap();
            info_in(&file)
        };
        let pen = Some(info(&[(IDENTIFIER, "com.example.pen".into())]));
        let lists = |start: &str, end: &str, count: usize| says_more("com.example.pen", &format!("<key>Lists</key>{}{}", start.repeat(count), end.repeat(count)));
        assert_eq!(read(lists("<array>", "</array>", 20).as_bytes()), pen);
        assert_eq!(read(lists("<array>", "</array>", 60_000).as_bytes()), None, "too deep");
        // Each list has the next one in it twice. 20 of them, a few hundred bytes, are more than a million entries written out.
        // (Twenty more, and there would be no end to it. This is enough to tell, and harms nobody when it isn't refused.)
        let twice: [(&str, fn(u8) -> Vec<u8>); 4] = [
            ("arrays", |next| vec![0xa2, next, next]),
            ("sets", |next| vec![0xc2, next, next]),
            ("dictionaries with one key twice", |next| vec![0xd2, 2, 2, next, next]),
            ("arrays with their length beside them", |next| vec![0xaf, 0x10, 2, next, next]),
        ];
        for (kind, list) in twice {
            assert_eq!(read(&binary(3, list)), pen, "a few {kind}");
            assert_eq!(read(&binary(20, list)), None, "too many: {kind}");
        }
        assert!(is_small(&binary(150, |next| vec![0xa1, next])) && !is_small(&binary(210, |next| vec![0xa1, next])), "too deep");
        assert!(!is_small(&binary(1, |_| vec![0xa1, 4])), "a list in itself");
        // One that was cut off somewhere says anything, but nothing that ends the app.
        let whole = binary(3, |next| vec![0xa1, next]);
        for length in 0..whole.len() {
            is_small(&whole[..length]);
        }
        let long = "a".repeat(LARGEST_INFO as usize);
        assert_eq!(read(says_more("com.example.pen", &format!("<key>Text</key><string>{long}</string>")).as_bytes()), None, "too large");
        assert_eq!(read(b"<plist version=\"1.0\"><array/></plist>"), None, "no dictionary");
        assert_eq!(read(b"no list of anything"), None);
        fs::remove_file(&file).unwrap();
        assert_eq!(info_in(&file), None, "nothing there");
        let pipe = std::ffi::CString::new(file.as_os_str().as_bytes()).unwrap();
        // SAFETY: a text that ends with a 0.
        assert_eq!(unsafe { libc::mkfifo(pipe.as_ptr(), 0o600) }, 0);
        assert_eq!(info_in(&file), None, "a pipe that nobody writes into");
        fs::remove_file(&file).unwrap();
        // Half of a letter that has two halves.
        let mut half = binary(1, |next| vec![0xa1, next]);
        let at = half.windows(15).position(|bytes| bytes == b"com.example.pen").unwrap() - 3;
        half.splice(at..at + 18, [&[0x68][..], &[0xd8, 0x3d].repeat(8)[..], &[0][..]].concat());
        assert_eq!(read(&half), Some(info(&[])), "an identifier that is no text");
        fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn what_is_asked_of_an_info_plist_is_read_in_every_way_it_is_written() {
        let folder = empty_folder("installed-info");
        let file = folder.join("Info.plist");
        for (written, background) in [("<true/>", 1.into()), ("<false/>", 0.into()), ("<integer>1</integer>", 1.into()), ("<string>YES</string>", "YES".into())] {
            let more = format!("<key>LSBackgroundOnly</key>{written}<key>LSApplicationCategoryType</key><string>public.app-category.utilities</string><key>Other</key><string>text</string>");
            fs::write(&file, says_more("com.example.pen", &more)).unwrap();
            let read = info(&[(IDENTIFIER, "com.example.pen".into()), (CATEGORY, "public.app-category.utilities".into()), (BACKGROUND_ONLY, background)]);
            assert_eq!(info_in(&file), Some(read), "{written}");
        }
        fs::remove_dir_all(&folder).unwrap();
    }
}
