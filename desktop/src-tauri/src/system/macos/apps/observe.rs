//! Change notifications from apps (`AXObserver`), on the finder's thread: an observer's run
//! loop source sits on that thread's run loop, which the thread runs while it waits, and the
//! callback only notes which app said what (`take_heard`). Nothing else happens in it.

use std::cell::RefCell;
use std::ffi::c_void;
use std::ptr::NonNull;

use objc2_application_services::{AXError, AXObserver, AXUIElement};
use objc2_core_foundation::{kCFRunLoopDefaultMode, CFRetained, CFRunLoop, CFRunLoopSource, CFString};

use super::ax::Element;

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
}

/// The notifications an observer can ask for, and what they mean.
const NAMES: [(&str, Heard); 5] = [
    ("AXValueChanged", Heard::Changed),
    ("AXSelectedTextChanged", Heard::Changed),
    ("AXCreated", Heard::Items),
    ("AXUIElementDestroyed", Heard::Items),
    ("AXSelectedChildrenChanged", Heard::Shown),
];

thread_local! {
    /// (pid, what) since the last `take_heard`; the callback runs on this thread.
    static HEARD: RefCell<Vec<(u32, Heard)>> = const { RefCell::new(Vec::new()) };
}

/// What apps said since the last call.
pub(super) fn take_heard() -> Vec<(u32, Heard)> {
    HEARD.with(|h| std::mem::take(&mut *h.borrow_mut()))
}

/// An app's observer, registered on its application element for some notifications. Dropping
/// it (on the same thread) unregisters them and takes its source off the run loop.
pub(super) struct Observer {
    observer: CFRetained<AXObserver>,
    app: Element,
    names: Vec<CFRetained<CFString>>,
    source: CFRetained<CFRunLoopSource>,
    run_loop: CFRetained<CFRunLoop>,
}

impl Observer {
    /// Observes `app` (the application element of `pid`) for what `wanted` lists; None when
    /// the app takes none of them (or isn't there).
    pub fn new(pid: u32, app: &Element, wanted: &[Heard]) -> Option<Observer> {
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
            // SAFETY: the refcon is the pid, read back as a number (never dereferenced).
            let e = unsafe { observer.add_notification(app, &cf, pid as usize as *mut c_void) };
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
        Some(Observer { observer, app: app.clone(), names, source, run_loop })
    }
}

impl Drop for Observer {
    fn drop(&mut self) {
        for name in &self.names {
            // SAFETY: names this observer registered on this element.
            let _ = unsafe { self.observer.remove_notification(&self.app, name) };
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
