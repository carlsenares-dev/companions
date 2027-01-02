//! Draws every page without the graphics card when `COMPANIONS_DEBUG_NO_CARD=1`: GitHub's machines with macOS 27 bring nothing onto the
//! screen that a web view draws with it, so a picture of the screen would say nothing there (`tests/live/painted.mjs`).
//!
//! It turns off two switches of WebKit's own that no app may count on, so the app people get doesn't have this file at all: only a build
//! with the feature `live-test` has it, which `tests/live/build.json` alone asks for. `build.rs` refuses that feature under an identifier
//! that doesn't end in `.dev`, and a release with `MARK` in its program is refused, too (`scripts/release-build.mjs`).

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject};
use objc2::{msg_send, sel};
use objc2_foundation::{NSArray, NSString};
use serde_json::json;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Manager, Wry};

use crate::overlay::Overlays;

/// WebKit's names for them: what a page draws, and what its canvases do. (`tests/live/painted.mjs` has the same two.)
const SWITCHES: [&str; 2] = ["AcceleratedDrawingEnabled", "CanvasUsesAcceleratedDrawing"];
/// What a program with this file has in it. It is in each log line, or the compiler could leave it out.
const MARK: &str = "Companions/only the build for the live test can draw its pages without the graphics card/";

/// For every window of the app, as soon as it has its web view. None unless it is asked for.
pub fn plugin() -> Option<TauriPlugin<Wry>> {
    (std::env::var("COMPANIONS_DEBUG_NO_CARD").as_deref() == Ok("1")).then(|| {
        Builder::new("live-test-no-card")
            .on_webview_ready(|webview| {
                let (log, label) = (webview.state::<Overlays>().logger(), webview.label().to_string());
                let asked = webview.with_webview({
                    let (log, label) = (log.clone(), label.clone());
                    move |view| {
                        // SAFETY: on the main thread, where the web view lives; it is there for as long as this runs.
                        let problem = unsafe { turn_off(view.inner().cast::<AnyObject>()) }.err();
                        log(json!({ "kind": "no_card", "window": label, "problem": problem, "mark": MARK }));
                    }
                });
                if let Err(e) = asked {
                    log(json!({ "kind": "no_card", "window": label, "problem": e.to_string(), "mark": MARK }));
                }
            })
            .build()
    })
}

/// Turns both off in a web view's preferences, before its page is there. What is wrong, when one isn't off afterwards.
///
/// # Safety
/// `view` is a `WKWebView`, and this is the main thread.
unsafe fn turn_off(view: *mut AnyObject) -> Result<(), String> {
    let class = AnyClass::get(c"WKPreferences").ok_or("there is no WKPreferences")?;
    // (Asked first: a message nobody takes would end the app.)
    if !class.metaclass().responds_to(sel!(_features)) || ![sel!(_setEnabled:forFeature:), sel!(_isEnabledForFeature:)].into_iter().all(|one| class.responds_to(one)) {
        return Err("this WebKit has no such switches".into());
    }
    let configuration: Retained<AnyObject> = msg_send![view, configuration];
    let preferences: Retained<AnyObject> = msg_send![&*configuration, preferences];
    let features: Retained<NSArray<AnyObject>> = msg_send![class, _features];
    for name in SWITCHES {
        let named = |feature: &Retained<AnyObject>| {
            let key: Retained<NSString> = msg_send![&**feature, key];
            key.to_string() == name
        };
        let feature = features.iter().find(named).ok_or_else(|| format!("this WebKit has no {name}"))?;
        let _: () = msg_send![&*preferences, _setEnabled: false, forFeature: &*feature];
        if msg_send![&*preferences, _isEnabledForFeature: &*feature] {
            return Err(format!("{name} stays on"));
        }
    }
    Ok(())
}
