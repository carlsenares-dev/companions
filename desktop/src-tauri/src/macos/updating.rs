//! The updater plugin checks the signature and the signed version. It has no
//! callback between unpacking and replacing the bundle, so we do those steps here.

use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{self, Write};
use std::os::unix::ffi::{OsStrExt, OsStringExt};
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use super::handover::folder_id;
use super::installing::{look, Bundle, Found, Hands, Mac};

pub struct Running {
    path: PathBuf,
    // Holding the folder open prevents reuse of its inode while the update waits.
    folder: File,
    bundle: Bundle,
}

fn changed() -> io::Error {
    io::Error::other("The app at the update destination changed")
}

impl Running {
    pub fn capture(path: PathBuf, identifier: &str, version: &str) -> Option<Self> {
        let folder = File::open(&path).ok()?;
        let Found::App(bundle) = look(&path) else { return None };
        if bundle.identifier != identifier || bundle.version != version {
            return None;
        }
        let running = Self { path, folder, bundle };
        running.in_place().then_some(running)
    }

    fn id(&self) -> io::Result<(u64, u64)> {
        let m = self.folder.metadata()?;
        Ok((m.dev(), m.ino()))
    }

    fn matches(&self, path: &Path) -> bool {
        matches!(look(path), Found::App(ref bundle) if *bundle == self.bundle)
            && self.id().is_ok_and(|id| folder_id(path) == Some(id))
    }

    pub fn in_place(&self) -> bool {
        self.matches(&self.path)
    }

    pub fn install(&self, bytes: &[u8], version: &str, interactive: bool) -> io::Result<()> {
        self.replace(version, interactive, |dir| {
            let mut tar = Command::new("/usr/bin/tar").args(["-xzf", "-", "-C"]).arg(dir)
                .stdin(Stdio::piped()).spawn()?;
            let wrote = tar.stdin.take().unwrap().write_all(bytes);
            let status = tar.wait()?;
            wrote?;
            if !status.success() {
                return Err(io::Error::other("Could not unpack the Mac update"));
            }
            Ok(())
        })
    }

    pub(super) fn replace(&self, version: &str, interactive: bool, unpack: impl FnOnce(&Path) -> io::Result<()>) -> io::Result<()> {
        let (device, _) = self.id()?;
        let root = [Some(std::env::temp_dir()), self.path.parent().map(Path::to_owned)]
            .into_iter().flatten().find(|p| p.metadata().is_ok_and(|m| m.dev() == device))
            .ok_or_else(|| io::Error::other("No staging folder on the app's volume"))?;
        let dir = temporary(&root)?;
        let staged = (|| {
            unpack(&dir)?;
            let mut files = fs::read_dir(&dir)?;
            let next = files.next().ok_or_else(changed)??.path();
            let expected = Bundle { version: version.into(), ..self.bundle.clone() };
            if files.next().is_some() || next.extension().is_none_or(|s| s != "app") || look(&next) != Found::App(expected) {
                return Err(io::Error::other("Unexpected bundle in Mac update"));
            }
            let id = folder_id(&next).ok_or_else(changed)?;
            // The installed app can be shared by several accounts.
            fs::set_permissions(&next, fs::Permissions::from_mode(0o755))?;
            Ok((next, id))
        })();
        let (next, id) = match staged {
            Ok(staged) => staged,
            Err(e) => {
                let _ = fs::remove_dir_all(dir);
                return Err(e);
            }
        };
        let backup = dir.join("previous");
        let result = self.exchange(&next, id, &backup, interactive, version);
        // Never clean up an unidentified displaced copy, even if a restore failed.
        if folder_id(&next) == Some(id) || (result.is_ok() && self.matches(&next)) {
            let _ = fs::remove_dir_all(&next);
        }
        if result.is_ok() && self.matches(&backup) {
            let _ = fs::remove_dir_all(&backup);
        }
        let _ = fs::remove_dir(&dir);
        result
    }

    fn exchange(&self, next: &Path, id: (u64, u64), backup: &Path, interactive: bool, version: &str) -> io::Result<()> {
        if !self.in_place() {
            return Err(changed());
        }
        match Mac.swap(next, &self.path) {
            Ok(()) => {
                if self.matches(next) && folder_id(&self.path) == Some(id) {
                    return Ok(());
                }
                // A change even between the last check and the system call.
                if folder_id(&self.path) == Some(id) {
                    Mac.swap(next, &self.path)?;
                }
                Err(changed())
            }
            Err(e) if e.kind() == io::ErrorKind::PermissionDenied => {
                if !interactive {
                    return Err(e);
                }
                self.authorized(next, id, backup, version)
            }
            Err(e) if matches!(e.raw_os_error(), Some(libc::ENOTSUP | libc::EOPNOTSUPP | libc::ENOSYS | libc::EINVAL)) => {
                // A volume without swaps. Both moves are exclusive, including a restore.
                if !self.in_place() {
                    return Err(changed());
                }
                Mac.put(&self.path, backup)?;
                let put = if self.matches(backup) { Mac.put(next, &self.path) } else { Err(changed()) };
                if put.is_err() {
                    Mac.put(backup, &self.path)?;
                }
                put
            }
            Err(e) => Err(e),
        }
    }

    // Authorization can take a long time. Check both identities and versions again
    // inside the authorized operation. All paths are arguments, never script source.
    fn authorized(&self, next: &Path, id: (u64, u64), backup: &Path, version: &str) -> io::Result<()> {
        const AUTHORIZE: &str = r#"on run argv
    set cmd to "/usr/bin/osascript -l JavaScript -e "
    repeat with part in argv
        set cmd to cmd & quoted form of (contents of part) & " "
    end repeat
    do shell script cmd with administrator privileges
end run"#;
        let (device, inode) = self.id()?;
        let status = Command::new("/usr/bin/osascript").arg("-e").arg(AUTHORIZE)
            .arg(include_str!("exchange.js")).arg(&self.path).arg(next).arg(backup)
            .arg(device.to_string()).arg(inode.to_string()).arg(&self.bundle.version)
            .arg(id.1.to_string()).arg(version).arg(&self.bundle.identifier).status()?;
        if status.success() && folder_id(&self.path) == Some(id) {
            Ok(())
        } else {
            Err(io::Error::other("The authorized Mac update did not complete"))
        }
    }
}

fn temporary(root: &Path) -> io::Result<PathBuf> {
    let mut name = root.join(".companions-update-XXXXXX").as_os_str().as_bytes().to_vec();
    name.push(0);
    // SAFETY: a writable NUL-terminated template ending in six Xs.
    if unsafe { libc::mkdtemp(name.as_mut_ptr().cast()) }.is_null() {
        return Err(io::Error::last_os_error());
    }
    name.pop();
    Ok(OsString::from_vec(name).into())
}
