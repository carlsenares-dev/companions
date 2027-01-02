//! How wide for its height the picture is that an icon on the desktop shows: of PNG and JPEG files that lie right in the
//! person's desktop folder, once they allowed that (`desktop_folder`). `icons.rs` puts companions on it.
//!
//! Finder says which file an icon stands for (`ax::file_of`), by its number: `address.rs` finds where it lies. A thread of its
//! own does that and opens it: a file on a disk that doesn't answer holds up nobody but that thread, and an icon nothing is
//! known of has its square. Of a file it looks at the kind, the number, the time and whether its bytes are here at all (one that
//! is only in iCloud stays there), and of a picture's bytes at the head (`head.rs`: at most `MOST` of them). What is kept, in
//! memory only: the proportions, and the file's number and times, to read it again when it is another one. Its address and its
//! path go with the look they came with. None of this is written anywhere, nor told to a page or a log.

use std::collections::HashMap;
use std::ffi::c_int;
use std::fs::{self, File, Metadata, OpenOptions};
use std::io::{self, Read};
use std::os::macos::fs::MetadataExt as _;
use std::os::unix::fs::{MetadataExt as _, OpenOptionsExt as _};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;

use objc2::rc::autoreleasepool;

use super::super::super::installed::plain;
use super::super::super::spots::MAX_DESKTOP_ICONS;
use super::super::desktop_folder::{desktop_folder, desktop_path, open_folder, Access, Allowed, DesktopFolder};
use super::address::{disk_of, path};
use super::ax::{self, Application};
use super::head::{head, Head, FIRST, MOST};
use super::icons::{self, Icon};

/// Its bytes aren't here, only in iCloud (sys/stat.h).
const SF_DATALESS: u32 = 0x4000_0000;

extern "C" {
    /// sys/resource.h.
    fn setiopolicy_np(kind: c_int, scope: c_int, policy: c_int) -> c_int;
}

/// From here on this thread's calls fail where they would have to fetch a file from iCloud first, whatever happened to it
/// since somebody looked. Whether that is so now.
fn no_downloads() -> bool {
    const MATERIALIZE_DATALESS_FILES: c_int = 3;
    const THIS_THREAD: c_int = 1;
    const OFF: c_int = 1;
    // SAFETY: a plain call about this thread.
    unsafe { setiopolicy_np(MATERIALIZE_DATALESS_FILES, THIS_THREAD, OFF) == 0 }
}

/// Which file it is, and as of when: another one there, or this one changed, is read again.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Stamp {
    disk: u64,
    number: u64,
    written: (i64, i64),
    changed: (i64, i64),
    here: bool,
}

impl Stamp {
    /// Of a plain file only: no folder, no link, no pipe.
    fn of(meta: &Metadata) -> Option<Stamp> {
        meta.is_file().then(|| Stamp {
            disk: meta.dev(),
            number: meta.ino(),
            written: (meta.mtime(), meta.mtime_nsec()),
            changed: (meta.ctime(), meta.ctime_nsec()),
            here: here(meta.st_flags()),
        })
    }
}

/// Whether a file with these flags has its bytes here, on the disk.
fn here(flags: u32) -> bool {
    flags & SF_DATALESS == 0
}

/// Whether this may be a picture that is read here, and lies right in that folder: by its path alone.
fn may_be(path: &Path, folder: &Path) -> bool {
    let kind = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
    ["png", "jpg", "jpeg"].iter().any(|k| kind.eq_ignore_ascii_case(k)) && path.parent().is_some_and(|p| plain(p) == plain(folder))
}

/// The proportions of the picture in this file, which was `was` a moment ago.
fn proportions(path: &Path, was: &Stamp) -> io::Result<Option<f64>> {
    // (Not through a link, and not waiting for a pipe that is there by now.)
    let file = OpenOptions::new().read(true).custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK).open(path)?;
    if Stamp::of(&file.metadata()?).as_ref() != Some(was) {
        return Ok(None);
    }
    let mut bytes = Vec::with_capacity(FIRST);
    let mut more = |file: &File, most: usize| file.take((most - bytes.len()) as u64).read_to_end(&mut bytes).map(|_| head(&bytes));
    let told = match more(&file, FIRST)? {
        Head::More => more(&file, MOST)?,
        told => told,
    };
    Ok(if let Head::Told(aspect) = told { Some(aspect) } else { None })
}

/// The icons of a look and the addresses of their files. None: Finder didn't say in time, so what is known of it holds.
type Files = Vec<(u64, Option<String>)>;

/// How many icons may say nothing in time in one look; the ones after them aren't asked then.
const LATE: usize = 2;

/// The thread's side: what is known of the icons' files.
struct Reader {
    folder: PathBuf,
    /// Where the folder really is: some services that keep files on other computers leave a link in its place. None: not known yet.
    real: Option<PathBuf>,
    /// The number of its disk in the addresses of files.
    disk: Option<String>,
    known: HashMap<u64, (Stamp, Option<f64>)>,
    /// Files opened so far.
    opened: u32,
}

impl Reader {
    fn new(folder: PathBuf) -> Reader {
        Reader { folder, real: None, disk: None, known: HashMap::new(), opened: 0 }
    }

    /// These are the icons now, and the addresses of their files: reads those it doesn't know, or that changed, and forgets
    /// the others.
    fn follow(&mut self, files: Files, _: Allowed) {
        let mut was = std::mem::take(&mut self.known);
        if !no_downloads() {
            return;
        }
        if self.disk.is_none() {
            self.real = fs::canonicalize(&self.folder).ok();
            self.disk = self.real.as_deref().and_then(disk_of);
        }
        for (id, address) in files {
            let Some(address) = address else {
                self.known.extend(was.remove(&id).map(|known| (id, known)));
                continue;
            };
            let right_there = |p: &PathBuf| may_be(p, &self.folder) || self.real.as_ref().is_some_and(|real| may_be(p, real));
            let Some(path) = path(&address, self.disk.as_deref()).filter(right_there) else { continue };
            let Some(stamp) = fs::symlink_metadata(&path).ok().as_ref().and_then(Stamp::of) else { continue };
            let known = was.remove(&id).filter(|(then, _)| *then == stamp);
            let (_, aspect) = known.unwrap_or_else(|| {
                if !stamp.here {
                    return (stamp, None);
                }
                self.opened += 1;
                // (One that can't be read, or that macOS refuses although the folder is allowed, has its square.)
                (stamp, proportions(&path, &stamp).unwrap_or_default())
            });
            self.known.insert(id, (stamp, aspect));
        }
    }

    fn shapes(&self) -> HashMap<u64, f64> {
        self.known.iter().filter_map(|(id, (_, aspect))| Some((*id, (*aspect)?))).collect()
    }
}

#[derive(Default)]
struct Told {
    shapes: HashMap<u64, f64>,
    /// The thread is still at the last look.
    busy: bool,
}

/// The finder's side: asks the thread, never waits for it, and takes what it knows by now.
#[derive(Default)]
pub(super) struct Pictures {
    to: Option<Sender<Files>>,
    told: Arc<Mutex<Told>>,
    /// As last taken.
    shapes: HashMap<u64, f64>,
}

fn lock(told: &Mutex<Told>) -> MutexGuard<'_, Told> {
    told.lock().unwrap_or_else(|e| e.into_inner())
}

impl Pictures {
    /// The icons of a new look at the desktop. `usable`: whether somebody may go there. Once a look: whether the person
    /// still allows it is seen with it, also when they allow it again after refusing.
    pub fn follow(&mut self, desktop: &[Icon], usable: impl Fn(&Icon) -> bool) {
        // Nobody was asked, or macOS asks just now: nothing is touched.
        if !matches!(desktop_folder().access(), Access::Allowed | Access::Refused) {
            return;
        }
        // (Still busy: a disk that doesn't answer, or macOS asks. What it knows of the icons that are there stays.)
        if lock(&self.told).busy {
            return;
        }
        let mut files = Files::new();
        if let Some(allowed) = desktop_folder().allowed() {
            let icons = desktop.iter().take(MAX_DESKTOP_ICONS).filter(|i| usable(i));
            files = addresses(icons.map(|icon| (icon.id, icon)), |icon| ax::file_of(icon, allowed), |e| ax::timed_out(*e));
        }
        self.send(files);
    }

    /// To the thread, unless it is still at the last look.
    fn send(&mut self, files: Files) {
        if std::mem::replace(&mut lock(&self.told).busy, true) {
            return;
        }
        let to = self.to.get_or_insert_with(|| {
            let (to, from) = channel();
            let told = Arc::clone(&self.told);
            let _ = thread::Builder::new().name("companions-pictures".into()).spawn(move || run(from, &told, desktop_folder()));
            to
        });
        if to.send(files).is_err() {
            self.forget();
        }
    }

    /// Nothing is known any more, and the thread ends with what it is at.
    pub fn forget(&mut self) {
        (self.to, self.told, self.shapes) = (None, Arc::default(), HashMap::new());
    }

    /// Takes what the thread knows by now; whether that is something else than before.
    pub fn changed(&mut self) -> bool {
        let told = lock(&self.told);
        let changed = told.shapes != self.shapes;
        if changed {
            self.shapes = told.shapes.clone();
        }
        changed
    }

    /// How wide for its height the picture of this icon is, where that is known.
    pub fn aspect(&self, id: u64) -> Option<f64> {
        self.shapes.get(&id).copied()
    }

    #[cfg(test)]
    pub fn knowing(shapes: impl IntoIterator<Item = (u64, f64)>) -> Pictures {
        Pictures { shapes: shapes.into_iter().collect(), ..Pictures::default() }
    }

    /// Of how many icons that is known.
    pub fn count(&self) -> usize {
        self.shapes.len()
    }
}

/// Asks for the address of each. One that says nothing in time is left as it is known; after a second one Finder is busy, and the
/// next look asks the others.
fn addresses<I, E>(icons: impl Iterator<Item = (u64, I)>, ask: impl Fn(I) -> Result<Option<String>, E>, late: impl Fn(&E) -> bool) -> Files {
    let mut silent = 0;
    icons
        .filter_map(|(id, icon)| {
            if silent >= LATE {
                return Some((id, None));
            }
            match ask(icon) {
                Ok(address) => address.map(|a| (id, Some(a))),
                Err(e) => late(&e).then(|| {
                    silent += 1;
                    (id, None)
                }),
            }
        })
        .collect()
}

/// The thread, until nobody asks it any more. (Nobody waits for its end either: a disk may never answer.)
fn run(from: Receiver<Files>, told: &Mutex<Told>, access: &DesktopFolder) {
    let Some(folder) = desktop_path() else { return };
    let mut reader = Reader::new(folder);
    for files in from {
        autoreleasepool(|_| step(&mut reader, files, access));
        let mut told = lock(told);
        (told.shapes, told.busy) = (reader.shapes(), false);
    }
}

fn step(reader: &mut Reader, files: Files, access: &DesktopFolder) {
    access.look(|| open_folder(&reader.folder));
    match access.allowed() {
        Some(allowed) => reader.follow(files, allowed),
        None => reader.known.clear(),
    }
}

/// Reads one picture that is on the desktop, as the thread would: should macOS have another question about the files there
/// (it has one of its own about iCloud Drive), it comes now, right after the first, and not some time later.
pub fn try_one(allowed: Allowed) {
    ax::set_default_timeout();
    let (Some(finder), Some(folder)) = (ax::pid_of(icons::FINDER).map(Application::new), desktop_path()) else { return };
    let mut reader = Reader::new(folder);
    for icon in icons::icons(&finder).unwrap_or_default().iter().take(MAX_DESKTOP_ICONS) {
        match ax::file_of(icon, allowed) {
            Ok(Some(address)) => reader.follow(vec![(icon.id, Some(address))], allowed),
            Err(e) if ax::timed_out(e) => return,
            _ => {}
        }
        if reader.opened > 0 {
            return;
        }
    }
}

/// What is read of the files of these icons, on the spot: for the live test.
#[cfg(test)]
pub(super) fn read_now(icons: &[Icon], folder: PathBuf, allowed: Allowed) -> HashMap<u64, f64> {
    let started = std::time::Instant::now();
    let files = addresses(icons.iter().map(|i| (i.id, i)), |i| ax::file_of(i, allowed), |e| ax::timed_out(*e));
    println!("the addresses of {} icons: {:?}", icons.len(), started.elapsed());
    let mut reader = Reader::new(folder);
    reader.follow(files, allowed);
    reader.shapes()
}

#[cfg(test)]
mod tests {
    use super::super::address::by_number;
    use super::super::pictures_drawn::png;
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    /// A folder of made-up files that stands for the desktop, gone when it is dropped.
    struct Desktop(PathBuf);

    impl Desktop {
        fn new(name: &str) -> Desktop {
            let dir = std::env::temp_dir().join(format!("companions-pictures-{}-{name}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            // (As the disk calls it: the folder for such files is behind a link.)
            Desktop(dir.canonicalize().unwrap())
        }

        fn put(&self, name: &str, data: &[u8]) -> PathBuf {
            fs::write(self.0.join(name), data).unwrap();
            self.0.join(name)
        }
    }

    impl Drop for Desktop {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// An address with the path in it.
    fn by_path(path: &Path) -> Option<String> {
        Some(format!("file://{}", path.display()))
    }

    fn allowed() -> Allowed {
        let folder = DesktopFolder::default();
        folder.allowed_before();
        folder.allowed().unwrap()
    }

    #[test]
    fn the_proportions_of_the_pictures_on_the_desktop() {
        let desktop = Desktop::new("kinds");
        let mut reader = Reader::new(desktop.0.clone());
        fs::create_dir(desktop.0.join("folder.png")).unwrap();
        fs::create_dir(desktop.0.join("inside")).unwrap();
        let files = vec![
            (1, desktop.put("wide.png", &png(300, 200, None))),
            (2, desktop.put("turned.PNG", &png(300, 200, Some(6)))),
            // By their names no pictures that are read here, whatever is in them.
            (3, desktop.put("words.txt", &png(300, 200, None))),
            (4, desktop.put("no-ending", &png(300, 200, None))),
            // Pictures by their names only, and one that ends before its size.
            (5, desktop.put("words.png", b"hello")),
            (6, desktop.put("empty.jpg", b"")),
            (7, desktop.put("cut-off.png", &png(300, 200, None)[..20])),
            (8, desktop.0.join("folder.png")),
            (9, desktop.0.join("gone.png")),
            // In a folder on the desktop: not right on it.
            (10, desktop.put("inside/deep.png", &png(300, 200, None))),
        ];
        reader.follow(files.iter().map(|(id, path)| (*id, by_path(path))).collect(), allowed());
        assert_eq!(reader.shapes(), HashMap::from([(1, 1.5), (2, 1.0 / 1.5)]));
        assert_eq!(reader.opened, 5, "only 1, 2, 5, 6 and 7");
    }

    #[test]
    fn finder_tells_a_file_by_its_number() {
        let desktop = Desktop::new("numbers");
        fs::create_dir(desktop.0.join("inside")).unwrap();
        let (wide, deep) = (desktop.put("wide.png", &png(300, 200, None)), desktop.put("inside/deep.png", &png(300, 200, None)));
        let words = desktop.put("words.txt", b"words");
        let [wide, deep, words, folder] = [&wide, &deep, &words, &desktop.0.join("inside")].map(|p| by_number(p));
        assert!(!wide.as_ref().unwrap().contains("wide"), "{wide:?}");
        let other_disk = wide.as_ref().map(|a| a.replace("id=", "id=9"));
        let mut reader = Reader::new(desktop.0.clone());
        reader.follow(vec![(1, wide), (2, deep), (3, words), (4, folder), (5, other_disk)], allowed());
        assert_eq!((reader.shapes(), reader.opened), (HashMap::from([(1, 1.5)]), 1));
    }

    #[test]
    fn what_is_not_right_on_the_desktop_is_not_even_looked_at() {
        let folder = Path::new("/Users/me/Desktop");
        for yes in ["/Users/me/Desktop/a.png", "/users/ME/desktop/a.JPG", "/System/Volumes/Data/Users/me/Desktop/a.jpeg"] {
            assert!(may_be(Path::new(yes), folder), "{yes}");
        }
        let elsewhere = ["/Volumes/disk/a.png", "/Users/me/Desktop/inside/a.png", "/Users/me/a.png", "/Users/me/Desktop/../a.png", "/made/other/Desktop/a.png"];
        for no in elsewhere.into_iter().chain(["/Users/me/Desktop/a.heic", "/Users/me/Desktop/a.pdf", "/Users/me/Desktop", "a.png", "/"]) {
            assert!(!may_be(Path::new(no), folder), "{no}");
        }
    }

    #[test]
    fn a_desktop_that_is_a_link_is_the_folder_it_leads_to() {
        let (home, other) = (Desktop::new("link-home"), Desktop::new("link-to"));
        let (link, picture) = (home.0.join("Desktop"), other.put("a.png", &png(300, 200, None)));
        std::os::unix::fs::symlink(&other.0, &link).unwrap();
        fs::create_dir(other.0.join("inside")).unwrap();
        let deep = other.put("inside/deep.png", &png(300, 200, None));
        let mut reader = Reader::new(link.clone());
        reader.follow(vec![(1, by_number(&picture)), (2, by_path(&link.join("a.png"))), (3, by_number(&deep))], allowed());
        assert_eq!(reader.shapes(), HashMap::from([(1, 1.5), (2, 1.5)]));
        // Where it leads isn't there yet: it is looked for again.
        let mut reader = Reader::new(home.0.join("later"));
        reader.follow(vec![(1, by_number(&picture))], allowed());
        assert!(reader.shapes().is_empty());
        std::os::unix::fs::symlink(&other.0, home.0.join("later")).unwrap();
        reader.follow(vec![(1, by_number(&picture))], allowed());
        assert_eq!(reader.shapes(), HashMap::from([(1, 1.5)]));
    }

    #[test]
    fn an_icon_that_never_answers_keeps_no_other_from_its_picture() {
        // Asked for 2 it says nothing in time, for 3 something is wrong, 4 has no address.
        let ask = |k: u64| match k {
            2 => Err("late"),
            3 => Err("wrong"),
            4 => Ok(None),
            k => Ok(Some(k.to_string())),
        };
        let told = |k: u64| (k, Some(k.to_string()));
        assert_eq!(addresses((1..=6).map(|k| (k, k)), ask, |e| *e == "late"), [told(1), (2, None), told(5), told(6)]);
        // Finder is busy: after the second one nobody is asked any more.
        let asked = std::cell::Cell::new(0);
        let busy = |_: u64| -> Result<Option<String>, &str> {
            asked.set(asked.get() + 1);
            Err("late")
        };
        assert_eq!(addresses((1..=200).map(|k| (k, k)), busy, |e| *e == "late"), (1..=200).map(|k| (k, None)).collect::<Files>());
        assert_eq!(asked.get(), LATE);
        // What is known of one that says nothing holds.
        let desktop = Desktop::new("late");
        let mut reader = Reader::new(desktop.0.clone());
        let path = desktop.put("a.png", &png(300, 200, None));
        reader.follow(vec![(1, by_path(&path)), (2, by_path(&path))], allowed());
        reader.follow(vec![(1, None), (3, None)], allowed());
        assert_eq!((reader.shapes(), reader.opened), (HashMap::from([(1, 1.5)]), 2));
    }

    #[test]
    fn links_are_not_followed() {
        let (desktop, other) = (Desktop::new("links"), Desktop::new("links-elsewhere"));
        let target = other.put("wide.png", &png(300, 200, None));
        let link = desktop.0.join("link.png");
        std::os::unix::fs::symlink(&target, &link).unwrap();
        let mut reader = Reader::new(desktop.0.clone());
        reader.follow(vec![(1, by_path(&link)), (2, by_number(&link))], allowed());
        assert_eq!((reader.shapes().len(), reader.opened), (0, 0));
        // One that takes a file's place just before it is opened.
        let was = Stamp::of(&fs::metadata(&target).unwrap()).unwrap();
        assert!(proportions(&link, &was).is_err());
        assert_eq!(proportions(&target, &was).unwrap(), Some(1.5));
    }

    #[test]
    fn a_file_is_read_once_and_again_when_it_is_another() {
        let desktop = Desktop::new("again");
        let mut reader = Reader::new(desktop.0.clone());
        let path = desktop.put("a.png", &png(300, 200, None));
        for _ in 0..5 {
            reader.follow(vec![(1, by_path(&path))], allowed());
        }
        assert_eq!((reader.shapes()[&1], reader.opened), (1.5, 1));
        // Another file by the same name.
        desktop.put("b.png", &png(200, 400, None));
        fs::rename(desktop.0.join("b.png"), &path).unwrap();
        reader.follow(vec![(1, by_path(&path))], allowed());
        assert_eq!((reader.shapes()[&1], reader.opened), (0.5, 2));
        // The same file with something else in it.
        desktop.put("a.png", &png(400, 100, None));
        reader.follow(vec![(1, by_path(&path))], allowed());
        assert_eq!((reader.shapes()[&1], reader.opened), (4.0, 3));
        // No picture any more; an icon that is gone is forgotten.
        desktop.put("a.png", b"words");
        reader.follow(vec![(1, by_path(&path))], allowed());
        assert!(reader.shapes().is_empty());
        reader.follow(vec![(2, by_path(&path))], allowed());
        assert_eq!(reader.known.len(), 1);
    }

    #[test]
    fn a_file_that_may_not_be_read_has_its_square_and_the_others_are_read() {
        let desktop = Desktop::new("forbidden");
        let mut reader = Reader::new(desktop.0.clone());
        let (closed, open) = (desktop.put("closed.png", &png(300, 200, None)), desktop.put("open.png", &png(300, 200, None)));
        fs::set_permissions(&closed, fs::Permissions::from_mode(0o000)).unwrap();
        reader.follow(vec![(1, by_path(&closed)), (2, by_path(&open))], allowed());
        assert_eq!(reader.shapes(), HashMap::from([(2, 1.5)]));
    }

    #[test]
    fn a_file_that_is_only_in_icloud_is_left_there() {
        assert!(here(0) && here(0x20) && !here(SF_DATALESS) && !here(SF_DATALESS | 0x20));
        // (Nobody can make such a file here: one that is known as such isn't opened.)
        let desktop = Desktop::new("cloud");
        let path = desktop.put("a.png", &png(300, 200, None));
        let stamp = Stamp::of(&fs::metadata(&path).unwrap()).unwrap();
        assert!(proportions(&path, &Stamp { here: false, ..stamp }).unwrap().is_none(), "it changed since: nothing is read");
        assert!(no_downloads());
    }

    #[test]
    fn a_camera_picture_is_read_as_far_as_its_size_and_no_farther() {
        let desktop = Desktop::new("limits");
        let mut reader = Reader::new(desktop.0.clone());
        // Its size comes after so many tables of 60,000 bytes.
        let after = |tables: usize| {
            let table = [&[0xff, 0xe2, 0xea, 0x62][..], &[0; 60_000]].concat();
            [&[0xff, 0xd8][..], &table.repeat(tables), b"\xff\xc0\0\x0b\x08\0\xc8\x01\x2c\x01\x01\x11\0", &[0; 100]].concat()
        };
        let files = [desktop.put("one.jpg", &after(1)), desktop.put("four.jpg", &after(4)), desktop.put("five.jpg", &after(5))];
        reader.follow((1..).zip(files.iter().map(|p| by_path(p))).collect(), allowed());
        assert_eq!(reader.shapes(), HashMap::from([(1, 1.5), (2, 1.5)]), "240,000 bytes before it are fine, 300,000 aren't");
    }

    #[test]
    fn nothing_is_read_or_kept_without_the_permission() {
        let desktop = Desktop::new("permission");
        let mut reader = Reader::new(desktop.0.clone());
        let path = desktop.put("a.png", &png(300, 200, None));
        let access = DesktopFolder::default();
        step(&mut reader, vec![(1, by_path(&path))], &access);
        assert_eq!((reader.opened, reader.known.len()), (0, 0), "nobody was asked");
        let refused = || Err(io::Error::from_raw_os_error(libc::EPERM));
        access.ask(refused);
        step(&mut reader, vec![(1, by_path(&path))], &access);
        assert_eq!(reader.opened, 0, "refused");
        access.ask(|| Ok(()));
        step(&mut reader, vec![(1, by_path(&path))], &access);
        assert_eq!(reader.shapes(), HashMap::from([(1, 1.5)]));
        // Taken back: what was known goes.
        access.ask(refused);
        step(&mut reader, vec![(1, by_path(&path))], &access);
        assert!(reader.known.is_empty());
    }

    #[test]
    fn a_disk_that_does_not_answer_holds_up_nobody() {
        // A thread that never says anything stands for it.
        let (to, unread) = channel();
        let mut pictures = Pictures { to: Some(to), ..Pictures::default() };
        pictures.told.lock().unwrap().shapes = HashMap::from([(7, 2.0)]);
        assert!(pictures.changed() && !pictures.changed());
        pictures.send(Vec::new());
        pictures.send(Vec::new());
        assert_eq!((unread.try_iter().count(), pictures.aspect(7), pictures.aspect(8)), (1, Some(2.0), None), "it is asked once, and what is known stays");
        pictures.forget();
        assert_eq!((pictures.count(), lock(&pictures.told).busy), (0, false));
    }

    #[test]
    fn five_hundred_files_cost_next_to_nothing_once_they_are_known() {
        let desktop = Desktop::new("many");
        let mut reader = Reader::new(desktop.0.clone());
        let files: Files = (0..500).map(|k| (k, by_number(&desktop.put(&format!("{k}.png"), &png(30, 20, None))))).collect();
        let mut took = Vec::new();
        for _ in 0..4 {
            let (list, started) = (files.clone(), std::time::Instant::now());
            reader.follow(list, allowed());
            took.push(started.elapsed());
        }
        println!("500 files: {took:?}");
        assert_eq!((reader.opened, reader.shapes().len()), (500, 500));
    }
}
