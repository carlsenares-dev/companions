//! AppKit window code for the overlays and the global cursor: the same functions as `windows.rs`.
//!
//! Every overlay is a non-activating panel, so the app you were typing in keeps the keyboard,
//! also while you click or drag a companion. Tauri makes an ordinary window (tao's `TaoWindow`, an
//! NSWindow subclass); `attach` turns it into a `CompanionsOverlay`, the NSPanel subclass below,
//! by changing the object's class (NSPanel adds no instance variables to NSWindow, so tao's own
//! variables behind them stay valid), adds `NSWindowStyleMaskNonactivatingPanel` and sets the
//! window server's "prevents activation" flag, which only a panel created as one gets by itself
//! (`prevent_activation`). The panel can never become the key or main window. This is what the
//! tauri-nspanel crate does too; its plugin, macros and panel manager aren't needed for these
//! few lines. WKWebView takes the first click of a window that isn't key (`accept_first_mouse`
//! in `desktop.rs`), so a press on a companion is a normal pointerdown, and a drag follows.
//!
//! - Level: the Dock's + 1 (21). Above normal and floating windows and above the Dock, so
//!   companions standing on the Dock are drawn over it; below Spotlight (23), the menu bar (24),
//!   its menus and Control Center. Notification banners share level 21 and come in front of the
//!   overlays because they are ordered in later.
//! - Spaces: on every Space, hidden by Mission Control (transient), never in the window cycle;
//!   in full-screen apps' Spaces only while "Also in full screen" is on
//!   (`fullScreenAuxiliary`; off, macOS keeps the overlays out of them).
//! - Click-through: `ignoresMouseEvents`. The tracker records the decision under the state lock
//!   (`want_click_through`); `sync_click_through` applies it on the main thread, as AppKit
//!   requires, reading the latest decision when it runs there.
//! - Coordinates: desktop units are points in CoreGraphics' global display space (origin at the
//!   main display's top-left, y down, `system/mod.rs`). AppKit's frames start at the bottom left,
//!   so `place` flips them. WKWebView draws at the screen's backing scale by itself, so pages stay
//!   in points (`device_pixels` is false) and an art pixel is whole device pixels on Retina.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{define_class, msg_send, sel, ClassType, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAppearance, NSAppearanceCustomization, NSAppearanceNameAqua, NSAppearanceNameDarkAqua, NSApplication, NSColor, NSPanel, NSResponder, NSScreen,
    NSWindow, NSWindowAnimationBehavior, NSWindowCollectionBehavior, NSWindowStyleMask,
};
use objc2_core_foundation::{kCFRunLoopCommonModes, CFRunLoop, CFType};
use objc2_core_graphics::{kCGDockWindowLevel, CGEventSource, CGEventSourceStateID, CGMouseButton};
use objc2_foundation::{NSObject, NSObjectProtocol, NSPoint, NSRect, NSSize};
use serde_json::{json, Value};
use tauri::{Theme, WebviewWindow};

use super::{buttons, watch::Input, Pointer, Rect};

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

/// An overlay's window, whether it should currently ignore the mouse, and whether it should be
/// shown (full screen in front hides it). The AppKit window is only touched on the main thread,
/// looked up through Tauri each time (a window that is gone is skipped; one on its way out stays hidden).
#[derive(Clone)]
pub struct Native {
    on_main: OnMain,
    input: Arc<Input>,
    shown: Arc<AtomicBool>,
    /// In full-screen Spaces too ("Also in full screen").
    over_full_screen: Arc<AtomicBool>,
}

/// Runs a job with the overlay's window on the main thread, without waiting for it (at once when called there).
type OnMain = Arc<dyn Fn(Box<dyn FnOnce(&NSWindow) + Send>) + Send + Sync>;

fn with_window(window: &WebviewWindow) -> OnMain {
    let window = window.clone();
    Arc::new(move |job: Box<dyn FnOnce(&NSWindow) + Send>| {
        let of = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Some(ns) = ns_window(&of) {
                job(&ns);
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
        }
    }
}

/// The window's AppKit object. Main thread only (Tauri answers there without a round trip).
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

/// Makes the window an overlay covering exactly `bounds` and shows it without activating the
/// app. Must run on the main thread, before the tracker starts.
pub fn attach(window: &WebviewWindow, bounds: Rect) -> tauri::Result<Native> {
    let mtm = MainThreadMarker::new().ok_or_else(|| io_error("overlays are made on the main thread"))?;
    let ns = ns_window(window).ok_or_else(|| io_error("the overlay has no window"))?;
    if !ns.isKindOfClass(OverlayPanel::class()) {
        let object: &AnyObject = &ns;
        // SAFETY: the new class is an NSWindow subclass (NSPanel) with no instance variables of its
        // own, so the object's memory (an NSWindow plus tao's variables) fits it as it is.
        unsafe { AnyObject::set_class(object, OverlayPanel::class()) };
    }
    ns.setStyleMask(ns.styleMask() | NSWindowStyleMask::NonactivatingPanel);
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
    place(&ns, bounds, mtm);
    ns.orderFrontRegardless();
    Ok(Native {
        on_main: with_window(window),
        input: Input::new(ns.windowNumber()),
        shown: Arc::new(AtomicBool::new(true)),
        over_full_screen: Arc::new(AtomicBool::new(false)),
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

/// "Also in full screen": the overlay joins full-screen Spaces (or leaves them). On the
/// main thread, without waiting for it; the latest wish wins. A shown overlay is ordered in
/// again, so it appears in (or goes from) the Space in front at once.
pub fn over_full_screen(native: &Native, on: bool) {
    native.over_full_screen.store(on, Ordering::SeqCst);
    on_main(native, |n, window| {
        let wanted = spaces(n.over_full_screen.load(Ordering::SeqCst));
        if window.collectionBehavior() == wanted {
            return;
        }
        window.setCollectionBehavior(wanted);
        if n.shown.load(Ordering::SeqCst) {
            window.orderFrontRegardless();
        }
    });
}

/// The window server activates an app when one of its windows is clicked, unless the window
/// carries the "prevents activation" flag. AppKit sets that flag only for a panel created as a
/// non-activating one, not when the style is changed later (measured: with the style alone, a
/// click on a companion made the app frontmost). The window is Tauri's, made before it became a
/// panel, so the flag is set here with AppKit's own private setter, when it exists.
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

fn place(ns: &NSWindow, bounds: Rect, mtm: MainThreadMarker) {
    let Some(height) = main_height(mtm) else { return };
    ns.setFrame_display(to_frame(bounds, height), true);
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
        if n.shown.load(Ordering::SeqCst) {
            window.orderFrontRegardless();
        } else {
            window.orderOut(None);
        }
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
    let (Some(mtm), Some(ns)) = (MainThreadMarker::new(), ns_window(window)) else { return Value::Null };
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

    /// Runs it, prints its lines as they come, and ends it after `limit`. How it ended, whether by itself and well, and its lines.
    fn played(command: &mut std::process::Command, limit: std::time::Duration) -> (String, bool, Vec<String>) {
        use std::io::{BufRead, BufReader};
        use std::process::Stdio;
        use std::time::{Duration, Instant};

        let mut child = match command.stdin(Stdio::null()).stdout(Stdio::piped()).spawn() {
            Ok(child) => child,
            Err(e) => return (format!("it did not start: {e}"), false, Vec::new()),
        };
        let words = BufReader::new(child.stdout.take().expect("its words"));
        let (tell, lines) = std::sync::mpsc::channel();
        // (Not waited for: a program it started may hold its output open.)
        std::thread::spawn(move || {
            for line in words.split(b'\n').map_while(Result::ok) {
                if tell.send(String::from_utf8_lossy(&line).into_owned()).is_err() {
                    return;
                }
            }
        });
        let (start, mut said, mut ended) = (Instant::now(), Vec::new(), None);
        loop {
            if let Ok(line) = lines.recv_timeout(Duration::from_millis(200)) {
                println!("{line}");
                said.push(line);
            } else if let Some((how, well)) = ended {
                return (how, well, said);
            } else {
                // (At once when it has closed its output.)
                std::thread::sleep(Duration::from_millis(20));
            }
            if ended.is_none() {
                match child.try_wait() {
                    Ok(Some(status)) => ended = Some((status.to_string(), status.success())),
                    Ok(None) if start.elapsed() < limit => {}
                    other => {
                        let _ = child.kill();
                        let _ = child.wait();
                        let why = other.err().map_or_else(|| format!("still running after {} s", limit.as_secs()), |e| e.to_string());
                        ended = Some((format!("{why}, and was stopped"), false));
                    }
                }
            }
        }
    }

    /// Prints what becomes of a window in a Space of its own: spaces_try.swift, compiled once and run once for each of its parts, with
    /// a limit for each, so that one that hangs or crashes leaves the others alone. It checks only that each part gave its answer.
    #[test]
    #[ignore]
    fn live_tries_spaces() {
        use std::process::Command;
        use std::time::{Duration, Instant};

        let theirs = std::env::var("RUNNER_ENVIRONMENT").is_ok_and(|v| v == "github-hosted");
        assert!(theirs, "only on a Mac of GitHub's: it takes the screen, changes settings and locks it");
        let (file, program) = (std::env::temp_dir().join("spaces-try.swift"), std::env::temp_dir().join("spaces-try"));
        std::fs::write(&file, include_str!("spaces_try.swift")).expect("written");
        let mut compiler = Command::new("/usr/bin/xcrun");
        compiler.args(["swiftc", "-swift-version", "5", "-suppress-warnings", "-o"]).arg(&program).arg(&file);
        let start = Instant::now();
        let (how, compiled, _) = played(&mut compiler, Duration::from_secs(150));
        println!("compiled: {how}, {:.0} s", start.elapsed().as_secs_f64());
        assert!(compiled, "swiftc: {how}");
        let (how, _, _) = played(Command::new(&program).arg("prepare"), Duration::from_secs(40));
        println!("prepare: {how}");

        let (mut answers, mut without) = (Vec::new(), Vec::new());
        // (e is the last one: it locks the screen.)
        for part in ["a", "b", "c", "d", "f", "g", "e"] {
            println!("\n== {part}: begin");
            let start = Instant::now();
            let (how, well, said) = played(Command::new(&program).arg(part), Duration::from_secs(75));
            let own = said.iter().rfind(|line| line.starts_with(&format!("ANSWER {part}: "))).cloned();
            let answer = own.unwrap_or_else(|| {
                without.push(part);
                let last = said.last().map_or("none", |line| line.trim());
                let line = format!("ANSWER {part}: could not be tried, because the program gave no answer ({how}); its last line: {last}");
                println!("{line}");
                line
            });
            answers.push(if well { answer } else { format!("{answer} [the program ended badly: {how}]") });
            println!("== {part}: end ({how}, {:.1} s)", start.elapsed().as_secs_f64());
        }
        println!("\n== all answers\n{}", answers.join("\n"));
        assert!(without.is_empty(), "without an answer of their own: {without:?}");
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
