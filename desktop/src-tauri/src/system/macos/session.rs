//! Idle time, power, and the session: locked or unlocked, asleep or awake, the display off or
//! on, the power changing. Nothing here needs a permission (tried as a background app of its
//! own with no privacy permission at all: the idle time and the input counters read the same).
//!
//! The events come from notifications AppKit and Foundation deliver on the main thread's run
//! loop (`observers`): NSWorkspace's sleep, wake, screens asleep or awake and the session given
//! to another user or back (fast user switching), and the
//! distributed `com.apple.screenIsLocked` / `com.apple.screenIsUnlocked`. The power is read
//! right away, every `POWER_POLL` and when the low power mode changes
//! (`NSProcessInfoPowerStateDidChangeNotification`); a change of the power source shows within
//! that poll.

use std::ffi::c_void;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use objc2_app_kit::{
    NSWorkspace, NSWorkspaceDidWakeNotification, NSWorkspaceScreensDidSleepNotification,
    NSWorkspaceScreensDidWakeNotification, NSWorkspaceSessionDidBecomeActiveNotification,
    NSWorkspaceSessionDidResignActiveNotification, NSWorkspaceWillSleepNotification,
};
use objc2_core_foundation::{CFBoolean, CFDictionary, CFRetained, CFString, CFType};
use objc2_core_graphics::{CGEventSource, CGEventSourceStateID, CGEventType, CGSessionCopyCurrentDictionary};
use objc2_foundation::{
    NSDistributedNotificationCenter, NSNotificationCenter, NSProcessInfo, NSProcessInfoPowerStateDidChangeNotification,
    NSString,
};

use super::super::{Power, SessionEvent, SessionNow};
use super::display;
use super::observers::Observers;

/// How often the power is read when nothing announces a change (about 0.06 ms a reading).
const POWER_POLL: Duration = Duration::from_secs(2);

/// `kCGAnyInputEventType`: keys, buttons, moves and scrolls alike.
const ANY_INPUT: CGEventType = CGEventType(u32::MAX);

/// The combined session state counts synthetic input too (a mouse and keyboard shared from
/// another computer); the HID state would see only this Mac's own devices.
const SESSION: CGEventSourceStateID = CGEventSourceStateID::CombinedSessionState;

/// Time since the last event of any of these kinds.
fn since(kinds: &[CGEventType]) -> u64 {
    let ms = |&kind| {
        let seconds = CGEventSource::seconds_since_last_event_type(SESSION, kind);
        if seconds.is_finite() && seconds > 0.0 { (seconds * 1000.0) as u64 } else { 0 }
    };
    kinds.iter().map(ms).min().unwrap_or(0)
}

pub fn idle_ms() -> u64 {
    since(&[ANY_INPUT])
}

pub fn typed_ms() -> Option<u64> {
    Some(since(&[CGEventType::KeyDown, CGEventType::FlagsChanged, CGEventType::ScrollWheel]))
}

pub fn presses() -> Option<(u32, u64)> {
    let kinds = [CGEventType::LeftMouseDown, CGEventType::RightMouseDown, CGEventType::OtherMouseDown];
    let count = kinds.iter().fold(0u32, |sum, &kind| sum.wrapping_add(CGEventSource::counter_for_event_type(SESSION, kind)));
    Some((count, since(&kinds)))
}

#[link(name = "IOKit", kind = "framework")]
extern "C" {
    /// A snapshot of the power sources (Create rule), or null.
    fn IOPSCopyPowerSourcesInfo() -> *const c_void;
    /// "AC Power", "Battery Power" or "UPS Power" (Get rule), or null.
    fn IOPSGetProvidingPowerSourceType(snapshot: *const c_void) -> *const CFString;
}

pub fn power() -> Power {
    // SAFETY: IOKit returns a retained CF object or null; it is released when `info` drops.
    let info: Option<CFRetained<CFType>> =
        unsafe { std::ptr::NonNull::new(IOPSCopyPowerSourcesInfo() as *mut CFType).map(|p| CFRetained::from_raw(p)) };
    let source = info.as_ref().and_then(|info| {
        // SAFETY: `info` is the snapshot IOKit gave; the string it returns lives as long as it.
        let s = unsafe { IOPSGetProvidingPowerSourceType((&**info as *const CFType).cast()).as_ref() };
        s.map(|s| s.to_string())
    });
    // Called from threads without an autorelease pool (the app's tick).
    let battery_saver = objc2::rc::autoreleasepool(|_| NSProcessInfo::processInfo().isLowPowerModeEnabled());
    Power { on_battery: on_battery(source.as_deref()), battery_saver }
}

/// Whether the providing power source is a battery (a UPS counts, as on Windows).
fn on_battery(source: Option<&str>) -> bool {
    matches!(source, Some("Battery Power" | "UPS Power"))
}

enum Msg {
    Event(SessionEvent),
    /// The low power mode may have changed.
    Power,
    Stop,
}

/// Stops watching when dropped.
pub struct SessionWatcher {
    tx: Sender<Msg>,
    thread: Option<JoinHandle<()>>,
    observers: Option<Observers>,
}

impl Drop for SessionWatcher {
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

pub fn watch_session<F>(on_event: F) -> SessionWatcher
where
    F: FnMut(SessionEvent) + Send + 'static,
{
    let (tx, rx) = mpsc::channel();
    let observers = observe(&tx);
    let thread = thread::Builder::new()
        .name("companions-session-watch".into())
        .spawn(move || session_thread(Box::new(on_event), rx))
        .ok();
    SessionWatcher { tx, thread, observers: Some(observers) }
}

fn observe(tx: &Sender<Msg>) -> Observers {
    let mut observers = Observers::default();
    let send = |msg: fn() -> Msg| {
        let tx = tx.clone();
        move || {
            let _ = tx.send(msg());
        }
    };
    let workspace = NSWorkspace::sharedWorkspace().notificationCenter();
    // SAFETY: reading AppKit's notification name constants.
    let events = unsafe {
        [
            (NSWorkspaceWillSleepNotification, (|| Msg::Event(SessionEvent::Suspended)) as fn() -> Msg),
            (NSWorkspaceDidWakeNotification, || Msg::Event(SessionEvent::Resumed)),
            (NSWorkspaceScreensDidSleepNotification, || Msg::Event(SessionEvent::DisplayOff)),
            (NSWorkspaceScreensDidWakeNotification, || Msg::Event(SessionEvent::DisplayOn)),
            (NSWorkspaceSessionDidResignActiveNotification, || Msg::Event(SessionEvent::Inactive)),
            (NSWorkspaceSessionDidBecomeActiveNotification, || Msg::Event(SessionEvent::Active)),
        ]
    };
    for (name, msg) in events {
        observers.add(&workspace, name, send(msg));
    }
    let distributed = NSDistributedNotificationCenter::defaultCenter();
    let locks: [(&str, fn() -> Msg); 2] = [
        ("com.apple.screenIsLocked", || Msg::Event(SessionEvent::Locked)),
        ("com.apple.screenIsUnlocked", || Msg::Event(SessionEvent::Unlocked)),
    ];
    for (name, msg) in locks {
        observers.add(&distributed, &NSString::from_str(name), send(msg));
    }
    // SAFETY: reading Foundation's notification name constant.
    let low_power = unsafe { NSProcessInfoPowerStateDidChangeNotification };
    observers.add(&NSNotificationCenter::defaultCenter(), low_power, send(|| Msg::Power));
    observers
}

/// Whether this session is the one at the computer, and whether it is locked. The lock flag isn't always supplied, and there is none while
/// the session isn't locked.
fn flags() -> (Option<bool>, Option<bool>) {
    let Some(session) = CGSessionCopyCurrentDictionary() else { return (None, None) };
    // SAFETY: the session dictionary has string keys and CF object values.
    let session: &CFDictionary<CFString, CFType> = unsafe { session.cast_unchecked() };
    let flag = |key: &'static str| session.get(&CFString::from_static_str(key))?.downcast_ref::<CFBoolean>().map(|b| b.as_bool());
    (flag("kCGSSessionOnConsoleKey"), flag("CGSSessionScreenIsLocked"))
}

/// The lock flag's absence never counts as an unlock here.
fn reconcile(tell: &mut dyn FnMut(SessionEvent)) {
    let (active, locked) = flags();
    super::super::session_status(active, locked, tell);
}

/// Asked instead of told. From any thread.
pub fn session_now() -> SessionNow {
    let (active, locked) = flags();
    SessionNow { awake: display::any_awake(), active, locked }
}

fn session_thread(mut on_event: Box<dyn FnMut(SessionEvent) + Send>, rx: Receiver<Msg>) {
    reconcile(&mut on_event);
    let mut reported = PowerReport::default();
    loop {
        if let Some(event) = reported.update(power()) {
            on_event(event);
        }
        match rx.recv_timeout(POWER_POLL) {
            Ok(Msg::Event(event)) => {
                if matches!(event, SessionEvent::Resumed | SessionEvent::Active) {
                    reconcile(&mut on_event);
                }
                on_event(event);
            }
            Ok(Msg::Power) | Err(RecvTimeoutError::Timeout) => {}
            Ok(Msg::Stop) | Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

/// The power last reported, so it is reported once at the start and then only when it changes.
#[derive(Debug, Default)]
struct PowerReport(Option<Power>);

impl PowerReport {
    fn update(&mut self, power: Power) -> Option<SessionEvent> {
        if self.0 == Some(power) {
            return None;
        }
        self.0 = Some(power);
        Some(SessionEvent::Power(power))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returning_to_the_console_does_not_infer_an_unlock() {
        let mut events = Vec::new();
        super::super::super::session_status(Some(true), None, |event| events.push(event));
        assert_eq!(events, [SessionEvent::Active]);
    }

    #[test]
    fn power_sources() {
        assert!(on_battery(Some("Battery Power")));
        assert!(on_battery(Some("UPS Power")));
        assert!(!on_battery(Some("AC Power")));
        assert!(!on_battery(None), "a Mac without a battery, or IOKit saying nothing");
    }

    #[test]
    fn power_is_reported_at_once_then_on_changes() {
        let mut r = PowerReport::default();
        let mains = Power { on_battery: false, battery_saver: false };
        let battery = Power { on_battery: true, battery_saver: false };
        assert_eq!(r.update(mains), Some(SessionEvent::Power(mains)));
        assert_eq!(r.update(mains), None);
        assert_eq!(r.update(battery), Some(SessionEvent::Power(battery)));
        assert_eq!(r.update(battery), None);
    }

    #[test]
    fn idle_time_and_power_answer() {
        // The real values depend on the machine; they only have to come back (no prompt, no hang).
        let any = idle_ms();
        let (_, pressed) = presses().unwrap();
        // (Read after it, and a kind by itself is never newer than any input.)
        assert!(typed_ms().unwrap() + 50 >= any && pressed + 50 >= any);
        let _ = power();
        let _ = session_now();
    }
}
