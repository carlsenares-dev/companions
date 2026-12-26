//! The Accessibility permission (System Settings > Privacy & Security > Accessibility). With it,
//! companions also find spots inside apps on a Mac: icons, boxes and the ends of lines (the reader
//! in `system/macos/` reads nothing without it, and starts by itself once it is given). The app
//! works without it (window tops and the Dock) and never asks at start. It asks in two places,
//! both in plain words:
//!
//! - **The settings window's row** "Icons and text in apps" (`app/access.js`). Its "Allow…" asks
//!   macOS, which shows its own dialog ("Companions would like to control this computer using
//!   accessibility features", with Open System Settings and Deny). macOS shows that dialog only
//!   while the app has never been asked; when it doesn't come, System Settings opens at the
//!   Accessibility list instead, where Companions is listed. After a press the row's button opens
//!   System Settings there; once allowed, the row says so and links there to change it. It follows
//!   the permission live: the page asks about once a second while the window is open.
//! - **Once, a while after the companions appear** (`OFFER_AFTER`), a companion on the primary
//!   monitor offers it in a speech bubble (`OFFER`); a click on it opens the settings window at
//!   that row (`PART`). Only while the permission isn't given. Saying no is fine: nothing changes,
//!   and nobody offers it again.
//!
//! **A permission that is lost.** macOS ties the permission to the app as it was signed when it was
//! given. For a copy signed in another way the list still shows Companions as switched on, but this
//! app isn't trusted, and macOS shows no dialog, since there is an entry. So the app remembers that
//! it was trusted once (`GIVEN`). Without the permission though it was given before, or though
//! "Allow…" was pressed, a companion says so in other words (`AGAIN`): once, then no more until the
//! permission was there again (`OFFERED`). The row then tells what helps: to switch it on, or to
//! take the entry off the list and add it again. It tells the same when no dialog came. The app
//! can't see which of the two it is, so the text holds for both.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use objc2_app_kit::{NSRunningApplication, NSWorkspace};
use objc2_application_services::{kAXTrustedCheckOptionPrompt, AXIsProcessTrustedWithOptions};
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFIndex, CFNumber, CFString, CFType};
use objc2_core_graphics::{kCGNullWindowID, kCGWindowOwnerPID, CGWindowListCopyWindowInfo, CGWindowListOption};
use objc2_foundation::{NSString, NSURL};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::overlay::{Offer, Overlays};
use crate::settings::Settings;
// Whether the permission is given: the reader's answer (asked at most once a second, never
// prompts), so the app has one source for it.
use crate::system::trusted;

/// Set (`true`) once the app saw that it has the permission, and kept when that is lost.
pub const GIVEN: &str = "desktop.axGiven";
/// What became of offering the permission: `ONCE`, `ASKED`, `TWICE`, or nothing yet. The settings
/// window's row stays, whatever it says.
pub const OFFERED: &str = "desktop.axOffered";
/// A companion offered it, and nothing came of it: no more offers.
const ONCE: &str = "once";
/// "Allow…" was pressed. Versions up to 0.1.5 also wrote this when a companion had offered it.
const ASKED: &str = "true";
/// A companion said since then that it is missing: no more until it was given again.
const TWICE: &str = "again";
/// What the companion says (the pixel font is small: keep it short).
pub const OFFER: &str = "I can sit on your icons and text. Click me!";
/// What it says when the permission was given before, or asked for, and isn't there.
pub const AGAIN: &str = "I can't sit on your icons and text. Click me!";
/// How long the companions are on screen before one offers it: long enough that the first-start
/// hint ("Click me for settings", after a few seconds) is long over and the person has seen them
/// at home on their screen first, short enough to come while they still look.
const OFFER_AFTER: Duration = Duration::from_secs(180);
/// The settings window's part a click on the offering companion opens it at.
pub const PART: &str = "accessibility";
/// System Settings > Privacy & Security > Accessibility.
const PANE: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";
/// The system app that shows macOS's dialog. It keeps running; the dialog is a window of its own
/// that doesn't take the front (measured on macOS 26), so it is told by that window.
const DIALOG_APP: &str = "com.apple.accessibility.universalAccessAuthWarn";
/// How long macOS's dialog may take to come up before System Settings opens instead (it came
/// within a few hundred milliseconds).
const DIALOG_WAIT: Duration = Duration::from_millis(1500);

/// "Allow…" was pressed in this run: whoever did that is at it already, so no companion offers it
/// before the next start.
static PRESSED: AtomicBool = AtomicBool::new(false);

/// What a companion should say about it this run, if anything.
fn to_say(trusted: bool, settings: &Settings) -> Option<&'static str> {
    let given = settings.get(GIVEN).as_deref() == Some("true");
    match settings.get(OFFERED).as_deref() {
        _ if trusted => None,
        Some(TWICE) => None,
        Some(ASKED) => Some(AGAIN),
        _ if given => Some(AGAIN),
        Some(ONCE) => None,
        _ => Some(OFFER),
    }
}

/// A companion said `text`.
fn said(settings: &Settings, text: &str) {
    let _ = settings.set(OFFERED, if text == AGAIN { TWICE } else { ONCE });
}

/// "Allow…" was pressed. After `TWICE` that changes nothing: what was said is still true.
fn pressed(settings: &Settings) {
    if settings.get(OFFERED).as_deref() != Some(TWICE) {
        let _ = settings.set(OFFERED, ASKED);
    }
}

/// The app has the permission: remembered, and the next time it is lost a companion says so again.
fn has_it(settings: &Settings) {
    let _ = settings.set(GIVEN, "true");
    if settings.get(OFFERED).as_deref() == Some(TWICE) {
        let _ = settings.set(OFFERED, ASKED);
    }
}

/// Whether the permission is given now, remembering it when it is.
fn given_now(settings: &Settings) -> bool {
    let given = trusted();
    if given {
        has_it(settings);
    }
    given
}

/// The watcher has news. What it finds changes when the permission is given, so this notices one
/// that is given while the settings window is closed.
pub fn notice(app: &AppHandle) {
    if let Some(settings) = app.try_state::<Settings>() {
        given_now(&settings);
    }
}

/// `COMPANIONS_DEBUG_AX_OFFER=<seconds>`: offer it after that many seconds instead (tests).
fn offer_after(debug: Option<&str>) -> Duration {
    debug
        .and_then(|v| v.trim().parse::<f64>().ok())
        .filter(|s| s.is_finite() && *s >= 0.0)
        .map_or(OFFER_AFTER, Duration::from_secs_f64)
}

/// At start: the offer for the primary monitor's page to make once its moment comes, if one
/// should (the page asks again then: `offer_accessibility`).
pub fn offer(settings: &Settings) -> Option<Offer> {
    let debug = std::env::var("COMPANIONS_DEBUG_AX_OFFER").ok();
    to_say(given_now(settings), settings).map(|text| Offer { text, after_ms: offer_after(debug.as_deref()).as_millis() as u64, part: PART })
}

/// Opens System Settings at one of its panes, and says how that went (for the
/// log). `COMPANIONS_DEBUG_AX_SETTINGS=0` keeps it closed (tests on a Mac in use, where it would
/// come to the front); the log still says when it would have opened.
pub(super) fn open_pane(pane: &str) -> &'static str {
    if std::env::var("COMPANIONS_DEBUG_AX_SETTINGS").is_ok_and(|v| v.trim() == "0") {
        return "kept closed (COMPANIONS_DEBUG_AX_SETTINGS=0)";
    }
    let url = NSURL::URLWithString(&NSString::from_str(pane));
    if url.is_some_and(|url| NSWorkspace::sharedWorkspace().openURL(&url)) {
        "opened"
    } else {
        "failed"
    }
}

/// Whether macOS's dialog is on screen: a window of the app that shows it. Should Apple move the
/// dialog to another app, this says no and System Settings opens as well: both show, and either
/// leads to the switch.
fn dialog_showing() -> bool {
    let apps = NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(DIALOG_APP));
    let pids: Vec<i64> = apps.iter().map(|app| i64::from(app.processIdentifier())).collect();
    if pids.is_empty() {
        return false;
    }
    let options = CGWindowListOption::OptionOnScreenOnly | CGWindowListOption::ExcludeDesktopElements;
    let Some(array) = CGWindowListCopyWindowInfo(options, kCGNullWindowID) else { return false };
    // SAFETY: the window list is an array of dictionaries with string keys.
    let array: &CFArray<CFDictionary<CFString, CFType>> = unsafe { array.cast_unchecked() };
    (0..array.len()).any(|i| {
        // SAFETY: `i` is in range and nothing mutates the array, which we own; the key is
        // CoreGraphics' constant and the value lives as long as the entry.
        let pid = unsafe { array.get_unchecked(i as CFIndex).get_unchecked(kCGWindowOwnerPID) };
        pid.and_then(|v| v.downcast_ref::<CFNumber>()?.as_i64()).is_some_and(|pid| pids.contains(&pid))
    })
}

/// Asks for the permission: macOS's dialog, or System Settings where macOS won't show the dialog
/// again. With `open` (the row's button says so), or once it is given: System Settings right
/// away. Whether the dialog came is known a moment later, and logged: the answer, or none when
/// macOS wasn't asked or the permission is there meanwhile.
async fn ask(open: bool, log: impl Fn(Value) + Send + 'static) -> Option<bool> {
    if open || trusted() {
        log(json!({ "kind": "accessibility", "event": "ask", "given": trusted(), "settings": open_pane(PANE) }));
        return None;
    }
    show_dialog();
    let watched = tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let dialog = loop {
            std::thread::sleep(Duration::from_millis(100));
            if dialog_showing() {
                break true;
            }
            if started.elapsed() >= DIALOG_WAIT || trusted() {
                break false;
            }
        };
        let given = trusted();
        let settings = (!dialog && !given).then(|| open_pane(PANE));
        log(json!({
            "kind": "accessibility", "event": "ask", "given": given, "dialog": dialog,
            "ms": started.elapsed().as_millis() as u64, "settings": settings,
        }));
        (!given).then_some(dialog)
    });
    watched.await.unwrap_or_else(|_| {
        open_pane(PANE);
        None
    })
}

/// Has macOS show its dialog, where it does.
fn show_dialog() {
    let options = CFDictionary::<CFString, CFBoolean>::from_slices(
        // SAFETY: a constant string of the framework, valid for the process's lifetime.
        &[unsafe { kAXTrustedCheckOptionPrompt }],
        &[CFBoolean::new(true)],
    );
    // SAFETY: a dictionary of CFString keys to CFBoolean values, as the call expects. The dialog
    // comes asynchronously; the answer is whether the permission is given now.
    unsafe { AXIsProcessTrustedWithOptions(Some(options.as_opaque())) };
}

// ---------- commands ----------

/// The settings window's row: whether the permission is given now (asked about once a second
/// while the window is open).
#[tauri::command]
pub async fn accessibility_state(window: WebviewWindow, settings: tauri::State<'_, Settings>) -> Result<bool, String> {
    crate::panel::check(&window)?;
    Ok(given_now(&settings))
}

/// The row's button: asks for the permission, or with `open` opens System Settings there (after
/// a first press, and once it is given, to change it). Answers whether macOS showed its dialog
/// (`ask`): `false` means that there is an entry in the list already.
#[tauri::command]
pub async fn ask_accessibility(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    open: bool,
) -> Result<Option<bool>, String> {
    crate::panel::check(&window)?;
    PRESSED.store(true, Ordering::SeqCst);
    if !given_now(&settings) {
        pressed(&settings);
    }
    let log = overlays.logger();
    Ok(ask(open, move |entry| log(entry)).await)
}

/// An overlay's companion is about to offer the permission (its moment came): whether it still
/// should (not given or asked for meanwhile). If so, it counts as said from now on.
#[tauri::command]
pub async fn offer_accessibility(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
) -> Result<bool, String> {
    if !overlays.is_overlay(window.label()) {
        return Err(format!("{} is not an overlay", window.label()));
    }
    let text = to_say(given_now(&settings), &settings).filter(|_| !PRESSED.load(Ordering::SeqCst));
    if let Some(text) = text {
        said(&settings, text);
    }
    overlays.logger()(json!({ "kind": "accessibility", "event": "offer", "offer": text.is_some(), "overlay": window.label() }));
    Ok(text.is_some())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Settings in a folder of their own, with these values.
    fn settings(name: &str, values: &[(&str, &str)]) -> (std::path::PathBuf, Settings) {
        let dir = std::env::temp_dir().join(format!("companions-access-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let settings = Settings::open(&dir, crate::settings::Timing::default(), std::sync::Arc::new(|_| {})).settings;
        for (key, value) in values {
            settings.set(key, value).unwrap();
        }
        (dir, settings)
    }

    /// A start of the app: what a companion says in it, once its moment comes.
    fn start(trusted: bool, settings: &Settings) -> Option<&'static str> {
        if trusted {
            has_it(settings);
        }
        let text = to_say(trusted, settings);
        if let Some(text) = text {
            said(settings, text);
        }
        text
    }

    #[test]
    fn a_companion_offers_it_once_where_it_was_never_given() {
        let (dir, s) = settings("never", &[]);
        assert_eq!([start(false, &s), start(false, &s), start(false, &s)], [Some(OFFER), None, None]);
        drop(s);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn each_loss_is_said_once_however_often_it_comes_and_goes() {
        let (dir, s) = settings("comes-and-goes", &[]);
        assert_eq!([start(true, &s), start(true, &s)], [None, None]);
        for _ in 0..3 {
            assert_eq!([start(false, &s), start(false, &s), start(false, &s)], [Some(AGAIN), None, None]);
            // Somebody presses "Allow…" for it, and leaves it at that: it was said already.
            pressed(&s);
            assert_eq!(start(false, &s), None);
            assert_eq!(start(true, &s), None);
        }
        // Offered and turned down before it was ever given: a loss is said all the same.
        let (other, s) = settings("given-later", &[(OFFERED, ONCE)]);
        assert_eq!([start(true, &s), start(false, &s), start(false, &s)], [None, Some(AGAIN), None]);
        drop(s);
        let _ = (std::fs::remove_dir_all(dir), std::fs::remove_dir_all(other));
    }

    #[test]
    fn asked_for_and_never_given_is_said_once_more() {
        let (dir, s) = settings("asked", &[]);
        pressed(&s);
        assert_eq!([start(false, &s), start(false, &s)], [Some(AGAIN), None]);
        pressed(&s);
        assert_eq!(start(false, &s), None);
        // The same after an offer.
        let (offered, s) = settings("offered", &[]);
        assert_eq!(start(false, &s), Some(OFFER));
        pressed(&s);
        assert_eq!([start(false, &s), start(false, &s)], [Some(AGAIN), None]);
        // What versions up to 0.1.5 left may mean either.
        let (older, s) = settings("older", &[(OFFERED, "true")]);
        assert_eq!([start(false, &s), start(false, &s)], [Some(AGAIN), None]);
        drop(s);
        let _ = [dir, offered, older].map(std::fs::remove_dir_all);
    }

    #[test]
    fn the_offer_comes_minutes_after_start_unless_the_debug_switch_says_when() {
        assert_eq!(offer_after(None), OFFER_AFTER);
        assert!(OFFER_AFTER >= Duration::from_secs(60), "never in the first minute");
        assert_eq!(offer_after(Some("10")), Duration::from_secs(10));
        assert_eq!(offer_after(Some(" 2.5 ")), Duration::from_millis(2500));
        assert_eq!(offer_after(Some("0")), Duration::ZERO);
        assert_eq!(offer_after(Some("-1")), OFFER_AFTER);
        assert_eq!(offer_after(Some("soon")), OFFER_AFTER);
    }

    #[test]
    fn the_offer_is_short_enough_for_a_speech_bubble() {
        // engine/speech.js: 15 letters a line; three lines read at a glance.
        assert!(OFFER.len() <= 45 && AGAIN.len() <= 45, "{OFFER} {AGAIN}");
        assert_eq!((OFFERED, GIVEN), ("desktop.axOffered", "desktop.axGiven"));
    }
}
