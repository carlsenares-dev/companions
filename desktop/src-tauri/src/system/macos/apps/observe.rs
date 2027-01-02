//! Change notifications from apps (`AXObserver`), on the finder's thread: an observer's run
//! loop source sits on that thread's run loop, which the thread runs while it waits, and the
//! callback only notes which app said what (`take_heard`). Nothing else happens in it.

use std::cell::RefCell;
use std::ffi::c_void;
use std::ptr::NonNull;

use objc2_application_services::{AXError, AXObserver, AXUIElement};
use objc2_core_foundation::{kCFRunLoopDefaultMode, CFRetained, CFRunLoop, CFRunLoopSource, CFString};

use super::ax::{self, Application, Element};

/// What an app said, as far as the finder cares.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Heard {
    /// A value or the selection changed (typing, the caret, a scroll bar): its text may have
    /// moved.
    Changed,
    /// Something was created or destroyed (a Dock item came or went).
    Items,
    /// The Dock started to show or to hide.
    Shown,
    /// The window in front has another title (`Observer::of_window`): it may show another tab.
    Title,
}

/// The notifications an observer can ask for, and what they mean.
const NAMES: [(&str, Heard); 6] = [
    ("AXValueChanged", Heard::Changed),
    ("AXSelectedTextChanged", Heard::Changed),
    ("AXCreated", Heard::Items),
    ("AXUIElementDestroyed", Heard::Items),
    ("AXSelectedChildrenChanged", Heard::Shown),
    ("AXTitleChanged", Heard::Title),
];

thread_local! {
    /// (pid, what) since the last `take_heard`; the callback runs on this thread.
    static HEARD: RefCell<Vec<(u32, Heard)>> = const { RefCell::new(Vec::new()) };
}

/// What apps said since the last call.
pub(super) fn take_heard() -> Vec<(u32, Heard)> {
    HEARD.with(|h| std::mem::take(&mut *h.borrow_mut()))
}

/// Who is heard: an app with all that is in it, or one window alone.
enum Of {
    App(Application),
    Window(Element),
}

/// An app's observer, registered on its application element, or on one of its windows, for some
/// notifications. Dropping it (on the same thread) unregisters them and takes its source off the
/// run loop.
pub(super) struct Observer {
    observer: CFRetained<AXObserver>,
    of: Of,
    names: Vec<CFRetained<CFString>>,
    source: CFRetained<CFRunLoopSource>,
    run_loop: CFRetained<CFRunLoop>,
}

impl Observer {
    /// Observes `app` (the application element of `pid`) for what `wanted` lists; None when
    /// the app takes none of them (or isn't there).
    pub fn new(pid: u32, app: &Application, wanted: &[Heard]) -> Option<Observer> {
        Observer::start(pid, Of::App(app.clone()), wanted)
    }

    /// Hears that this window of `pid` has another title, not which one. (The window alone: Chromium says the same of
    /// everything in a page whose name changes, which would wake the finder all the time.)
    pub fn of_window(pid: u32, window: &Element) -> Option<Observer> {
        Observer::start(pid, Of::Window(window.clone()), &[Heard::Title])
    }

    fn start(pid: u32, of: Of, wanted: &[Heard]) -> Option<Observer> {
        let run_loop = CFRunLoop::current()?;
        let mut raw: *mut AXObserver = std::ptr::null_mut();
        // SAFETY: `raw` is a live local; the observer follows the Create rule.
        let e = unsafe { AXObserver::create(pid as libc::pid_t, Some(callback), NonNull::from(&mut raw)) };
        if e != AXError::Success {
            return None;
        }
        // SAFETY: Create rule.
        let observer = unsafe { CFRetained::from_raw(NonNull::new(raw)?) };
        let mut names = Vec::new();
        for (name, heard) in NAMES {
            if !wanted.contains(&heard) {
                continue;
            }
            let cf = CFString::from_static_str(name);
            let e = match &of {
                Of::App(app) => app.notify(&observer, &cf, pid as usize),
                Of::Window(window) => ax::notify(window, &observer, &cf, pid as usize),
            };
            if e == AXError::Success || e == AXError::NotificationAlreadyRegistered {
                names.push(cf);
            }
        }
        if names.is_empty() {
            return None;
        }
        // SAFETY: the observer's own source, added to this thread's run loop in its default
        // mode (the mode the thread runs).
        let source = unsafe { observer.run_loop_source() };
        run_loop.add_source(Some(&source), unsafe { kCFRunLoopDefaultMode });
        Some(Observer { observer, of, names, source, run_loop })
    }
}

impl Drop for Observer {
    fn drop(&mut self) {
        for name in &self.names {
            match &self.of {
                Of::App(app) => app.stop_notifying(&self.observer, name),
                Of::Window(window) => ax::stop_notifying(window, &self.observer, name),
            }
        }
        // SAFETY: reading CoreFoundation's mode constant.
        self.run_loop.remove_source(Some(&self.source), unsafe { kCFRunLoopDefaultMode });
    }
}

unsafe extern "C-unwind" fn callback(_: NonNull<AXObserver>, _: NonNull<AXUIElement>, name: NonNull<CFString>, refcon: *mut c_void) {
    // SAFETY: the system passes the notification's name, alive for the call.
    let name = unsafe { name.as_ref() }.to_string();
    let Some(&(_, heard)) = NAMES.iter().find(|(n, _)| *n == name) else { return };
    let pid = refcon as usize as u32;
    HEARD.with(|h| {
        if let Ok(mut h) = h.try_borrow_mut() {
            // A burst (a toolbar refreshing) needs only one entry per app and kind.
            if !h.contains(&(pid, heard)) {
                h.push((pid, heard));
            }
        }
    });
}
