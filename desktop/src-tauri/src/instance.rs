//! The single-instance plugin opens the running app's settings. Two starts can both get past
//! it before either is listening. Only one may touch the settings folder, even then.

use std::fs::{self, File, TryLockError};
use std::io;
use std::path::{Path, PathBuf};

pub struct Instance {
    _lock: File,
    request: PathBuf,
}

impl Instance {
    /// Keep the handle until the process ends, including through the last saves. Never unlink
    /// the file: another opener could lock its replacement while we still hold the original.
    pub fn start(dir: &Path) -> io::Result<Option<Self>> {
        fs::create_dir_all(dir)?;
        let file = File::options().read(true).write(true).create(true).truncate(false).open(dir.join("settings.lock"))?;
        let request = dir.join("show-settings");
        // A restart can overlap the last moments of the process that asked for it.
        match crate::settings::patiently(|| file.try_lock(), |result| matches!(result, Err(TryLockError::WouldBlock))) {
            Ok(()) => Ok(Some(Self { _lock: file, request })),
            Err(TryLockError::Error(e)) => Err(e),
            Err(TryLockError::WouldBlock) => {
                // Leave the request even if the first app hasn't finished starting yet.
                match File::create_new(request) {
                    Err(e) if e.kind() != io::ErrorKind::AlreadyExists => Err(e),
                    _ => Ok(None),
                }
            }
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
    use std::sync::Barrier;

    #[test]
    fn simultaneous_starts_have_one_writer_even_before_either_can_listen() {
        let dir = Folder::new("simultaneous");
        let together = Barrier::new(2);
        let start = || {
            together.wait();
            Instance::start(&dir.0).unwrap()
        };
        let (one, two) = std::thread::scope(|scope| {
            let other = scope.spawn(start);
            (start(), other.join().unwrap())
        });
        assert_ne!(one.is_some(), two.is_some());
        let writer = one.or(two).unwrap();
        assert!(writer.asked());
        assert!(!writer.asked());
        assert!(Instance::start(&dir.0.join("other")).unwrap().is_some());
        drop(writer);
        assert!(Instance::start(&dir.0).unwrap().is_some(), "the file alone locks nobody out");
    }

    #[test]
    fn a_process_ending_without_cleanup_releases_the_folder() {
        const CHILD: &str = "COMPANIONS_TEST_LOCK_FOLDER";
        if let Some(dir) = std::env::var_os(CHILD) {
            let _writer = Instance::start(Path::new(&dir)).unwrap().unwrap();
            std::process::exit(20);
        }
        let dir = Folder::new("without-cleanup");
        let status = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "instance::tests::a_process_ending_without_cleanup_releases_the_folder"])
            .env(CHILD, &dir.0)
            .status()
            .unwrap();
        assert_eq!(status.code(), Some(20));
        assert!(Instance::start(&dir.0).unwrap().is_some());
    }

    #[test]
    fn a_restart_takes_over_when_the_previous_process_ends() {
        let dir = Folder::new("restarting");
        let writer = Instance::start(&dir.0).unwrap().unwrap();
        let ending = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(20));
            drop(writer);
        });
        let next = Instance::start(&dir.0).unwrap().unwrap();
        ending.join().unwrap();
        assert!(!next.asked());
    }
}
