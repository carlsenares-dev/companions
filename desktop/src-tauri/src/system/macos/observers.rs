//! Block observers on AppKit's and Foundation's notification centers, removed when dropped.
//!
//! AppKit posts its workspace notifications, and Foundation delivers distributed ones, on the
//! main thread's run loop, whichever thread added the observer (tried: an observer added on a
//! thread with its own run loop still ran on the main thread, and not at all while the main
//! thread didn't run its loop). So the blocks only send a message to the watcher's own thread.

use std::ptr::NonNull;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{NSObjectProtocol, ProtocolObject};
use objc2::Message;
use objc2_foundation::{NSNotification, NSNotificationCenter, NSString};

#[derive(Default)]
pub struct Observers(Vec<(Retained<NSNotificationCenter>, Retained<ProtocolObject<dyn NSObjectProtocol>>)>);

// SAFETY: NSNotificationCenter is thread-safe (objc2 marks it Send and Sync), and the observer
// tokens are only ever handed back to their center's `removeObserver:`, which may be called from
// any thread.
unsafe impl Send for Observers {}

impl Observers {
    /// Calls `on` (on the posting thread, usually the main thread) for every `name` notification.
    pub fn add(&mut self, center: &NSNotificationCenter, name: &NSString, on: impl Fn() + Send + Sync + 'static) {
        self.add_told(center, name, move |_| on());
    }

    /// The same, and `on` gets the notification, which says what it is about.
    pub fn add_told(&mut self, center: &NSNotificationCenter, name: &NSString, on: impl Fn(&NSNotification) + Send + Sync + 'static) {
        // SAFETY: the center hands the block its notification, which is there for as long as the call lasts.
        let block = RcBlock::new(move |told: NonNull<NSNotification>| on(unsafe { told.as_ref() }));
        // SAFETY: no object filter and no queue (the block runs on the posting thread); the block
        // is Send and Sync, as the center may call it from any thread.
        let token = unsafe { center.addObserverForName_object_queue_usingBlock(Some(name), None, None, &block) };
        self.0.push((center.retain(), token));
    }
}

impl Drop for Observers {
    fn drop(&mut self) {
        for (center, token) in self.0.drain(..) {
            // SAFETY: a token this center returned.
            unsafe { center.removeObserver(token.as_ref()) };
        }
    }
}
