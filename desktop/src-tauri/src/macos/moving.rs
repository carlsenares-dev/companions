//! Moving the app into Applications, the way Mac apps do it. A release copy (`identity.rs`)
//! started from anywhere else (the disk image, Downloads, the Desktop) asks once, before any
//! companion appears: "Move Companions to your Applications folder?".
//!
//! - **Move to Applications:** the bundle is copied into `/Applications` (or `~/Applications`
//!   where `/Applications` can't be written), replacing an older copy there (it goes to the Bin),
//!   without the quarantine flag (the person opened this copy already, so Gatekeeper doesn't
//!   translocate the new one). The original goes to the Bin unless it is on a read-only volume
//!   (the disk image). Then this copy quits, and a small helper waits for it to be gone, ejects
//!   the disk image it came from (unless something else of it is still open: `hdiutil detach`
//!   without force) and opens the new copy, which is then the installed app. (Quitting first
//!   matters: while this copy runs it holds the single-instance lock, and the new one would only
//!   bring this one's settings to the front.) A copy translocated by Gatekeeper is copied from
//!   where it runs, and its original found through Security.framework (`place.rs`).
//! - **Not Now:** it runs from where it is, as the app, and never asks again
//!   (`desktop.moveAsked`); it updates itself only where it can (`identity.rs`).
//!
//! The app has no Dock icon, so it is activated for the question; afterwards the app you were in
//! gets the keyboard back. The `COMPANIONS_*` debug switches go along to the new copy.

use std::ffi::CString;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use objc2::MainThreadMarker;
use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn, NSApplication};
use objc2_foundation::{NSFileManager, NSString, NSURL};
use serde_json::{json, Value};

use super::place::{home, in_applications, Place};
use crate::identity::Identity;
use crate::settings::Settings;

/// Set (`true`) once the person said "Not Now".
pub const ASKED: &str = "desktop.moveAsked";

/// Asks, when this copy should (see the top of this file), and moves the app if the person
/// wants. True when it is moving: the caller quits the app right away (the copy in Applications
/// starts once this one is gone). Call on the main thread, before anything is on screen.
pub fn offer(identity: &Identity, settings: &Settings, log: &dyn Fn(Value)) -> bool {
    let (Some(mtm), Some(place)) = (MainThreadMarker::new(), Place::now()) else { return false };
    let home = home();
    if !identity.release() || in_applications(place.real(), home.as_deref()) || settings.get(ASKED).as_deref() == Some("true") {
        return false;
    }
    log(json!({ "kind": "move", "event": "ask", "place": describe(&place) }));
    let before = super::front_app();
    activate(mtm);
    if !ask(mtm, identity.name()) {
        log(json!({ "kind": "move", "event": "not now" }));
        let _ = settings.set(ASKED, "true");
        super::give_keyboard_back(before);
        return false;
    }
    let moved = move_into_applications(&place, home.as_deref(), log).and_then(|moved| {
        relaunch(&moved.app, moved.eject.as_deref()).map_err(|e| format!("the new copy could not be started: {e}"))?;
        Ok(moved)
    });
    match moved {
        Ok(moved) => {
            log(json!({ "kind": "move", "event": "moved", "to": moved.app, "eject": moved.eject }));
            true
        }
        Err(problem) => {
            log(json!({ "kind": "move", "event": "failed", "problem": problem }));
            crate::complain(std::io::stderr(), format_args!("moving to Applications failed: {problem}"));
            tell_failure(mtm, identity.name(), &problem);
            super::give_keyboard_back(before);
            false
        }
    }
}

fn describe(place: &Place) -> Value {
    json!({
        "bundle": place.bundle, "original": place.original, "translocated": place.translocated,
        "read_only": place.read_only, "volume": place.volume,
    })
}

fn activate(mtm: MainThreadMarker) {
    // The app was just opened by the person (Finder, the disk image), so it may come forward.
    #[allow(deprecated)]
    NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
}

/// The question; true for "Move to Applications" (also Return), false for "Not Now" (also Esc).
fn ask(mtm: MainThreadMarker, name: &str) -> bool {
    let alert = NSAlert::new(mtm);
    alert.setMessageText(&NSString::from_str(&format!("Move {name} to your Applications folder?")));
    alert.setInformativeText(&NSString::from_str(&format!(
        "{name} then starts from there and keeps itself up to date."
    )));
    alert.addButtonWithTitle(&NSString::from_str("Move to Applications"));
    alert.addButtonWithTitle(&NSString::from_str("Not Now"));
    alert.runModal() == NSAlertFirstButtonReturn
}

fn tell_failure(mtm: MainThreadMarker, name: &str, problem: &str) {
    let alert = NSAlert::new(mtm);
    alert.setMessageText(&NSString::from_str(&format!("{name} could not be moved to Applications")));
    alert.setInformativeText(&NSString::from_str(&format!(
        "It keeps running from where it is. You can drag it into Applications yourself.\n\n{problem}"
    )));
    alert.addButtonWithTitle(&NSString::from_str("OK"));
    alert.runModal();
}

/// Where the moved app is, and the disk image to eject once this copy is gone.
struct Moved {
    app: PathBuf,
    eject: Option<PathBuf>,
}

fn move_into_applications(place: &Place, home: Option<&Path>, log: &dyn Fn(Value)) -> Result<Moved, String> {
    let name = place.real().file_name().ok_or("the app has no name")?;
    let folder = applications_folder(home)?;
    let app = folder.join(name);
    if app.exists() {
        // An older copy (not running: a running one would have taken this launch over).
        trash(&app).map_err(|e| format!("{} could not be replaced: {e}", app.display()))?;
        log(json!({ "kind": "move", "event": "replaced", "old": app }));
    }
    let copied = Command::new("/usr/bin/ditto")
        .arg(&place.bundle)
        .arg(&app)
        .output()
        .map_err(|e| format!("ditto: {e}"))?;
    if !copied.status.success() {
        return Err(format!("copying to {} failed: {}", app.display(), String::from_utf8_lossy(&copied.stderr).trim()));
    }
    // Opened by the person already: no quarantine (and so no translocation) for the new copy.
    let _ = Command::new("/usr/bin/xattr").args(["-dr", "com.apple.quarantine"]).arg(&app).output();
    if !place.read_only {
        if let Some(original) = &place.original {
            match trash(original) {
                Ok(()) => log(json!({ "kind": "move", "event": "original to the Bin", "original": original })),
                Err(e) => log(json!({ "kind": "move", "event": "original kept", "original": original, "problem": e })),
            }
        }
    }
    let eject = place.volume.clone().filter(|v| place.read_only && is_disk_image(v));
    Ok(Moved { app, eject })
}

/// `/Applications` where it can be written (an administrator's account), else `~/Applications`.
fn applications_folder(home: Option<&Path>) -> Result<PathBuf, String> {
    if writable(Path::new("/Applications")) {
        return Ok(PathBuf::from("/Applications"));
    }
    let mine = home.ok_or("no home folder")?.join("Applications");
    std::fs::create_dir_all(&mine).map_err(|e| format!("{}: {e}", mine.display()))?;
    Ok(mine)
}

fn writable(path: &Path) -> bool {
    let Ok(c_path) = CString::new(path.as_os_str().as_bytes()) else { return false };
    // SAFETY: a valid C string.
    unsafe { libc::access(c_path.as_ptr(), libc::W_OK) == 0 }
}

/// Into the Bin (Finder can put it back).
fn trash(path: &Path) -> Result<(), String> {
    let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
    NSFileManager::defaultManager().trashItemAtURL_resultingItemURL_error(&url, None).map_err(|e| e.localizedDescription().to_string())
}

/// Whether `volume` is a mounted disk image (`hdiutil info` lists its mount point).
fn is_disk_image(volume: &Path) -> bool {
    let Ok(info) = Command::new("/usr/bin/hdiutil").arg("info").output() else { return false };
    let mount = volume.to_string_lossy();
    String::from_utf8_lossy(&info.stdout).lines().any(|line| line.rsplit('\t').next() == Some(mount.as_ref()))
}

/// Waits for this process to end (at most 30 s), ejects `eject` if given, then opens `app`
/// through Launch Services (as a double-click would), passing the debug switches along.
const HELPER: &str = r#"pid=$1 app=$2 image=$3
shift 3
n=0
while /bin/kill -0 "$pid" 2>/dev/null && [ "$n" -lt 150 ]; do /bin/sleep 0.2; n=$((n + 1)); done
if [ -n "$image" ]; then /usr/bin/hdiutil detach "$image" -quiet; fi
exec /usr/bin/open "$@" "$app""#;

fn relaunch(app: &Path, eject: Option<&Path>) -> std::io::Result<()> {
    let mut helper = Command::new("/bin/sh");
    helper.arg("-c").arg(HELPER).arg("companions-move").arg(std::process::id().to_string()).arg(app);
    helper.arg(eject.map(Path::as_os_str).unwrap_or_default());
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
