//! Where this copy runs from (`identity.rs`, `moving.rs`): its app bundle and identifier, and
//! whether that bundle is the build output, in Applications, on a read-only volume (a disk
//! image) or translocated: Gatekeeper runs a quarantined app that wasn't moved by Finder from a
//! random read-only folder (`/private/var/folders/.../AppTranslocation/<random>/d/`), so it can't
//! tell where it really is without asking Security.framework.

use std::ffi::{c_void, CStr, CString};
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use objc2::rc::Retained;
use objc2_foundation::{NSBundle, NSString, NSURL};

/// The app bundle this copy runs from (`.../Companions.app`), or None for a bare executable
/// (`target/debug/companions`).
pub fn app_bundle() -> Option<PathBuf> {
    bundle_of(&std::env::current_exe().ok()?)
}

/// `<bundle>.app/Contents/MacOS/<executable>` gives the bundle.
fn bundle_of(exe: &Path) -> Option<PathBuf> {
    let macos = exe.parent()?;
    let contents = macos.parent()?;
    let bundle = contents.parent()?;
    let is_bundle = macos.file_name()? == "MacOS"
        && contents.file_name()? == "Contents"
        && bundle.extension().is_some_and(|e| e.eq_ignore_ascii_case("app"));
    is_bundle.then(|| bundle.to_path_buf())
}

/// The running bundle's identifier (`CFBundleIdentifier` in its Info.plist).
pub fn bundle_identifier() -> Option<String> {
    NSBundle::mainBundle().bundleIdentifier().map(|id| id.to_string())
}

/// Where the running bundle is.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Place {
    /// The bundle as it runs (a translocated one at Gatekeeper's random path).
    pub bundle: PathBuf,
    /// Where it really is: the same, or the original of a translocated bundle. None when it is
    /// translocated and Security.framework didn't say from where.
    pub original: Option<PathBuf>,
    pub translocated: bool,
    /// Its volume is mounted read-only (a disk image): it can't be replaced or removed there.
    pub read_only: bool,
    /// That volume's mount point (`/Volumes/Companions` for a disk image).
    pub volume: Option<PathBuf>,
}

impl Place {
    /// The running bundle's place, or None for a bare executable.
    pub fn now() -> Option<Place> {
        let bundle = app_bundle()?;
        let (translocated, original) = match translocation(&bundle) {
            Translocation::No => (false, Some(bundle.clone())),
            Translocation::From(original) => (true, Some(original)),
            Translocation::Unknown => (true, None),
        };
        let seen = original.as_deref().unwrap_or(&bundle);
        let (read_only, volume) = volume_of(seen).map_or((false, None), |(ro, mount)| (ro, Some(mount)));
        Some(Place { bundle, original, translocated, read_only, volume })
    }

    /// Where it really is, as well as it is known.
    pub fn real(&self) -> &Path {
        self.original.as_deref().unwrap_or(&self.bundle)
    }

    /// It can replace itself there (an update): not translocated, not on a read-only volume.
    pub fn replaceable(&self) -> bool {
        !self.translocated && !self.read_only
    }
}

/// Whether putting another bundle in this app's place (an update) takes an administrator's password:
/// somebody else put it there, or its folder is somebody else's.
pub fn replacing_needs_password() -> bool {
    app_bundle().is_some_and(|bundle| !is_ours(&bundle))
}

/// Whether this person can move the bundle away: that takes the right to write in its folder and,
/// since it gets another folder, in the bundle itself.
fn is_ours(bundle: &Path) -> bool {
    writable(bundle) && bundle.parent().is_some_and(writable)
}

pub fn writable(path: &Path) -> bool {
    let Ok(c_path) = CString::new(path.as_os_str().as_bytes()) else { return false };
    // SAFETY: a valid C string.
    unsafe { libc::access(c_path.as_ptr(), libc::W_OK) == 0 }
}

/// The build output, never a copy anyone installed: a bundle in Tauri's `bundle/macos/` folder
/// (wherever `CARGO_TARGET_DIR` points) or anywhere under a folder named `target`.
pub fn is_build_output(bundle: &Path) -> bool {
    let parent = bundle.parent();
    let in_bundle_folder = parent.and_then(Path::file_name).is_some_and(|n| n == "macos")
        && parent.and_then(Path::parent).and_then(Path::file_name).is_some_and(|n| n == "bundle");
    in_bundle_folder || bundle.components().any(|c| c.as_os_str() == "target")
}

/// In `/Applications` or `~/Applications` (`home`), or a folder in them.
pub fn in_applications(path: &Path, home: Option<&Path>) -> bool {
    path.starts_with("/Applications") || home.is_some_and(|h| path.starts_with(h.join("Applications")))
}

/// The home folder (`$HOME`).
pub fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").filter(|h| !h.is_empty()).map(PathBuf::from)
}

enum Translocation {
    No,
    From(PathBuf),
    /// Translocated, but from where is unknown (Security.framework's functions are missing).
    Unknown,
}

/// `SecTranslocateIsTranslocatedURL(url, &is, &error)` and
/// `SecTranslocateCreateOriginalPathForURL(url, &error)`: exported by Security.framework since
/// macOS 10.12 but not in its public headers, so they are looked up when needed (LetsMove does
/// the same); a missing one leaves the path test below.
type IsTranslocated = unsafe extern "C" fn(*const c_void, *mut bool, *mut *mut c_void) -> bool;
type OriginalPath = unsafe extern "C" fn(*const c_void, *mut *mut c_void) -> *const c_void;

fn security(symbol: &CStr) -> Option<*mut c_void> {
    const SECURITY: &CStr = c"/System/Library/Frameworks/Security.framework/Security";
    // SAFETY: loading a system framework (already loaded by AppKit) and looking up a symbol.
    let found = unsafe {
        let handle = libc::dlopen(SECURITY.as_ptr(), libc::RTLD_LAZY);
        if handle.is_null() {
            return None;
        }
        libc::dlsym(handle, symbol.as_ptr())
    };
    (!found.is_null()).then_some(found)
}

fn translocation(bundle: &Path) -> Translocation {
    let by_path = bundle.to_string_lossy().contains("/AppTranslocation/");
    let (Some(is), Some(original)) =
        (security(c"SecTranslocateIsTranslocatedURL"), security(c"SecTranslocateCreateOriginalPathForURL"))
    else {
        return if by_path { Translocation::Unknown } else { Translocation::No };
    };
    // SAFETY: the functions' C signatures (above); the URL is a file NSURL, toll-free bridged to
    // CFURLRef and alive for the calls; the returned URL follows the Create rule (ours to release).
    unsafe {
        let is: IsTranslocated = std::mem::transmute(is);
        let original: OriginalPath = std::mem::transmute(original);
        let url = NSURL::fileURLWithPath(&NSString::from_str(&bundle.to_string_lossy()));
        let url_ptr = Retained::as_ptr(&url).cast::<c_void>();
        let mut translocated = false;
        if !is(url_ptr, &mut translocated, std::ptr::null_mut()) || !translocated {
            return if by_path { Translocation::Unknown } else { Translocation::No };
        }
        let found = original(url_ptr, std::ptr::null_mut());
        match Retained::from_raw(found.cast_mut().cast::<NSURL>()).and_then(|u| u.path()) {
            Some(path) => Translocation::From(PathBuf::from(path.to_string())),
            None => Translocation::Unknown,
        }
    }
}

/// Whether `path`'s volume is mounted read-only, and its mount point.
fn volume_of(path: &Path) -> Option<(bool, PathBuf)> {
    let c_path = CString::new(path.as_os_str().as_bytes()).ok()?;
    // SAFETY: a zeroed statfs for the call to fill, and a valid C string.
    let mut fs: libc::statfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statfs(c_path.as_ptr(), &mut fs) } != 0 {
        return None;
    }
    // SAFETY: the kernel writes a NUL-terminated mount point into the array.
    let mount = unsafe { CStr::from_ptr(fs.f_mntonname.as_ptr()) };
    let read_only = fs.f_flags & libc::MNT_RDONLY as u32 != 0;
    Some((read_only, PathBuf::from(std::ffi::OsStr::from_bytes(mount.to_bytes()))))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::macos::installing::Hands;

    #[test]
    fn only_an_executable_inside_an_app_bundle_has_one() {
        let bundle = bundle_of(Path::new("/Applications/Companions.app/Contents/MacOS/companions"));
        assert_eq!(bundle.as_deref(), Some(Path::new("/Applications/Companions.app")));
        assert_eq!(bundle_of(Path::new("/Users/me/companions/desktop/src-tauri/target/debug/companions")), None);
        assert_eq!(bundle_of(Path::new("/Applications/Companions/Contents/MacOS/companions")), None);
    }

    #[test]
    fn the_build_output_is_told_apart() {
        let output = |p: &str| is_build_output(Path::new(p));
        assert!(output("/Users/me/companions/desktop/src-tauri/target/debug/bundle/macos/Companions.app"));
        assert!(output("/Users/me/companions/desktop/src-tauri/target/universal-apple-darwin/release/bundle/macos/Companions.app"));
        assert!(output("/Users/me/cargo-out/release/bundle/macos/Companions.app"), "CARGO_TARGET_DIR elsewhere");
        assert!(!output("/Applications/Companions.app"));
        assert!(!output("/Volumes/Companions/Companions.app"));
        assert!(!output("/Users/me/Downloads/Companions.app"));
        assert!(!output("/Users/me/targets/Companions.app"), "whole folder names only");
    }

    #[test]
    fn applications_are_the_two_folders_and_folders_in_them() {
        let home = Some(Path::new("/Users/me"));
        let inside = |p: &str| in_applications(Path::new(p), home);
        assert!(inside("/Applications/Companions.app"));
        assert!(inside("/Users/me/Applications/Companions.app"));
        assert!(inside("/Applications/Games/Companions.app"));
        assert!(!inside("/ApplicationsOld/Companions.app"));
        assert!(!inside("/Volumes/Companions/Companions.app"));
        assert!(!inside("/Users/me/Downloads/Companions.app"));
        assert!(!in_applications(Path::new("/Users/me/Applications/Companions.app"), None));
    }

    #[test]
    fn an_app_somebody_else_put_there_needs_a_password() {
        // SAFETY: it only returns a number.
        if unsafe { libc::geteuid() } == 0 {
            return; // (root can write everywhere)
        }
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("companions-place-{}", std::process::id()));
        let bundle = dir.join("Applications/Companions.app");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&bundle).unwrap();
        std::fs::create_dir_all(dir.join("new")).unwrap();
        let mode = |path: &Path, mode: u32| std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)).unwrap();
        // What the plugin does with the new bundle, which is in another folder.
        let swaps = || crate::macos::installing::Mac.swap(&dir.join("new"), &bundle);
        assert!(is_ours(&bundle) && swaps().is_ok());
        mode(&bundle, 0o555);
        assert!(!is_ours(&bundle), "somebody else's bundle in a folder that is everybody's");
        assert_eq!(swaps().unwrap_err().kind(), std::io::ErrorKind::PermissionDenied, "the system sees it the same way");
        mode(&bundle, 0o755);
        mode(&dir.join("Applications"), 0o555);
        assert!(!is_ours(&bundle), "somebody else's folder");
        assert_eq!(swaps().unwrap_err().kind(), std::io::ErrorKind::PermissionDenied);
        mode(&dir.join("Applications"), 0o755);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(!is_ours(&bundle), "it is gone");
    }

    #[test]
    fn a_folder_on_the_system_volume_is_not_translocated_and_the_root_is_read_only() {
        // The test binary itself is no bundle; these are real answers from the system.
        assert!(matches!(translocation(Path::new("/Applications/Safari.app")), Translocation::No));
        assert!(security(c"SecTranslocateIsTranslocatedURL").is_some(), "Security.framework still has it");
        let (read_only, mount) = volume_of(Path::new("/System")).unwrap();
        assert!(read_only, "the sealed system volume");
        assert_eq!(mount, Path::new("/"));
        let (read_only, _) = volume_of(&std::env::temp_dir()).unwrap();
        assert!(!read_only);
    }
}
