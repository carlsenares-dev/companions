//! From the copy the person opened to the one in Applications (`moving.rs`). Only one of them can run
//! at a time (the single-instance lock), so neither sees the other: a small file beside the settings,
//! `moving.json`, says that a move is under way, and a small helper watches over it.
//!
//! 1. The old copy writes the note, starts the helper and quits.
//! 2. The helper waits until it is gone and opens the copy in Applications.
//! 3. That copy takes the note away once each page with companions has drawn and the app has gone on
//!    running for a moment. Then it puts the old copy into the Bin, and the helper ejects the disk
//!    image, if it came from one.
//! 4. When the note is still there after a minute, the new copy didn't start: the helper opens the old
//!    one again, which finds the note, takes it away and tells the person. Nothing of it was removed.

use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};

use crate::settings::{read_bounded, write_atomic};

pub const FILE: &str = "moving.json";
const TEMPORARY: &str = "moving.json.tmp";
const MAX_FILE: u64 = 64 * 1024;

/// A move that is under way.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Handover {
    /// The copy the person opened.
    pub from: PathBuf,
    /// The copy in Applications that takes over.
    pub to: PathBuf,
    /// `from` goes to the Bin afterwards, if it is still this very folder (`folder_id`). None on a disk
    /// image, where it stays.
    pub bin: Option<(u64, u64)>,
}

/// Which folder this is, whatever its name. (Only a look from outside: macOS asks the person before an
/// app may read what is in Downloads.)
pub fn folder_id(path: &Path) -> Option<(u64, u64)> {
    std::fs::symlink_metadata(path).ok().filter(|there| there.is_dir()).map(|there| (there.dev(), there.ino()))
}

/// What a copy that starts is in it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Part {
    /// The copy in Applications.
    New,
    /// The copy the person opened, started again: the new one didn't start.
    Old,
    /// Neither: the note is left from something else.
    None,
}

impl Handover {
    pub fn read(dir: &Path) -> Option<Handover> {
        serde_json::from_str(&read_bounded(&dir.join(FILE), MAX_FILE).ok()?).ok()
    }

    pub fn write(&self, dir: &Path) -> Result<(), String> {
        let text = serde_json::to_string(self).map_err(|e| e.to_string())?;
        write_atomic(dir, TEMPORARY, FILE, &text).map_err(|e| e.to_string())
    }

    /// Takes the note away; whether it is gone.
    pub fn end(dir: &Path) -> bool {
        match std::fs::remove_file(dir.join(FILE)) {
            Err(e) => e.kind() == std::io::ErrorKind::NotFound,
            Ok(()) => true,
        }
    }

    /// Only the copy that confirms this very note may dispose of the original.
    pub fn confirm(&self, dir: &Path, ready: bool) -> std::io::Result<bool> {
        if !ready || Self::read(dir).as_ref() != Some(self) {
            return Ok(false);
        }
        std::fs::remove_file(dir.join(FILE))?;
        Ok(true)
    }

    /// `me`: where the copy that asks is.
    pub fn part(&self, me: &Path) -> Part {
        if is_same(me, &self.to) {
            Part::New
        } else if is_same(me, &self.from) {
            Part::Old
        } else {
            Part::None
        }
    }

    /// Whether `from` goes to the Bin now that the new copy runs. Only the very copy the note was written
    /// about: another one may have been downloaded to its place since.
    pub fn bins(&self) -> bool {
        self.bin.is_some() && folder_id(&self.from) == self.bin && folder_id(&self.to) != self.bin
    }
}

fn is_same(one: &Path, other: &Path) -> bool {
    let real = |path: &Path| std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    real(one) == real(other)
}

/// How often the helper looks (every 0.2 s) before it gives up: for this process to end (30 s), and for
/// the new copy to start (a minute).
const TO_END: u32 = 150;
const TO_START: u32 = 300;

/// The helper: `sh -c <this> <name> <pid> <new copy> <disk image or nothing> <old copy> <note> [--env …]`.
/// Opens through Launch Services (`open`), as a double-click would. Ejects without force: if something
/// else of the image is still open, it stays.
fn helper(open: &str, detach: &str, to_end: u32, to_start: u32) -> String {
    format!(
        r#"pid=$1 new=$2 image=$3 old=$4 note=$5
shift 5
n=0
while /bin/kill -0 "$pid" 2>/dev/null && [ "$n" -lt {to_end} ]; do /bin/sleep 0.2; n=$((n + 1)); done
if {open} "$@" "$new"; then
  n=0
  while [ -e "$note" ] && [ "$n" -lt {to_start} ]; do /bin/sleep 0.2; n=$((n + 1)); done
fi
if [ -e "$note" ]; then
  exec {open} "$@" "$old"
fi
if [ -n "$image" ]; then {detach} "$image" -quiet; fi"#
    )
}

/// Starts the helper for the move `handover`, whose note is in `dir`. The debug switches go along to the
/// new copy. The caller quits the app.
pub fn start(handover: &Handover, dir: &Path, eject: Option<&Path>) -> std::io::Result<()> {
    let script = helper("/usr/bin/open", "/usr/bin/hdiutil detach", TO_END, TO_START);
    let mut helper = command(&script, std::process::id(), handover, dir, eject);
    for (key, value) in std::env::vars_os() {
        if key.as_bytes().starts_with(b"COMPANIONS_") {
            let mut pair = key;
            pair.push("=");
            pair.push(value);
            helper.arg("--env").arg(pair);
        }
    }
    // A process group of its own: it outlives this app whatever ends it.
    helper.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).process_group(0).spawn().map(drop)
}

fn command(script: &str, pid: u32, handover: &Handover, dir: &Path, eject: Option<&Path>) -> Command {
    let mut command = Command::new("/bin/sh");
    command.arg("-c").arg(script).arg("companions-move").arg(pid.to_string()).arg(&handover.to);
    command.arg(eject.map(Path::as_os_str).unwrap_or_default()).arg(&handover.from).arg(dir.join(FILE));
    command
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);
    impl Folder {
        fn new(name: &str) -> Folder {
            let dir = std::env::temp_dir().join(format!("companions handover-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Folder(dir)
        }
        /// A program that writes down what it was called with, and then does `then`.
        fn program(&self, name: &str, then: &str) -> String {
            let path = self.0.join(name);
            let text = format!("#!/bin/sh\necho \"{name} $*\" >> '{}'\n{then}\n", self.0.join("did").display());
            std::fs::write(&path, text).unwrap();
            std::fs::set_permissions(&path, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
            format!("'{}'", path.display())
        }
        fn did(&self) -> Vec<String> {
            std::fs::read_to_string(self.0.join("did")).unwrap_or_default().lines().map(str::to_string).collect()
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn handover() -> Handover {
        Handover {
            from: "/Users/me/Downloads/Companions 2.app".into(),
            to: "/Applications/Companions.app".into(),
            bin: Some((1, 2)),
        }
    }

    #[test]
    fn the_note_says_who_is_who() {
        let f = Folder::new("note");
        assert_eq!(Handover::read(&f.0), None);
        assert!(Handover::end(&f.0), "none is there");
        handover().write(&f.0).unwrap();
        let read = Handover::read(&f.0).unwrap();
        assert_eq!(read, handover());
        assert_eq!(read.part(Path::new("/Applications/Companions.app")), Part::New);
        assert_eq!(read.part(Path::new("/Users/me/Downloads/Companions 2.app")), Part::Old);
        assert_eq!(read.part(Path::new("/Users/me/Applications/Companions.app")), Part::None);
        assert!(Handover::end(&f.0));
        assert_eq!(Handover::read(&f.0), None);
        std::fs::write(f.0.join(FILE), "{\"from\":").unwrap();
        assert_eq!(Handover::read(&f.0), None, "a damaged one says nothing");
    }

    #[test]
    fn a_responsive_app_without_its_first_frame_keeps_the_move_note() {
        let f = Folder::new("first-frame");
        let note = handover();
        note.write(&f.0).unwrap();
        assert!(!note.confirm(&f.0, false).unwrap());
        assert_eq!(Handover::read(&f.0).as_ref(), Some(&note));
        assert!(note.confirm(&f.0, true).unwrap());
        assert!(Handover::read(&f.0).is_none());
        assert!(!note.confirm(&f.0, true).unwrap());
    }

    #[test]
    fn only_the_very_copy_that_was_moved_goes_to_the_bin() {
        let f = Folder::new("bins");
        let (from, to) = (f.0.join("Downloads.app"), f.0.join("Applications.app"));
        std::fs::create_dir(&from).unwrap();
        std::fs::create_dir(&to).unwrap();
        let note = Handover { bin: folder_id(&from), from: from.clone(), to: to.clone() };
        assert!(note.bins());
        note.write(&f.0).unwrap();
        assert!(Handover::read(&f.0).unwrap().bins(), "also after it was written down");
        assert!(!Handover { bin: None, ..note.clone() }.bins(), "on a disk image");
        assert!(!Handover { from: to.clone(), bin: folder_id(&to), to }.bins(), "never the installed one");
        // Another one was downloaded to the same place. (The first is only out of the way, so that its
        // number isn't given away again.)
        std::fs::rename(&from, f.0.join("aside.app")).unwrap();
        assert!(!note.bins(), "it is gone");
        std::fs::create_dir(&from).unwrap();
        assert!(!note.bins());
        std::fs::remove_dir(&from).unwrap();
        std::os::unix::fs::symlink(f.0.join("aside.app"), &from).unwrap();
        assert!(!note.bins(), "a link to it");
    }

    /// Runs the helper after the old copy has ended. `open` does `then` for the new copy.
    fn help(f: &Folder, then: &str, eject: Option<&Path>) -> Vec<String> {
        handover().write(&f.0).unwrap();
        let open = f.program("open", then);
        let detach = f.program("detach", "");
        let mut ended = Command::new("/usr/bin/true").spawn().unwrap();
        ended.wait().unwrap();
        let status = command(&helper(&open, &detach, 5, 3), ended.id(), &handover(), &f.0, eject).arg("--env").arg("COMPANIONS_DEBUG=log").status().unwrap();
        assert!(status.success());
        f.did()
    }

    const NEW: &str = "open --env COMPANIONS_DEBUG=log /Applications/Companions.app";
    const OLD: &str = "open --env COMPANIONS_DEBUG=log /Users/me/Downloads/Companions 2.app";

    #[test]
    fn once_the_new_copy_has_started_the_disk_image_goes() {
        let f = Folder::new("starts");
        let arrives = format!("rm '{}'", f.0.join(FILE).display());
        assert_eq!(help(&f, &arrives, Some(Path::new("/Volumes/Companions 1"))), [NEW, "detach /Volumes/Companions 1 -quiet"]);
        let f = Folder::new("starts-download");
        let arrives = format!("rm '{}'", f.0.join(FILE).display());
        assert_eq!(help(&f, &arrives, None), [NEW]);
    }

    #[test]
    fn a_new_copy_that_doesnt_start_brings_the_old_one_back() {
        let image = Path::new("/Volumes/Companions");
        let f = Folder::new("silent");
        assert_eq!(help(&f, "", Some(image)), [NEW, OLD], "it opened, and never said that it runs; the image stays");
        assert!(Handover::read(&f.0).is_some(), "for the old copy to find");
        let f = Folder::new("refused");
        // (For the old copy too, here: then there is nothing more to do.)
        handover().write(&f.0).unwrap();
        let open = f.program("open", "exit 1");
        let detach = f.program("detach", "");
        let mut ended = Command::new("/usr/bin/true").spawn().unwrap();
        ended.wait().unwrap();
        let _ = command(&helper(&open, &detach, 5, 10_000), ended.id(), &handover(), &f.0, Some(image)).status().unwrap();
        assert_eq!(f.did(), ["open /Applications/Companions.app", "open /Users/me/Downloads/Companions 2.app"], "at once, without waiting a minute");
    }

    #[test]
    fn it_opens_nothing_while_the_old_copy_still_runs() {
        let f = Folder::new("waits");
        handover().write(&f.0).unwrap();
        let arrives = format!("rm '{}'", f.0.join(FILE).display());
        let (open, detach) = (f.program("open", &arrives), f.program("detach", ""));
        let mut old = Command::new("/bin/sleep").arg("30").spawn().unwrap();
        let mut helper = command(&helper(&open, &detach, 10_000, 3), old.id(), &handover(), &f.0, None).spawn().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(700));
        assert_eq!(f.did(), [""; 0]);
        old.kill().unwrap();
        old.wait().unwrap();
        assert!(helper.wait().unwrap().success());
        assert_eq!(f.did(), ["open /Applications/Companions.app"]);
    }
}
