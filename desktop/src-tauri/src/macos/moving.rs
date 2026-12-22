//! Moving the app into Applications, the way Mac apps do it. A release copy (`identity.rs`)
//! started from anywhere else (the disk image, Downloads, the Desktop) asks once, before any
//! companion appears: "Move Companions to your Applications folder?".
//!
//! - **Move to Applications:** a copy of the bundle gets into `/Applications` (or `~/Applications`
//!   where `/Applications` can't be written) as "Companions.app", without the quarantine flag (the
//!   person opened this copy already, so Gatekeeper doesn't translocate the new one). An older
//!   Companions there goes to the Bin; the same version or a newer one stays and is the one to
//!   start; anything else is left alone (`installing.rs`). Then this copy quits, the one in
//!   Applications starts, and only when it runs the original goes to the Bin, unless it is on a
//!   read-only volume (the disk image, which is ejected instead). If it doesn't start, this copy
//!   comes back and says so (`handover.rs`). A copy translocated by Gatekeeper is copied from
//!   where it runs, and its original found through Security.framework (`place.rs`).
//! - **Not Now:** it runs from where it is, as the app, and never asks again
//!   (`desktop.moveAsked`); it updates itself only where it can (`identity.rs`).
//!
//! The app has no Dock icon, so it is activated for the question; afterwards the app you were in
//! gets the keyboard back. The `COMPANIONS_*` debug switches go along to the new copy.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc;
use std::time::Duration;

use objc2::MainThreadMarker;
use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn, NSApplication};
use objc2_foundation::NSString;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use super::handover::{self, Handover, Part};
use super::installing::{self, Hands, Mac, Outcome, Why};
use super::place::{home, in_applications, Place};
use crate::identity::Identity;
use crate::overlay::Overlays;
use crate::settings::Settings;

/// Set (`true`) once the person said "Not Now".
pub const ASKED: &str = "desktop.moveAsked";

/// The copy in Applications has started when its companions are up and it has gone on running this long.
const STARTED: Duration = Duration::from_secs(3);

/// Asks, when this copy should (see the top of this file), and moves the app if the person
/// wants. True when it is moving: the caller quits the app right away (the copy in Applications
/// starts once this one is gone). `dir` is where the settings are. Call on the main thread, before
/// anything is on screen.
pub fn offer(identity: &Identity, settings: &Settings, dir: &Path, log: &dyn Fn(Value)) -> bool {
    let (Some(mtm), Some(place)) = (MainThreadMarker::new(), Place::now()) else { return false };
    if !identity.release() {
        return false;
    }
    match Handover::read(dir).map(|note| note.part(place.real())) {
        // `arrived` sees to it, once everything runs.
        Some(Part::New) => return false,
        Some(Part::Old) => {
            log(json!({ "kind": "move", "event": "failed", "problem": "the copy in Applications didn't start" }));
            Handover::end(dir);
            in_front(mtm, || tell_not_started(mtm, identity.name()));
            return false;
        }
        Some(Part::None) => {
            Handover::end(dir);
        }
        None => {}
    }
    let home = home();
    if in_applications(place.real(), home.as_deref()) || settings.get(ASKED).as_deref() == Some("true") {
        return false;
    }
    log(json!({ "kind": "move", "event": "ask", "place": describe(&place) }));
    in_front(mtm, || {
        if ask(mtm, identity.name()) {
            return move_into_applications(mtm, identity.name(), &place, home.as_deref(), dir, log);
        }
        log(json!({ "kind": "move", "event": "not now" }));
        let _ = settings.set(ASKED, "true");
        false
    })
}

/// Comes to the front for a question; unless it answers true (the app quits), the app you were in gets
/// the keyboard back.
fn in_front(mtm: MainThreadMarker, question: impl FnOnce() -> bool) -> bool {
    let before = super::front_app();
    activate(mtm);
    let quits = question();
    if !quits {
        super::give_keyboard_back(before);
    }
    quits
}

/// True when the copy in Applications is about to start.
fn move_into_applications(mtm: MainThreadMarker, name: &str, place: &Place, home: Option<&Path>, dir: &Path, log: &dyn Fn(Value)) -> bool {
    let failed = |problem: &str| {
        log(json!({ "kind": "move", "event": "failed", "problem": problem }));
        crate::complain(std::io::stderr(), format_args!("moving to Applications failed: {problem}"));
    };
    // Always under the app's own name, so "Companions 2.app" doesn't end up beside the installed one.
    let folders: Vec<PathBuf> = [Some(PathBuf::from("/Applications")), home.map(|home| home.join("Applications"))].into_iter().flatten().collect();
    let (app, outcome) = match installing::install(&Mac, &place.bundle, &format!("{name}.app"), &folders) {
        Ok(done) => done,
        Err(problem) => {
            failed(&problem);
            return tell(mtm, &format!("{name} could not be moved to Applications"), &format!("{STAYS} You can drag it into Applications yourself.\n\n{problem}"));
        }
    };
    log(json!({ "kind": "move", "event": "in place", "app": app, "outcome": format!("{outcome:?}") }));
    match &outcome {
        Outcome::Left(why) => {
            return tell(mtm, &format!("{name} could not be moved to Applications"), &format!("{} {STAYS}", left(*why, name)));
        }
        Outcome::Newer(version) => {
            tell(mtm, &format!("A newer {name} is already in Applications"), &format!("Version {version} is there. It opens now."));
        }
        Outcome::Put | Outcome::Replaced { .. } | Outcome::Same => {}
    }
    let handover = Handover {
        from: place.real().to_path_buf(),
        to: app,
        bin: place.original.as_deref().filter(|_| !place.read_only).and_then(handover::folder_id),
    };
    let eject = place.volume.as_deref().filter(|volume| place.read_only && is_disk_image(volume));
    let started = handover.write(dir).and_then(|()| handover::start(&handover, dir, eject).map_err(|e| e.to_string()));
    if let Err(problem) = started {
        Handover::end(dir);
        failed(&problem);
        return tell_not_started(mtm, name);
    }
    log(json!({ "kind": "move", "event": "moving", "to": handover.to, "eject": eject }));
    true
}

/// From the end of the app's setup: if this is the copy in Applications that a move waits for, it says so
/// once it has really started, and the copy it came from goes to the Bin.
pub fn arrived(app: &AppHandle, dir: &Path) {
    let identity = app.state::<Identity>();
    let Some(note) = Handover::read(dir).filter(|_| identity.release()) else { return };
    if !Place::now().is_some_and(|place| note.part(place.real()) == Part::New) {
        return;
    }
    let (app, dir) = (app.clone(), dir.to_path_buf());
    // (Without the thread the note stays, and the old copy comes back.)
    let _ = std::thread::Builder::new().name("companions-moved".into()).spawn(move || {
        std::thread::sleep(STARTED);
        // The app's main thread still does its work.
        let (runs, running) = mpsc::channel();
        let asked = app.run_on_main_thread(move || {
            let _ = runs.send(());
        });
        if asked.is_err() || running.recv().is_err() {
            return;
        }
        let log = app.state::<Overlays>().logger();
        // First the note: if this is cut off, there is a copy too many and not one too few.
        if !Handover::end(&dir) {
            log(json!({ "kind": "move", "event": "arrived", "problem": "the note about the move can't be removed" }));
            return;
        }
        let bins = note.bins();
        let problem = if bins { Mac.bin(&note.from).err() } else { None };
        log(json!({ "kind": "move", "event": "arrived", "from": note.from, "to_the_bin": bins, "error": problem }));
    });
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

const STAYS: &str = "This copy keeps running from where it is.";

/// Why what is in Applications was left alone.
fn left(why: Why, name: &str) -> String {
    match why {
        Why::AnotherApp => format!("There is another app called {name} in it, which was left alone."),
        Why::Unreadable => format!("There is a {name} in it that can't be read, which was left alone."),
        Why::Running => format!("The {name} in it is older, but it is open, maybe in another account. Quit it there, then open this one again."),
    }
}

fn tell_not_started(mtm: MainThreadMarker, name: &str) -> bool {
    tell(mtm, &format!("{name} didn't start from Applications"), &format!("{STAYS} Try to open the one in Applications yourself."))
}

/// Says something, with OK. Always false: the app doesn't quit for it.
fn tell(mtm: MainThreadMarker, title: &str, text: &str) -> bool {
    let alert = NSAlert::new(mtm);
    alert.setMessageText(&NSString::from_str(title));
    alert.setInformativeText(&NSString::from_str(text));
    alert.addButtonWithTitle(&NSString::from_str("OK"));
    alert.runModal();
    false
}

/// Whether `volume` is a mounted disk image (`hdiutil info` lists its mount point).
fn is_disk_image(volume: &Path) -> bool {
    let Ok(info) = Command::new("/usr/bin/hdiutil").arg("info").output() else { return false };
    let mount = volume.to_string_lossy();
    String::from_utf8_lossy(&info.stdout).lines().any(|line| line.rsplit('\t').next() == Some(mount.as_ref()))
}
