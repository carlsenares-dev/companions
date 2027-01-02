//! Moving and updating, tested against small bundles in a real folder.

use super::installing::*;
use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;
use std::ffi::CString;
use std::fs;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::panic::{catch_unwind, panic_any, resume_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

const NAME: &str = "X.app";
const IDENTIFIER: &str = "test.companions.outside";
const PROGRAM: &str = "Contents/MacOS/X";
const PLIST: &str = "Contents/Info.plist";
const RESOURCE: &str = "Contents/Resources/subfolder/message";
const OLD: &str = "1.0.0";
const CURRENT: &str = "2.0.0";
const NEWER: &str = "3.0.0";
const FAILURE: &str = "this step failed";

struct Scratch(PathBuf);

impl Scratch {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        loop {
            let path = std::env::temp_dir().join(format!(
                "companions-moving-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path.canonicalize().unwrap()),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => panic!("creating {path:?}: {error}"),
            }
        }
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn plist(app: &Path, identifier: &str, version: &str) {
    fs::write(app.join(PLIST), format!(r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key><string>{identifier}</string>
    <key>CFBundleShortVersionString</key><string>{version}</string>
    <key>CFBundleVersion</key><string>{version}</string>
    <key>CFBundleExecutable</key><string>X</string>
</dict>
</plist>
"#)).unwrap();
}

fn bundle(app: &Path, identifier: &str, version: &str, marker: &str) {
    fs::create_dir_all(app.join(PROGRAM).parent().unwrap()).unwrap();
    fs::create_dir_all(app.join(RESOURCE).parent().unwrap()).unwrap();
    plist(app, identifier, version);
    fs::write(
        app.join(PROGRAM),
        format!("#!/bin/sh\n# {marker}\nexit 0\n"),
    )
    .unwrap();
    fs::set_permissions(app.join(PROGRAM), fs::Permissions::from_mode(0o755)).unwrap();
    fs::write(app.join(RESOURCE), marker).unwrap();
}

#[test]
fn an_update_checks_the_original_folder_and_version_after_unpacking() {
    for change in ["moved", "newer", "same version", "in place", "unchanged"] {
        let dir = Scratch::new();
        let target = dir.0.join(NAME);
        let aside = dir.0.join("aside");
        bundle(&target, IDENTIFIER, OLD, "running");
        let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
        assert!(running.in_place());
        let result = running.replace(CURRENT, false, |_| Ok(()), |one, other| Mac.swap(one, other), |stage| {
            bundle(&stage.join(NAME), IDENTIFIER, CURRENT, "update");
            match change {
                "in place" => plist(&target, IDENTIFIER, NEWER),
                "unchanged" => {}
                _ => {
                    fs::rename(&target, &aside)?;
                    if change != "moved" {
                        bundle(&target, IDENTIFIER, if change == "newer" { NEWER } else { OLD }, "replacement");
                    }
                }
            }
            Ok(())
        });
        assert_eq!(result.is_ok(), change == "unchanged", "{change}: {result:?}");
        let marker = |path: &Path| fs::read_to_string(path.join(RESOURCE)).unwrap();
        match change {
            "unchanged" => assert_eq!(marker(&target), "update"),
            "in place" => {
                assert_eq!(marker(&target), "running");
                assert!(matches!(look(&target), Found::App(b) if b.version == NEWER));
            }
            _ => {
                assert_eq!(marker(&aside), "running");
                if change == "moved" {
                    assert!(!target.exists());
                } else {
                    assert_eq!(marker(&target), "replacement");
                }
            }
        }
    }
}

#[test]
fn an_unavailable_swap_leaves_the_running_bundle_at_its_path() {
    let dir = Scratch::new();
    let target = dir.0.join(NAME);
    bundle(&target, IDENTIFIER, OLD, "running");
    let original = snapshot(&target);
    let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
    let attempts = Cell::new(0);
    let result = running.replace(CURRENT, false, |_| Ok(()), |_, to| {
        assert_eq!(to, target.as_path());
        attempts.set(attempts.get() + 1);
        Err(io::Error::from_raw_os_error(libc::ENOTSUP))
    }, |stage| {
        bundle(&stage.join(NAME), IDENTIFIER, CURRENT, "update");
        Ok(())
    });
    assert_eq!(attempts.get(), 1);
    assert_eq!(snapshot(&target), original);
    assert!(running.in_place());
    assert_eq!(result.unwrap_err().raw_os_error(), Some(libc::ENOTSUP));
}

#[test]
fn an_update_for_a_newer_macos_never_takes_the_place_of_an_app_that_works() {
    // What the update's Info.plist says, and whether this Mac takes it.
    for (minimum, taken) in [
        ("<string>99.0</string>", false),
        ("<string>the newest</string>", false),
        ("<real>13</real>", false),
        ("<string>11.0</string>", true),
        ("", true),
    ] {
        let dir = Scratch::new();
        let target = dir.0.join(NAME);
        bundle(&target, IDENTIFIER, OLD, "running");
        let original = snapshot(&target);
        let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
        let staging = RefCell::new(PathBuf::new());
        let swaps = Cell::new(0);
        let result = running.replace(CURRENT, true, |_| Ok(()), |one, other| {
            swaps.set(swaps.get() + 1);
            Mac.swap(one, other)
        }, |stage| {
            *staging.borrow_mut() = stage.to_owned();
            let app = stage.join(NAME);
            bundle(&app, IDENTIFIER, CURRENT, "update");
            if !minimum.is_empty() {
                let info = fs::read_to_string(app.join(PLIST))?;
                let more = format!("<key>LSMinimumSystemVersion</key>{minimum}\n</dict>");
                fs::write(app.join(PLIST), info.replace("</dict>", &more))?;
            }
            Ok(())
        });
        assert_eq!(result.is_ok(), taken, "{minimum}: {result:?}");
        assert_eq!(swaps.get(), i32::from(taken), "{minimum}: refused before anything is moved");
        assert!(!staging.borrow().exists(), "{minimum}");
        match result {
            Ok(()) => assert_eq!(fs::read_to_string(target.join(RESOURCE)).unwrap(), "update", "{minimum}"),
            Err(e) => {
                assert!(super::updating::needs_another_system(&e), "{minimum}: {e:?}, which another try can't change");
                assert!(running.in_place(), "{minimum}");
                assert_eq!(snapshot(&target), original, "{minimum}");
            }
        }
    }
    assert!(!super::updating::needs_another_system(&io::Error::other(FAILURE)));
    assert!(!super::updating::needs_another_system(&io::Error::from_raw_os_error(libc::ENOTSUP)));
}

/// Unpacks an update and says what was flushed until the exchange, or until `fails` couldn't be.
fn flushed_before_the_exchange(fails: Option<&str>) -> (Vec<String>, bool) {
    let dir = Scratch::new();
    let target = dir.0.join(NAME);
    bundle(&target, IDENTIFIER, OLD, "running");
    let original = snapshot(&target);
    let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
    let staging = RefCell::new(PathBuf::new());
    let flushed = RefCell::new(Vec::new());
    let before = RefCell::new(None);
    let result = running.replace(CURRENT, false, |path| {
        let name = path.strip_prefix(&*staging.borrow()).unwrap().to_str().unwrap().to_owned();
        if fails == Some(&*name) {
            return Err(io::Error::from_raw_os_error(libc::EIO));
        }
        flushed.borrow_mut().push(name);
        Ok(())
    }, |one, other| {
        *before.borrow_mut() = Some(flushed.borrow().clone());
        Mac.swap(one, other)
    }, |stage| {
        *staging.borrow_mut() = stage.to_owned();
        bundle(&stage.join(NAME), IDENTIFIER, CURRENT, "update");
        symlink("message", stage.join(NAME).join("Contents/Resources/subfolder/link"))
    });
    assert_eq!(result.is_ok(), fails.is_none(), "{result:?}");
    assert_eq!(running.in_place() && snapshot(&target) == original, fails.is_some());
    assert!(!staging.borrow().exists(), "nothing is left where it was unpacked");
    let exchanged = before.borrow().is_some();
    (before.into_inner().unwrap_or(flushed.into_inner()), exchanged)
}

#[test]
fn everything_in_an_update_is_on_the_disk_before_the_exchange() {
    let (flushed, exchanged) = flushed_before_the_exchange(None);
    assert!(exchanged);
    let at = |name: &str| flushed.iter().position(|flushed| flushed == name).unwrap_or_else(|| panic!("{name}: {flushed:?}"));
    for (file, folders) in [
        (PLIST, ["Contents", NAME, ""].as_slice()),
        (PROGRAM, ["Contents/MacOS", "Contents", NAME, ""].as_slice()),
        (RESOURCE, ["Contents/Resources/subfolder", "Contents/Resources", "Contents", NAME, ""].as_slice()),
    ] {
        let mut last = at(&format!("{NAME}/{file}"));
        for folder in folders {
            let name = if ["", NAME].contains(folder) { folder.to_string() } else { format!("{NAME}/{folder}") };
            assert!(at(&name) > last, "{name} after what is in it: {flushed:?}");
            last = at(&name);
        }
    }
    assert_eq!(flushed.len(), 9, "three files, six folders, each once, and not the link: {flushed:?}");
}

#[test]
fn an_update_that_does_not_reach_the_disk_leaves_the_running_bundle_alone() {
    let (_, exchanged) = flushed_before_the_exchange(Some("X.app/Contents/MacOS/X"));
    assert!(!exchanged);
}

#[test]
fn a_mac_update_unpacks_the_release_archive_before_exchanging_the_apps() {
    let dir = Scratch::new();
    let target = dir.0.join("Renamed.app");
    bundle(&target, IDENTIFIER, OLD, "running");
    let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
    bundle(&dir.0.join(NAME), IDENTIFIER, CURRENT, "update");
    let tar = std::process::Command::new("/usr/bin/tar")
        .args(["--no-mac-metadata", "--no-xattrs", "-czf", "-", "-C"]).arg(&dir.0).arg(NAME).output().unwrap();
    assert!(tar.status.success());
    running.install(&tar.stdout, CURRENT, false).unwrap();
    assert_eq!(fs::read_to_string(target.join(RESOURCE)).unwrap(), "update");
    assert!(!running.in_place());
}

#[test]
fn only_this_persons_old_folders_of_updates_are_swept() {
    let dir = Scratch::new();
    let left = ".companions-update-a1B2c3";
    bundle(&dir.0.join(left).join(NAME), IDENTIFIER, CURRENT, "cut off");
    for other in [".companions-update-", ".companions-update-a1B2c", ".companions-update-a1B2c34", ".companions-update-a1B2_3",
        "companions-update-a1B2c3", ".companions-moving-a1B2c3"] {
        fs::create_dir(dir.0.join(other)).unwrap();
    }
    fs::write(dir.0.join(".companions-update-afile1"), "").unwrap();
    symlink(dir.0.join(left), dir.0.join(".companions-update-alink1")).unwrap();
    let before = children(&dir.0).len();
    let hours = |hours: u64| std::time::SystemTime::now() + std::time::Duration::from_secs(hours * 3600);

    assert!(super::updating::sweep(&dir.0, hours(23)).is_empty(), "somebody may still be at it");
    assert_eq!(children(&dir.0).len(), before);
    assert_eq!(super::updating::sweep(&dir.0, hours(25)), [left]);
    assert!(!dir.0.join(left).exists());
    assert_eq!(children(&dir.0).len(), before - 1);
    assert!(super::updating::sweep(&dir.0.join("gone"), hours(25)).is_empty());
}

#[test]
fn an_update_removes_what_one_that_was_cut_off_left_where_it_unpacks() {
    let dir = Scratch::new();
    let target = dir.0.join(NAME);
    bundle(&target, IDENTIFIER, OLD, "running");
    let running = super::updating::Running::capture(target, IDENTIFIER, OLD).unwrap();
    // Six characters of this test's own: every update here unpacks in the same temporary folder.
    let left = std::env::temp_dir().join(format!(".companions-update-{:06}", std::process::id() % 1_000_000));
    bundle(&left.join(NAME), IDENTIFIER, CURRENT, "cut off");
    let old = std::process::Command::new("/usr/bin/touch").args(["-t", "202001010000"]).arg(&left).status().unwrap();
    assert!(old.success());
    running.replace(CURRENT, false, |_| Ok(()), |one, other| Mac.swap(one, other), |stage| {
        bundle(&stage.join(NAME), IDENTIFIER, CURRENT, "update");
        Ok(())
    }).unwrap();
    // (Another test's update can be removing it at the same time.)
    let end = std::time::Instant::now() + std::time::Duration::from_secs(5);
    while left.exists() && std::time::Instant::now() < end {
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    assert!(!left.exists());
}

#[test]
fn the_exchange_after_the_password_works_with_macos_own_tools() {
    use super::updating::AUTHORIZE;
    // As the app runs it, without the password, which nobody could give here.
    let authorize = AUTHORIZE.replace(" with administrator privileges", "");
    assert_ne!(authorize, AUTHORIZE);
    for change in ["none", "another folder", "another version", "another update"] {
        let dir = Scratch::new();
        let folder = dir.0.join("Für \"alle\" und 'einen' $HOME");
        let target = folder.join("Bit's \"Größe\" ü.app");
        let next = folder.join("neu ß").join(NAME);
        bundle(&target, IDENTIFIER, OLD, "running");
        bundle(&next, IDENTIFIER, CURRENT, "update");
        let id = super::handover::folder_id(&next).unwrap();
        let running = super::updating::Running::capture(target.clone(), IDENTIFIER, OLD).unwrap();
        match change {
            "none" => {}
            // The same app in the same version, but not the one that runs.
            "another folder" => {
                fs::rename(&target, folder.join("aside")).unwrap();
                bundle(&target, IDENTIFIER, OLD, "somebody else's");
            }
            "another version" => plist(&target, IDENTIFIER, NEWER),
            _ => plist(&next, IDENTIFIER, NEWER),
        }
        let (there, came) = (snapshot(&target), snapshot(&next));
        let result = running.authorized(&authorize, &next, id, CURRENT);
        assert_eq!(result.is_ok(), change == "none", "{change}: {result:?}");
        if change == "none" {
            assert_eq!(snapshot(&target), came);
            assert!(!next.exists(), "the old one is removed");
        } else {
            assert_eq!(snapshot(&target), there, "{change}");
            assert_eq!(snapshot(&next), came, "{change}");
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Entry {
    Directory(BTreeMap<PathBuf, Entry>),
    File(Vec<u8>, u32),
    Link(PathBuf),
}

fn snapshot(path: &Path) -> Option<Entry> {
    let meta = match fs::symlink_metadata(path) {
        Ok(meta) => meta,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return None,
        Err(error) => panic!("reading {path:?}: {error}"),
    };
    Some(if meta.is_symlink() {
        Entry::Link(fs::read_link(path).unwrap())
    } else if meta.is_dir() {
        Entry::Directory(
            fs::read_dir(path)
                .unwrap()
                .map(|entry| {
                    let entry = entry.unwrap();
                    (
                        PathBuf::from(entry.file_name()),
                        snapshot(&entry.path()).unwrap(),
                    )
                })
                .collect(),
        )
    } else {
        Entry::File(fs::read(path).unwrap(), meta.permissions().mode() & 0o777)
    })
}

fn children(path: &Path) -> Vec<PathBuf> {
    fs::read_dir(path)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect()
}

fn contains_tree(path: &Path, expected: &Entry) -> bool {
    snapshot(path).as_ref() == Some(expected)
        || (fs::symlink_metadata(path).is_ok_and(|meta| meta.is_dir())
            && children(path)
                .iter()
                .any(|child| contains_tree(child, expected)))
}

fn copy_tree(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_tree(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

fn rename_once(from: &Path, to: &Path, flags: std::ffi::c_uint) -> io::Result<()> {
    extern "C" {
        fn renamex_np(
            from: *const std::ffi::c_char,
            to: *const std::ffi::c_char,
            flags: std::ffi::c_uint,
        ) -> std::ffi::c_int;
    }
    let from = CString::new(from.as_os_str().as_bytes()).unwrap();
    let to = CString::new(to.as_os_str().as_bytes()).unwrap();
    // Both strings live through the call and both paths are inside the test folder.
    if unsafe { renamex_np(from.as_ptr(), to.as_ptr(), flags) } == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

const RENAME_SWAP: std::ffi::c_uint = 2;
const RENAME_EXCL: std::ffi::c_uint = 4;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    Runs,
    Copy,
    Signature,
    Put,
    Swap,
    Bin,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Fault {
    Error,
    PartialCopy,
    CutBefore,
    CutAfter,
    CutDuringCopy,
}

#[derive(Clone, Copy, Debug)]
struct PowerCut;

#[derive(Clone, Copy, Debug)]
enum Damage {
    ProgramMissing,
    ResourceMissing,
    OtherIdentifier,
    WrongVersion,
}

struct Tools<'a> {
    root: &'a Path,
    source: &'a Path,
    running: Option<bool>,
    calls: RefCell<Vec<Step>>,
    copies: RefCell<Vec<PathBuf>>,
    fault: Option<(usize, Fault)>,
    reached_fault: Cell<bool>,
    fail_bin: bool,
    damage: Option<Damage>,
}

impl<'a> Tools<'a> {
    fn new(fixture: &'a Fixture) -> Self {
        Self {
            root: &fixture.dir.0,
            source: &fixture.source,
            running: fixture.kind.running(),
            calls: RefCell::new(Vec::new()),
            copies: RefCell::new(Vec::new()),
            fault: None,
            reached_fault: Cell::new(false),
            fail_bin: false,
            damage: None,
        }
    }

    fn begin(&self, step: Step, paths: &[&Path]) -> Option<Fault> {
        for path in paths {
            assert!(
                path.starts_with(self.root),
                "outside the test folder: {path:?}"
            );
            assert!(!path
                .components()
                .any(|part| matches!(part, std::path::Component::ParentDir)));
        }
        let index = {
            let mut calls = self.calls.borrow_mut();
            calls.push(step);
            calls.len() - 1
        };
        let fault = self
            .fault
            .filter(|(at, _)| *at == index)
            .map(|(_, fault)| fault);
        if fault.is_some() {
            self.reached_fault.set(true);
        }
        if fault == Some(Fault::CutBefore) {
            panic_any(PowerCut);
        }
        fault
    }

    fn finish(fault: Option<Fault>) {
        if fault == Some(Fault::CutAfter) {
            panic_any(PowerCut);
        }
    }
}

impl Hands for Tools<'_> {
    fn copy(&self, from: &Path, to: &Path) -> Result<(), String> {
        let fault = self.begin(Step::Copy, &[from, to]);
        assert_eq!(from, self.source);
        assert!(!to.starts_with(self.source));
        self.copies.borrow_mut().push(to.to_owned());
        if fault == Some(Fault::Error) {
            return Err(FAILURE.into());
        }
        if matches!(fault, Some(Fault::PartialCopy | Fault::CutDuringCopy)) {
            fs::create_dir(to).unwrap();
            fs::create_dir(to.join("Contents")).unwrap();
            fs::copy(from.join(PLIST), to.join(PLIST)).unwrap();
            if fault == Some(Fault::CutDuringCopy) {
                panic_any(PowerCut);
            }
            return Err(FAILURE.into());
        }
        copy_tree(from, to).map_err(|error| error.to_string())?;
        match self.damage {
            Some(Damage::ProgramMissing) => fs::remove_file(to.join(PROGRAM)).unwrap(),
            Some(Damage::ResourceMissing) => fs::remove_file(to.join(RESOURCE)).unwrap(),
            Some(Damage::OtherIdentifier) => plist(to, "test.other.app", CURRENT),
            Some(Damage::WrongVersion) => plist(to, IDENTIFIER, OLD),
            None => {}
        }
        Self::finish(fault);
        Ok(())
    }

    fn check_signature(&self, app: &Path) -> Result<(), String> {
        let fault = self.begin(Step::Signature, &[app]);
        // A valid signature need not belong to this version or even to this app.
        let changed_identity = matches!(
            self.damage,
            Some(Damage::OtherIdentifier | Damage::WrongVersion)
        );
        if fault == Some(Fault::Error)
            || (!changed_identity && snapshot(app) != snapshot(self.source))
        {
            return Err(FAILURE.into());
        }
        Self::finish(fault);
        Ok(())
    }

    fn put(&self, from: &Path, to: &Path) -> io::Result<()> {
        let fault = self.begin(Step::Put, &[from, to]);
        if fault == Some(Fault::Error) {
            return Err(io::Error::other(FAILURE));
        }
        rename_once(from, to, RENAME_EXCL)?;
        Self::finish(fault);
        Ok(())
    }

    fn swap(&self, one: &Path, other: &Path) -> io::Result<()> {
        let fault = self.begin(Step::Swap, &[one, other]);
        if fault == Some(Fault::Error) {
            return Err(io::Error::other(FAILURE));
        }
        rename_once(one, other, RENAME_SWAP)?;
        Self::finish(fault);
        Ok(())
    }

    fn bin(&self, path: &Path) -> Result<(), String> {
        let fault = self.begin(Step::Bin, &[path]);
        if fault == Some(Fault::Error) || self.fail_bin {
            Self::finish(fault);
            return Err(FAILURE.into());
        }
        let bin = self.root.join("Bin");
        let name = format!("discarded-{}", children(&bin).len());
        rename_once(path, &bin.join(name), RENAME_EXCL).map_err(|error| error.to_string())?;
        Self::finish(fault);
        Ok(())
    }

    fn runs(&self, program: &Path) -> Option<bool> {
        let fault = self.begin(Step::Runs, &[program]);
        assert!(program.ends_with(Path::new(NAME).join(PROGRAM)));
        assert!(!program.starts_with(self.source));
        Self::finish(fault);
        if fault == Some(Fault::Error) {
            None
        } else {
            self.running
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum There {
    Nothing,
    Older,
    Same,
    Newer,
    AnotherApp,
    File,
    Link,
    BadPlist,
    NoProgram,
    Running,
    UnknownRunning,
}

impl There {
    fn running(self) -> Option<bool> {
        match self {
            Self::Running => Some(true),
            Self::UnknownRunning => None,
            _ => Some(false),
        }
    }

    fn outcome(self) -> Outcome {
        match self {
            Self::Nothing => Outcome::Put,
            Self::Older => Outcome::Replaced { kept: None },
            Self::Same => Outcome::Same,
            Self::Newer => Outcome::Newer(NEWER.into()),
            Self::AnotherApp => Outcome::Left(Why::AnotherApp),
            Self::File | Self::Link | Self::BadPlist | Self::NoProgram => {
                Outcome::Left(Why::Unreadable)
            }
            Self::Running | Self::UnknownRunning => Outcome::Left(Why::Running),
        }
    }
}

struct Fixture {
    dir: Scratch,
    source: PathBuf,
    folders: [PathBuf; 1],
    target: PathBuf,
    kind: There,
    original: Option<Entry>,
    new: Entry,
}

impl Fixture {
    fn new(kind: There) -> Self {
        let dir = Scratch::new();
        let folders = [dir.0.join("Applications")];
        fs::create_dir(&folders[0]).unwrap();
        fs::create_dir(dir.0.join("Bin")).unwrap();
        let target = folders[0].join(NAME);
        let source = dir.0.join("Opened").join(NAME);
        bundle(&source, IDENTIFIER, CURRENT, "from the download");
        match kind {
            There::Nothing => {}
            There::Older | There::Running | There::UnknownRunning => {
                bundle(&target, IDENTIFIER, OLD, "already installed");
            }
            There::Same => bundle(&target, IDENTIFIER, CURRENT, "already installed"),
            There::Newer => bundle(&target, IDENTIFIER, NEWER, "already installed"),
            There::AnotherApp => bundle(&target, "test.other.app", OLD, "another app"),
            There::File => fs::write(&target, b"a file with the same name").unwrap(),
            There::Link => symlink(&source, &target).unwrap(),
            There::BadPlist => {
                bundle(&target, IDENTIFIER, OLD, "bad plist");
                fs::write(target.join(PLIST), b"this is not a plist").unwrap();
            }
            There::NoProgram => {
                bundle(&target, IDENTIFIER, OLD, "no program");
                fs::remove_file(target.join(PROGRAM)).unwrap();
            }
        }
        let original = snapshot(&target);
        let new = snapshot(&source).unwrap();
        Self {
            dir,
            source,
            folders,
            target,
            kind,
            original,
            new,
        }
    }

    fn run(&self, tools: &Tools<'_>) -> Result<(PathBuf, Outcome), Problem> {
        install(tools, &self.source, NAME, &self.folders)
    }

    fn check_whole(&self, context: &str) {
        let target = snapshot(&self.target);
        assert_eq!(
            snapshot(&self.source).as_ref(),
            Some(&self.new),
            "{context}: source"
        );
        match self.kind {
            There::Nothing | There::Older => assert!(
                target == self.original || target.as_ref() == Some(&self.new),
                "{context}: destination is missing or incomplete: {target:?}"
            ),
            _ => assert_eq!(target, self.original, "{context}: protected destination"),
        }
    }

    fn check_hidden(&self, kept: Option<&Path>, context: &str) {
        let extras: Vec<_> = children(&self.folders[0])
            .into_iter()
            .filter(|path| path != &self.target)
            .collect();
        if let Some(kept) = kept {
            assert_eq!(extras.len(), 1, "{context}: {extras:?}");
            assert!(extras[0].starts_with(&self.folders[0]));
            assert!(extras[0]
                .file_name()
                .unwrap()
                .as_bytes()
                .starts_with(b".X-moving-"));
            assert!(kept.starts_with(&extras[0]), "{context}: {kept:?}");
            assert!(
                contains_tree(kept, self.original.as_ref().unwrap()),
                "{context}: {kept:?}"
            );
        } else {
            assert!(extras.is_empty(), "{context}: {extras:?}");
        }
    }

    fn check_result(&self, result: &Result<(PathBuf, Outcome), Problem>, context: &str) {
        self.check_result_from(result, &self.original, context);
    }

    fn check_retry(&self, context: &str) -> Outcome {
        let before = snapshot(&self.target);
        let result = self.run(&Tools::new(self));
        self.check_result_from(&result, &before, context);
        result.unwrap().1
    }

    fn check_result_from(
        &self,
        result: &Result<(PathBuf, Outcome), Problem>,
        before: &Option<Entry>,
        context: &str,
    ) {
        self.check_whole(context);
        match result {
            Ok((path, outcome)) => {
                assert_eq!(path, &self.target, "{context}");
                match outcome {
                    Outcome::Put | Outcome::Replaced { .. } => {
                        assert_eq!(snapshot(path).as_ref(), Some(&self.new), "{context}");
                    }
                    _ => assert_eq!(&snapshot(path), before, "{context}"),
                }
                let kept = match outcome {
                    Outcome::Replaced { kept } => kept.as_deref(),
                    _ => None,
                };
                self.check_hidden(kept, context);
            }
            Err(_) => {
                assert_eq!(&snapshot(&self.target), before, "{context}");
                self.check_hidden(None, context);
            }
        }
        let bin = children(&self.dir.0.join("Bin"));
        assert!(bin.len() <= 1, "{context}: {bin:?}");
        if let Some(discarded) = bin.first() {
            assert_eq!(
                self.kind,
                There::Older,
                "{context}: unexpected app in the Bin"
            );
            assert_eq!(
                snapshot(discarded),
                self.original,
                "{context}: wrong app in the Bin"
            );
        }
    }
}

fn run_with_cut(
    fixture: &Fixture,
    tools: &Tools<'_>,
) -> Option<Result<(PathBuf, Outcome), Problem>> {
    match catch_unwind(AssertUnwindSafe(|| fixture.run(tools))) {
        Ok(result) => Some(result),
        Err(payload) if payload.is::<PowerCut>() => None,
        Err(payload) => resume_unwind(payload),
    }
}

#[test]
fn each_destination_with_each_step_failing_or_cut_short() {
    for kind in [
        There::Nothing,
        There::Older,
        There::Same,
        There::Newer,
        There::AnotherApp,
        There::File,
        There::Link,
        There::BadPlist,
        There::NoProgram,
        There::Running,
        There::UnknownRunning,
    ] {
        let fixture = Fixture::new(kind);
        let tools = Tools::new(&fixture);
        let result = fixture.run(&tools);
        let context = format!("{kind:?}, no fault");
        fixture.check_result(&result, &context);
        assert_eq!(result.unwrap().1, kind.outcome(), "{context}");
        let steps = tools.calls.into_inner();
        let writes: Vec<_> = steps
            .iter()
            .copied()
            .filter(|step| *step != Step::Runs)
            .collect();
        match kind {
            There::Nothing => assert_eq!(writes, [Step::Copy, Step::Signature, Step::Put]),
            There::Older => {
                assert!(steps.contains(&Step::Runs), "{context}");
                assert_eq!(writes, [Step::Copy, Step::Signature, Step::Swap, Step::Bin]);
            }
            _ => assert!(writes.is_empty(), "{context}: {steps:?}"),
        }
        if kind == There::Older {
            let bin = children(&fixture.dir.0.join("Bin"));
            assert_eq!(bin.len(), 1, "{context}");
            assert_eq!(snapshot(&bin[0]), fixture.original, "{context}");
        }
        for (index, step) in steps.into_iter().enumerate() {
            let mut faults = vec![Fault::Error, Fault::CutBefore, Fault::CutAfter];
            if step == Step::Copy {
                faults.extend([Fault::PartialCopy, Fault::CutDuringCopy]);
            }
            for fault in faults {
                let fixture = Fixture::new(kind);
                let mut tools = Tools::new(&fixture);
                tools.fault = Some((index, fault));
                let context = format!("{kind:?}, step {index} ({step:?}), {fault:?}");
                let result = run_with_cut(&fixture, &tools);
                assert!(tools.reached_fault.get(), "{context}");
                if matches!(fault, Fault::Error | Fault::PartialCopy) {
                    let result = result.as_ref().expect("an ordinary error should return");
                    fixture.check_result(result, &context);
                    if step != Step::Runs {
                        assert!(result.is_err(), "{context}: {result:?}");
                    } else if kind == There::Older {
                        // It is asked twice, before the copy and just before the swap, when it is an error.
                        match result {
                            Ok((_, outcome)) => assert_eq!(*outcome, Outcome::Left(Why::Running), "{context}"),
                            Err(_) => assert!(index > 0, "{context}: {result:?}"),
                        }
                    }
                } else {
                    assert!(result.is_none(), "{context}: {result:?}");
                    fixture.check_whole(&context);
                }

                let context = format!("{context}, retry");
                let outcome = fixture.check_retry(&context);
                let after_cut = matches!(kind, There::Nothing | There::Older)
                    && matches!(fault, Fault::CutAfter | Fault::CutBefore);
                assert!(
                    outcome == kind.outcome() || (after_cut && outcome == Outcome::Same),
                    "{context}: {outcome:?}"
                );
            }
        }
    }
}

#[test]
fn retry_cleans_a_hidden_folder_left_by_an_interrupted_copy() {
    let fixture = Fixture::new(There::Older);
    let mut tools = Tools::new(&fixture);
    tools.damage = Some(Damage::ProgramMissing);
    let failed = fixture.run(&tools);
    assert!(failed.is_err(), "{failed:?}");
    fixture.check_result(&failed, "find the staging path");

    // Unwinding can run cleanup code. Leave a partial copy on disk to exercise the next run too.
    let copies = tools.copies.borrow();
    let staged = copies.first().expect("the bundle was staged");
    let relative = staged.strip_prefix(&fixture.folders[0]).unwrap();
    let first = relative.components().next().unwrap();
    assert!(first
        .as_os_str()
        .as_bytes()
        .starts_with(b".X-moving-"));
    fs::create_dir_all(staged.join("Contents")).unwrap();
    fs::copy(fixture.source.join(PLIST), staged.join(PLIST)).unwrap();
    assert_eq!(
        fixture.check_retry("interrupted copy on disk"),
        Outcome::Replaced { kept: None }
    );
}

struct ReadOnly<'a>(&'a Path, fs::Permissions);

impl<'a> ReadOnly<'a> {
    fn new(path: &'a Path) -> Self {
        let old = fs::metadata(path).unwrap().permissions();
        fs::set_permissions(path, fs::Permissions::from_mode(0o500)).unwrap();
        Self(path, old)
    }
}

impl Drop for ReadOnly<'_> {
    fn drop(&mut self) {
        fs::set_permissions(self.0, self.1.clone()).unwrap();
    }
}

#[test]
fn unwritable_applications_falls_back_unless_it_already_has_this_version_or_newer() {
    for kind in [There::Nothing, There::Older, There::Same, There::Newer] {
        let fixture = Fixture::new(kind);
        let system = &fixture.folders[0];
        let home = fixture.dir.0.join("Home");
        fs::create_dir(&home).unwrap();
        let personal = home.join("Applications");
        let folders = [system.clone(), personal.clone()];
        let _read_only = ReadOnly::new(system);
        let probe = system.join("probe");
        if fs::create_dir(&probe).is_ok() {
            fs::remove_dir(&probe).unwrap();
            return;
        }

        let tools = Tools::new(&fixture);
        let result = install(&tools, &fixture.source, NAME, &folders).unwrap();
        fixture.check_whole("fallback");
        assert_eq!(snapshot(&fixture.target), fixture.original, "{kind:?}");
        fixture.check_hidden(None, "fallback");
        assert!(children(&fixture.dir.0.join("Bin")).is_empty(), "{kind:?}");
        match kind {
            There::Same | There::Newer => {
                assert_eq!(result, (fixture.target.clone(), kind.outcome()));
                assert!(!personal.join(NAME).exists(), "{kind:?}");
            }
            _ => {
                let target = personal.join(NAME);
                assert_eq!(result, (target.clone(), Outcome::Put), "{kind:?}");
                assert_eq!(snapshot(&target).as_ref(), Some(&fixture.new), "{kind:?}");
                assert_eq!(children(&personal), [target], "{kind:?}");
            }
        }
    }
}

#[test]
fn bad_staged_copies_are_refused_even_when_copy_claims_success() {
    for kind in [There::Nothing, There::Older] {
        for damage in [
            Damage::ProgramMissing,
            Damage::ResourceMissing,
            Damage::OtherIdentifier,
            Damage::WrongVersion,
        ] {
            let fixture = Fixture::new(kind);
            let mut tools = Tools::new(&fixture);
            tools.damage = Some(damage);
            let context = format!("{kind:?}, {damage:?}");
            let result = fixture.run(&tools);
            assert!(result.is_err(), "{context}: {result:?}");
            assert!(
                tools
                    .calls
                    .borrow()
                    .iter()
                    .all(|step| { !matches!(step, Step::Put | Step::Swap | Step::Bin) }),
                "{context}"
            );
            fixture.check_result(&result, &context);
            assert_eq!(fixture.check_retry(&context), kind.outcome(), "{context}");
        }
    }
}

#[test]
fn a_failed_bin_swaps_back_or_keeps_the_old_app_if_it_cannot() {
    let fixture = Fixture::new(There::Older);
    let mut tools = Tools::new(&fixture);
    tools.fail_bin = true;
    let result = fixture.run(&tools);
    assert!(result.is_err(), "{result:?}");
    fixture.check_result(&result, "bin refused, swap back worked");
    let steps = tools.calls.into_inner();
    let bin = steps.iter().position(|step| *step == Step::Bin).unwrap();
    let rollback = steps
        .iter()
        .enumerate()
        .skip(bin + 1)
        .find(|(_, step)| **step == Step::Swap)
        .unwrap()
        .0;

    for fault in [Fault::Error, Fault::CutBefore, Fault::CutAfter] {
        let fixture = Fixture::new(There::Older);
        let mut tools = Tools::new(&fixture);
        tools.fail_bin = true;
        tools.fault = Some((rollback, fault));
        let context = format!("bin refused, swap back: {fault:?}");
        let result = run_with_cut(&fixture, &tools);
        assert!(tools.reached_fault.get(), "{context}");
        let kept = if fault == Fault::Error {
            let result = result.expect("failed swap back should return");
            fixture.check_result(&result, &context);
            match result.unwrap().1 {
                Outcome::Replaced { kept: Some(kept) } => Some(kept),
                outcome => panic!("{context}: {outcome:?}"),
            }
        } else {
            assert!(result.is_none(), "{context}");
            fixture.check_whole(&context);
            None
        };
        assert!(children(&fixture.dir.0.join("Bin")).is_empty(), "{context}");
        let before_retry = snapshot(&fixture.target);
        let retry = fixture.run(&Tools::new(&fixture));
        if let Some(kept) = kept.filter(|path| path.exists()) {
            fixture.check_whole(&context);
            fixture.check_hidden(Some(&kept), &context);
            assert_eq!(
                retry.unwrap(),
                (fixture.target.clone(), Outcome::Same),
                "{context}"
            );
        } else {
            fixture.check_result_from(&retry, &before_retry, &context);
            assert!(
                matches!(
                    retry.unwrap().1,
                    Outcome::Same | Outcome::Replaced { kept: None }
                ),
                "{context}"
            );
        }
    }
}
