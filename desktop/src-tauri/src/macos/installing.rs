//! Puts a copy of the app into Applications (`moving.rs`) so that there is never less than there was,
//! whatever fails and whenever:
//!
//! 1. What is there already is looked at first (`plan`). Only an older Companions that nobody runs is
//!    replaced. The same version or a newer one stays and is the one to start. Another app, something
//!    that can't be read and a copy that is running, in whichever account, are left alone.
//! 2. The copy is made in a hidden folder beside the place it is for (`.Companions-moving-<user>`), and
//!    checked: every file is there, it is this app in this version, and its signature is valid.
//! 3. It gets to its place in one step: the system swaps it with the older one, or puts it there if
//!    the place is still empty.
//! 4. Only then the older one goes to the Bin. If it can't, the two are swapped back.
//!
//! Whatever fails, the hidden folder goes again, and so does one that an earlier try left behind (a
//! power cut). The copy it was made from is never touched here (`handover.rs`).

use std::cmp::Ordering;
use std::collections::BTreeMap;
use std::ffi::CString;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::process::Command;

use objc2_foundation::{NSFileManager, NSString, NSURL};
use semver::Version;
use serde::Deserialize;

use super::place::writable;

/// What an app bundle says of itself in its Info.plist.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct Bundle {
    #[serde(rename = "CFBundleIdentifier")]
    pub identifier: String,
    #[serde(rename = "CFBundleShortVersionString")]
    pub version: String,
    /// The name of its program in `Contents/MacOS`.
    #[serde(rename = "CFBundleExecutable")]
    pub program: String,
}

/// What is at a path.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Found {
    Nothing,
    App(Bundle),
    /// Something that isn't a whole app: a file, a link, a bundle without its Info.plist or its program.
    Unreadable,
}

pub fn look(path: &Path) -> Found {
    match std::fs::symlink_metadata(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Found::Nothing,
        Ok(there) if there.is_dir() => {}
        _ => return Found::Unreadable,
    }
    match plist::from_file::<_, Bundle>(path.join("Contents/Info.plist")) {
        Ok(bundle) if program_of(path, &bundle).is_file() => Found::App(bundle),
        _ => Found::Unreadable,
    }
}

fn program_of(app: &Path, bundle: &Bundle) -> PathBuf {
    app.join("Contents/MacOS").join(&bundle.program)
}

/// Why what is there is left alone.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Why {
    AnotherApp,
    Unreadable,
    /// An older Companions, but somebody runs it, or the system doesn't say.
    Running,
}

/// What to do about what is there.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Plan {
    Put,
    Replace,
    Same,
    Newer(String),
    Leave(Why),
}

/// `runs`: whether somebody runs the app that was found (asked only when it matters).
fn plan(ours: &Bundle, found: &Found, runs: impl FnOnce(&Bundle) -> Option<bool>) -> Plan {
    let there = match found {
        Found::Nothing => return Plan::Put,
        Found::Unreadable => return Plan::Leave(Why::Unreadable),
        Found::App(there) => there,
    };
    if there.identifier != ours.identifier {
        return Plan::Leave(Why::AnotherApp);
    }
    let (Ok(version), Ok(mine)) = (Version::parse(&there.version), Version::parse(&ours.version)) else {
        return Plan::Leave(Why::Unreadable);
    };
    match version.cmp_precedence(&mine) {
        Ordering::Greater => Plan::Newer(there.version.clone()),
        Ordering::Equal => Plan::Same,
        Ordering::Less if runs(there) == Some(false) => Plan::Replace,
        Ordering::Less => Plan::Leave(Why::Running),
    }
}

/// What came of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    /// The new copy is there, and nothing was before.
    Put,
    /// The new copy is there, and the older one in the Bin. `kept`: it is still in this folder, since it
    /// could neither go to the Bin nor back.
    Replaced { kept: Option<PathBuf> },
    /// The same version was there.
    Same,
    /// This newer version was there.
    Newer(String),
    /// Nothing was changed.
    Left(Why),
}

/// What went wrong.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Problem {
    pub reason: Reason,
    /// In the system's words, for the log.
    pub said: String,
}

/// What a person can do something about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    /// This account may not write there; an administrator may.
    NoRights,
    NoSpace,
    /// The copy to be moved isn't there any more: its disk image is gone, or it was moved or deleted.
    Gone,
    /// Everything else: what the system says of it is in the log.
    Other,
}

impl Reason {
    /// By the system's own words for an error. Whoever ran into it says them: Rust, or a tool, which gives nothing
    /// but a text (`ditto: …/Companions.app: No space left on device`). Only the two whose advice helps: an
    /// administrator can't write to a read-only volume (EROFS) or move a locked app (EPERM) either, and a full
    /// quota (EDQUOT) isn't a full disk.
    fn of(said: &str) -> Reason {
        let is = |code: i32| {
            let words = io::Error::from_raw_os_error(code).to_string(); // "… (os error 28)"
            words.split(" (os error").next().is_some_and(|words| said.contains(words))
        };
        if is(libc::ENOSPC) {
            Reason::NoSpace
        } else if is(libc::EACCES) {
            Reason::NoRights
        } else {
            Reason::Other
        }
    }
}

impl Problem {
    /// At a step that writes into the folder the app goes to. Only there the system's words tell a reason.
    fn writing(said: String) -> Problem {
        Problem { reason: Reason::of(&said), said }
    }
}

/// At any other step.
impl From<String> for Problem {
    fn from(said: String) -> Problem {
        Problem { reason: Reason::Other, said }
    }
}

impl From<&str> for Problem {
    fn from(said: &str) -> Problem {
        said.to_string().into()
    }
}

/// What it takes to do it. The tests make every step fail once.
pub trait Hands {
    /// A whole copy of the bundle `from` at `to`, where nothing is.
    fn copy(&self, from: &Path, to: &Path) -> Result<(), String>;
    /// Whether the bundle's signature is valid and covers all of it.
    fn check_signature(&self, app: &Path) -> Result<(), String>;
    /// `from` gets to `to` in one step, if nothing is there.
    fn put(&self, from: &Path, to: &Path) -> io::Result<()>;
    /// The two change places in one step.
    fn swap(&self, one: &Path, other: &Path) -> io::Result<()>;
    /// Into the Bin (Finder can put it back).
    fn bin(&self, path: &Path) -> Result<(), String>;
    /// Whether somebody runs this program, in whichever account. None if the system doesn't say.
    fn runs(&self, program: &Path) -> Option<bool>;
}

/// Brings `source` into the first of `folders` that this person can write to, as `name`; the last one is
/// made if it isn't there. The same version or a newer one in any of them will do. Returns where the app
/// is or would be. On an error everything is as it was.
pub fn install(hands: &dyn Hands, source: &Path, name: &str, folders: &[PathBuf]) -> Result<(PathBuf, Outcome), Problem> {
    bring(hands, source, name, folders).map_err(|problem| match look(source) {
        Found::Nothing => Problem { reason: Reason::Gone, ..problem },
        _ => problem,
    })
}

fn bring(hands: &dyn Hands, source: &Path, name: &str, folders: &[PathBuf]) -> Result<(PathBuf, Outcome), Problem> {
    let Found::App(ours) = look(source) else { return Err("this copy can't be read".into()) };
    for (i, folder) in folders.iter().enumerate() {
        let app = folder.join(name);
        // (An earlier try's, also when that one got as far as putting the app there before the power went.)
        let _ = clear(&staging(&app));
        let plan = plan_for(hands, &ours, &app);
        let last = i + 1 == folders.len();
        let replaces = match plan {
            Plan::Same => return Ok((app, Outcome::Same)),
            Plan::Newer(version) => return Ok((app, Outcome::Newer(version))),
            _ if !last && !writable(folder) => continue,
            Plan::Leave(why) => return Ok((app, Outcome::Left(why))),
            Plan::Put => false,
            Plan::Replace => true,
        };
        if last {
            std::fs::create_dir_all(folder).map_err(|e| Problem::writing(format!("{}: {e}", folder.display())))?;
        }
        let kept = place(hands, source, &ours, &app, replaces)?;
        return Ok((app, if replaces { Outcome::Replaced { kept } } else { Outcome::Put }));
    }
    Err("there is no Applications folder".into())
}

fn plan_for(hands: &dyn Hands, ours: &Bundle, app: &Path) -> Plan {
    plan(ours, &look(app), |there| hands.runs(&program_of(app, there)))
}

/// The hidden folder the copy is made in, beside its place: on the same volume, so it gets there in one
/// step. Each account has its own, since nobody else could remove it.
fn staging(app: &Path) -> PathBuf {
    let stem = app.file_stem().unwrap_or_default().to_string_lossy();
    // SAFETY: it only returns a number.
    app.with_file_name(format!(".{stem}-moving-{}", unsafe { libc::getuid() }))
}

/// Steps 2 to 4 (see the top of this file). Returns where the older one still is, if it is stuck there.
fn place(hands: &dyn Hands, source: &Path, ours: &Bundle, app: &Path, replaces: bool) -> Result<Option<PathBuf>, Problem> {
    let staging = staging(app);
    clear(&staging).map_err(|e| Problem::writing(format!("{}: {e}", staging.display())))?;
    let copy = staging.join(app.file_name().ok_or("the app has no name")?);
    let placed = make_copy(hands, source, ours, &copy).and_then(|()| {
        // Making the copy took a moment: somebody else may have put something there or started the app.
        let expected = if replaces { Plan::Replace } else { Plan::Put };
        if plan_for(hands, ours, app) != expected {
            return Err(format!("{} changed meanwhile", app.display()).into());
        }
        if !replaces {
            let put = hands.put(&copy, app).map(|()| None);
            return put.map_err(|e| Problem::writing(format!("{} could not be put there: {e}", app.display())));
        }
        hands.swap(&copy, app).map_err(|e| Problem::writing(format!("{} could not be replaced: {e}", app.display())))?;
        // From here on the older one is where the copy was made.
        let Err(problem) = hands.bin(&copy) else { return Ok(None) };
        match hands.swap(&copy, app) {
            Ok(()) => Err(format!("the older copy could not go to the Bin: {problem}").into()),
            Err(_) => Ok(copy.exists().then(|| copy.clone())),
        }
    });
    if !matches!(placed, Ok(Some(_))) {
        // (What can't be removed now is removed by the next try.)
        let _ = clear(&staging);
    }
    placed
}

fn make_copy(hands: &dyn Hands, source: &Path, ours: &Bundle, copy: &Path) -> Result<(), Problem> {
    let folder = copy.parent().ok_or("no folder to copy to")?;
    std::fs::create_dir(folder).map_err(|e| Problem::writing(format!("{}: {e}", folder.display())))?;
    hands.copy(source, copy).map_err(Problem::writing)?;
    if look(copy) != Found::App(ours.clone()) || contents(source).ok() != contents(copy).ok() {
        return Err("the copy isn't complete".into());
    }
    hands.check_signature(copy).map_err(|e| format!("the copy's signature isn't valid: {e}").into())
}

/// Removes our own hidden folder; a link in its place is removed, never followed.
fn clear(staging: &Path) -> io::Result<()> {
    match std::fs::remove_dir_all(staging) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        done => done,
    }
}

/// What a file is, as far as a copy has to be the same.
#[derive(Debug, PartialEq, Eq)]
enum Entry {
    Folder,
    File { bytes: u64, program: bool },
    Link(PathBuf),
}

/// Everything in a bundle.
fn contents(bundle: &Path) -> io::Result<BTreeMap<PathBuf, Entry>> {
    let mut entries = BTreeMap::new();
    let mut folders = vec![PathBuf::new()];
    while let Some(folder) = folders.pop() {
        for entry in std::fs::read_dir(bundle.join(&folder))? {
            let entry = entry?;
            // (Where a volume can't keep extended attributes, they are files that aren't copied as such.)
            if entry.file_name().as_bytes().starts_with(b"._") {
                continue;
            }
            let path = folder.join(entry.file_name());
            let there = entry.metadata()?; // (of a link itself)
            let kind = if there.is_dir() {
                folders.push(path.clone());
                Entry::Folder
            } else if there.is_symlink() {
                Entry::Link(std::fs::read_link(entry.path())?)
            } else {
                Entry::File { bytes: there.len(), program: there.permissions().mode() & 0o111 != 0 }
            };
            entries.insert(path, kind);
        }
    }
    Ok(entries)
}

/// The Mac's own tools.
pub struct Mac;

impl Hands for Mac {
    fn copy(&self, from: &Path, to: &Path) -> Result<(), String> {
        run(Command::new("/usr/bin/ditto").arg(from).arg(to))?;
        // Opened by the person already: no quarantine (and so no translocation) for the new copy. (It
        // fails when there is none.)
        let _ = Command::new("/usr/bin/xattr").args(["-dr", "com.apple.quarantine"]).arg(to).output();
        Ok(())
    }

    fn check_signature(&self, app: &Path) -> Result<(), String> {
        run(Command::new("/usr/bin/codesign").arg("--verify").arg(app))
    }

    fn put(&self, from: &Path, to: &Path) -> io::Result<()> {
        rename(from, to, libc::RENAME_EXCL)
    }

    fn swap(&self, one: &Path, other: &Path) -> io::Result<()> {
        rename(one, other, libc::RENAME_SWAP)
    }

    fn bin(&self, path: &Path) -> Result<(), String> {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
        NSFileManager::defaultManager().trashItemAtURL_resultingItemURL_error(&url, None).map_err(|e| e.localizedDescription().to_string())
    }

    fn runs(&self, program: &Path) -> Option<bool> {
        let file = |path: &Path| std::fs::metadata(path).ok().map(|m| (m.dev(), m.ino()));
        // By the file itself: a path can be written in more than one way.
        let ours = file(program)?;
        Some(processes()?.into_iter().filter_map(path_of).any(|path| file(&path) == Some(ours)))
    }
}

fn run(command: &mut Command) -> Result<(), String> {
    let done = command.output().map_err(|e| format!("{}: {e}", command.get_program().to_string_lossy()))?;
    if done.status.success() {
        return Ok(());
    }
    Err(String::from_utf8_lossy(&done.stderr).trim().to_string())
}

fn rename(from: &Path, to: &Path, how: libc::c_uint) -> io::Result<()> {
    let (from, to) = (CString::new(from.as_os_str().as_bytes())?, CString::new(to.as_os_str().as_bytes())?);
    // SAFETY: two valid C strings that outlive the call.
    if unsafe { libc::renamex_np(from.as_ptr(), to.as_ptr(), how) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// Every process's id, in all accounts.
fn processes() -> Option<Vec<libc::pid_t>> {
    // SAFETY: without a buffer it only says how many there are.
    let count = unsafe { libc::proc_listallpids(std::ptr::null_mut(), 0) };
    // (With room for those that start meanwhile.)
    let mut pids = vec![0; usize::try_from(count).ok().filter(|n| *n > 0)? + 256];
    let bytes = libc::c_int::try_from(std::mem::size_of_val(pids.as_slice())).ok()?;
    // SAFETY: the buffer is as big as said.
    let count = unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast(), bytes) };
    pids.truncate(usize::try_from(count).ok().filter(|n| *n > 0)?);
    Some(pids)
}

/// The file a process runs; none for one that has ended, or whose file is gone.
fn path_of(pid: libc::pid_t) -> Option<PathBuf> {
    let mut path = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    // SAFETY: the buffer is as big as said.
    let length = unsafe { libc::proc_pidpath(pid, path.as_mut_ptr().cast(), path.len() as u32) };
    path.truncate(usize::try_from(length).ok().filter(|n| *n > 0)?);
    Some(PathBuf::from(std::ffi::OsStr::from_bytes(&path)))
}

#[cfg(test)]
mod tests {
    use std::cell::{Cell, RefCell};

    use super::*;

    const ID: &str = "test.companions";
    const NAME: &str = "Companions.app";

    /// A folder with made-up Downloads, Applications and Bin.
    struct Place(PathBuf);

    impl Place {
        fn new(name: &str) -> Place {
            let dir = std::env::temp_dir().join(format!("companions-installing-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            for folder in ["Downloads", "Applications", "Bin"] {
                std::fs::create_dir_all(dir.join(folder)).unwrap();
            }
            Place(dir)
        }
        fn at(&self, path: &str) -> PathBuf {
            self.0.join(path)
        }
        fn source(&self) -> PathBuf {
            self.at("Downloads/Companions.app")
        }
        fn app(&self) -> PathBuf {
            self.at("Applications/Companions.app")
        }
        fn folders(&self) -> [PathBuf; 1] {
            [self.at("Applications")]
        }
        /// Everything in Applications, hidden or not.
        fn applications(&self) -> Vec<String> {
            let mut names: Vec<_> = std::fs::read_dir(self.at("Applications")).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
            names.sort();
            names
        }
    }

    impl Drop for Place {
        fn drop(&mut self) {
            let _ = Command::new("/bin/chmod").arg("-R").arg("u+w").arg(&self.0).output();
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// A made-up app of this version, with a file that says which one it is.
    fn bundle(path: &Path, identifier: &str, version: &str) {
        std::fs::create_dir_all(path.join("Contents/MacOS")).unwrap();
        std::fs::create_dir_all(path.join("Contents/Resources")).unwrap();
        let info = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>{identifier}</string><key>CFBundleShortVersionString</key><string>{version}</string><key>CFBundleExecutable</key><string>companions</string><key>LSUIElement</key><true/></dict></plist>"#
        );
        std::fs::write(path.join("Contents/Info.plist"), info).unwrap();
        std::fs::write(path.join("Contents/Resources/says.txt"), format!("{identifier} {version}")).unwrap();
        let program = path.join("Contents/MacOS/companions");
        std::fs::write(&program, "#!/bin/sh\nexit 0\n").unwrap();
        std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755)).unwrap();
        std::os::unix::fs::symlink("Resources/says.txt", path.join("Contents/link")).unwrap();
    }

    fn says(path: &Path) -> String {
        std::fs::read_to_string(path.join("Contents/Resources/says.txt")).unwrap()
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    enum Step {
        Copy,
        /// The copy is said to be made, but something is missing.
        Half,
        /// The copy is another version.
        Other,
        /// Somebody opens the app in Applications while the copy is made.
        Started,
        Signature,
        Put,
        Swap,
        Bin,
        /// The second swap, back.
        Back,
    }

    /// The real copy, put and swap in the made-up folders, with steps that fail.
    struct Trying<'a> {
        place: &'a Place,
        fails: Vec<Step>,
        runs: Cell<Option<bool>>,
        /// Happens while the copy is made.
        meanwhile: RefCell<Option<Box<dyn FnOnce() + 'a>>>,
        did: RefCell<Vec<Step>>,
    }

    impl<'a> Trying<'a> {
        fn new(place: &'a Place, fails: &[Step]) -> Trying<'a> {
            Trying { place, fails: fails.to_vec(), runs: Cell::new(Some(false)), meanwhile: RefCell::default(), did: RefCell::default() }
        }
        fn does(&self, step: Step) -> Result<(), String> {
            self.did.borrow_mut().push(step);
            if self.fails.contains(&step) { Err(format!("{step:?} fails: Permission denied")) } else { Ok(()) }
        }
        fn install(&self) -> Result<(PathBuf, Outcome), Problem> {
            install(self, &self.place.source(), NAME, &self.place.folders())
        }
    }

    impl Hands for Trying<'_> {
        fn copy(&self, from: &Path, to: &Path) -> Result<(), String> {
            if self.fails.contains(&Step::Copy) {
                // Cut off in the middle: some of it is there.
                std::fs::create_dir_all(to.join("Contents")).unwrap();
                std::fs::write(to.join("Contents/Info.plist"), "half").unwrap();
            }
            self.does(Step::Copy)?;
            Mac.copy(from, to)?;
            if self.fails.contains(&Step::Half) {
                std::fs::write(to.join("Contents/Resources/says.txt"), "").unwrap();
            }
            if self.fails.contains(&Step::Other) {
                std::fs::remove_dir_all(to).unwrap();
                bundle(to, ID, "0.0.9");
            }
            if self.fails.contains(&Step::Started) {
                self.runs.set(Some(true));
            }
            if let Some(meanwhile) = self.meanwhile.borrow_mut().take() {
                meanwhile();
            }
            Ok(())
        }
        fn check_signature(&self, _app: &Path) -> Result<(), String> {
            self.does(Step::Signature)
        }
        fn put(&self, from: &Path, to: &Path) -> io::Result<()> {
            self.does(Step::Put).map_err(io::Error::other)?;
            Mac.put(from, to)
        }
        fn swap(&self, one: &Path, other: &Path) -> io::Result<()> {
            let step = if self.did.borrow().contains(&Step::Swap) { Step::Back } else { Step::Swap };
            self.does(step).map_err(io::Error::other)?;
            Mac.swap(one, other)
        }
        fn bin(&self, path: &Path) -> Result<(), String> {
            self.does(Step::Bin)?;
            std::fs::rename(path, self.place.at("Bin").join(path.file_name().unwrap())).map_err(|e| e.to_string())
        }
        fn runs(&self, _program: &Path) -> Option<bool> {
            self.runs.get()
        }
    }

    #[test]
    fn into_an_empty_place_it_is_put_whole() {
        let place = Place::new("put");
        bundle(&place.source(), ID, "0.2.0");
        let hands = Trying::new(&place, &[]);
        assert_eq!(hands.install(), Ok((place.app(), Outcome::Put)));
        assert_eq!(contents(&place.app()).unwrap(), contents(&place.source()).unwrap());
        assert_eq!(place.applications(), [NAME], "and no hidden folder stays");
        assert_eq!(*hands.did.borrow(), [Step::Copy, Step::Signature, Step::Put]);
        assert_eq!(says(&place.source()), "test.companions 0.2.0", "the source is where it was");
    }

    #[test]
    fn an_older_one_is_swapped_and_only_then_binned() {
        for older in ["0.1.9", "0.2.0-rc.1", "0.1.10"] {
            let place = Place::new("replace");
            bundle(&place.source(), ID, "0.2.0");
            bundle(&place.app(), ID, older);
            let hands = Trying::new(&place, &[]);
            assert_eq!(hands.install(), Ok((place.app(), Outcome::Replaced { kept: None })));
            assert_eq!(says(&place.app()), "test.companions 0.2.0");
            assert_eq!(says(&place.at("Bin/Companions.app")), format!("test.companions {older}"), "under its own name");
            assert_eq!(place.applications(), [NAME]);
            assert_eq!(*hands.did.borrow(), [Step::Copy, Step::Signature, Step::Swap, Step::Bin]);
        }
    }

    #[test]
    fn the_same_version_and_a_newer_one_stay() {
        for (there, outcome) in [("0.2.0", Outcome::Same), ("0.2.0+1", Outcome::Same), ("0.10.0", Outcome::Newer("0.10.0".into()))] {
            let place = Place::new("stay");
            bundle(&place.source(), ID, "0.2.0");
            bundle(&place.app(), ID, there);
            let hands = Trying::new(&place, &[]);
            hands.runs.set(Some(true));
            assert_eq!(hands.install(), Ok((place.app(), outcome)), "{there}, also while somebody runs it");
            assert_eq!(says(&place.app()), format!("test.companions {there}"));
            assert_eq!(*hands.did.borrow(), [], "no copy is made");
        }
    }

    #[test]
    fn what_isnt_ours_to_replace_is_left_alone() {
        let made: [(&str, Why, fn(&Path)); 7] = [
            ("another app", Why::AnotherApp, |app| bundle(app, "com.example.other", "0.1.0")),
            ("no Info.plist", Why::Unreadable, |app| std::fs::create_dir_all(app.join("Contents")).unwrap()),
            ("a damaged Info.plist", Why::Unreadable, |app| {
                bundle(app, ID, "0.1.0");
                std::fs::write(app.join("Contents/Info.plist"), "<plist>").unwrap();
            }),
            ("no program", Why::Unreadable, |app| {
                bundle(app, ID, "0.1.0");
                std::fs::remove_file(app.join("Contents/MacOS/companions")).unwrap();
            }),
            ("a version nobody can compare", Why::Unreadable, |app| bundle(app, ID, "first")),
            ("a file", Why::Unreadable, |app| std::fs::write(app, "a file").unwrap()),
            ("a link to an app", Why::Unreadable, |app| {
                let real = app.with_file_name("Elsewhere.app");
                bundle(&real, ID, "0.1.0");
                std::os::unix::fs::symlink(real, app).unwrap();
            }),
        ];
        for (what, why, make) in made {
            let place = Place::new("left");
            bundle(&place.source(), ID, "0.2.0");
            make(&place.app());
            let before = place.applications();
            let hands = Trying::new(&place, &[]);
            assert_eq!(hands.install(), Ok((place.app(), Outcome::Left(why))), "{what}");
            assert_eq!(*hands.did.borrow(), [], "{what}");
            assert_eq!(place.applications(), before, "{what}");
        }
    }

    #[test]
    fn an_older_one_that_somebody_runs_is_left_alone() {
        for runs in [Some(true), None] {
            let place = Place::new("runs");
            bundle(&place.source(), ID, "0.2.0");
            bundle(&place.app(), ID, "0.1.0");
            let hands = Trying::new(&place, &[]);
            hands.runs.set(runs);
            assert_eq!(hands.install(), Ok((place.app(), Outcome::Left(Why::Running))), "{runs:?}");
            assert_eq!(*hands.did.borrow(), []);
        }
    }

    #[test]
    fn whatever_fails_everything_is_as_it_was() {
        for older in [Some("0.1.0"), None] {
            let last = if older.is_some() { [Step::Swap, Step::Bin].as_slice() } else { &[Step::Put] };
            for step in [Step::Copy, Step::Half, Step::Other, Step::Signature].iter().chain(last) {
                let place = Place::new("fails");
                bundle(&place.source(), ID, "0.2.0");
                if let Some(version) = older {
                    bundle(&place.app(), ID, version);
                }
                let (source, there) = (contents(&place.source()).unwrap(), contents(&place.app()).ok());
                let hands = Trying::new(&place, &[*step]);
                assert!(hands.install().is_err(), "{step:?}");
                assert_eq!(contents(&place.source()).unwrap(), source, "{step:?}");
                assert_eq!(contents(&place.app()).ok(), there, "{step:?}");
                if let Some(version) = older {
                    assert_eq!(says(&place.app()), format!("test.companions {version}"), "{step:?}");
                }
                assert_eq!(place.applications().len(), usize::from(older.is_some()), "{step:?}: no half copy stays");
                assert_eq!(std::fs::read_dir(place.at("Bin")).unwrap().count(), 0, "{step:?}");
                // The next try works.
                assert!(Trying::new(&place, &[]).install().is_ok(), "{step:?}");
            }
        }
    }

    #[test]
    fn why_it_failed_is_told_by_the_systems_own_words() {
        // What `ditto` says, as seen on a full disk image.
        assert_eq!(Reason::of("ditto: /Volumes/x/Companions.app/Contents/MacOS/companions: No space left on device"), Reason::NoSpace);
        for (code, reason) in [
            (libc::ENOSPC, Reason::NoSpace),
            (libc::EACCES, Reason::NoRights),
            (libc::EDQUOT, Reason::Other),
            (libc::EPERM, Reason::Other),
            (libc::EROFS, Reason::Other),
            (libc::EIO, Reason::Other),
        ] {
            assert_eq!(Reason::of(&format!("/Applications: {}", io::Error::from_raw_os_error(code))), reason, "{code}");
        }
        assert_eq!(Reason::of(""), Reason::Other);
    }

    #[test]
    fn a_folder_nobody_may_write_to_and_a_source_that_is_gone_are_told_apart() {
        // SAFETY: it only returns a number.
        if unsafe { libc::geteuid() } == 0 {
            return; // (root can write everywhere)
        }
        let reason = |hands: Trying<'_>| hands.install().unwrap_err().reason;
        let place = Place::new("rights");
        bundle(&place.source(), ID, "0.2.0");
        std::fs::set_permissions(place.at("Applications"), std::fs::Permissions::from_mode(0o555)).unwrap();
        assert_eq!(reason(Trying::new(&place, &[])), Reason::NoRights);
        std::fs::set_permissions(place.at("Applications"), std::fs::Permissions::from_mode(0o755)).unwrap();
        // The disk image goes while the copy is made.
        let hands = Trying::new(&place, &[]);
        *hands.meanwhile.borrow_mut() = Some(Box::new(|| std::fs::remove_dir_all(place.source()).unwrap()));
        assert_eq!(reason(hands), Reason::Gone);
        assert_eq!(place.applications(), [""; 0]);
        // And before.
        assert_eq!(reason(Trying::new(&place, &[])), Reason::Gone);
        // Still there but not whole is something else, before and while the copy is made.
        let place = Place::new("not-whole");
        bundle(&place.source(), ID, "0.2.0");
        let break_it = || std::fs::remove_file(place.source().join("Contents/Info.plist")).unwrap();
        let hands = Trying::new(&place, &[]);
        *hands.meanwhile.borrow_mut() = Some(Box::new(break_it));
        assert_eq!(reason(hands), Reason::Other);
        assert_eq!(reason(Trying::new(&place, &[])), Reason::Other);
    }

    #[test]
    fn only_a_step_that_writes_into_the_folder_tells_of_rights() {
        // (Every step fails with the system's "Permission denied".)
        for (step, older, reason) in [
            (Step::Copy, false, Reason::NoRights),
            (Step::Put, false, Reason::NoRights),
            (Step::Swap, true, Reason::NoRights),
            (Step::Signature, false, Reason::Other),
            (Step::Bin, true, Reason::Other),
        ] {
            let place = Place::new("steps");
            bundle(&place.source(), ID, "0.2.0");
            if older {
                bundle(&place.app(), ID, "0.1.0");
            }
            let problem = Trying::new(&place, &[step]).install().unwrap_err();
            assert_eq!(problem.reason, reason, "{step:?}");
            assert!(problem.said.contains(&format!("{step:?} fails: Permission denied")), "the log hears all of it: {}", problem.said);
        }
    }

    #[test]
    fn an_older_one_that_can_go_neither_to_the_bin_nor_back_is_kept() {
        let place = Place::new("kept");
        bundle(&place.source(), ID, "0.2.0");
        bundle(&place.app(), ID, "0.1.0");
        let (app, outcome) = Trying::new(&place, &[Step::Bin, Step::Back]).install().unwrap();
        let Outcome::Replaced { kept: Some(kept) } = outcome else { panic!("{outcome:?}") };
        assert_eq!((says(&app), says(&kept)), ("test.companions 0.2.0".into(), "test.companions 0.1.0".into()));
    }

    #[test]
    fn what_an_earlier_try_left_is_removed() {
        let place = Place::new("leftover");
        bundle(&place.source(), ID, "0.2.0");
        let left = staging(&place.app());
        bundle(&left.join(NAME), ID, "0.1.5");
        assert_eq!(place.applications(), [left.file_name().unwrap().to_str().unwrap()]);
        assert!(Trying::new(&place, &[]).install().is_ok());
        assert_eq!(place.applications(), [NAME]);
        assert_eq!(says(&place.app()), "test.companions 0.2.0");

        // A link in its place: what it points to stays.
        let place = Place::new("leftlink");
        bundle(&place.source(), ID, "0.2.0");
        bundle(&place.at("Elsewhere/Companions.app"), "com.example.other", "1.0.0");
        std::os::unix::fs::symlink(place.at("Elsewhere"), staging(&place.app())).unwrap();
        let _ = Trying::new(&place, &[]).install();
        assert_eq!(says(&place.at("Elsewhere/Companions.app")), "com.example.other 1.0.0");
    }

    #[test]
    fn what_changes_while_the_copy_is_made_is_left_alone() {
        // Something appears where nothing was.
        let place = Place::new("appears");
        bundle(&place.source(), ID, "0.2.0");
        let hands = Trying::new(&place, &[]);
        *hands.meanwhile.borrow_mut() = Some(Box::new(|| bundle(&place.app(), "com.example.other", "1.0.0")));
        assert!(hands.install().is_err());
        assert_eq!(says(&place.app()), "com.example.other 1.0.0");
        assert_eq!(place.applications(), [NAME]);
        // The older one was updated.
        let place = Place::new("updated");
        bundle(&place.source(), ID, "0.2.0");
        bundle(&place.app(), ID, "0.1.0");
        let hands = Trying::new(&place, &[]);
        *hands.meanwhile.borrow_mut() = Some(Box::new(|| {
            std::fs::remove_dir_all(place.app()).unwrap();
            bundle(&place.app(), ID, "0.3.0");
        }));
        assert!(hands.install().is_err());
        assert_eq!(says(&place.app()), "test.companions 0.3.0");
        assert_eq!(place.applications(), [NAME]);
        // Somebody started it.
        let place = Place::new("started");
        bundle(&place.source(), ID, "0.2.0");
        bundle(&place.app(), ID, "0.1.0");
        assert!(Trying::new(&place, &[Step::Started]).install().is_err());
        assert_eq!(says(&place.app()), "test.companions 0.1.0");
        assert_eq!(place.applications(), [NAME]);
    }

    #[test]
    fn who_cant_write_to_applications_gets_it_into_a_folder_of_their_own() {
        // SAFETY: it only returns a number.
        if unsafe { libc::geteuid() } == 0 {
            return; // (root can write everywhere)
        }
        let cases: [(Option<(&str, &str)>, &str, Outcome); 5] = [
            (None, "own", Outcome::Put),
            (Some((ID, "0.1.0")), "own", Outcome::Put),
            (Some(("com.example.other", "0.1.0")), "own", Outcome::Put),
            (Some((ID, "0.2.0")), "Applications", Outcome::Same),
            (Some((ID, "0.3.0")), "Applications", Outcome::Newer("0.3.0".into())),
        ];
        for (there, folder, outcome) in cases {
            let place = Place::new("own");
            bundle(&place.source(), ID, "0.2.0");
            if let Some((identifier, version)) = there {
                bundle(&place.app(), identifier, version);
            }
            std::fs::set_permissions(place.at("Applications"), std::fs::Permissions::from_mode(0o555)).unwrap();
            let folders = [place.at("Applications"), place.at("own")];
            let done = install(&Trying::new(&place, &[]), &place.source(), NAME, &folders);
            assert_eq!(done, Ok((place.at(folder).join(NAME), outcome)), "{there:?}");
        }
    }

    #[test]
    fn a_source_that_cant_be_read_changes_nothing() {
        let place = Place::new("source");
        std::fs::create_dir_all(place.source()).unwrap();
        bundle(&place.app(), ID, "0.1.0");
        assert!(Trying::new(&place, &[]).install().is_err());
        assert_eq!(says(&place.app()), "test.companions 0.1.0");
    }

    #[test]
    fn the_system_puts_only_into_an_empty_place_and_swaps_only_two() {
        let place = Place::new("rename");
        let (one, other) = (place.at("one"), place.at("other"));
        bundle(&one, ID, "0.1.0");
        bundle(&other, ID, "0.2.0");
        assert!(Mac.put(&one, &other).is_err());
        Mac.swap(&one, &other).unwrap();
        assert_eq!((says(&one), says(&other)), ("test.companions 0.2.0".into(), "test.companions 0.1.0".into()));
        assert!(Mac.swap(&one, &place.at("nothing")).is_err());
        Mac.put(&one, &place.at("nothing")).unwrap();
        assert!(!one.exists());
    }

    #[test]
    fn the_signature_of_a_whole_app_is_valid_and_of_a_changed_one_isnt() {
        let place = Place::new("signature");
        bundle(&place.source(), ID, "0.2.0");
        assert!(Mac.check_signature(&place.source()).is_err(), "not signed at all");
        // Signed by nobody in particular, as a build without a certificate is.
        run(Command::new("/usr/bin/codesign").args(["--force", "--sign", "-"]).arg(place.source())).unwrap();
        assert_eq!(Mac.check_signature(&place.source()), Ok(()));
        assert_eq!(install(&Mac, &place.source(), NAME, &place.folders()), Ok((place.app(), Outcome::Put)), "all of it with the Mac's own tools");
        assert_eq!(Mac.check_signature(&place.app()), Ok(()));
        std::fs::write(place.app().join("Contents/Resources/says.txt"), "changed").unwrap();
        assert!(Mac.check_signature(&place.app()).is_err());
        std::fs::remove_file(place.app().join("Contents/Resources/says.txt")).unwrap();
        assert!(Mac.check_signature(&place.app()).is_err(), "something is missing");
    }

    #[test]
    fn a_running_program_is_seen_in_any_account() {
        assert_eq!(Mac.runs(&std::env::current_exe().unwrap()), Some(true), "this test");
        // Another account's: the system's first process runs as root.
        assert_eq!(Mac.runs(Path::new("/sbin/launchd")), Some(true));
        let place = Place::new("processes");
        bundle(&place.source(), ID, "0.2.0");
        assert_eq!(Mac.runs(&place.source().join("Contents/MacOS/companions")), Some(false));
        assert_eq!(Mac.runs(&place.at("nothing")), None);
    }
}
