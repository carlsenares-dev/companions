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
//! server's counters: no permission, no key is read. So is where the pointer is, while there is a Dock that
//! hides itself: near its side of a screen the finder of spots looks at it often (`Apps::pointer`). AppKit's notifications (the active app,
//! the Space, apps launched, quit, hidden or shown, screen parameters) make it look at once.
//!
//! What lies over the windows (`Snapshot::over`) can change many times a second for as long as it is there, a small window that
//! follows something or grows with its text. That alone neither speeds the pace up nor is it told more often than once in
//! `OVER_EVERY`, and then as it is by then. Any other change takes it along.
//!
//! With `WatchOptions::apps`, spots inside apps come from a thread of their own (`apps.rs`):
//! every snapshot carries them, moved with their windows, and when that thread finds new ones it
//! has the watcher look once at the next frame, without the faster pace a change of windows
//! brings. So does a change of the person's switches (`AppsControl::on_rules`), also where nobody looks for spots.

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
use objc2_core_graphics::{CGEvent, CGEventFlags, CGEventSource, CGEventSourceStateID, CGEventType, CGMouseButton};
use objc2_foundation::NSNotificationCenter;

use super::super::{programs, AppsControl, OnDesktop, Snapshot, WatchOptions};
use super::apps::Apps;
use super::observers::Observers;
use super::{display, snapshot, watch_spaces};

/// One frame: the fastest pace, about 60 looks a second.
const FRAME: Duration = Duration::from_micros(16_667);
/// Every frame for this long after a change or a notification.
const HOT_FOR: Duration = Duration::from_millis(500);
/// The pace while the mouse or a shortcut is busy, and for `BUSY_FOR` after.
const BUSY: Duration = Duration::from_millis(50);
const BUSY_FOR: Duration = Duration::from_millis(500);
/// The pace when nothing happens.
const IDLE: Duration = Duration::from_millis(250);
/// A change of what lies over the windows, and nothing else, is told at most this often.
const OVER_EVERY: Duration = Duration::from_secs(1);
/// How often the input state is read between looks.
const TICK: Duration = Duration::from_millis(50);

enum Msg {
    /// Something changed that AppKit announced: look now.
    Look,
    /// The spots inside apps changed, or the switches for where companions go: look once.
    Once,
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
    let once = tx.clone();
    let thread = thread::Builder::new()
        .name("companions-system-watch".into())
        .spawn(move || watch_thread(options, Box::new(on_change), rx, once))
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

fn watch_thread(options: WatchOptions, mut on_change: Box<dyn FnMut(&Snapshot) + Send>, rx: Receiver<Msg>, once: Sender<Msg>) {
    let ruled = once.clone();
    let _follower = options.control.on_rules(move || {
        let _ = ruled.send(Msg::Once);
    });
    // Stops (joining its thread) when this thread ends.
    let apps = options.apps.map(|parts| {
        Apps::start(parts, options.control.clone(), move || {
            let _ = once.send(Msg::Once);
        })
    });
    let mut last: Option<Snapshot> = None;
    let mut over = Over::default();
    let mut pace = Pace::default();
    let mut input = Input::default();
    loop {
        let now = Instant::now();
        if input.busy() {
            pace.busy(now);
        }
        if let (Some(apps), Some(last)) = (&apps, &last) {
            apps.pointer(last, pointer_at);
        }
        if pace.due(now) {
            let refresh = options.control.take_refresh();
            watch_spaces(options.control.spaces());
            let mut snap = snapshot();
            keep_widgets(&mut snap, &options.control);
            programs::follow(&mut snap, &options.control.rules());
            if let Some(apps) = &apps {
                apps.see(&snap);
                apps.place(&mut snap);
            }
            // Only windows, widgets, taskbars and the like speed the pace up, not spots, nor which windows are barred, nor what lies
            // over them.
            let moved = last.as_ref().is_none_or(|l| !same_windows(l, &snap));
            pace.looked(now, moved);
            if refresh || last.as_ref().is_none_or(|l| over.tells(l, &snap, now)) {
                on_change(&snap);
                last = Some(snap);
            }
            continue;
        }
        match rx.recv_timeout(pace.wait(now)) {
            Ok(Msg::Look) => pace.wake(Instant::now()),
            Ok(Msg::Once) => pace.once(),
            Ok(Msg::Stop) | Err(RecvTimeoutError::Disconnected) => return,
            Err(RecvTimeoutError::Timeout) => {}
        }
    }
}

/// The desktop's widgets go with its icons: one switch for both. They come with every look, so it is asked only while there are any.
/// Those nobody goes to are still there to be kept free.
fn keep_widgets(snapshot: &mut Snapshot, control: &AppsControl) {
    if snapshot.widgets.is_empty() {
        return;
    }
    let rules = control.rules();
    if !rules.icons {
        let widgets = std::mem::take(&mut snapshot.widgets);
        if rules.keep_free {
            snapshot.icons = widgets.iter().map(OnDesktop::widget).collect();
        }
    }
}

/// Whether two snapshots differ at most in their spots, in what the windows are of and for, and in what lies over them.
fn same_windows(a: &Snapshot, b: &Snapshot) -> bool {
    a.monitors == b.monitors
        && a.windows == b.windows
        && a.widgets == b.widgets
        && a.desktops == b.desktops
        && a.taskbars == b.taskbars
        && a.foreground == b.foreground
        && a.active == b.active
        && a.fullscreen == b.fullscreen
        && a.overview == b.overview
        && a.sliding == b.sliding
}

/// Which change is told (pure, for the tests): any, but one of `Snapshot::over` alone once in `OVER_EVERY`. One that has to
/// wait stays a change at the next looks, as `last` is what was told.
#[derive(Debug, Default)]
struct Over {
    told: Option<Instant>,
}

impl Over {
    fn tells(&mut self, last: &Snapshot, now_is: &Snapshot, now: Instant) -> bool {
        if last.over == now_is.over {
            return last != now_is;
        }
        let alone = same_windows(last, now_is)
            && (&last.spots, &last.icons, &last.web, &last.programs, &last.barred) == (&now_is.spots, &now_is.icons, &now_is.web, &now_is.programs, &now_is.barred);
        if alone && self.told.is_some_and(|t| now < t + OVER_EVERY) {
            return false;
        }
        self.told = Some(now);
        true
    }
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

    /// New spots or other switches: one look a frame after the last, at the pace as it was.
    fn once(&mut self) {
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

/// Where the pointer is: points, from the main display's top left corner, y down. From any thread.
pub fn pointer_at() -> Option<(i32, i32)> {
    let at = CGEvent::location(Some(&*CGEvent::new(None)?));
    (at.x.is_finite() && at.y.is_finite()).then(|| (at.x.floor() as i32, at.y.floor() as i32))
}

#[cfg(test)]
mod tests {
    use super::super::super::{AppWindow, Rect, SpotRules, Widget};
    use super::*;

    /// One window, with what lies over it.
    fn seen(window: Rect, over: &[Rect]) -> Snapshot {
        let window = AppWindow { id: 1, pid: 100, owner: String::new(), class: String::new(), bounds: window, z: 1, in_parts: None };
        Snapshot { windows: vec![window], over: over.to_vec(), ..Snapshot::default() }
    }

    #[test]
    fn something_small_that_changes_all_the_time_is_told_once_a_second_and_then_as_it_is() {
        let (t, window) = (Instant::now(), Rect::new(0, 100, 800, 700));
        let palette = |step: i32| seen(window, &[Rect::new(300 + step, 200, 400 + step, 260)]);
        let (mut over, mut last, mut told) = (Over::default(), seen(window, &[]), Vec::new());
        // It comes, and moves on at every look for two and a half seconds, then stays.
        for look in 0..80 {
            let (at, snap) = (t + BUSY * look, palette(look.min(50) as i32));
            assert!(same_windows(&last, &snap), "the pace stays as it is");
            if over.tells(&last, &snap, at) {
                told.push(look);
                last = snap;
            }
        }
        assert_eq!(told, [0, 20, 40, 60]);
        assert_eq!(last, palette(50), "where it stays is told in the end");
        // It moves once more, long after: at once.
        assert!(over.tells(&last, &palette(70), t + BUSY * 100));
    }

    #[test]
    fn a_widget_is_followed_like_a_window_and_goes_with_the_icons_switch() {
        let window = Rect::new(0, 100, 800, 700);
        let with = |x| Snapshot { widgets: vec![Widget { id: 7, bounds: Rect::new(x, 200, x + 164, 364) }], ..seen(window, &[]) };
        assert!(same_windows(&with(900), &with(900)));
        assert!(!same_windows(&with(900), &with(901)), "one that moves is followed at every frame");
        assert!(!same_windows(&with(900), &seen(window, &[])));

        let control = AppsControl::default();
        let kept = |control: &AppsControl| {
            let mut snap = with(900);
            keep_widgets(&mut snap, control);
            snap.widgets.len()
        };
        assert_eq!(kept(&control), 1);
        control.set_rules(SpotRules::new(true, false, false, Vec::<String>::new()));
        assert_eq!(kept(&control), 1, "the other switches don't matter");
        control.set_rules(SpotRules::new(false, true, true, Vec::<String>::new()));
        assert_eq!(kept(&control), 0);
        // While text is kept free it is known where they are, whether anybody goes there or not.
        let free = |icons: bool| {
            let mut snap = with(900);
            control.set_rules(SpotRules::new(icons, true, true, Vec::<String>::new()).with_keep_free(true));
            keep_widgets(&mut snap, &control);
            (snap.widgets.len(), snap.icons.into_iter().map(|i| (i.key, i.bounds)).collect::<Vec<_>>())
        };
        assert_eq!(free(true), (1, vec![]), "a widget with a place is one of the world's occluders");
        assert_eq!(free(false), (0, vec![("widget:7".to_string(), Rect::new(900, 200, 1064, 364))]));
    }

    #[test]
    fn a_window_that_changes_is_told_at_once_and_takes_what_lies_over_it_along() {
        let (t, window, palette) = (Instant::now(), Rect::new(0, 100, 800, 700), Rect::new(300, 200, 400, 260));
        let mut over = Over::default();
        let (none, here, there) = (seen(window, &[]), seen(window, &[palette]), seen(Rect::new(0, 150, 800, 750), &[Rect::new(300, 250, 400, 310)]));
        assert!(!over.tells(&none, &none, t));
        assert!(over.tells(&none, &here, t));
        assert!(over.tells(&here, &there, t + FRAME));
        assert!(!same_windows(&here, &there), "and it is followed at every frame");
        // It goes: a change like any other.
        assert!(!over.tells(&there, &seen(there.windows[0].bounds, &[]), t + FRAME * 2));
        assert!(over.tells(&there, &seen(there.windows[0].bounds, &[]), t + FRAME + OVER_EVERY));
        // Nothing over them: windows are told as often as they change.
        for step in 1..5 {
            let at = |y| seen(Rect::new(0, y, 800, y + 600), &[]);
            assert!(over.tells(&at(100 + step), &at(101 + step), t + OVER_EVERY + FRAME * (step as u32 + 2)));
        }
    }

    #[test]
    fn windows_that_are_put_aside_are_told_at_once_and_followed_at_every_frame() {
        let (t, window) = (Instant::now(), Rect::new(0, 100, 800, 700));
        let palette = |x: i32| seen(window, &[Rect::new(x, 200, x + 100, 260)]);
        let aside = |x: i32| Snapshot { overview: vec!["display:1".into()], ..palette(x) };
        let mut over = Over::default();
        assert!(over.tells(&seen(window, &[]), &palette(300), t));
        // What lies over the windows changes with it, and would have to wait for its turn by itself.
        assert!(!over.tells(&palette(300), &palette(310), t + FRAME));
        assert!(over.tells(&palette(300), &aside(310), t + FRAME));
        assert!(over.tells(&aside(310), &palette(320), t + FRAME * 2), "and when they are back");
        assert!(!same_windows(&palette(300), &aside(300)), "the next looks come fast");
        assert!(same_windows(&aside(300), &aside(310)));
        assert!(!same_windows(&palette(300), &Snapshot { sliding: vec!["display:1".into()], ..palette(300) }), "nor when the Spaces slide");
    }

    #[test]
    fn a_window_that_is_switched_off_is_told_at_once_and_is_no_window_that_moves() {
        let (t, window) = (Instant::now(), Rect::new(0, 100, 800, 700));
        let palette = |x: i32| seen(window, &[Rect::new(x, 200, x + 100, 260)]);
        let (mut over, barred) = (Over::default(), Snapshot { barred: vec![1], ..palette(300) });
        assert!(over.tells(&seen(window, &[]), &palette(300), t));
        // Nothing moves.
        assert!(over.tells(&palette(300), &barred, t + FRAME));
        assert!(!over.tells(&barred, &barred, t + FRAME));
        // What lies over it does, and would have to wait for its turn by itself.
        assert!(!over.tells(&palette(300), &palette(310), t + FRAME));
        assert!(over.tells(&palette(310), &barred, t + FRAME));
        assert!(over.tells(&barred, &palette(310), t + FRAME * 2), "and on again");
        assert!(same_windows(&palette(300), &barred), "the pace stays as it is");
    }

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
        pace.once();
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
