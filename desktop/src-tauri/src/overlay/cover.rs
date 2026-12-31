//! For the big snowballs, which cover much of a screen for some seconds (engine/weather, `bigSnow` in runtime/README.md): could anybody
//! else be watching it, in a call or before a full screen (`HostEvent::Alone`)? And while they come, the pages hear of a person's work as soon as it is seen, not
//! with the next second.
//!
//! Nobody looks at the microphone and the camera (`system::in_call`) unless a page asks. It asks again and again (`watch_alone`) as long as it
//! wants to know; a page that is gone, or stands still, asks no more, and then this ends by itself.

use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::json;
use tauri::WebviewWindow;

use super::{overlay_index, HostEvent, Overlays, Shared, State};

/// How long one question holds. (The page asks once a second: desktop/app/big-snow.js.)
const HOLDS: Duration = Duration::from_secs(3);
/// How often it is looked at meanwhile.
const EVERY: Duration = Duration::from_millis(500);
/// How often work is looked for while they come.
const WORK_EVERY: Duration = Duration::from_millis(30);
/// Two times this close are the same input: a system tells its age in whole milliseconds.
const SAME: Duration = Duration::from_millis(20);

/// What a page says with its question.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Snow {
    /// None yet: it only wants to know.
    None,
    /// They are getting it ready, or it is on the glass.
    Comes,
    /// It doesn't want to know any more.
    Over,
}

/// One page's question.
#[derive(Clone, Copy, Debug)]
pub(super) struct Asked {
    comes: bool,
    until: Instant,
}

/// Of all pages together.
#[derive(Debug, Default)]
pub(super) struct Watch {
    /// Somebody looks at the microphone and the camera.
    on: bool,
    /// When work was looked for, and the time of the last one the pages heard of.
    looked: Option<Instant>,
    told: Option<Instant>,
}

/// `full_screen`: on any monitor, or a presentation. `in_call` as `system::in_call` has it.
fn alone(full_screen: bool, in_call: Option<bool>) -> Option<bool> {
    if full_screen { Some(false) } else { in_call.map(|is| !is) }
}

fn asked(st: &State, now: Instant) -> bool {
    st.overlays.iter().any(|o| !o.paused && o.asked.is_some_and(|a| now < a.until))
}

/// The page of `label` asks. True: somebody has to begin to look.
pub(super) fn asks(shared: &Shared, label: &str, page: u64, snow: Snow, now: Instant) -> Result<bool, String> {
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let o = &mut st.overlays[i];
    if !o.lease.is_from(page) {
        return Ok(false); // (from the page before this one)
    }
    o.asked = (snow != Snow::Over).then_some(Asked { comes: snow == Snow::Comes, until: now + HOLDS });
    Ok(asked(&st, now) && !std::mem::replace(&mut st.watch.on, true))
}

/// Tells whoever asked. False: nobody does any more.
pub(super) fn tell(shared: &Shared, in_call: Option<bool>, now: Instant) -> bool {
    let mut st = shared.lock();
    if !asked(&st, now) || shared.stopping.load(Ordering::SeqCst) {
        st.watch.on = false;
        return false;
    }
    let is = alone(st.overlays.iter().any(|o| o.fullscreen), in_call.filter(|_| !st.waiting_for_desktop));
    for o in st.overlays.iter().filter(|o| !o.paused && o.asked.is_some_and(|a| now < a.until)) {
        o.send(HostEvent::Alone { alone: is });
    }
    true
}

/// While big snow comes: looks for work, and tells the pages it comes to of any they haven't heard of. `input()`: what the system says of keys and presses
/// (`system::typed_ms` and `system::presses`).
pub(super) fn work(shared: &Shared, st: &mut State, now: Instant, input: impl FnOnce() -> (Option<u64>, Option<(u32, u64)>)) {
    let comes = |a: Option<Asked>| a.is_some_and(|a| a.comes && now < a.until);
    if shared.config.away || !st.overlays.iter().any(|o| !o.paused && comes(o.asked)) {
        (st.watch.looked, st.watch.told) = (None, None);
        return;
    }
    if st.watch.looked.is_some_and(|at| now < at + WORK_EVERY) {
        return;
    }
    st.watch.looked = Some(now);
    let (typed, presses) = input();
    st.work.heard(typed, presses, now);
    let worked = st.work.since(now);
    let at = now.checked_sub(worked).unwrap_or(now);
    if st.watch.told.is_some_and(|told| at <= told + SAME) {
        return;
    }
    st.watch.told = Some(at);
    let ms = shared.idle_ms();
    for o in st.overlays.iter().filter(|o| !o.paused && comes(o.asked)) {
        o.send(HostEvent::Idle { ms, active: false, worked: worked.as_millis() as u64 });
    }
}

/// The page wants to know whether its person is alone, for the next three seconds.
#[tauri::command]
pub async fn watch_alone(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, page: u64, snow: Snow) -> Result<(), String> {
    if !asks(&overlays.shared, window.label(), page, snow, Instant::now())? {
        return Ok(());
    }
    let shared = Arc::clone(&overlays.shared);
    let spawned = std::thread::Builder::new().name("companions-alone".into()).spawn(move || {
        while tell(&shared, crate::system::in_call(), Instant::now()) {
            std::thread::sleep(EVERY);
        }
    });
    if let Err(e) = spawned {
        overlays.shared.lock().watch.on = false;
        overlays.shared.log(json!({ "kind": "error", "message": format!("nobody looks whether the person is alone: {e}") }));
    }
    Ok(())
}
