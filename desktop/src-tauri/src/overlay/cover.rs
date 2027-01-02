//! For the big snowballs, which cover much of a screen for some seconds (engine/weather, `bigSnow` in runtime/README.md): could anybody
//! else be watching it, in a call or before a full screen (`HostEvent::Alone`)? And while they come, the pages hear of a person's work as soon as it is seen, not
//! with the next second.
//!
//! Nobody looks at the microphone and the camera (`system::in_call`) unless a page asks. It asks again and again (`watch_alone`) as long as it
//! wants to know; a page that is gone, or stands still, asks no more, and then this ends by itself.

use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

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

/// One page's question: which page, its how manyth, whether snow comes, and until when it holds.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Question {
    page: u64,
    seq: u64,
    comes: bool,
    until: Option<Instant>,
}

impl Question {
    fn holds(&self, now: Instant) -> bool {
        self.until.is_some_and(|until| now < until)
    }

    fn comes(&self, now: Instant) -> bool {
        self.comes && self.holds(now)
    }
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

fn asked(st: &State, now: Instant) -> bool {
    st.overlays.iter().any(|o| !o.paused && o.asked.holds(now))
}

/// The page of `label` asks, for the `seq`th time (one can overtake another on its way). True: somebody has to begin to look.
pub(super) fn asks(shared: &Shared, label: &str, (page, seq): (u64, u64), snow: Snow, now: Instant) -> Result<bool, String> {
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let o = &mut st.overlays[i];
    let before = o.asked;
    if !o.lease.is_from(page) || (before.page == page && seq <= before.seq) {
        return Ok(false);
    }
    o.asked = Question { page, seq, comes: snow == Snow::Comes, until: (snow != Snow::Over).then_some(now + HOLDS) };
    if o.asked.comes(now) && !before.comes(now) {
        st.watch.told = None; // (it hasn't heard of the last work yet, whoever else has)
    }
    Ok(asked(&st, now) && !std::mem::replace(&mut st.watch.on, true))
}

/// Whether anybody still asks. If not, nobody looks any more.
pub(super) fn goes_on(shared: &Shared, now: Instant) -> bool {
    let mut st = shared.lock();
    st.watch.on = asked(&st, now) && !shared.stopping.load(Ordering::SeqCst);
    st.watch.on
}

/// Tells whoever asks: `in_call` as `system::in_call` had it at the time `at` (the computer's, in milliseconds since 1970).
pub(super) fn tell(shared: &Shared, in_call: Option<bool>, at: u64, now: Instant) {
    let st = shared.lock();
    // (The overlays follow a moment after a snapshot. And with no monitors in it, as while one is plugged in, it says nothing.)
    let seen = st.snapshot.as_ref().filter(|seen| !seen.monitors.is_empty());
    let full_screen = st.overlays.iter().any(|o| o.fullscreen) || seen.is_some_and(|seen| !seen.fullscreen.is_empty());
    let known = seen.is_some() && !st.rebuild && !st.waiting_for_desktop;
    let alone = if full_screen || in_call == Some(true) { Some(false) } else { in_call.filter(|_| known).map(|_| true) };
    for o in st.overlays.iter().filter(|o| !o.paused && o.asked.holds(now)) {
        o.send(HostEvent::Alone { alone, at });
    }
}

/// While big snow comes: looks for work, and tells the pages it comes to of any they haven't heard of. `input()`: what the system says of keys and presses
/// (`system::typed_ms` and `system::presses`).
pub(super) fn work(shared: &Shared, st: &mut State, now: Instant, input: impl FnOnce() -> (Option<u64>, Option<(u32, u64)>)) {
    if shared.config.away || !st.overlays.iter().any(|o| !o.paused && o.asked.comes(now)) {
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
    for o in st.overlays.iter().filter(|o| !o.paused && o.asked.comes(now)) {
        o.send(HostEvent::Idle { ms, active: false, worked: worked.as_millis() as u64 });
    }
}

/// The page wants to know whether its person is alone, for the next three seconds.
#[tauri::command]
pub async fn watch_alone(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, page: u64, seq: u64, snow: Snow) -> Result<(), String> {
    if !asks(&overlays.shared, window.label(), (page, seq), snow, Instant::now())? {
        return Ok(());
    }
    let shared = Arc::clone(&overlays.shared);
    let spawned = std::thread::Builder::new().name("companions-alone".into()).spawn(move || {
        while goes_on(&shared, Instant::now()) {
            let at = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64);
            tell(&shared, crate::system::in_call(), at, Instant::now());
            std::thread::sleep(EVERY);
        }
    });
    if let Err(e) = spawned {
        overlays.shared.lock().watch.on = false;
        overlays.shared.log(json!({ "kind": "error", "message": format!("nobody looks whether the person is alone: {e}") }));
    }
    Ok(())
}
