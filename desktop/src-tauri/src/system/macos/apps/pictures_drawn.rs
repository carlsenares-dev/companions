//! What Finder tells of the icons on the desktop, and where it draws a picture file's picture in the icon's square, measured
//! on pictures of the screen. The live part puts files on the desktop, changes Finder's settings and takes pictures of the
//! whole screen, so it runs on a Mac of GitHub's only (`rust: live_pictures_as_drawn` on macOS in
//! `.github/workflows/soak.yml`). Every file it names is one it made.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::ptr::NonNull;
use std::time::{Duration, Instant};

use objc2_application_services::{AXError, AXUIElement};
use objc2_core_foundation::{CFArray, CFRetained, CFString, CFType, CFURL};
use objc2_foundation::{NSString, NSURLBookmarkCreationOptions, NSURL};

use super::super::super::Rect;
use super::super::desktop_folder::{open_folder, DesktopFolder};
use super::ax::{self, Application};
use super::drawn::{run, Picture};
use super::{icons, pictures, trusted};

// ---------- made-up files ----------

/// A whole PNG of one green, `width` x `height`; with an EXIF orientation when one is given.
pub(super) fn png(width: u32, height: u32, orientation: Option<u16>) -> Vec<u8> {
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    let mut chunk = |kind: &[u8; 4], data: &[u8]| {
        out.extend((data.len() as u32).to_be_bytes());
        let from = out.len();
        out.extend(kind);
        out.extend(data);
        out.extend(crc32(&out[from..]).to_be_bytes());
    };
    // One bit a pixel, its two colors both that green.
    chunk(b"IHDR", &[&width.to_be_bytes()[..], &height.to_be_bytes()[..], &[1, 3, 0, 0, 0]].concat());
    chunk(b"PLTE", &[0, 230, 0, 0, 230, 0]);
    if let Some(turned) = orientation {
        chunk(b"eXIf", &exif(turned));
    }
    let rows = vec![0u8; (1 + (width as usize).div_ceil(8)) * height as usize];
    // Zlib without compressing anything: blocks of at most 65,535 bytes, each with its length and that upside down.
    let mut data = vec![0x78, 0x01];
    let last = rows.len().div_ceil(65535) - 1;
    for (k, block) in rows.chunks(65535).enumerate() {
        let n = block.len() as u16;
        data.push((k == last) as u8);
        data.extend(n.to_le_bytes());
        data.extend((!n).to_le_bytes());
        data.extend(block);
    }
    // (Adler-32 of so many zeros.)
    data.extend((((rows.len() % 65521) as u32) << 16 | 1).to_be_bytes());
    chunk(b"IDAT", &data);
    chunk(b"IEND", &[]);
    out
}

/// What cameras write: a TIFF head with one entry, the orientation.
pub(super) fn exif(orientation: u16) -> Vec<u8> {
    let mut out = b"MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01".to_vec();
    out.extend(orientation.to_be_bytes());
    out.extend([0; 6]);
    out
}

/// This JPEG with that orientation, and no other EXIF.
pub(super) fn turned(jpeg: &[u8], orientation: u16) -> Vec<u8> {
    let mut out = jpeg[..2].to_vec();
    let about = [&b"Exif\0\0"[..], &exif(orientation)].concat();
    out.extend([0xff, 0xe1]);
    out.extend((about.len() as u16 + 2).to_be_bytes());
    out.extend(about);
    let mut at = 2;
    while jpeg[at + 1] != 0xda {
        let end = at + 2 + u16::from_be_bytes([jpeg[at + 2], jpeg[at + 3]]) as usize;
        if jpeg[at + 1] != 0xe1 {
            out.extend(&jpeg[at..end]);
        }
        at = end;
    }
    out.extend(&jpeg[at..]);
    out
}

fn crc32(data: &[u8]) -> u32 {
    !data.iter().fold(!0u32, |crc, b| (0..8).fold(crc ^ *b as u32, |c, _| if c & 1 == 1 { c >> 1 ^ 0xedb8_8320 } else { c >> 1 }))
}

// ---------- measuring ----------

/// Where that green is on a picture, in an icon's square and a little around it: left, top, right, bottom in points from the
/// square's corner. None: nowhere.
fn green(on: &Picture, square: &Rect) -> Option<[f64; 4]> {
    let around = 6.0;
    let xs = on.px(square.left as f64 - around, square.right as f64 + around, on.width);
    let ys = on.px(square.top as f64 - around, square.bottom as f64 + around, on.height());
    let is = |x: usize, y: usize| {
        let c = &on.rgba[4 * (y * on.width + x)..][..3];
        c[1] as i32 > c[0].max(c[2]) as i32 + 80
    };
    let (mut l, mut t, mut r, mut b) = (usize::MAX, usize::MAX, 0, 0);
    for y in ys {
        for x in xs.clone().filter(|&x| is(x, y)) {
            (l, t, r, b) = (l.min(x), t.min(y), r.max(x + 1), b.max(y + 1));
        }
    }
    let point = |v: usize, from: i32| ((v as f64 / on.scale - from as f64) * 10.0).round() / 10.0;
    (r > l).then(|| [point(l, square.left), point(t, square.top), point(r, square.left), point(b, square.top)])
}

#[test]
fn a_picture_is_found_in_its_square() {
    for scale in [1usize, 2] {
        let (width, height) = (200 * scale, 150 * scale);
        let inside = |x: usize, y: usize| (54..110).contains(&(x / scale)) && (44..80).contains(&(y / scale));
        let rgba = (0..width * height).flat_map(|k| if inside(k % width, k / width) { [30, 220, 40, 255] } else { [60, 90, 160, 255] }).collect();
        let screen = Picture { width, rgba, scale: scale as f64 };
        assert_eq!(green(&screen, &Rect::new(50, 30, 114, 94)), Some([4.0, 14.0, 60.0, 50.0]));
        assert_eq!(green(&screen, &Rect::new(120, 30, 184, 94)), None);
    }
}

#[test]
fn the_made_up_files_are_whole() {
    // The numbers that end a PNG are the same for everybody.
    assert!(png(3, 2, None).ends_with(b"\0\0\0\0IEND\xae\x42\x60\x82"));
    let jpeg = [&b"\xff\xd8\xff\xe0\0\x04ab\xff\xe1\0\x04cd\xff\xda\0\x02"[..], b"rest"].concat();
    let made = turned(&jpeg, 6);
    assert!(made.starts_with(b"\xff\xd8\xff\xe1\0\x22Exif\0\0MM") && made.ends_with(b"\xff\xe0\0\x04ab\xff\xda\0\x02rest"));
}

// ---------- on GitHub's Mac ----------

/// The names of all an element tells.
fn tells(el: &AXUIElement) -> Vec<String> {
    let mut out: *const CFArray = std::ptr::null();
    // SAFETY: `out` is a live local; the array follows the Create rule and holds strings.
    let e = unsafe { el.copy_attribute_names(NonNull::from(&mut out)) };
    let Some(out) = NonNull::new(out.cast_mut()).filter(|_| e == AXError::Success) else { return vec![format!("{e:?}")] };
    let names: CFRetained<CFArray> = unsafe { CFRetained::from_raw(out) };
    let names: &CFArray<CFString> = unsafe { names.cast_unchecked() };
    names.iter().map(|n| n.to_string()).collect()
}

/// One value of an element by its name, as an address (what it says, where that leads) or as text.
fn told(el: &AXUIElement, name: &'static str) -> Option<(&'static str, String, Option<PathBuf>)> {
    let mut out: *const CFType = std::ptr::null();
    // SAFETY: as above, for any type of value.
    let e = unsafe { el.copy_attribute_value(&CFString::from_static_str(name), NonNull::from(&mut out)) };
    let value: CFRetained<CFType> = NonNull::new(out.cast_mut()).filter(|_| e == AXError::Success).map(|p| unsafe { CFRetained::from_raw(p) })?;
    if let Some(url) = value.downcast_ref::<CFURL>() {
        return Some(("address", url.string().to_string(), url.to_file_path()));
    }
    value.downcast_ref::<CFString>().map(|s| ("text", s.to_string(), None))
}

/// Finder's settings changed, and Finder started again with them.
fn finder_with(change: impl Fn(&mut plist::Dictionary)) {
    let file = std::env::temp_dir().join("companions-finder.plist");
    run(Command::new("/usr/bin/defaults").args(["export", icons::FINDER]).arg(&file));
    let mut settings = plist::Value::from_file(&file).expect("Finder's settings");
    change(settings.as_dictionary_mut().expect("a dictionary"));
    settings.to_file_xml(&file).expect("written");
    run(Command::new("/usr/bin/defaults").args(["import", icons::FINDER]).arg(&file));
    run(Command::new("/usr/bin/killall").arg("Finder"));
    std::thread::sleep(Duration::from_secs(4));
}

fn inner<'a>(of: &'a mut plist::Dictionary, key: &str) -> &'a mut plist::Dictionary {
    if of.get(key).is_none_or(|v| v.as_dictionary().is_none()) {
        of.insert(key.into(), plist::Dictionary::new().into());
    }
    of.get_mut(key).and_then(|v| v.as_dictionary_mut()).expect("just put there")
}

/// The desktop's view with icons this large, in rows by name, in stacks or not.
fn view(size: i64, stacks: bool) -> impl Fn(&mut plist::Dictionary) {
    move |finder| {
        for shows in ["CreateDesktop", "ShowExternalHardDrivesOnDesktop", "ShowRemovableMediaOnDesktop"] {
            finder.insert(shows.into(), true.into());
        }
        let desktop = inner(finder, "DesktopViewSettings");
        desktop.insert("GroupBy".into(), if stacks { "Kind" } else { "None" }.into());
        let icons = inner(desktop, "IconViewSettings");
        icons.insert("iconSize".into(), size.into());
        icons.insert("arrangeBy".into(), "name".into());
        icons.insert("showIconPreview".into(), true.into());
    }
}

/// What is put on the desktop. The very first letter keeps apart what else is there.
fn files(desktop: &Path) -> Vec<&'static str> {
    let write = |name: &str, data: &[u8]| fs::write(desktop.join(name), data).unwrap_or_else(|e| panic!("{name}: {e}"));
    let pictures = [
        ("made-wide.png", 3024, 1964),
        ("made-upright.png", 1179, 2556),
        ("made-square.png", 1000, 1000),
        ("made-very-wide.png", 4000, 400),
        ("made-very-high.png", 400, 4000),
        ("made-tiny.png", 16, 16),
        ("made-small.png", 40, 24),
    ];
    for (name, width, height) in pictures {
        write(name, &png(width, height, None));
    }
    write("made-turned.png", &png(3000, 2000, Some(6)));
    let (from, to) = (std::env::temp_dir().join("made-photo.png"), std::env::temp_dir().join("made-photo.jpg"));
    fs::write(&from, png(3000, 2000, None)).expect("a picture");
    run(Command::new("/usr/bin/sips").args(["-s", "format", "jpeg"]).arg(&from).arg("--out").arg(&to).stdout(std::process::Stdio::null()));
    let photo = fs::read(&to).expect("the photo");
    write("made-photo.jpg", &photo);
    write("made-photo-turned.jpg", &turned(&photo, 6));
    write("made-text.txt", b"some words");
    fs::create_dir(desktop.join("made-folder")).expect("a folder");
    std::os::unix::fs::symlink(desktop.join("made-wide.png"), desktop.join("made-link.png")).expect("a link");
    let url = |name: &str| NSURL::fileURLWithPath(&NSString::from_str(&desktop.join(name).to_string_lossy()));
    let mark = url("made-wide.png")
        .bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(NSURLBookmarkCreationOptions::SuitableForBookmarkFile, None, None)
        .expect("an alias");
    NSURL::writeBookmarkData_toURL_options_error(&mark, &url("made-alias.png"), 0).expect("an alias file");
    let image = std::env::temp_dir().join("made-disk.dmg");
    run(Command::new("/usr/bin/hdiutil").args(["create", "-quiet", "-size", "4m", "-fs", "HFS+", "-volname", "made-disk"]).arg(&image));
    run(Command::new("/usr/bin/hdiutil").args(["attach", "-quiet"]).arg(&image));
    pictures.iter().map(|p| p.0).chain(["made-turned.png", "made-photo.jpg", "made-photo-turned.jpg"]).collect()
}

/// Finder, once it tells of this many icons, or after half a minute of those it tells of.
fn finder(icons_least: usize) -> Application {
    let started = Instant::now();
    loop {
        let finder = ax::pid_of(icons::FINDER).map(Application::new);
        let count = finder.as_ref().and_then(|f| icons::icons(f).ok()).map_or(0, |i| i.len());
        if count >= icons_least || (count > 0 && started.elapsed() > Duration::from_secs(30)) {
            println!("{count} icons ({icons_least} looked for)");
            return finder.expect("Finder");
        }
        assert!(started.elapsed() < Duration::from_secs(60), "Finder tells of no icons");
        std::thread::sleep(Duration::from_millis(500));
    }
}

#[test]
#[ignore]
fn live_pictures_as_drawn() {
    let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
    assert!(theirs, "only on a Mac of GitHub's: it puts files on the desktop, changes Finder's settings and takes pictures of the screen");
    ax::set_default_timeout();
    assert!(trusted(), "macOS doesn't let this program ask Finder");
    run(&mut Command::new("/usr/bin/sw_vers"));
    let desktop = PathBuf::from(std::env::var("HOME").expect("a home")).join("Desktop");
    let screen = super::super::snapshot().monitors.iter().find(|m| m.primary).expect("a screen").bounds;
    let made = files(&desktop);
    let access = DesktopFolder::default();
    access.ask(|| open_folder(&desktop));
    let allowed = access.allowed().expect("the files on the desktop");
    let (mut told_all, mut off) = (Vec::new(), Vec::new());
    for (size, stacks) in [(64, false), (128, false), (64, true)] {
        println!("\n===== icons of {size} points{}", if stacks { ", in stacks" } else { "" });
        finder_with(view(size, stacks));
        let app = finder(if stacks { 3 } else { made.len() + 5 });
        // Finder draws a file's picture a moment after its icon: until nothing changes any more.
        let (started, mut before) = (Instant::now(), Vec::new());
        let (images, drawn) = loop {
            std::thread::sleep(Duration::from_secs(3));
            let images = icons::icons(&app).expect("the icons");
            let on = Picture::taken(&screen);
            let drawn: Vec<_> = images.iter().map(|i| (i.at, green(&on, &i.at))).collect();
            if (drawn == before && drawn.iter().any(|d| d.1.is_some()) && started.elapsed() > Duration::from_secs(12)) || started.elapsed() > Duration::from_secs(60) {
                break (images, drawn);
            }
            before = drawn;
        };
        // What the app reads of them, the way it does.
        let read = pictures::read_now(&images, desktop.clone(), allowed);
        let mut names_told: Vec<Vec<String>> = Vec::new();
        for (icon, (r, green)) in images.iter().zip(&drawn) {
            let image = icon.element();
            let names = tells(image);
            let which = names_told.iter().position(|n| *n == names).unwrap_or_else(|| {
                names_told.push(names);
                names_told.len() - 1
            });
            // (Only what names a file of ours, or a stack, is printed.)
            let says: Vec<String> = ["AXURL", "AXFilename", "AXTitle", "AXDescription", "AXSubrole"]
                .into_iter()
                .filter_map(|name| {
                    let (kind, value, path) = told(image, name)?;
                    let ours = value.contains("made-") || path.as_ref().is_some_and(|p| p.to_string_lossy().contains("made-"));
                    let value = value.replace(&*desktop.to_string_lossy(), "~/Desktop");
                    let leads = path.map(|p| format!(", leads to {}, right in the folder: {}", p.file_name().unwrap_or_default().to_string_lossy(), p.parent() == Some(&*desktop)));
                    Some(if ours || stacks { format!("{name} ({kind}) {value}{}", leads.unwrap_or_default()) } else { format!("{name} ({kind}) of something else") })
                })
                .collect();
            println!("{}x{} at {},{}  green in it {green:?}  tells #{which}; {}", r.width(), r.height(), r.left, r.top, says.join("; "));
            let Some((_, _, Some(path))) = told(image, "AXURL") else { continue };
            // Where companions stand on it, against where its green begins; the others have no picture.
            let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
            let top = read.get(&icon.id).map(|aspect| (icons::drawn(r, *aspect).top - r.top) as f64);
            println!("    {name}: {top:?} by the rule, {:?} as drawn", green.map(|g| g[1]));
            let right = match (made.contains(&&*name), top, green) {
                (true, Some(top), Some(green)) => (top - green[1]).abs() <= 1.0,
                (picture, top, _) => !picture && top.is_none(),
            };
            if !right {
                off.push(format!("{name} at {size}: {top:?}"));
            }
            told_all.push(path);
        }
        for (k, names) in names_told.iter().enumerate() {
            println!("#{k}: {}", names.join(" "));
        }
    }
    let missing: Vec<_> = made.iter().filter(|name| !told_all.contains(&desktop.join(name))).collect();
    assert!(missing.is_empty(), "Finder doesn't tell the address of {missing:?}");
    assert!(off.is_empty(), "not where the picture is drawn: {off:?}");
}
