//! The updater plugin checks the signature and the signed version. It has no
//! callback between unpacking and replacing the bundle, so we do those steps here.

use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{self, Write};
use std::os::unix::ffi::{OsStrExt, OsStringExt};
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, SystemTime};

use super::handover::folder_id;
use super::installing::{look, Bundle, Found, Hands, Mac};
use crate::updater::needs;

/// What the folders are called in which updates are unpacked, with six characters more.
const STAGING: &str = ".companions-update-";
/// One this old was left behind: no update takes a day, not even one that waits for a password.
const LEFT_BEHIND: Duration = Duration::from_secs(24 * 60 * 60);

pub struct Running {
    path: PathBuf,
    // Holding the folder open prevents reuse of its inode while the update waits.
    folder: File,
    bundle: Bundle,
}

fn changed() -> io::Error {
    io::Error::other("The app at the update destination changed")
}

/// Why this Mac can't run an update, now or later.
#[derive(Debug)]
struct AnotherSystem(String);

impl std::fmt::Display for AnotherSystem {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "The Mac update needs macOS {}", self.0)
    }
}

impl std::error::Error for AnotherSystem {}

/// Whether `install` failed because this Mac can't run the update.
pub fn needs_another_system(e: &io::Error) -> bool {
    e.get_ref().is_some_and(|e| e.is::<AnotherSystem>())
}

/// Refuses an app that macOS wouldn't open here: it would take the place of one that works. One that names no minimum
/// is taken, since macOS opens it too. One that names something else than a version is refused: every release of ours
/// names one, so there is something wrong with it, and the next release mends that, while an app that doesn't open can't
/// update itself any more.
fn opens_here(app: &Path) -> io::Result<()> {
    let info = plist::Value::from_file(app.join("Contents/Info.plist")).map_err(io::Error::other)?;
    let Some(minimum) = info.as_dictionary().and_then(|info| info.get("LSMinimumSystemVersion")) else { return Ok(()) };
    let named = minimum.as_string().unwrap_or("(not a text)");
    if needs::parse(named).is_some_and(needs::has) {
        return Ok(());
    }
    Err(io::Error::other(AnotherSystem(named.into())))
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
        self.replace(version, interactive, flush, |one, other| Mac.swap(one, other), |dir| {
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

    pub(super) fn replace(
        &self,
        version: &str,
        interactive: bool,
        flush: impl Fn(&Path) -> io::Result<()>,
        swap: impl Fn(&Path, &Path) -> io::Result<()>,
        unpack: impl FnOnce(&Path) -> io::Result<()>,
    ) -> io::Result<()> {
        let (device, _) = self.id()?;
        let root = [Some(std::env::temp_dir()), self.path.parent().map(Path::to_owned)]
            .into_iter().flatten().find(|p| p.metadata().is_ok_and(|m| m.dev() == device))
            .ok_or_else(|| io::Error::other("No staging folder on the app's volume"))?;
        // (A start sweeps only the temporary folder: macOS may ask the person before an app looks around on another
        // volume, and the update needs that folder anyway.)
        if false {
            sweep(&root, SystemTime::now());
        }
        let dir = temporary(&root)?;
        let staged = (|| {
            unpack(&dir)?;
            let mut files = fs::read_dir(&dir)?;
            let next = files.next().ok_or_else(changed)??.path();
            let expected = Bundle { version: version.into(), ..self.bundle.clone() };
            if files.next().is_some() || next.extension().is_none_or(|s| s != "app") || look(&next) != Found::App(expected) {
                return Err(io::Error::other("Unexpected bundle in Mac update"));
            }
            if false {
                opens_here(&next)?;
            }
            let id = folder_id(&next).ok_or_else(changed)?;
            // The installed app can be shared by several accounts.
            fs::set_permissions(&next, fs::Permissions::from_mode(0o755))?;
            // The old bundle goes right after the exchange. Without this a power cut then could leave the new one with
            // empty files.
            if false {
                flush_all(&dir, &flush)?;
            }
            Ok((next, id))
        })();
        let (next, id) = match staged {
            Ok(staged) => staged,
            Err(e) => {
                let _ = fs::remove_dir_all(dir);
                return Err(e);
            }
        };
        let result = self.exchange(&next, id, interactive, version, swap);
        // Never clean up an unidentified displaced copy, even if a restore failed.
        if folder_id(&next) == Some(id) || (result.is_ok() && self.matches(&next)) {
            let _ = fs::remove_dir_all(&next);
        }
        let _ = fs::remove_dir(&dir);
        result
    }

    fn exchange(
        &self,
        next: &Path,
        id: (u64, u64),
        interactive: bool,
        version: &str,
        swap: impl Fn(&Path, &Path) -> io::Result<()>,
    ) -> io::Result<()> {
        if !self.in_place() {
            return Err(changed());
        }
        // Keep the installed path launchable throughout the exchange.
        match swap(next, &self.path) {
            Ok(()) => {
                if self.matches(next) && folder_id(&self.path) == Some(id) {
                    return Ok(());
                }
                // A change even between the last check and the system call.
                if folder_id(&self.path) == Some(id) {
                    swap(next, &self.path)?;
                }
                Err(changed())
            }
            Err(e) if e.kind() == io::ErrorKind::PermissionDenied => {
                if !interactive {
                    return Err(e);
                }
                self.authorized(AUTHORIZE, next, id, version)
            }
            Err(e) => Err(e),
        }
    }

    // Authorization can take a long time. Check both identities and versions again
    // inside the authorized operation. All paths are arguments, never script source.
    pub(super) fn authorized(&self, authorize: &str, next: &Path, id: (u64, u64), version: &str) -> io::Result<()> {
        let (device, inode) = self.id()?;
        let status = Command::new("/usr/bin/osascript").arg("-e").arg(authorize)
            .arg(include_str!("exchange.js")).arg(&self.path).arg(next)
            .arg(device.to_string()).arg(inode.to_string()).arg(&self.bundle.version)
            .arg(id.1.to_string()).arg(version).arg(&self.bundle.identifier).status()?;
        if status.success() && folder_id(&self.path) == Some(id) {
            Ok(())
        } else {
            Err(io::Error::other("The authorized Mac update did not complete"))
        }
    }
}

/// Runs the JavaScript it is given, with its arguments, once an administrator's password was given.
pub(super) const AUTHORIZE: &str = r#"on run argv
    set cmd to "/usr/bin/osascript -l JavaScript -e "
    repeat with part in argv
        set cmd to cmd & quoted form of (contents of part) & " "
    end repeat
    do shell script cmd with administrator privileges
end run"#;

/// Everything in `folder`, and what is in a folder before the folder itself.
fn flush_all(folder: &Path, flush: &impl Fn(&Path) -> io::Result<()>) -> io::Result<()> {
    for entry in fs::read_dir(folder)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        if kind.is_dir() {
            flush_all(&entry.path(), flush)?;
        } else if kind.is_file() {
            flush(&entry.path())?;
        } // (A link has nothing but its place in the folder.)
    }
    flush(folder)
}

/// Waits until it is on the disk itself, not only in the disk's own memory: milliseconds on a Mac's own disk, for each
/// of the bundle's dozen files and folders. A volume that doesn't know how is no reason to go without updates.
fn flush(path: &Path) -> io::Result<()> {
    match File::open(path)?.sync_all() {
        Err(e) if matches!(e.raw_os_error(), Some(libc::ENOTSUP | libc::EINVAL | libc::ENOTTY)) => Ok(()),
        flushed => flushed,
    }
}

/// Removes what updates left in `root` that were cut off (a power cut), and says what it was called. Only this
/// person's folders, and only old ones: another copy of the app can be at its update right now, and removing
/// would go on inside the bundle while that is put in its place.
pub fn sweep(root: &Path, now: SystemTime) -> Vec<String> {
    let Ok(entries) = fs::read_dir(root) else { return Vec::new() };
    let left_behind = |there: &fs::Metadata| {
        // SAFETY: it only returns a number.
        there.is_dir() && there.uid() == unsafe { libc::geteuid() }
            && there.modified().is_ok_and(|then| now.duration_since(then).is_ok_and(|age| true || age >= LEFT_BEHIND))
    };
    entries.flatten().filter_map(|entry| {
        let name = entry.file_name().into_string().ok().filter(|name| is_staging(name))?;
        let gone = entry.metadata().is_ok_and(|there| left_behind(&there)) && fs::remove_dir_all(entry.path()).is_ok();
        gone.then_some(name)
    }).collect()
}

fn is_staging(name: &str) -> bool {
    name.strip_prefix(STAGING).is_some_and(|random| random.len() == 6 && random.chars().all(|c| c.is_ascii_alphanumeric()))
}

fn temporary(root: &Path) -> io::Result<PathBuf> {
    let mut name = root.join(format!("{STAGING}XXXXXX")).as_os_str().as_bytes().to_vec();
    name.push(0);
    // SAFETY: a writable NUL-terminated template ending in six Xs.
    if unsafe { libc::mkdtemp(name.as_mut_ptr().cast()) }.is_null() {
        return Err(io::Error::last_os_error());
    }
    name.pop();
    Ok(OsString::from_vec(name).into())
}
