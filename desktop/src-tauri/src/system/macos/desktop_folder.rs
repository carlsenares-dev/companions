//! Whether the app may open the files on the person's desktop (System Settings > Privacy & Security > Files & Folders). It
//! uses that for one thing: how wide and high the pictures there are (`apps/pictures.rs`), so companions stand on the picture
//! and not above it.
//!
//! macOS has no public call that says whether it is allowed: to know, one opens the folder, and the first time that makes
//! macOS ask the person, whoever did it and why. So nothing in the folder is touched before the settings window's button was
//! pressed (`ask`), or an earlier run saw it allowed for this very copy of the app (`allowed_before`; what counts as the same copy is
//! in `macos/desktop_pictures.rs`). After that a look is only opening the folder and closing it again: what is in it is never listed.
//!
//! macOS asks once and keeps the answer. Refused, the calls fail (EPERM) and nobody is asked again.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, TryLockError};
use std::time::{Duration, Instant};

use objc2_foundation::{NSFileManager, NSSearchPathDirectory, NSSearchPathDomainMask};

/// What is known of it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Access {
    /// Nobody was asked by this copy of the app, as far as it knows: nothing is touched.
    #[default]
    Unasked,
    /// The button was pressed, and macOS hasn't answered yet: it probably waits for the person.
    Asking,
    Allowed,
    Refused,
}

impl Access {
    /// As the settings window's page knows it (`view` in `app/pictures.js`).
    pub fn name(self) -> &'static str {
        match self {
            Access::Unasked => "unasked",
            Access::Asking => "asking",
            Access::Allowed => "allowed",
            Access::Refused => "refused",
        }
    }
}

/// Shows that it is allowed: what reads the desktop's files, or asks which ones there are, wants one of these.
#[derive(Clone, Copy, Debug)]
pub struct Allowed(());

/// How often it is looked at again at most, while somebody wants to know.
const AGAIN: Duration = Duration::from_secs(1);

#[derive(Default)]
struct Known {
    access: Access,
    looked: Option<Instant>,
}

/// What is known, and the one look at a time that finds it out.
#[derive(Default)]
pub struct DesktopFolder {
    known: Mutex<Known>,
    looking: Mutex<()>,
}

static FOLDER: DesktopFolder = DesktopFolder { known: Mutex::new(Known { access: Access::Unasked, looked: None }), looking: Mutex::new(()) };

pub fn desktop_folder() -> &'static DesktopFolder {
    &FOLDER
}

impl DesktopFolder {
    fn known(&self) -> MutexGuard<'_, Known> {
        self.known.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// As far as known. Touches nothing.
    pub fn access(&self) -> Access {
        self.known().access
    }

    pub fn allowed(&self) -> Option<Allowed> {
        (self.access() == Access::Allowed).then_some(Allowed(()))
    }

    /// An earlier run saw it allowed for this very copy: it counts as allowed until something in there says otherwise.
    pub fn allowed_before(&self) {
        let mut known = self.known();
        if known.access == Access::Unasked {
            known.access = Access::Allowed;
        }
    }

    /// The button was pressed: opens the folder, whatever is known. It returns when macOS has an answer, so it may take as
    /// long as the person does; `Asking` meanwhile. Not twice at a time. A folder that can't be opened for another reason (a
    /// link to a disk that isn't plugged in) told nothing of what macOS allows: then all is as it was before the press.
    pub fn ask(&self, open: impl FnOnce() -> io::Result<()>) -> Access {
        let _one = match self.looking.try_lock() {
            Ok(one) => one,
            Err(TryLockError::Poisoned(e)) => e.into_inner(),
            Err(TryLockError::WouldBlock) => return self.access(),
        };
        let was = std::mem::replace(&mut self.known().access, Access::Asking);
        let opened = open();
        if opened.as_ref().is_err_and(|e| !refused(e)) {
            self.known().access = was;
            return was;
        }
        self.learn(opened)
    }

    /// Whether it still is as known, at most once a second: allowed or taken back in System Settings meanwhile. Does nothing
    /// before anybody was asked, nor while somebody is.
    pub fn look(&self, open: impl FnOnce() -> io::Result<()>) -> Access {
        let _one = match self.looking.try_lock() {
            Ok(one) => one,
            Err(TryLockError::Poisoned(e)) => e.into_inner(),
            Err(TryLockError::WouldBlock) => return self.access(),
        };
        let known = self.known();
        if !matches!(known.access, Access::Allowed | Access::Refused) || known.looked.is_some_and(|t| t.elapsed() < AGAIN) {
            return known.access;
        }
        drop(known);
        self.learn(open())
    }

    /// What opening the folder said. Only macOS's refusal is one: a folder that is gone, or on a disk that doesn't answer, says
    /// nothing of that, and there is nothing to read in it either.
    fn learn(&self, opened: io::Result<()>) -> Access {
        let access = if opened.as_ref().is_err_and(refused) { Access::Refused } else { Access::Allowed };
        *self.known() = Known { access, looked: Some(Instant::now()) };
        access
    }
}

/// Whether macOS refused a call (EPERM; what the owner of a file forbids is EACCES).
pub fn refused(e: &io::Error) -> bool {
    e.raw_os_error() == Some(libc::EPERM)
}

/// The person's desktop, by the system's word. Nothing is looked at on the disk for that.
pub fn desktop_path() -> Option<PathBuf> {
    let found = NSFileManager::defaultManager().URLsForDirectory_inDomains(NSSearchPathDirectory::DesktopDirectory, NSSearchPathDomainMask::UserDomainMask);
    found.firstObject()?.path().map(|p| PathBuf::from(p.to_string()))
}

/// Opens the folder and closes it again.
pub fn open_folder(path: &Path) -> io::Result<()> {
    std::fs::File::open(path).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn denied() -> io::Result<()> {
        Err(io::Error::from_raw_os_error(libc::EPERM))
    }

    fn never() -> io::Result<()> {
        panic!("nothing in the folder is touched now")
    }

    /// The last look is too long ago to count.
    fn later(folder: &DesktopFolder) {
        folder.known().looked = None;
    }

    #[test]
    fn nothing_is_touched_before_somebody_pressed_the_button() {
        let folder = DesktopFolder::default();
        assert_eq!((folder.access(), folder.look(never)), (Access::Unasked, Access::Unasked));
        assert!(folder.allowed().is_none());
        assert_eq!(folder.ask(|| Ok(())), Access::Allowed);
        assert!(folder.allowed().is_some());
    }

    #[test]
    fn refused_and_allowed_later_and_taken_back() {
        let folder = DesktopFolder::default();
        assert_eq!(folder.ask(denied), Access::Refused);
        assert!(folder.allowed().is_none());
        assert_eq!(folder.look(never), Access::Refused, "at most once a second");
        later(&folder);
        assert_eq!(folder.look(|| Ok(())), Access::Allowed);
        later(&folder);
        assert_eq!(folder.look(denied), Access::Refused);
        // What the disk or the owner says isn't macOS's refusal.
        for other in [libc::EACCES, libc::ENOENT, libc::EDEADLK, libc::ETIMEDOUT] {
            later(&folder);
            assert_eq!(folder.look(|| Err(io::Error::from_raw_os_error(other))), Access::Allowed);
        }
    }

    #[test]
    fn a_press_while_the_folder_cannot_be_opened_allows_nothing() {
        let folder = DesktopFolder::default();
        let gone = || Err(io::Error::from_raw_os_error(libc::ENOENT));
        assert_eq!((folder.ask(gone), folder.access()), (Access::Unasked, Access::Unasked));
        assert!(folder.allowed().is_none());
        assert_eq!(folder.look(never), Access::Unasked);
        folder.ask(denied);
        assert_eq!(folder.ask(gone), Access::Refused, "what macOS said before holds");
    }

    #[test]
    fn allowed_in_an_earlier_run_holds_until_it_fails() {
        let folder = DesktopFolder::default();
        folder.allowed_before();
        assert_eq!(folder.access(), Access::Allowed);
        assert_eq!(folder.look(denied), Access::Refused);
        folder.allowed_before();
        assert_eq!(folder.access(), Access::Refused, "what was seen since counts");
    }

    #[test]
    fn while_macos_asks_nobody_else_touches_it() {
        let folder = Arc::new(DesktopFolder::default());
        let (answer, wait) = std::sync::mpsc::channel::<()>();
        let (begun, asked) = std::sync::mpsc::channel::<()>();
        let theirs = Arc::clone(&folder);
        let asking = std::thread::spawn(move || {
            theirs.ask(|| {
                begun.send(()).unwrap();
                wait.recv().unwrap();
                Ok(())
            })
        });
        asked.recv().unwrap();
        assert_eq!((folder.access(), folder.look(never), folder.ask(never)), (Access::Asking, Access::Asking, Access::Asking));
        assert!(folder.allowed().is_none());
        answer.send(()).unwrap();
        assert_eq!((asking.join().unwrap(), folder.access()), (Access::Allowed, Access::Allowed));
    }

    #[test]
    fn a_folder_is_opened_and_nothing_else() {
        let dir = std::env::temp_dir().join(format!("companions-folder-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(open_folder(&dir).is_ok());
        std::fs::remove_dir(&dir).unwrap();
        assert!(!refused(&open_folder(&dir).unwrap_err()));
    }
}
