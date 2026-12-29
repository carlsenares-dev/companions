//! Quit from the Dock's menu (the app is in the Dock while the settings window is open: `front.rs`), and with Cmd+Q in
//! the app switcher, which is the Dock, too. It ends the app like the tray's Quit: what is typed in the settings window
//! is saved first, or the window says that it isn't.
//!
//! The Dock asks with an Apple event, and AppKit would end the app on that at once (`terminate:`), as it does when
//! the session ends or another program asks. Those stay as they are: nothing of ours holds up a log out. AppKit asks
//! the app's delegate before it ends (`applicationShouldTerminate:`), but tao's delegate has no such method. So it gets
//! one here.

use std::ffi::{c_char, CStr};
use std::sync::OnceLock;

use objc2::ffi::class_addMethod;
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{msg_send, sel, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSApplicationTerminateReply, NSRunningApplication};
use objc2_foundation::{NSAppleEventDescriptor, NSAppleEventManager};
use serde_json::json;
use tauri::{AppHandle, Manager};

use crate::overlay::Overlays;

const DOCK: &str = "com.apple.dock";
/// The event's class and its name ("quit application"), and the attribute with its sender's process id.
const CORE: u32 = u32::from_be_bytes(*b"aevt");
const QUIT: u32 = u32::from_be_bytes(*b"quit");
const SENDER: u32 = u32::from_be_bytes(*b"spid");
/// What the method takes and gives: an NSUInteger from the object, the selector and the app.
const TYPES: &CStr = c"Q@:@";

static APP: OnceLock<AppHandle> = OnceLock::new();

/// From now on Quit in the Dock is the tray's. Once, on the main thread.
pub fn start(app: &AppHandle) {
    let added = MainThreadMarker::new().is_some_and(|mtm| {
        let Some(delegate) = NSApplication::sharedApplication(mtm).delegate() else { return false };
        let delegate: &AnyObject = (*delegate).as_ref();
        let _ = APP.set(app.clone());
        add_to(delegate.class())
    });
    if !added {
        app.state::<Overlays>().logger()(json!({ "kind": "dock", "problem": "Quit in the Dock ends the app without asking the settings window" }));
    }
}

/// Gives the class the method, unless it has one of its own.
fn add_to(class: &AnyClass) -> bool {
    type Method = extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject) -> NSApplicationTerminateReply;
    let method: Method = should_terminate;
    // SAFETY: the function takes and returns what TYPES says, which is what AppKit calls this method with; Imp is any
    // method's type and only ever called as what it is.
    unsafe {
        let imp = std::mem::transmute::<Method, Imp>(method);
        let types: *const c_char = TYPES.as_ptr();
        class_addMethod(std::ptr::from_ref(class).cast_mut(), sel!(applicationShouldTerminate:), imp, types).as_bool()
    }
}

extern "C-unwind" fn should_terminate(_: &AnyObject, _: Sel, _: *mut AnyObject) -> NSApplicationTerminateReply {
    match APP.get() {
        Some(app) if from_dock(asked_by()) => {
            app.state::<Overlays>().logger()(json!({ "kind": "dock", "quit": true }));
            crate::tray::quit_app(app);
            NSApplicationTerminateReply::TerminateCancel
        }
        _ => NSApplicationTerminateReply::TerminateNow,
    }
}

/// The program whose Apple event asks the app to quit now (its bundle identifier).
fn asked_by() -> Option<String> {
    let event = NSAppleEventManager::sharedAppleEventManager().currentAppleEvent()?;
    // SAFETY: the event's own getters: two four-character codes, and an attribute by its code, or none.
    let (class, id, sender): (u32, u32, Option<Retained<NSAppleEventDescriptor>>) =
        unsafe { (msg_send![&*event, eventClass], msg_send![&*event, eventID], msg_send![&*event, attributeDescriptorForKeyword: SENDER]) };
    if (class, id) != (CORE, QUIT) {
        return None;
    }
    let sender = sender?.int32Value();
    Some(NSRunningApplication::runningApplicationWithProcessIdentifier(sender)?.bundleIdentifier()?.to_string())
}

fn from_dock(asks: Option<String>) -> bool {
    asks.as_deref() == Some(DOCK)
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::runtime::{ClassBuilder, NSObject};
    use objc2::ClassType;

    #[test]
    fn only_the_docks_quit_is_the_trays() {
        assert!(from_dock(Some("com.apple.dock".into())));
        assert!(!from_dock(Some("com.apple.loginwindow".into())), "the end of a session isn't held up");
        assert!(!from_dock(Some("com.example.other".into())));
        assert!(!from_dock(None), "the app itself, or nobody known");
    }

    #[test]
    fn a_class_without_the_method_gets_it_once_and_the_app_still_ends_on_others_requests() {
        let class = ClassBuilder::new(c"CompanionsTestDelegate", NSObject::class()).unwrap().register();
        assert!(add_to(class));
        assert!(!add_to(class), "a method that is there stays");
        // SAFETY: a plain object of the class made above, and the method with the types it was added with.
        let answer: NSApplicationTerminateReply = unsafe {
            let delegate: Retained<AnyObject> = msg_send![class, new];
            msg_send![&*delegate, applicationShouldTerminate: std::ptr::null_mut::<AnyObject>()]
        };
        assert_eq!(answer, NSApplicationTerminateReply::TerminateNow, "nobody asks here, least of all the Dock");
    }
}
