//! Whether the last starts went well, so a version that doesn't start properly can still be repaired
//! by an update (`updater::repair`).
//!
//! - Every start counts as not good from its first moment on, until it proves otherwise: the app has
//!   run for GOOD_AFTER and its main thread still answers, or it was quit in an orderly way (Quit, the end
//!   of the session, an update that installs). So a crash, a power cut or a killed app needs nobody to write anything down, and each
//!   counts once: it leaves behind the one count its start made.
//! - After BAD starts in a row that weren't good the next one looks for an update before anything
//!   else that can fail. So does every one after it, until one is good, except the one after a start that
//!   was ended while it looked: nothing can be seen of the app meanwhile, so somebody whose app is fine may
//!   have lost patience, or the looking is what fails. That one starts as usual.
//! - The count is a small file of its own, `starts.json`, beside the settings, and there only while
//!   there is something to count: `{ "unfinished": 1 }`. Never in settings.json, which may be the very
//!   thing a version stumbles over. One that can't be read or written means a normal start.
//!
//! What this can't repair:
//! - a version that ends before it gets here (`lib.rs`: the program doesn't load, the app can't be
//!   built, its plugins or its menu fail), and one whose looking for updates is itself what is broken;
//! - one that shows nothing although its main thread answers: it still updates like any other;
//! - one for which there is no newer version, or whose computer is offline at every start;
//! - an app that only an administrator's password can replace (`updates.rs`): nobody is asked for one
//!   before the app is there. The tray offers that update, if the app gets as far as its tray.
//! All of these need the app installed once more by hand.

use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::kept::{keep_damaged, numbered};
use crate::settings::{may_pass, patiently, read_bounded, write_atomic};

pub const FILE: &str = "starts.json";
/// The file is a few bytes; a bigger one isn't ours.
const MAX_FILE: u64 = 4096;

/// So many starts in a row that weren't good, and the next one looks for an update first.
const BAD: u32 = 2;
/// A start is good once the app has run this long: longer than its first look for an update takes (a
/// minute after the start, plus the download) and the first quiet moment after it. A version that
/// ends before that never gets to replace itself on its own.
pub const GOOD_AFTER: Duration = Duration::from_secs(10 * 60);

#[derive(Serialize, Deserialize)]
struct Note {
    /// Starts in a row that weren't good, the one that runs now included.
    unfinished: u32,
    /// The start that runs now looks for an update first, and nothing else is there yet.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    repairing: bool,
}

/// The count, and this start in it.
pub struct Starts {
    dir: PathBuf,
    before: u32,
    /// The start before this one was ended while it looked for an update.
    cut_off: bool,
    protected: bool,
}

impl Starts {
    /// A start begins: it is counted at once. Call after the single-instance check, so a second launch
    /// that only opens the settings of the running app is no start.
    pub fn begin(dir: &Path) -> Starts {
        let (note, protected) = match read(dir) {
            Ok(note) => (Some(note), false),
            Err(e) if e.kind() == io::ErrorKind::NotFound => (None, false),
            Err(e) => {
                let aside = if e.kind() == io::ErrorKind::InvalidData {
                    keep_damaged(dir, FILE, 5, |n| numbered("starts.corrupt", n))
                } else {
                    None
                };
                crate::complain(std::io::stderr(), format_args!("could not read {FILE}: {e}; kept as {aside:?}"));
                (None, aside.is_none())
            }
        };
        let (before, cut_off) = note.map_or((0, false), |note| (note.unfinished, note.repairing));
        // A count that can't be written can't be taken back either: it would call for a repair at every
        // start from now on.
        let before = if !protected && write(dir, before.saturating_add(1), false).is_ok() { before } else { 0 };
        Starts { dir: dir.to_path_buf(), before, cut_off, protected }
    }

    /// How many starts in a row before this one weren't good.
    pub fn bad_before(&self) -> u32 {
        self.before
    }

    /// Whether this start looks for an update before anything else.
    pub fn needs_repair(&self) -> bool {
        self.before >= BAD && !self.cut_off
    }

    /// This start looks for an update now, before anything else: `restore` says that it is over.
    pub fn repairing(&self) {
        if !self.protected {
            let _ = write(&self.dir, self.before.saturating_add(1), true);
        }
    }

    /// This start is good, or the count starts anew: true when no count is left. More than once is fine.
    pub fn clear(&self) -> bool {
        if self.protected {
            return false;
        }
        match std::fs::remove_file(self.dir.join(FILE)) {
            Ok(()) => true,
            Err(e) if e.kind() == io::ErrorKind::NotFound => true,
            // (Held by another program: an empty count says the same.)
            Err(_) => write(&self.dir, 0, false).is_ok(),
        }
    }

    /// The count as `begin` left it, after `repairing` or a `clear` that came too early.
    pub fn restore(&self) {
        if !self.protected {
            let _ = write(&self.dir, self.before.saturating_add(1), false);
        }
    }
}

/// What the file says, or why it can't be used.
fn read(dir: &Path) -> io::Result<Note> {
    let path = dir.join(FILE);
    let text = patiently(|| read_bounded(&path, MAX_FILE), |read| read.as_ref().is_err_and(may_pass))?;
    serde_json::from_str(&text).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}

fn write(dir: &Path, unfinished: u32, repairing: bool) -> io::Result<()> {
    let text = serde_json::to_string(&Note { unfinished, repairing }).map_err(io::Error::other)?;
    write_atomic(dir, FILE, &text)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) struct Folder(pub PathBuf);
    impl Folder {
        pub fn new(name: &str) -> Folder {
            let dir = std::env::temp_dir().join(format!("companions-starts-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Folder(dir)
        }
        /// A start that ends without a word: a crash, a kill, a power cut.
        pub fn crash(&self) {
            Starts::begin(&self.0);
        }
        fn count(&self) -> Option<u32> {
            read(&self.0).ok().map(|note| note.unfinished)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn the_third_start_after_two_bad_ones_looks_for_an_update() {
        let f = Folder::new("third");
        let first = Starts::begin(&f.0);
        assert!(!first.needs_repair() && first.bad_before() == 0, "the very first start");
        let second = Starts::begin(&f.0);
        assert!(!second.needs_repair() && second.bad_before() == 1, "one crash or power cut counts once");
        let third = Starts::begin(&f.0);
        assert!(third.needs_repair() && third.bad_before() == 2);
        assert!(Starts::begin(&f.0).needs_repair(), "and so does the one after it, as long as none is good");
    }

    #[test]
    fn after_a_start_ended_while_it_looked_the_app_starts_as_usual() {
        let f = Folder::new("cut");
        f.crash();
        f.crash();
        Starts::begin(&f.0).repairing();
        let next = Starts::begin(&f.0);
        assert!(!next.needs_repair() && next.bad_before() == 3, "nobody waits for nothing twice in a row");
        assert!(Starts::begin(&f.0).needs_repair(), "that one ended badly too: it looks again");
        let looked = Starts::begin(&f.0);
        looked.repairing();
        looked.restore();
        assert!(Starts::begin(&f.0).needs_repair(), "the looking came to its end, and what came after it didn't go well");
        assert_eq!(std::fs::read_to_string(f.0.join(FILE)).unwrap(), "{\"unfinished\":7}", "nothing more in the file than before");
    }

    #[test]
    fn a_good_start_ends_the_count() {
        let f = Folder::new("good");
        f.crash();
        let second = Starts::begin(&f.0);
        assert!(second.clear());
        assert_eq!(f.count(), None);
        assert!(second.clear(), "more than once is fine: after a while, and again at Quit");
        f.crash();
        assert!(!Starts::begin(&f.0).needs_repair(), "a bad one, a good one, a bad one: not two in a row");
    }

    #[test]
    fn a_count_cleared_too_early_comes_back() {
        let f = Folder::new("restore");
        f.crash();
        f.crash();
        let third = Starts::begin(&f.0);
        assert!(third.clear());
        third.restore();
        assert!(Starts::begin(&f.0).needs_repair());
    }

    #[test]
    fn an_unreadable_count_is_a_normal_start_and_counted_anew() {
        for text in ["", "{", "[]", "{\"unfinished\":-3}", "{\"unfinished\":\"7\"}", "{}", "{\"unfinished\":99999999999}"] {
            let f = Folder::new("damaged");
            std::fs::write(f.0.join(FILE), text).unwrap();
            assert!(!Starts::begin(&f.0).needs_repair(), "{text}");
            assert_eq!(f.count(), Some(1), "{text}");
            assert_eq!(std::fs::read_to_string(f.0.join("starts.corrupt.json")).unwrap(), text);
        }
        let f = Folder::new("huge");
        std::fs::write(f.0.join(FILE), format!("{{\"unfinished\":5{}}}", " ".repeat(5000))).unwrap();
        assert!(!Starts::begin(&f.0).needs_repair(), "too big to be ours");
        let f = Folder::new("most");
        std::fs::write(f.0.join(FILE), format!("{{\"unfinished\":{}}}", u32::MAX)).unwrap();
        assert!(Starts::begin(&f.0).needs_repair());
        assert_eq!(f.count(), Some(u32::MAX), "no overflow");
    }

    #[test]
    fn a_count_that_cant_be_written_is_a_normal_start_every_time() {
        // All temporary names are taken: nothing can be written, whoever runs the test.
        let f = Folder::new("unwritable");
        f.crash();
        f.crash();
        assert_eq!(f.count(), Some(2));
        crate::settings::block_writes(&f.0, true);
        for _ in 0..3 {
            assert!(!Starts::begin(&f.0).needs_repair());
        }
        assert_eq!(f.count(), Some(2), "it says two for ever, and must not call for a repair each time");
    }

    #[test]
    fn the_count_never_touches_the_settings() {
        let f = Folder::new("beside");
        f.crash();
        let names: Vec<_> = std::fs::read_dir(&f.0).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(names, [FILE], "no settings.json, which would end the first start's hint");
    }
}
