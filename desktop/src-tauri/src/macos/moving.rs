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
//! The app has no Dock icon then, so it is activated for the question; afterwards the app you were in
//! gets the keyboard back. The `COMPANIONS_*` debug switches go along to the new copy.
//!
//! What it says is in the app's language (`texts.rs`); no page is there yet.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::MainThreadMarker;
use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn};
use objc2_foundation::NSString;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use super::front;
use super::handover::{self, Handover, Part};
use super::installing::{self, Hands, Mac, Outcome, Problem, Reason, Why};
use super::place::{home, in_applications, Place};
use crate::identity::Identity;
use crate::overlay::Overlays;
use crate::settings::Settings;
use crate::texts::{self, Language, Text};
use crate::updater::main_thread_answers;

/// Set (`true`) once the person said "Not Now".
pub const ASKED: &str = "desktop.moveAsked";

/// Give the app at least this long to settle, and leave time for the helper's one-minute fallback.
const STARTED: Duration = Duration::from_secs(3);
const WAIT_FOR_PAGE: Duration = Duration::from_secs(50);

/// Asks, when this copy should (see the top of this file), and moves the app if the person
/// wants. True when it is moving: the caller quits the app right away (the copy in Applications
/// starts once this one is gone). `dir` is where the settings are. Call on the main thread, before
/// anything is on screen.
pub fn offer(identity: &Identity, settings: &Settings, dir: &Path, log: &dyn Fn(Value)) -> bool {
    let (Some(mtm), Some(place)) = (MainThreadMarker::new(), Place::now()) else { return false };
    if !identity.release() {
        return false;
    }
    let says = Says { language: Language::now(settings), name: identity.name() };
    match Handover::read(dir).map(|note| note.part(place.real())) {
        // `arrived` sees to it, once everything runs.
        Some(Part::New) => return false,
        Some(Part::Old) => {
            log(json!({ "kind": "move", "event": "failed", "problem": "the copy in Applications didn't start" }));
            Handover::end(dir);
            in_front(mtm, || tell(mtm, &says.not_started()));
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
        if ask(mtm, &says) {
            return move_into_applications(mtm, &says, &place, home.as_deref(), dir, log);
        }
        log(json!({ "kind": "move", "event": "not now" }));
        let _ = settings.set(ASKED, "true");
        false
    })
}

/// Comes to the front for a question; unless it answers true (the app quits), the app you were in gets
/// the keyboard back.
fn in_front(mtm: MainThreadMarker, question: impl FnOnce() -> bool) -> bool {
    let before = front::front_app();
    // The app was just opened by the person (Finder, the disk image), so it may come forward.
    front::activate(mtm);
    let quits = question();
    if !quits {
        front::give_keyboard_back(before);
    }
    quits
}

/// True when the copy in Applications is about to start.
fn move_into_applications(mtm: MainThreadMarker, says: &Says, place: &Place, home: Option<&Path>, dir: &Path, log: &dyn Fn(Value)) -> bool {
    let failed = |problem: &str| {
        log(json!({ "kind": "move", "event": "failed", "problem": problem }));
        crate::complain(std::io::stderr(), format_args!("moving to Applications failed: {problem}"));
    };
    // Always under the app's own name, so "Companions 2.app" doesn't end up beside the installed one.
    let folders: Vec<PathBuf> = [Some(PathBuf::from("/Applications")), home.map(|home| home.join("Applications"))].into_iter().flatten().collect();
    let (app, outcome) = match installing::install(&Mac, &place.bundle, &format!("{}.app", says.name), &folders) {
        Ok(done) => done,
        Err(Problem { reason, said }) => {
            failed(&said);
            return tell(mtm, &says.failed(reason));
        }
    };
    log(json!({ "kind": "move", "event": "in place", "app": app, "outcome": format!("{outcome:?}") }));
    match &outcome {
        Outcome::Left(why) => {
            return tell(mtm, &says.left(*why));
        }
        Outcome::Newer(version) => {
            tell(mtm, &says.newer(version));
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
        return tell(mtm, &says.not_started());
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
        let deadline = Instant::now() + WAIT_FOR_PAGE;
        std::thread::sleep(STARTED);
        let overlays = app.state::<Overlays>();
        while !overlays.ready_after_move() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(200));
        }
        if Instant::now() >= deadline || !main_thread_answers(|answer| app.run_on_main_thread(answer)) {
            return;
        }
        let log = overlays.logger();
        // First the note: if this is cut off, there is a copy too many and not one too few.
        match note.confirm(&dir, Instant::now() < deadline && overlays.ready_after_move()) {
            Ok(true) => {}
            Ok(false) => return,
            Err(e) => {
                log(json!({ "kind": "move", "event": "arrived", "problem": e.to_string() }));
                return;
            }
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

/// The question; true for "Move to Applications" (also Return), false for "Not Now" (also Esc).
fn ask(mtm: MainThreadMarker, says: &Says) -> bool {
    let alert = alert(mtm, &says.question());
    alert.addButtonWithTitle(&NSString::from_str(&says.say(texts::MOVE_YES)));
    alert.addButtonWithTitle(&NSString::from_str(&says.say(texts::MOVE_NO)));
    alert.runModal() == NSAlertFirstButtonReturn
}

/// A message: its title, the text under it, and OK's.
#[derive(Debug)]
struct Message {
    title: String,
    text: String,
    ok: String,
}

/// What it says, in the app's language and with the app's name.
struct Says<'a> {
    language: Language,
    name: &'a str,
}

impl Says<'_> {
    fn say(&self, text: Text) -> String {
        self.language.say(text, &[("name", self.name)])
    }

    fn message(&self, title: Text, text: Text) -> Message {
        Message { title: self.say(title), text: self.say(text), ok: self.say(texts::OK) }
    }

    fn question(&self) -> Message {
        self.message(texts::MOVE_ASK, texts::MOVE_WHY)
    }

    /// (What the system says of it is in the log: it is in English.)
    fn failed(&self, reason: Reason) -> Message {
        let text = match reason {
            Reason::NoRights => texts::MOVE_NO_RIGHTS,
            Reason::NoSpace => texts::MOVE_NO_SPACE,
            Reason::Gone => texts::MOVE_GONE,
            Reason::Other => texts::MOVE_BY_HAND,
        };
        self.message(texts::MOVE_FAILED, text)
    }

    /// Why what is in Applications was left alone.
    fn left(&self, why: Why) -> Message {
        let text = match why {
            Why::AnotherApp => texts::MOVE_ANOTHER_APP,
            Why::Unreadable => texts::MOVE_UNREADABLE,
            Why::Running => texts::MOVE_RUNNING,
        };
        self.message(texts::MOVE_FAILED, text)
    }

    fn newer(&self, version: &str) -> Message {
        let text = self.language.say(texts::MOVE_NEWER_OPENS, &[("version", version)]);
        Message { text, ..self.message(texts::MOVE_NEWER, texts::MOVE_NEWER_OPENS) }
    }

    fn not_started(&self) -> Message {
        self.message(texts::MOVE_NOT_STARTED, texts::MOVE_OPEN_IT)
    }
}

fn alert(mtm: MainThreadMarker, message: &Message) -> Retained<NSAlert> {
    let alert = NSAlert::new(mtm);
    alert.setMessageText(&NSString::from_str(&message.title));
    alert.setInformativeText(&NSString::from_str(&message.text));
    alert
}

/// Says something, with OK. Always false: the app doesn't quit for it.
fn tell(mtm: MainThreadMarker, message: &Message) -> bool {
    let alert = alert(mtm, message);
    alert.addButtonWithTitle(&NSString::from_str(&message.ok));
    alert.runModal();
    false
}

pub fn tell_update_failed(app: &AppHandle, version: &str) {
    let language = Language::now(&app.state::<Settings>());
    let message = Message {
        title: language.say(texts::UPDATE_FAILED, &[("version", version)]),
        text: String::new(),
        ok: language.say(texts::OK, &[]),
    };
    let _ = app.run_on_main_thread(move || {
        if let Some(mtm) = MainThreadMarker::new() {
            in_front(mtm, || tell(mtm, &message));
        }
    });
}

/// Whether `volume` is a mounted disk image (`hdiutil info` lists its mount point).
fn is_disk_image(volume: &Path) -> bool {
    let Ok(info) = Command::new("/usr/bin/hdiutil").arg("info").output() else { return false };
    let mount = volume.to_string_lossy();
    String::from_utf8_lossy(&info.stdout).lines().any(|line| line.rsplit('\t').next() == Some(mount.as_ref()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::texts::testing::{language, languages};

    fn messages(says: &Says) -> Vec<Message> {
        let left = [Why::AnotherApp, Why::Unreadable, Why::Running].map(|why| says.left(why));
        let failed = [Reason::NoRights, Reason::NoSpace, Reason::Gone, Reason::Other].map(|reason| says.failed(reason));
        [says.question(), says.newer("1.2.3"), says.not_started()].into_iter().chain(left).chain(failed).collect()
    }

    #[test]
    fn every_message_is_whole_in_every_language() {
        let english: Vec<String> = messages(&Says { language: language("en"), name: "Companions" }).into_iter().map(|m| m.text).collect();
        for language in languages() {
            let says = Says { language, name: "Companions" };
            for (n, message) in messages(&says).into_iter().enumerate() {
                assert!(message.title.contains("Companions"), "{language:?}: {message:?}");
                assert!(!message.text.trim().is_empty() && !message.ok.trim().is_empty(), "{language:?}: {message:?}");
                assert!(!message.title.contains('{') && !message.text.contains('{'), "{language:?}: {message:?}");
                assert!(language == crate::texts::testing::language("en") || message.text != english[n], "{language:?} says it in English: {message:?}");
            }
            assert!(says.newer("1.2.3").text.contains("1.2.3"));
        }
    }

    #[test]
    fn the_question_names_the_folder_as_the_system_does() {
        let german = Says { language: language("de"), name: "Companions" };
        assert_eq!(german.question().title, "Companions in den Ordner „Programme“ bewegen?");
        assert_eq!((german.say(texts::MOVE_YES), german.say(texts::MOVE_NO)), ("In „Programme“ bewegen".into(), "Jetzt nicht".into()));
        let english = Says { language: language("en"), name: "Companions" };
        assert_eq!(english.question().title, "Move Companions to your Applications folder?");
        assert!(english.not_started().text.contains("move it to the Bin"), "not only: open the same one again");
    }
}
