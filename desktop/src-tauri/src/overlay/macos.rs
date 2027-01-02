//! AppKit window code for the overlays and the global cursor: the same functions as `windows.rs`.
//!
//! Every overlay is a non-activating panel, so the app you were typing in keeps the keyboard, also while you click or drag a
//! companion. Tauri makes an ordinary window, so an overlay has two: Tauri's, which never shows and holds Tauri's side of it (the
//! label, the page's commands, its end), and a panel of our own over it, a `CompanionsOverlay` below. `attach` makes that one and moves
//! the page into it; when Tauri's is destroyed it is closed (`close`). So whatever shows, moves or asks an overlay's window goes
//! through `Native` or `panel_of`, never through Tauri's window. The panel can never become the key or main window. WKWebView
//! takes the first click of a window that isn't key (`accept_first_mouse` in `desktop.rs`), so a press on a companion is a normal
//! pointerdown, and a drag follows.
//!
//! No object ever gets another class here (`object_setClass`), although that would turn Tauri's window into a panel in one line.
//! WebKit and AppKit itself watch a window from early on (key-value observing), and macOS finds such a watch again only under the
//! class the window had when it began. Under another one it can't be ended when the window goes: macOS throws an exception then, and the
//! app is gone, whenever a display comes, goes or changes its size (`tests/live/displays.mjs`).
//!
//! - Level: the Dock's + 1 (21). Above normal and floating windows and above the Dock, so
//!   companions standing on the Dock are drawn over it; below Spotlight (23), the menu bar (24),
//!   its menus and Control Center. Notification banners share level 21 and come in front of the
//!   overlays because they are ordered in later.
//! - Spaces: on every Space, hidden by Mission Control (transient), never in the window cycle;
//!   in full-screen apps' Spaces only while "Also in full screen" is on
//!   (`fullScreenAuxiliary`; off, macOS keeps the overlays out of them). Or in one Space of their own, which doesn't slide
//!   away when a window goes to full screen (`space.rs`): macOS does nothing of this there, and all of it again once they are out.
//! - Click-through: `ignoresMouseEvents`. The tracker records the decision under the state lock
//!   (`want_click_through`); `sync_click_through` applies it on the main thread, as AppKit
//!   requires, reading the latest decision when it runs there.
//! - Coordinates: desktop units are points in CoreGraphics' global display space (origin at the
//!   main display's top-left, y down, `system/mod.rs`). AppKit's frames start at the bottom left,
//!   so `to_frame` flips them. WKWebView draws at the screen's backing scale by itself, so pages stay
//!   in points (`device_pixels` is false) and an art pixel is whole device pixels on Retina.

use std::cell::RefCell;
use std::collections::HashMap;
use std::mem::ManuallyDrop;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::{define_class, msg_send, sel, ClassType, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAppearance, NSAppearanceCustomization, NSAppearanceNameAqua, NSAppearanceNameDarkAqua, NSApplication, NSBackingStoreType, NSColor, NSPanel, NSResponder,
    NSScreen, NSView, NSWindow, NSWindowAnimationBehavior, NSWindowCollectionBehavior, NSWindowStyleMask,
};
use objc2_core_foundation::{kCFRunLoopCommonModes, CFRunLoop, CFType};
use objc2_core_graphics::{kCGDockWindowLevel, CGEventSource, CGEventSourceStateID, CGMouseButton};
use objc2_foundation::{NSObject, NSObjectProtocol, NSPoint, NSProcessInfo, NSRect, NSSize};
use serde_json::{json, Value};
use tauri::{Theme, WebviewWindow, WindowEvent};

use super::{buttons, own_space, watch::Input, Pointer, Rect};

/// Above the Dock, below everything the system shows over apps (see the top of this file).
const LEVEL: isize = kCGDockWindowLevel as isize + 1;

define_class!(
    /// An overlay window: a panel that never activates the app and never takes the keyboard,
    /// and whose frame AppKit leaves as it is (by default a window is kept below the menu bar).
    #[unsafe(super(NSPanel, NSWindow, NSResponder, NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "CompanionsOverlay"]
    struct OverlayPanel;

    impl OverlayPanel {
        #[unsafe(method(canBecomeKeyWindow))]
        fn can_become_key_window(&self) -> bool {
            false
        }

        #[unsafe(method(canBecomeMainWindow))]
        fn can_become_main_window(&self) -> bool {
            false
        }

        #[unsafe(method(constrainFrameRect:toScreen:))]
        fn constrain_frame_rect(&self, frame: NSRect, _screen: Option<&NSScreen>) -> NSRect {
            frame
        }
    }
);

impl OverlayPanel {
    /// One without a frame, and non-activating from the start. (The other mask is the one Tauri's window has. Without a title bar it
    /// changes nothing.)
    fn make(frame: NSRect, mtm: MainThreadMarker) -> Retained<Self> {
        let style = NSWindowStyleMask::Borderless | NSWindowStyleMask::FullSizeContentView | NSWindowStyleMask::NonactivatingPanel;
        let panel = Self::alloc(mtm).set_ivars(());
        // SAFETY: NSWindow's own initializer with what it takes. Closing doesn't release the panel, as it is held here (`PANELS`).
        unsafe {
            let panel: Retained<Self> = msg_send![
                super(panel),
                initWithContentRect: frame,
                styleMask: style,
                backing: NSBackingStoreType::Buffered,
                defer: false,
            ];
            panel.setReleasedWhenClosed(false);
            panel
        }
    }
}

thread_local! {
    /// The overlays' panels by the labels of Tauri's windows, on the main thread (none on any other). Those that are still there when the
    /// app ends go with it: nothing is released then, as AppKit may be gone before.
    static PANELS: RefCell<HashMap<String, ManuallyDrop<Retained<OverlayPanel>>>> = RefCell::default();
}

/// The panel of an overlay. None for another window of ours, and for one that is gone. Main thread only.
fn panel_of(label: &str) -> Option<Retained<OverlayPanel>> {
    PANELS.with_borrow(|all| all.get(label).map(|panel| Retained::clone(panel)))
}

/// The panel of an overlay goes, now that Tauri's window does. Its page is taken out of it first, if it is still there.
fn close(label: &str) {
    let Some(panel) = PANELS.with_borrow_mut(|all| all.remove(label)) else { return };
    let panel = ManuallyDrop::into_inner(panel);
    let number = u64::try_from(panel.windowNumber()); // (It has none once it is closed.)
    panel.orderOut(None);
    panel.setContentView(None);
    panel.close();
    if let (Some(mtm), Ok(number)) = (MainThreadMarker::new(), number) {
        own_space::closed(mtm, number);
    }
}

/// An overlay's window, whether it should currently ignore the mouse, and whether it should be
/// shown (full screen in front hides it). The panel is only touched on the main thread,
/// looked up each time (one that is gone is skipped; one on its way out stays hidden).
#[derive(Clone)]
pub struct Native {
    on_main: OnMain,
    input: Arc<Input>,
    shown: Arc<AtomicBool>,
    /// In full-screen Spaces too ("Also in full screen").
    over_full_screen: Arc<AtomicBool>,
    /// To be in the overlays' own Space (`space.rs`), and whether it was put there. (That is only changed on the main thread.)
    own_space: Arc<AtomicBool>,
    inside: Arc<AtomicBool>,
}

/// Runs a job with the overlay's panel on the main thread, without waiting for it (at once when called there).
type OnMain = Arc<dyn Fn(Box<dyn FnOnce(&NSWindow) + Send>) + Send + Sync>;

fn with_panel(window: &WebviewWindow) -> OnMain {
    let window = window.clone();
    Arc::new(move |job: Box<dyn FnOnce(&NSWindow) + Send>| {
        let of = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Some(panel) = panel_of(of.label()) {
                job(&panel);
            }
        });
    })
}

#[cfg(test)]
impl Native {
    /// One for tests, without a window: whenever something would be done with that, `there` is whether it would be on screen then.
    pub fn pretend(there: Arc<AtomicBool>) -> Native {
        let shown = Arc::new(AtomicBool::new(true));
        let wish = shown.clone();
        Native {
            on_main: Arc::new(move |_job: Box<dyn FnOnce(&NSWindow) + Send>| there.store(wish.load(Ordering::SeqCst), Ordering::SeqCst)),
            input: Input::new(0),
            shown,
            over_full_screen: Arc::new(AtomicBool::new(false)),
            own_space: Arc::new(AtomicBool::new(false)),
            inside: Arc::new(AtomicBool::new(false)),
        }
    }

    /// The same one with a window's number.
    pub fn numbered(self, number: isize) -> Native {
        Native { input: Input::new(number), ..self }
    }
}

/// The AppKit object of a window as Tauri made it, which for an overlay is the one that never shows. Main thread only (Tauri answers
/// there without a round trip).
fn ns_window(window: &WebviewWindow) -> Option<Retained<NSWindow>> {
    let ptr = window.ns_window().ok()?.cast::<NSWindow>();
    // SAFETY: Tauri hands out its live NSWindow; retaining keeps it alive while it is used here.
    unsafe { Retained::retain(ptr) }
}

/// The window's number, as the window list has it (`system/macos/list.rs`). Main thread only.
pub fn window_id(window: &WebviewWindow) -> Option<u64> {
    u64::try_from(ns_window(window)?.windowNumber()).ok().filter(|&id| id > 0)
}

/// Shows an ordinary window of ours behind all others, without activating the app. Main thread only.
pub fn show_behind(window: &WebviewWindow) {
    if let Some(ns) = ns_window(window) {
        ns.orderBack(None);
    }
}

/// Brings an ordinary window of ours in front of every app's, also while ours isn't the active one (then without
/// the keyboard). Main thread only.
pub fn show_in_front(window: &WebviewWindow) {
    if let Some(ns) = ns_window(window) {
        ns.orderFrontRegardless();
    }
}

/// The same for one that may be minimized. macOS shows it on its own Space and leaves everyone on theirs, so what
/// is in front there (`_behind`) doesn't matter. Main thread only.
pub fn raise_quietly(window: &WebviewWindow, _behind: Option<u64>) {
    if let Some(ns) = ns_window(window) {
        if ns.isMiniaturized() {
            ns.deminiaturize(None);
        }
        ns.orderFrontRegardless();
    }
}

/// Keeps an ordinary window of ours out of full screen, so its green button zooms it: closing, a full-screen window
/// would leave an empty Space behind until it is taken down (`take_down.rs`). Main thread only.
pub fn no_full_screen(window: &WebviewWindow) {
    if let Some(ns) = ns_window(window) {
        ns.setCollectionBehavior(ns.collectionBehavior() | NSWindowCollectionBehavior::FullScreenNone);
    }
}

/// Makes an ordinary window of ours light or dark, its title bar and its page, or as the computer is (none). Main thread only.
pub fn set_theme(window: &WebviewWindow, theme: Option<Theme>) {
    if let Some(ns) = ns_window(window) {
        // SAFETY: reading AppKit's appearance name constants.
        let name = theme.map(|theme| unsafe { if theme == Theme::Dark { NSAppearanceNameDarkAqua } else { NSAppearanceNameAqua } });
        ns.setAppearance(name.and_then(NSAppearance::appearanceNamed).as_deref());
    }
}

/// Runs `f` with the overlay's window on the main thread, without waiting for it (at once when
/// called there).
fn on_main(native: &Native, f: impl FnOnce(&Native, &NSWindow) + Send + 'static) {
    let n = native.clone();
    (native.on_main)(Box::new(move |window: &NSWindow| f(&n, window)));
}

fn io_error(message: &str) -> tauri::Error {
    tauri::Error::Io(std::io::Error::other(message.to_string()))
}

/// Makes the window an overlay: a panel with its page in it covers exactly `bounds` and shows, without activating
/// the app. Must run on the main thread, before the tracker starts.
pub fn attach(window: &WebviewWindow, bounds: Rect) -> tauri::Result<Native> {
    let mtm = MainThreadMarker::new().ok_or_else(|| io_error("overlays are made on the main thread"))?;
    let made = ns_window(window).ok_or_else(|| io_error("the overlay has no window"))?;
    let height = main_height(mtm).ok_or_else(|| io_error("there is no screen for the overlay"))?;
    let ns = OverlayPanel::make(to_frame(bounds, height), mtm);
    ns.setTitle(&made.title());
    ns.setAcceptsMouseMovedEvents(true);
    prevent_activation(&ns);
    // Panels hide while their app is inactive, which this one always is.
    ns.setHidesOnDeactivate(false);
    // Nor do they go with "Hide Companions" (the settings window's app menu, Cmd+H).
    ns.setCanHide(false);
    ns.setLevel(LEVEL);
    ns.setCollectionBehavior(spaces(false));
    ns.setExcludedFromWindowsMenu(true);
    ns.setAnimationBehavior(NSWindowAnimationBehavior::None);
    ns.setHasShadow(false);
    ns.setOpaque(false);
    ns.setBackgroundColor(Some(&NSColor::clearColor()));
    ns.setIgnoresMouseEvents(true);
    // (Again: whatever AppKit made of the frame at first, this one stands.)
    ns.setFrame_display(to_frame(bounds, height), true);
    // The page, with the view it is in. Tauri's window gets an empty one instead, as tao counts on there being one.
    let page = made.contentView();
    made.setContentView(Some(&NSView::new(mtm)));
    ns.setContentView(page.as_deref());
    let label = window.label().to_string();
    PANELS.with_borrow_mut(|all| all.insert(label.clone(), ManuallyDrop::new(ns.clone())));
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            close(&label);
        }
    });
    ns.orderFrontRegardless();
    Ok(Native {
        on_main: with_panel(window),
        input: Input::new(ns.windowNumber()),
        shown: Arc::new(AtomicBool::new(true)),
        over_full_screen: Arc::new(AtomicBool::new(false)),
        own_space: Arc::new(AtomicBool::new(false)),
        inside: Arc::new(AtomicBool::new(false)),
    })
}

/// Which Spaces an overlay is in: every one, hidden while Mission Control shows (transient),
/// never in the window cycle, and full-screen apps' Spaces too when `over_full_screen`
/// (`fullScreenAuxiliary`, else `fullScreenNone`). With Stage Manager it is on every app's stage
/// (`canJoinAllApplications`, from macOS 13 on, the oldest the app runs on): while the settings window is open, this is
/// an app whose windows leave the stage with it (`macos/front.rs`).
fn spaces(over_full_screen: bool) -> NSWindowCollectionBehavior {
    let full_screen =
        if over_full_screen { NSWindowCollectionBehavior::FullScreenAuxiliary } else { NSWindowCollectionBehavior::FullScreenNone };
    NSWindowCollectionBehavior::CanJoinAllSpaces
        | NSWindowCollectionBehavior::CanJoinAllApplications
        | NSWindowCollectionBehavior::Transient
        | NSWindowCollectionBehavior::IgnoresCycle
        | full_screen
}

/// "Also in full screen": the overlay joins full-screen Spaces (or leaves them), or is in the overlays' own Space (`own`). On the
/// main thread, without waiting for it; the latest wish wins. A shown overlay is ordered in
/// again, so it appears in (or goes from) the Space in front at once.
pub fn join_spaces(native: &Native, over_full_screen: bool, own: bool) {
    native.over_full_screen.store(over_full_screen, Ordering::SeqCst);
    native.own_space.store(own, Ordering::SeqCst);
    on_main(native, |n, window| {
        let own = n.own_space.load(Ordering::SeqCst);
        // (Before its behavior changes: while it is in there, that says nothing.)
        if !own {
            leave_own_space(n, window);
        }
        let wanted = spaces(n.over_full_screen.load(Ordering::SeqCst));
        if window.collectionBehavior() != wanted {
            window.setCollectionBehavior(wanted);
            if n.shown.load(Ordering::SeqCst) {
                window.orderFrontRegardless();
            }
        }
        if own {
            enter_own_space(n, window);
        }
    });
}

/// The main thread, and the window's number. None for one that is gone.
fn numbered(window: &NSWindow) -> Option<(MainThreadMarker, u64)> {
    Some((MainThreadMarker::new()?, u64::try_from(window.windowNumber()).ok()?))
}

/// Once, and only a window that is on the screen: one that is hidden now goes in when it shows (`show`).
fn enter_own_space(n: &Native, window: &NSWindow) {
    let Some((mtm, number)) = numbered(window) else { return };
    if number > 0 && n.shown.load(Ordering::SeqCst) && !n.inside.swap(true, Ordering::SeqCst) {
        own_space::enter(mtm, number);
    }
}

fn leave_own_space(n: &Native, window: &NSWindow) {
    let Some((mtm, number)) = numbered(window) else { return };
    if n.inside.swap(false, Ordering::SeqCst) {
        own_space::leave(mtm, number, n.shown.load(Ordering::SeqCst), || window.orderFrontRegardless());
    }
}

/// Once a second: whether the window is still in the overlays' own Space, if it was put there and is on the screen, or whether it is in an
/// ordinary one again, if it came out. On the main thread, without waiting for it; `own_space::failed` and `own_space::astray` say when it
/// isn't.
pub fn look_at_space(native: &Native) {
    on_main(native, look_where_it_is);
}

fn look_where_it_is(n: &Native, window: &NSWindow) {
    let Some((mtm, number)) = numbered(window) else { return };
    if n.shown.load(Ordering::SeqCst) {
        own_space::look(mtm, number, || window.orderFrontRegardless());
    }
}

/// The window's number, as the window list has it, from any thread.
pub fn number(native: &Native) -> Option<u64> {
    u64::try_from(native.input.id).ok().filter(|&id| id > 0)
}

/// The version of macOS, its first number.
pub fn system_version() -> isize {
    NSProcessInfo::processInfo().operatingSystemVersion().majorVersion
}

/// The window server activates an app when one of its windows is clicked, unless the window
/// carries the "prevents activation" flag. AppKit sets that flag only for a panel created as a
/// non-activating one, not when the style is changed later (measured: with the style alone, a
/// click on a companion made the app frontmost). The overlays' panels are created so, and the flag
/// is set all the same, with AppKit's own private setter, when it exists.
fn prevent_activation(ns: &NSWindow) {
    if ns.respondsToSelector(sel!(_setPreventsActivation:)) {
        // SAFETY: an NSWindow method taking a BOOL (checked to exist above), on the main thread.
        unsafe {
            let _: () = msg_send![ns, _setPreventsActivation: true];
        }
    }
}

/// Whether the window carries that flag, for the log (None where AppKit has no getter).
fn prevents_activation(ns: &NSWindow) -> Option<bool> {
    // SAFETY: a BOOL getter without arguments (checked to exist), on the main thread.
    ns.respondsToSelector(sel!(_preventsActivation)).then(|| unsafe { msg_send![ns, _preventsActivation] })
}

/// Height of the main display (the one with the menu bar, where both coordinate spaces start).
fn main_height(mtm: MainThreadMarker) -> Option<f64> {
    NSScreen::screens(mtm).firstObject().map(|s| s.frame().size.height)
}

/// Desktop units (top-left origin, y down) to an AppKit frame (bottom-left origin, y up).
fn to_frame(bounds: Rect, main_height: f64) -> NSRect {
    NSRect::new(
        NSPoint::new(f64::from(bounds.left), main_height - f64::from(bounds.bottom)),
        NSSize::new(f64::from(bounds.width()), f64::from(bounds.height())),
    )
}

/// An AppKit frame back in desktop units (for the log).
fn to_desktop(frame: NSRect, main_height: f64) -> Value {
    let top = main_height - (frame.origin.y + frame.size.height);
    json!({ "left": frame.origin.x, "top": top, "right": frame.origin.x + frame.size.width, "bottom": top + frame.size.height })
}

/// The page stays in points: WKWebView draws at the screen's whole backing scale, so art pixels
/// are whole device pixels already.
pub fn device_pixels(_window: &WebviewWindow) -> bool {
    false
}

/// WKWebView has no memory target to set; its content process trims itself.
pub fn memory_low(_window: &WebviewWindow, _low: bool) {}

/// Records whether the overlay should ignore the mouse (cheap; call under the state lock).
pub fn want_click_through(native: &Native, ignore: bool) {
    native.input.ignore.store(ignore, Ordering::SeqCst);
}

/// Whether the mouse goes through it now, also when it wasn't `want_click_through` that wished it (`watch.rs`).
pub fn lets_through(native: &Native) -> bool {
    native.input.lets_through()
}

/// Makes the window match the latest wish, on the main thread (queued from other threads; a late
/// sync still applies the latest decision).
pub fn sync_click_through(native: &Native) {
    on_main(native, |n, window| {
        let ignore = n.input.ignore.load(Ordering::SeqCst);
        if !ignore {
            n.input.taking(true);
        }
        if window.ignoresMouseEvents() != ignore {
            window.setIgnoresMouseEvents(ignore);
        }
        if window.ignoresMouseEvents() {
            n.input.taking(false);
        }
    });
}

/// AppKit also runs the common modes while it tracks a menu, moves a window or runs a
/// modal panel. Such a loop can keep answering even when Tauri hasn't had another turn.
fn common_modes(f: impl Fn() + Send + 'static) {
    // SAFETY: the common modes constant is valid for the main run loop. It copies the block.
    let (Some(main), Some(modes)) = (CFRunLoop::main(), unsafe { kCFRunLoopCommonModes }) else { return };
    let modes: &CFType = modes;
    let block = RcBlock::new(move || f());
    unsafe { main.perform_block(Some(modes), Some(&block)) };
    main.wake_up();
}

pub(super) fn ask_main(_id: isize, answer: Arc<AtomicBool>) {
    common_modes(move || answer.store(true, Ordering::SeqCst));
}

pub(super) fn debugging() -> bool {
    const PROC_FLAG_TRACED: u32 = 2; // sys/proc_info.h
    let mut info = std::mem::MaybeUninit::<libc::proc_bsdinfo>::uninit();
    let size = std::mem::size_of::<libc::proc_bsdinfo>() as i32;
    // SAFETY: the buffer has exactly the size requested. Read only on a full result.
    unsafe {
        libc::proc_pidinfo(libc::getpid(), libc::PROC_PIDTBSDINFO, 0, info.as_mut_ptr().cast(), size) == size
            && info.assume_init().pbi_flags & PROC_FLAG_TRACED != 0
    }
}

/// AppKit can only change the flag on the main thread. Try the common modes directly,
/// independently of the tracker's queued Tauri callback.
pub(super) fn release_mouse(id: isize, ignore: Arc<AtomicBool>) {
    common_modes(move || {
        let Some(mtm) = MainThreadMarker::new() else { return };
        let Some(window) = NSApplication::sharedApplication(mtm).windowWithWindowNumber(id) else { return };
        if window.isKindOfClass(OverlayPanel::class()) && super::watch::needs_release(&ignore) {
            window.setIgnoresMouseEvents(true);
            if window.ignoresMouseEvents() {
                super::watch::released(id, &ignore);
            }
        }
    });
}

pub(super) fn end_process() -> ! {
    // No shutdown hooks or flushing: either may wait on the main thread.
    unsafe { libc::_exit(70) }
}

/// Records whether the window should be shown; true when that changed (then call `show`).
pub fn want_shown(native: &Native, shown: bool) -> bool {
    native.shown.swap(shown, Ordering::SeqCst) != shown
}

/// Hides or shows the window without activating the app or waiting for the main thread. The
/// latest wish wins when several are queued.
pub fn show(native: &Native) {
    on_main(native, |n, window| {
        if let Some((mtm, number)) = numbered(window) {
            own_space::anew(mtm, number);
        }
        if n.shown.load(Ordering::SeqCst) {
            window.orderFrontRegardless();
            if n.own_space.load(Ordering::SeqCst) {
                enter_own_space(n, window);
            } else {
                look_where_it_is(n, window); // (It may have come out of there while it was hidden.)
            }
        } else {
            window.orderOut(None);
        }
    });
}

/// Takes a window of ours off the screen, an overlay or another one. From any thread, without waiting for it.
pub fn hide(window: &WebviewWindow) {
    let of = window.clone();
    let _ = window.run_on_main_thread(move || match panel_of(of.label()) {
        Some(panel) => panel.orderOut(None),
        None => drop(of.hide()),
    });
}

/// Back to the front of its level, without activating the app or waiting for the main thread.
pub fn raise(native: &Native) {
    on_main(native, |n, window| {
        if n.shown.load(Ordering::SeqCst) {
            window.orderFrontRegardless();
        }
    });
}

/// Never: at the overlays' level no app window can come in front of them (an app's own window
/// would need a level above the Dock's, which only system parts and other overlays use), and the
/// Dock stays below them. So the overlays never raise themselves again, and what the system
/// shows above them stays there.
pub fn should_raise(_native: &Native, _active: u64, _area: Rect, _taskbars: &[u64]) -> bool {
    false
}

/// The cursor in points (CoreGraphics' global space: the main display's top-left, y down) and
/// which mouse buttons are down. Thread-safe: the tracker calls it from its own thread.
pub fn pointer() -> Option<Pointer> {
    let (x, y) = crate::system::pointer_at()?;
    let down = |button| CGEventSource::button_state(CGEventSourceStateID::CombinedSessionState, button);
    // (3 and 4: the two at the side.)
    let buttons = buttons([CGMouseButton::Left, CGMouseButton::Right, CGMouseButton::Center, CGMouseButton(3), CGMouseButton(4)].map(down));
    Some(Pointer { x, y, buttons })
}

// ---------- measurements ----------

fn clock_ns(clock: libc::clockid_t) -> Option<i64> {
    let mut t = libc::timespec { tv_sec: 0, tv_nsec: 0 };
    // SAFETY: a valid clock id and a timespec to write into.
    (unsafe { libc::clock_gettime(clock, &mut t) } == 0).then(|| t.tv_sec * 1_000_000_000 + t.tv_nsec)
}

/// Nanoseconds of `CLOCK_UPTIME_RAW` (mach_absolute_time's clock): the same clock other
/// processes read, for test correlation.
pub fn timestamp() -> i64 {
    clock_ns(libc::CLOCK_UPTIME_RAW).unwrap_or(0)
}

/// The calling thread's system-wide id (as `ps -M` and Instruments show it), cut to 32 bits.
pub fn thread_id() -> u32 {
    let mut id = 0u64;
    // SAFETY: the current thread and a u64 to write into.
    unsafe { libc::pthread_threadid_np(libc::pthread_self(), &mut id) };
    id as u32
}

/// CPU time used by the calling thread so far, in milliseconds.
pub fn thread_cpu_ms() -> f64 {
    clock_ns(libc::CLOCK_THREAD_CPUTIME_ID).map_or(0.0, |ns| ns as f64 / 1e6)
}

/// For the log, on the main thread (null elsewhere, and for a window that is gone).
pub fn describe(window: &WebviewWindow) -> Value {
    let (Some(mtm), Some(ns)) = (MainThreadMarker::new(), panel_of(window.label())) else { return Value::Null };
    let height = main_height(mtm).unwrap_or(0.0);
    json!({
        "label": window.label(),
        "number": ns.windowNumber(),
        "class": ns.class().name().to_string_lossy(),
        "window": to_desktop(ns.frame(), height),
        "level": ns.level(),
        "style_mask": format!("{:#x}", ns.styleMask().0),
        "collection": format!("{:#x}", ns.collectionBehavior().0),
        "can_hide": ns.canHide(),
        "ignores_mouse": ns.ignoresMouseEvents(),
        "can_become_key": ns.canBecomeKeyWindow(),
        "prevents_activation": prevents_activation(&ns),
        "visible": ns.isVisible(),
        "backing_scale": ns.backingScaleFactor(),
    })
}

/// The screens as AppKit sees them, in desktop units (on the main thread; else none), and the clock.
pub fn diagnostics() -> Value {
    let screens: Vec<Value> = MainThreadMarker::new()
        .map(|mtm| {
            let height = main_height(mtm).unwrap_or(0.0);
            NSScreen::screens(mtm)
                .iter()
                .map(|s| {
                    json!({
                        "name": s.localizedName().to_string(),
                        "frame": to_desktop(s.frame(), height),
                        "visible": to_desktop(s.visibleFrame(), height),
                        "backing_scale": s.backingScaleFactor(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    json!({ "screens": screens, "clock": "CLOCK_UPTIME_RAW ns" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_overlay_is_on_every_space_and_nowhere_in_the_systems_lists_of_windows() {
        for over_full_screen in [false, true] {
            let spaces = spaces(over_full_screen);
            assert!(spaces.contains(NSWindowCollectionBehavior::CanJoinAllSpaces), "on every one");
            assert!(spaces.contains(NSWindowCollectionBehavior::CanJoinAllApplications), "on every app's stage");
            assert!(spaces.contains(NSWindowCollectionBehavior::Transient), "not in Mission Control");
            assert!(spaces.contains(NSWindowCollectionBehavior::IgnoresCycle), "not in the window cycle");
            // (Of Primary, Auxiliary and CanJoinAllApplications AppKit takes one at most.)
            for ordinary in [
                NSWindowCollectionBehavior::Managed,
                NSWindowCollectionBehavior::ParticipatesInCycle,
                NSWindowCollectionBehavior::FullScreenPrimary,
                NSWindowCollectionBehavior::Primary,
                NSWindowCollectionBehavior::Auxiliary,
            ] {
                assert!(!spaces.contains(ordinary), "{ordinary:?}");
            }
            assert_eq!(spaces.contains(NSWindowCollectionBehavior::FullScreenAuxiliary), over_full_screen);
            assert_eq!(spaces.contains(NSWindowCollectionBehavior::FullScreenNone), !over_full_screen);
        }
    }

    #[test]
    fn frames_flip_between_desktop_units_and_appkit() {
        // The 1512 x 982 point Retina screen, the overlay one point short at the bottom.
        let frame = to_frame(Rect::new(0, 0, 1512, 981), 982.0);
        assert_eq!((frame.origin.x, frame.origin.y, frame.size.width, frame.size.height), (0.0, 1.0, 1512.0, 981.0));
        assert_eq!(to_desktop(frame, 982.0), json!({ "left": 0.0, "top": 0.0, "right": 1512.0, "bottom": 981.0 }));
        // A monitor above the main one and to its left: negative desktop units, AppKit y above 982.
        let above = to_frame(Rect::new(-1920, -1080, 0, 0), 982.0);
        assert_eq!((above.origin.x, above.origin.y), (-1920.0, 982.0));
    }
}
