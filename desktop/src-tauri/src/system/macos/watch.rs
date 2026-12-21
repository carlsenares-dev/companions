//! Watching the desktop: macOS tells other apps nothing about windows moving (only
//! Accessibility would), so a thread of its own looks at the window list at a pace that follows
//! what the person does. Measured on a recent MacBook (release build, `live_snapshot` and
//! `live_watch`): a look takes 0.1 ms with one full-screen window to 0.5 ms with thirty on the
//! list, of which 0.04 to 0.35 ms is this process's CPU (the window server does the rest).
//! Nothing moving costs about 0.06 % of a core; following a change every frame 1 to 2 %.
//!
//! - Within `HOT_FOR` of a change, or of a notification: every frame (`FRAME`), so a dragged
//!   window is followed at about 60 a second and its animations to the end.
//! - While the left mouse button is down, after a click, or with Command or Control held (a
//!   shortcut that closes, hides or tiles windows), and for `BUSY_FOR` after: every `BUSY`, so a
//!   drag is seen within about 50 ms and then followed every frame.
//! - Otherwise every `IDLE`, for what nobody announces (a window that opens or closes by itself).
//!
//! The input state (button, click count, modifier keys) is read every `TICK` from the window
//! server's counters: no permission, no key is read. AppKit's notifications (the active app,
//! the Space, apps launched, quit, hidden or shown, screen parameters) make it look at once.
//!
//! With `WatchOptions::apps`, spots inside apps come from a thread of their own (`apps.rs`):
//! every snapshot carries them, moved with their windows, and when that thread finds new ones it
//! has the watcher look once at the next frame, without the faster pace a change of windows
//! brings.

use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSApplicationDidChangeScreenParametersNotification, NSWorkspace, NSWorkspaceActiveSpaceDidChangeNotification,
    NSWorkspaceDidActivateApplicationNotification, NSWorkspaceDidHideApplicationNotification,
    NSWorkspaceDidLaunchApplicationNotification, NSWorkspaceDidTerminateApplicationNotification,
    NSWorkspaceDidUnhideApplicationNotification,
};
use objc2_core_graphics::{CGEventFlags, CGEventSource, CGEventSourceStateID, CGEventType, CGMouseButton};
use objc2_foundation::NSNotificationCenter;

use super::super::{Snapshot, WatchOptions};
use super::apps::Apps;
use super::observers::Observers;
use super::{display, snapshot};

/// One frame: the fastest pace, about 60 looks a second.
const FRAME: Duration = Duration::from_micros(16_667);
/// Every frame for this long after a change or a notification.
const HOT_FOR: Duration = Duration::from_millis(500);
/// The pace while the mouse or a shortcut is busy, and for `BUSY_FOR` after.
const BUSY: Duration = Duration::from_millis(50);
const BUSY_FOR: Duration = Duration::from_millis(500);
/// The pace when nothing happens.
const IDLE: Duration = Duration::from_millis(250);
/// How often the input state is read between looks.
const TICK: Duration = Duration::from_millis(50);

enum Msg {
    /// Something changed that AppKit announced: look now.
    Look,
    /// The spots inside apps changed: look once.
    Spots,
    Stop,
}

/// Stops watching when dropped (and waits for the thread, unless dropped from `on_change`).
pub struct Watcher {
    tx: Sender<Msg>,
    thread: Option<JoinHandle<()>>,
    observers: Option<Observers>,
}

impl Drop for Watcher {
    fn drop(&mut self) {
        drop(self.observers.take());
        let _ = self.tx.send(Msg::Stop);
        if let Some(thread) = self.thread.take() {
            if thread.thread().id() != thread::current().id() {
                let _ = thread.join();
            }
        }
    }
}

/// With `options.apps`, snapshots carry the spots inside apps (`apps/`), looked for at the pace
/// `options.control` says.
pub fn watch<F>(options: WatchOptions, on_change: F) -> Watcher
where
    F: FnMut(&Snapshot) + Send + 'static,
{
    let (tx, rx) = mpsc::channel();
    let observers = observe(&tx);
    let spots = tx.clone();
    let thread = thread::Builder::new()
        .name("companions-system-watch".into())
        .spawn(move || watch_thread(options, Box::new(on_change), rx, spots))
        .ok(); // no thread, no notifications: the app still has `snapshot()`
    Watcher { tx, thread, observers: Some(observers) }
}

fn observe(tx: &Sender<Msg>) -> Observers {
    let mut observers = Observers::default();
    let workspace = NSWorkspace::sharedWorkspace().notificationCenter();
    // SAFETY: reading AppKit's notification name constants.
    let names = unsafe {
        [
            NSWorkspaceDidActivateApplicationNotification,
            NSWorkspaceActiveSpaceDidChangeNotification,
            NSWorkspaceDidLaunchApplicationNotification,
            NSWorkspaceDidTerminateApplicationNotification,
            NSWorkspaceDidHideApplicationNotification,
            NSWorkspaceDidUnhideApplicationNotification,
        ]
    };
    for name in names {
        let tx = tx.clone();
        observers.add(&workspace, name, move || {
            let _ = tx.send(Msg::Look);
        });
    }
    // Displays added, removed, moved or rescaled, and the Dock taking or giving back room: read
    // NSScreen right there (this runs on the main thread) before looking.
    let tx = tx.clone();
    // SAFETY: reading AppKit's notification name constant.
    let screens = unsafe { NSApplicationDidChangeScreenParametersNotification };
    observers.add(&NSNotificationCenter::defaultCenter(), screens, move || {
        if let Some(mtm) = MainThreadMarker::new() {
            display::refresh(mtm);
        }
        let _ = tx.send(Msg::Look);
    });
    observers
}

fn watch_thread(options: WatchOptions, mut on_change: Box<dyn FnMut(&Snapshot) + Send>, rx: Receiver<Msg>, spots: Sender<Msg>) {
    // Stops (joining its thread) when this thread ends.
    let apps = options.apps.map(|parts| {
        Apps::start(parts, options.control.clone(), move || {
            let _ = spots.send(Msg::Spots);
        })
    });
    let mut last: Option<Snapshot> = None;
    let mut pace = Pace::default();
    let mut input = Input::default();
    loop {
        let now = Instant::now();
        if input.busy() {
            pace.busy(now);
        }
        if pace.due(now) {
            let mut snap = snapshot();
            if let Some(apps) = &apps {
                apps.see(&snap);
                apps.place(&mut snap);
            }
            // Only windows, taskbars and the like speed the pace up, not spots.
            let moved = last.as_ref().is_none_or(|l| !same_but_spots(l, &snap));
            pace.looked(now, moved);
            if last.as_ref() != Some(&snap) {
                on_change(&snap);
                last = Some(snap);
            }
            continue;
        }
        match rx.recv_timeout(pace.wait(now)) {
            Ok(Msg::Look) => pace.wake(Instant::now()),
            Ok(Msg::Spots) => pace.spots(),
            Ok(Msg::Stop) | Err(RecvTimeoutError::Disconnected) => return,
            Err(RecvTimeoutError::Timeout) => {}
        }
    }
}

/// Whether two snapshots differ only in their spots.
fn same_but_spots(a: &Snapshot, b: &Snapshot) -> bool {
    a.monitors == b.monitors
        && a.windows == b.windows
        && a.taskbars == b.taskbars
        && a.foreground == b.foreground
        && a.active == b.active
        && a.fullscreen == b.fullscreen
}

/// When to look next (pure, for the tests).
#[derive(Debug, Default)]
struct Pace {
    /// The last look; `None` until the first one, which is due at once.
    last: Option<Instant>,
    hot_until: Option<Instant>,
    busy_until: Option<Instant>,
    /// A notification came: look as soon as a frame has passed since the last look.
    woken: bool,
}

impl Pace {
    fn interval(&self, now: Instant) -> Duration {
        if self.woken || self.hot_until.is_some_and(|t| now < t) {
            FRAME
        } else if self.busy_until.is_some_and(|t| now < t) {
            BUSY
        } else {
            IDLE
        }
    }

    fn next(&self, now: Instant) -> Instant {
        self.last.map_or(now, |t| t + self.interval(now))
    }

    fn due(&self, now: Instant) -> bool {
        now >= self.next(now)
    }

    /// How long to wait for a message before the next look or input check.
    fn wait(&self, now: Instant) -> Duration {
        self.next(now).saturating_duration_since(now).min(TICK)
    }

    fn looked(&mut self, now: Instant, changed: bool) {
        self.last = Some(now);
        self.woken = false;
        if changed {
            self.hot_until = Some(now + HOT_FOR);
        }
    }

    fn busy(&mut self, now: Instant) {
        self.busy_until = Some(now + BUSY_FOR);
    }

    fn wake(&mut self, now: Instant) {
        self.woken = true;
        self.hot_until = Some(now + HOT_FOR);
    }

    /// New spots: one look a frame after the last, at the pace as it was.
    fn spots(&mut self) {
        self.woken = true;
    }
}

/// The mouse and the modifier keys, from the window server's state for this session (synthetic
/// input, such as a mouse shared from another computer, counts).
#[derive(Default)]
struct Input {
    clicks: Option<u32>,
}

impl Input {
    /// Whether windows may be changing by hand: the left button is down, a click or drag happened
    /// since the last check, or Command or Control is held.
    fn busy(&mut self) -> bool {
        let state = CGEventSourceStateID::CombinedSessionState;
        let count = |t| CGEventSource::counter_for_event_type(state, t);
        let clicks = count(CGEventType::LeftMouseDown).wrapping_add(count(CGEventType::LeftMouseUp));
        let clicked = self.clicks.is_some_and(|c| c != clicks);
        self.clicks = Some(clicks);
        let held = CGEventSource::flags_state(state).intersects(CGEventFlags::MaskCommand | CGEventFlags::MaskControl);
        clicked || held || CGEventSource::button_state(state, CGMouseButton::Left)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_look_is_at_once_then_idle() {
        let t = Instant::now();
        let mut pace = Pace::default();
        assert!(pace.due(t));
        pace.looked(t, false);
        assert!(!pace.due(t + IDLE - Duration::from_millis(1)));
        assert!(pace.due(t + IDLE));
        // The wait never exceeds a tick, so the input is read between looks.
        assert_eq!(pace.wait(t), TICK);
        assert_eq!(pace.wait(t + IDLE - Duration::from_millis(10)), Duration::from_millis(10));
    }

    #[test]
    fn a_change_keeps_it_at_every_frame_for_a_while() {
        let t = Instant::now();
        let mut pace = Pace::default();
        pace.looked(t, true);
        assert!(pace.due(t + FRAME));
        assert_eq!(pace.wait(t), FRAME);
        let later = t + HOT_FOR;
        pace.looked(later, false);
        assert!(!pace.due(later + FRAME), "a second later without changes it slows down");
        assert!(pace.due(later + IDLE));
    }

    #[test]
    fn busy_input_looks_every_fifty_ms_until_something_changes() {
        let t = Instant::now();
        let mut pace = Pace::default();
        pace.looked(t, false);
        pace.busy(t);
        assert!(!pace.due(t + BUSY - Duration::from_millis(1)));
        assert!(pace.due(t + BUSY));
        pace.looked(t + BUSY, true); // the window moved
        assert!(pace.due(t + BUSY + FRAME));
        // Busy ends BUSY_FOR after the last busy input.
        let mut quiet = Pace::default();
        quiet.looked(t, false);
        quiet.busy(t);
        quiet.looked(t + BUSY_FOR, false);
        assert!(!quiet.due(t + BUSY_FOR + BUSY));
    }

    #[test]
    fn new_spots_look_once_without_speeding_up() {
        let t = Instant::now();
        let mut pace = Pace::default();
        pace.looked(t, false);
        pace.spots();
        assert!(!pace.due(t + Duration::from_millis(5)));
        assert!(pace.due(t + FRAME));
        pace.looked(t + FRAME, false);
        assert!(!pace.due(t + FRAME * 2), "back to the idle pace");
        assert!(pace.due(t + FRAME + IDLE));
    }

    #[test]
    fn a_notification_looks_a_frame_after_the_last_look() {
        let t = Instant::now();
        let mut pace = Pace::default();
        pace.looked(t, false);
        pace.wake(t + Duration::from_millis(5));
        assert!(!pace.due(t + Duration::from_millis(5)));
        assert!(pace.due(t + FRAME));
        pace.looked(t + FRAME, false);
        assert!(pace.due(t + FRAME * 2), "and keeps looking every frame for a while");
    }
}
