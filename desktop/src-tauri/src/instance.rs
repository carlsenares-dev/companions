//! The single-instance plugin opens the running app's settings. Two starts can both get past
//! it before either is listening. Only one may touch the settings folder, even then.

use std::fs::{self, File, TryLockError};
use std::io;
use std::path::{Path, PathBuf};

use serde_json::json;

use crate::settings::Log;

pub struct Instance {
    /// None in a folder that can't be locked (`start`).
    lock: Option<File>,
    request: PathBuf,
}

impl Instance {
    /// None when another app has the folder: then this one ends. Where no lock can be had (a full disk at the first
    /// start, a folder that can't be written, a disk without locks) the app starts all the same. The plugin still
    /// catches an ordinary second start, and only an app that runs can say what is wrong or update itself.
    pub fn start(dir: &Path, log: &Log) -> Option<Self> {
        let request = dir.join("show-settings");
        match Self::lock(dir) {
            Ok(Some(lock)) => return Some(Self { lock: Some(lock), request }),
            Ok(None) => {}
            Err(e) => {
                log(json!({ "kind": "instance", "problem": "the settings folder can't be locked", "error": e.to_string() }));
                return Some(Self { lock: None, request });
            }
        }
        // Leave the request even if the first app hasn't finished starting yet.
        match File::create_new(request) {
            Err(e) if e.kind() != io::ErrorKind::AlreadyExists => {
                log(json!({ "kind": "instance", "problem": "the running app can't be asked to open its settings", "error": e.to_string() }));
            }
            _ => {}
        }
        None
    }

    /// The locked file, or none when another app has it. Keep the handle until everything is saved. Never unlink
    /// the file: another opener could lock its replacement while we still hold the original.
    fn lock(dir: &Path) -> io::Result<Option<File>> {
        fs::create_dir_all(dir)?;
        let file = File::options().read(true).write(true).create(true).truncate(false).open(dir.join("settings.lock"))?;
        // A restart can overlap the last moments of the process that asked for it.
        match crate::settings::patiently(|| file.try_lock(), |result| matches!(result, Err(TryLockError::WouldBlock))) {
            Ok(()) => Ok(Some(file)),
            Err(TryLockError::Error(e)) => Err(e),
            Err(TryLockError::WouldBlock) => Ok(None),
        }
    }

    /// Once everything is saved: an update starts the new app while this process is still ending, and that one waits
    /// only a moment for the folder.
    pub fn release(&self) {
        if let Some(lock) = &self.lock {
            let _ = lock.unlock();
        }
    }

    /// Called by the desktop's tick. Several launches together ask only once.
    pub fn asked(&self) -> bool {
        self.request.exists() && fs::remove_file(&self.request).is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::starts::tests::Folder;
    use std::sync::{Arc, Barrier, Mutex};

    fn start(dir: &Path) -> Option<Instance> {
        Instance::start(dir, &(Arc::new(|entry: serde_json::Value| assert!(entry.is_null(), "{entry}")) as Log))
    }

    #[test]
    fn a_folder_that_cannot_be_locked_still_starts_the_app_and_is_logged() {
        let dir = Folder::new("no-lock");
        fs::create_dir(dir.0.join("settings.lock")).unwrap();
        let notes = Arc::new(Mutex::new(Vec::new()));
        let heard = Arc::clone(&notes);
        let log: Log = Arc::new(move |entry| heard.lock().unwrap().push(entry));
        let app = Instance::start(&dir.0, &log).expect("the app goes on");
        assert!(!app.asked());
        app.release();
        let notes = notes.lock().unwrap();
        assert_eq!((notes.len(), &notes[0]["problem"]), (1, &json!("the settings folder can't be locked")));
    }

    #[test]
    fn the_next_app_gets_the_folder_once_everything_is_saved_and_not_only_when_the_process_ends() {
        let dir = Folder::new("released");
        let ending = start(&dir.0).unwrap();
        assert!(start(&dir.0).is_none(), "still saving");
        assert!(ending.asked());
        ending.release();
        let next = start(&dir.0).expect("while the process before still runs");
        assert!(start(&dir.0).is_none(), "and that one has it for itself");
        drop((ending, next));
    }

    #[test]
    fn simultaneous_starts_have_one_writer_even_before_either_can_listen() {
        let dir = Folder::new("simultaneous");
        let together = Barrier::new(2);
        let begin = || {
            together.wait();
            start(&dir.0)
        };
        let (one, two) = std::thread::scope(|scope| {
            let other = scope.spawn(begin);
            (begin(), other.join().unwrap())
        });
        assert_ne!(one.is_some(), two.is_some());
        let writer = one.or(two).unwrap();
        assert!(writer.asked());
        assert!(!writer.asked());
        assert!(start(&dir.0.join("other")).is_some());
        drop(writer);
        assert!(start(&dir.0).is_some(), "the file alone locks nobody out");
    }

    #[test]
    fn a_process_ending_without_cleanup_releases_the_folder() {
        const CHILD: &str = "COMPANIONS_TEST_LOCK_FOLDER";
        if let Some(dir) = std::env::var_os(CHILD) {
            let _writer = start(Path::new(&dir)).unwrap();
            std::process::exit(20);
        }
        let dir = Folder::new("without-cleanup");
        let status = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "instance::tests::a_process_ending_without_cleanup_releases_the_folder"])
            .env(CHILD, &dir.0)
            .status()
            .unwrap();
        assert_eq!(status.code(), Some(20));
        assert!(start(&dir.0).is_some());
    }

    #[test]
    fn a_restart_takes_over_when_the_previous_process_ends() {
        let dir = Folder::new("restarting");
        let writer = start(&dir.0).unwrap();
        let ending = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(20));
            drop(writer);
        });
        let next = start(&dir.0).unwrap();
        ending.join().unwrap();
        assert!(!next.asked());
    }
}
