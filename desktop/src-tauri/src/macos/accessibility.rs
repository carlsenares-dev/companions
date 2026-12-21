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
//!   Accessibility list instead, where Companions is listed with its switch off. After a press the
//!   row's button opens System Settings there; once allowed, the row says so and links there to
//!   change it. It follows the permission live: the page asks about once a second while the
//!   window is open.
//! - **Once, a while after the companions appear** (`OFFER_AFTER`), a companion on the primary
//!   monitor offers it in a speech bubble (`OFFER`); a click on it opens the settings window at
//!   that row (`PART`). Only while the permission isn't given, and never again once a companion
//!   said it or "Allow…" was pressed (`OFFERED`). Saying no is fine: nothing changes.

use std::time::{Duration, Instant};

use objc2_app_kit::{NSRunningApplication, NSWorkspace};
use objc2_application_services::{kAXTrustedCheckOptionPrompt, AXIsProcessTrustedWithOptions};
use objc2_core_foundation::{CFArray, CFBoolean, CFDictionary, CFIndex, CFNumber, CFString, CFType};
use objc2_core_graphics::{kCGNullWindowID, kCGWindowOwnerPID, CGWindowListCopyWindowInfo, CGWindowListOption};
use objc2_foundation::{NSString, NSURL};
use serde_json::{json, Value};
use tauri::WebviewWindow;

use crate::overlay::{Offer, Overlays};
use crate::settings::Settings;
// Whether the permission is given: the reader's answer (asked at most once a second, never
// prompts), so the app has one source for it.
use crate::system::trusted;

/// Set (`true`) once a companion offered the permission or "Allow…" was pressed: no companion
/// offers it again. The settings window's row stays.
pub const OFFERED: &str = "desktop.axOffered";
/// What the companion says (the pixel font is small: keep it short).
pub const OFFER: &str = "I can sit on your icons and text. Click me!";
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

/// Whether a companion should offer it this run: not given, and not offered before.
fn should_offer(trusted: bool, offered: Option<&str>) -> bool {
    !trusted && offered != Some("true")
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
    should_offer(trusted(), settings.get(OFFERED).as_deref()).then(|| Offer {
        text: OFFER,
        after_ms: offer_after(debug.as_deref()).as_millis() as u64,
        part: PART,
    })
}

/// Opens System Settings at Privacy & Security > Accessibility, and says how that went (for the
/// log). `COMPANIONS_DEBUG_AX_SETTINGS=0` keeps it closed (tests on a Mac in use, where it would
/// come to the front); the log still says when it would have opened.
fn open_pane() -> &'static str {
    if std::env::var("COMPANIONS_DEBUG_AX_SETTINGS").is_ok_and(|v| v.trim() == "0") {
        return "kept closed (COMPANIONS_DEBUG_AX_SETTINGS=0)";
    }
    let url = NSURL::URLWithString(&NSString::from_str(PANE));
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
/// away. Returns at once; whether System Settings has to open after the dialog didn't come is
/// decided a moment later on a thread of its own, and logged.
fn ask(open: bool, log: impl Fn(Value) + Send + 'static) {
    if open || trusted() {
        log(json!({ "kind": "accessibility", "event": "ask", "given": trusted(), "settings": open_pane() }));
        return;
    }
    let options = CFDictionary::<CFString, CFBoolean>::from_slices(
        // SAFETY: a constant string of the framework, valid for the process's lifetime.
        &[unsafe { kAXTrustedCheckOptionPrompt }],
        &[CFBoolean::new(true)],
    );
    // SAFETY: a dictionary of CFString keys to CFBoolean values, as the call expects. The dialog
    // comes asynchronously; the answer is whether the permission is given now.
    unsafe { AXIsProcessTrustedWithOptions(Some(options.as_opaque())) };
    let watch = move || {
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
        let settings = (!dialog && !given).then(open_pane);
        log(json!({
            "kind": "accessibility", "event": "ask", "given": given, "dialog": dialog,
            "ms": started.elapsed().as_millis() as u64, "settings": settings,
        }));
    };
    if std::thread::Builder::new().name("companions-accessibility".into()).spawn(watch).is_err() {
        open_pane();
    }
}

fn remember_offered(settings: &Settings) {
    let _ = settings.set(OFFERED, "true");
}

// ---------- commands ----------

/// The settings window's row: whether the permission is given now (asked about once a second
/// while the window is open).
#[tauri::command]
pub async fn accessibility_state(window: WebviewWindow) -> Result<bool, String> {
    crate::panel::check(&window)?;
    Ok(trusted())
}

/// The row's button: asks for the permission, or with `open` opens System Settings there (after
/// a first press, and once it is given, to change it). No companion offers it after this.
#[tauri::command]
pub async fn ask_accessibility(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    open: bool,
) -> Result<(), String> {
    crate::panel::check(&window)?;
    remember_offered(&settings);
    let log = overlays.logger();
    ask(open, move |entry| log(entry));
    Ok(())
}

/// An overlay's companion is about to offer the permission (its moment came): whether it still
/// should (not given meanwhile, not offered yet). If so, it counts as offered from now on.
#[tauri::command]
pub async fn offer_accessibility(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
) -> Result<bool, String> {
    if !overlays.is_overlay(window.label()) {
        return Err(format!("{} is not an overlay", window.label()));
    }
    let offer = should_offer(trusted(), settings.get(OFFERED).as_deref());
    if offer {
        remember_offered(&settings);
    }
    overlays.logger()(json!({ "kind": "accessibility", "event": "offer", "offer": offer, "overlay": window.label() }));
    Ok(offer)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_companion_offers_it_only_while_it_is_not_given_and_never_twice() {
        assert!(should_offer(false, None));
        assert!(should_offer(false, Some("false")), "only true counts");
        assert!(!should_offer(false, Some("true")), "offered before");
        assert!(!should_offer(true, None), "given already");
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
        assert!(OFFER.len() <= 45, "{OFFER}");
        assert_eq!(OFFERED, "desktop.axOffered");
    }
}
