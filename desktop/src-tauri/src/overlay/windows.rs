//! Win32 window styles for the overlays and the global cursor.
//!
//! Every overlay is a tool window (not in the taskbar, Alt-Tab or Win+Tab) that is never
//! activated (`WS_EX_NOACTIVATE`), so the app you were typing in keeps focus. Click-through is
//! `WS_EX_TRANSPARENT | WS_EX_LAYERED`, the same bits Tauri's `set_ignore_cursor_events` uses,
//! switched here directly so the tracker needs no round trip through the event loop. tao rewrites
//! the whole extended style whenever one of its own window flags changes, so a subclass keeps
//! our bits in place (`WM_STYLECHANGING`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};

use ::windows::Win32::Foundation::{FILETIME, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use ::windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};
use ::windows::Win32::System::Threading::{GetCurrentThread, GetCurrentThreadId, GetThreadTimes};
use ::windows::Win32::UI::HiDpi::GetDpiForWindow;
use ::windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON, VK_XBUTTON1, VK_XBUTTON2};
use ::windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SHQueryUserNotificationState, SetWindowSubclass};
use ::windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetClientRect, GetCursorPos, GetWindow, GetWindowLongPtrW, GetWindowRect, IsIconic,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, GW_HWNDPREV, HWND_BOTTOM, HWND_NOTOPMOST,
    HWND_TOP, HWND_TOPMOST, MA_NOACTIVATE, STYLESTRUCT, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE,
    SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE, WM_MOUSEACTIVATE, WM_NCDESTROY, WM_STYLECHANGED, WM_STYLECHANGING, WS_EX_APPWINDOW,
    WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT,
};
use serde_json::{json, Value};
use tauri::{Manager, WebviewWindow};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2Controller3, ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
};
use webview2_com::ProcessFailedEventHandler;
use ::windows::core::Interface;

use super::{buttons, watch::Input, Pointer, Rect};
use crate::system::shell::{whose, Whose};

const CLICK_THROUGH: u32 = WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0;
const SUBCLASS_ID: usize = 0xC0_4E;

/// An overlay's window, whether it should currently ignore the mouse, and whether it should be
/// shown (full screen in front hides it).
#[derive(Clone)]
pub struct Native {
    hwnd: isize,
    input: Arc<Input>,
    on_main: OnMain,
    shown: Arc<AtomicBool>,
}

#[cfg(test)]
impl Native {
    /// One for tests, without a window: whenever something would be done with that, `there` is whether it would be on screen then.
    pub fn pretend(there: Arc<AtomicBool>) -> Native {
        let shown = Arc::new(AtomicBool::new(true));
        let wish = shown.clone();
        Native {
            hwnd: 0,
            input: Input::new(0),
            on_main: Arc::new(move |_job: Box<dyn FnOnce() + Send>| there.store(wish.load(Ordering::SeqCst), Ordering::SeqCst)),
            shown,
        }
    }
}

/// Runs a job on the window's thread, unless the window is gone by then: its monitor can be, and an old HWND may even
/// belong to someone else. (Not the window itself: whoever drops one needs all of Tauri, down to the message boxes of the
/// newer comctl32.dll, which only the app's manifest brings. The tests' program has none, and Windows wouldn't start it.)
type OnMain = Arc<dyn Fn(Box<dyn FnOnce() + Send>) + Send + Sync>;

fn on_main(window: &WebviewWindow) -> OnMain {
    let window = window.clone();
    Arc::new(move |job| {
        let of = window.clone();
        let _ = window.run_on_main_thread(move || {
            if of.app_handle().get_webview_window(of.label()).is_some() {
                job();
            }
        });
    })
}

impl Native {
    fn hwnd(&self) -> HWND {
        HWND(self.hwnd as *mut _)
    }
}

/// The extended style an overlay must have: a never-activated tool window, click-through or not.
fn overlay_ex_style(current: u32, ignore: bool) -> u32 {
    let style = (current | WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) & !WS_EX_APPWINDOW.0;
    if ignore {
        style | CLICK_THROUGH
    } else {
        style & !CLICK_THROUGH
    }
}

unsafe extern "system" fn guard(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, _id: usize, data: usize) -> LRESULT {
    // SAFETY: attach keeps one strong reference for the subclass up to WM_NCDESTROY.
    let input = unsafe { &*(data as *const Input) };
    match msg {
        WM_STYLECHANGING if wparam.0 as i32 == GWL_EXSTYLE.0 => {
            let change = unsafe { &mut *(lparam.0 as *mut STYLESTRUCT) };
            let ignore = input.ignore.load(Ordering::SeqCst);
            change.styleNew = overlay_ex_style(change.styleNew, ignore);
            if !ignore {
                input.taking(true);
            }
        }
        WM_STYLECHANGED if wparam.0 as i32 == GWL_EXSTYLE.0 => {
            let change = unsafe { &*(lparam.0 as *const STYLESTRUCT) };
            input.taking(change.styleNew & CLICK_THROUGH != CLICK_THROUGH);
        }
        // Clicks on a companion never activate the overlay.
        WM_MOUSEACTIVATE => return LRESULT(MA_NOACTIVATE as isize),
        WM_NCDESTROY => unsafe {
            let _ = RemoveWindowSubclass(hwnd, Some(guard), SUBCLASS_ID);
            input.taking(false);
            drop(Arc::from_raw(data as *const Input));
        },
        _ => {}
    }
    unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
}

/// The window's handle as a number, as the snapshots have it (`system/windows.rs`).
pub fn window_id(window: &WebviewWindow) -> Option<u64> {
    window.hwnd().ok().map(|hwnd| hwnd.0 as usize as u64)
}

/// Shows an ordinary window of ours behind all others, without activating it. On the window's thread
/// (the main thread).
pub fn show_behind(window: &WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let _ = SetWindowPos(HWND(hwnd.0), Some(HWND_BOTTOM), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    }
}

/// Brings an ordinary window of ours in front of all others, minimized or not, without activating it. With `behind`
/// it goes right behind that window instead, in front of the rest. (Restoring a minimized window without activating
/// it gives it its normal size, also when it was maximized before.) On the window's thread (the main thread).
pub fn raise_quietly(window: &WebviewWindow, behind: Option<u64>) {
    let Ok(hwnd) = window.hwnd() else { return };
    let hwnd = HWND(hwnd.0);
    let place = |after: HWND| unsafe {
        let _ = SetWindowPos(hwnd, Some(after), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    };
    // SAFETY: window calls with a live window of ours; `behind` may be gone, which fails harmlessly.
    unsafe {
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        }
        match behind.map(|id| HWND(id as usize as *mut _)) {
            // (Right behind an always-on-top window it would be always on top too.)
            Some(front) if GetWindowLongPtrW(front, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0 => place(HWND_TOP),
            Some(front) => place(front),
            // Windows lets a program in the background bring its window in front of the one in use only this way: into
            // the always-on-top windows and out again.
            None => [HWND_TOPMOST, HWND_NOTOPMOST].into_iter().for_each(place),
        }
    }
}

/// Makes the window an overlay covering exactly `bounds` and shows it without activating it.
/// Must run on the window's thread (the main thread), before the tracker starts.
pub fn attach(window: &WebviewWindow, bounds: Rect) -> tauri::Result<Native> {
    let hwnd = HWND(window.hwnd()?.0);
    let native = Native {
        hwnd: hwnd.0 as isize,
        on_main: on_main(window),
        input: Input::new(hwnd.0 as isize),
        shown: Arc::new(AtomicBool::new(true)),
    };
    unsafe {
        let data = Arc::into_raw(Arc::clone(&native.input)) as usize;
        if !SetWindowSubclass(hwnd, Some(guard), SUBCLASS_ID, data).as_bool() {
            drop(Arc::from_raw(data as *const Input));
            return Err(io_error("could not subclass the overlay window"));
        }
    }
    want_click_through(&native, true);
    sync_click_through(&native);
    place(hwnd, bounds);
    unsafe {
        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
    }
    // Moving onto a monitor with another scale makes Windows resize the window; place it again.
    place(hwnd, bounds);
    Ok(native)
}

/// Makes the page's CSS pixels the monitor's device pixels: its webview draws at scale 1 and
/// keeps that on every monitor (the host converts, see `Overlay::unit`). Then an art pixel can
/// cover whole device pixels at any scale (at 125 % a logical pixel is 1.25 device pixels).
/// Call right after the window is built, on the main thread, before its page loads. False when
/// this WebView2 can't (then the page stays in logical pixels).
pub fn device_pixels(window: &WebviewWindow) -> bool {
    let (done, result) = std::sync::mpsc::channel();
    let asked = window.with_webview(move |webview| {
        // SAFETY: COM calls on the webview's own (main) thread, with its live controller.
        let ok = unsafe {
            webview.controller().cast::<ICoreWebView2Controller3>().and_then(|c| {
                c.SetShouldDetectMonitorScaleChanges(false)?;
                c.SetRasterizationScale(1.0)
            })
        };
        let _ = done.send(ok.is_ok());
    });
    asked.is_ok() && result.recv_timeout(std::time::Duration::from_secs(2)).unwrap_or(false)
}

/// Asks the webview to use little memory (it has nothing to show) or what it needs. Doesn't
/// wait for the webview's thread.
pub fn memory_low(window: &WebviewWindow, low: bool) {
    let _ = window.with_webview(move |webview| {
        let level = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        // SAFETY: COM calls on the webview's own (main) thread, with its live controller.
        unsafe {
            if let Ok(core) = webview.controller().CoreWebView2() {
                if let Ok(webview) = core.cast::<ICoreWebView2_19>() {
                    let _ = webview.SetMemoryUsageTargetLevel(level);
                }
            }
        }
    });
}

/// Reports renderer loss to the same recovery scheduler as WebKit (macOS: `lib.rs`). With the
/// whole browser gone the webview can't load anything any more: then the page is only lost, until the app starts anew.
pub fn watch_page(window: &WebviewWindow) {
    let of = window.clone();
    let _ = window.with_webview(move |webview| {
        let handler = ProcessFailedEventHandler::create(Box::new(move |_core, args| {
            let mut kind = Default::default();
            // SAFETY: COM calls on the webview's own (main) thread, inside its event, with what the event brought.
            unsafe {
                if let Some(args) = args {
                    args.ProcessFailedKind(&mut kind)?;
                }
                let gone = kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED;
                if gone || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED {
                    of.state::<super::Overlays>().page_ended(&of.state::<crate::panel::Panel>(), of.label(), gone);
                }
                Ok(())
            }
        }));
        let mut token = 0;
        // SAFETY: as above, with its live controller.
        unsafe {
            let _ = webview.controller().CoreWebView2().and_then(|core| core.add_ProcessFailed(&handler, &mut token));
        }
    });
}

fn io_error(message: &str) -> tauri::Error {
    tauri::Error::Io(std::io::Error::other(message.to_string()))
}

fn window_rect(hwnd: HWND) -> Rect {
    let mut r = RECT::default();
    unsafe {
        let _ = GetWindowRect(hwnd, &mut r);
    }
    Rect { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
}

fn place(hwnd: HWND, bounds: Rect) {
    for _ in 0..3 {
        if window_rect(hwnd) == bounds {
            return;
        }
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                bounds.left,
                bounds.top,
                bounds.right - bounds.left,
                bounds.bottom - bounds.top,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }
}

/// Records whether the overlay should ignore the mouse (cheap; call under the state lock).
pub fn want_click_through(native: &Native, ignore: bool) {
    native.input.ignore.store(ignore, Ordering::SeqCst);
}

/// Whether the mouse goes through it now, also when it wasn't `want_click_through` that wished it (`watch.rs`).
pub fn lets_through(native: &Native) -> bool {
    native.input.lets_through()
}

/// Makes the window's style match the latest wish. Waits for the UI thread, which handles the
/// style change messages.
pub fn sync_click_through(native: &Native) {
    set_style(native.hwnd(), native.input.ignore.load(Ordering::SeqCst));
}

fn set_style(hwnd: HWND, ignore: bool) {
    unsafe {
        let current = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let wanted = overlay_ex_style(current, ignore);
        if wanted != current {
            // The guard re-applies the latest wish, so concurrent switches end consistent.
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted as isize);
            // Without this, a press right after the switch can still go to the window that
            // was under the cursor before it (measured: 2 of 10 presses at 0 ms; none with it).
            let _ = SetWindowPos(hwnd, None, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
        }
    }
}

/// Sent window messages are dispatched even in a dialog, menu or move/size loop. The
/// asking thread owns no window and shares no input queue, so the timeout bounds this call.
pub(super) fn ask_main(id: isize, answer: Arc<AtomicBool>) {
    use ::windows::Win32::UI::WindowsAndMessaging::{SendMessageTimeoutW, SMTO_BLOCK, WM_NULL};
    // SAFETY: WM_NULL has no payload, and the window may disappear during the call.
    let ok = unsafe { SendMessageTimeoutW(HWND(id as *mut _), WM_NULL, WPARAM(0), LPARAM(0), SMTO_BLOCK, 100, None).0 != 0 };
    if ok {
        answer.store(true, Ordering::SeqCst);
    }
}

pub(super) fn debugging() -> bool {
    unsafe { ::windows::Win32::System::Diagnostics::Debug::IsDebuggerPresent().as_bool() }
}

pub(super) fn release_mouse(id: isize, ignore: Arc<AtomicBool>) {
    use ::windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    let hwnd = HWND(id as *mut _);
    let mut pid = 0;
    // SAFETY: check the owner again in case this monitor was unplugged in the meantime.
    unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
    if pid == std::process::id() && super::watch::needs_release(&ignore) {
        set_style(hwnd, true);
    }
}

pub(super) fn end_process() -> ! {
    use ::windows::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
    // No shutdown hooks: one of their locks may be the reason the UI thread stopped.
    unsafe {
        let _ = TerminateProcess(GetCurrentProcess(), 70);
    }
    std::process::abort()
}

/// Records whether the window should be shown; true when that changed (then call `show`).
pub fn want_shown(native: &Native, shown: bool) -> bool {
    native.shown.swap(shown, Ordering::SeqCst) != shown
}

/// Hides or shows the window without activating it, without waiting for its thread. Shown again,
/// it goes back on top (a full-screen app may have been made topmost meanwhile).
pub fn show(native: &Native) {
    let n = native.clone();
    (native.on_main)(Box::new(visibility(native.shown.clone(), move |shown| {
        // SAFETY: our live overlay on the window thread. Apply synchronously in this turn.
        unsafe {
            let _ = ShowWindow(n.hwnd(), if shown { SW_SHOWNOACTIVATE } else { SW_HIDE });
        }
        if shown {
            raise(&n);
        }
    })));
}

/// Read the decision on the window thread, even if an older request is queued last.
fn visibility(shown: Arc<AtomicBool>, apply: impl FnOnce(bool)) -> impl FnOnce() {
    move || apply(shown.load(Ordering::SeqCst))
}

/// Back to the top of the always-on-top windows, without activating it or waiting for its thread.
pub fn raise(native: &Native) {
    let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
    unsafe {
        let _ = SetWindowPos(native.hwnd(), Some(HWND_TOPMOST), 0, 0, 0, 0, flags);
    }
}

fn class_of(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    let n = unsafe { GetClassNameW(hwnd, &mut buf) }.max(0) as usize;
    String::from_utf16_lossy(&buf[..n])
}

/// The z-order is walked at most this far (it has a few hundred top-level windows).
const Z_LIMIT: usize = 4096;

/// What decides whether the active window covers an overlay.
struct Front<'a> {
    click_through: bool,
    class: &'a str,
    rect: Rect,
}

/// Whether the window `front` covers an overlay's `area`: not click-through, over part of the
/// area and in front of the overlay (`in_front`, asked last: it walks the z-order). Topmost or
/// not doesn't matter: Windows can leave a window that isn't topmost in front of topmost ones
/// (see `should_raise`). Shown or not doesn't either: a starting app can get the focus a moment
/// before its window shows (the new Paint: 12 to 25 ms), already in its place in the z-order,
/// and the focus moving is the only time this is asked.
fn covers(front: &Front, area: &Rect, in_front: impl FnOnce() -> bool) -> bool {
    !front.click_through && front.rect.intersect(area).is_some() && in_front()
}

/// Whether an overlay goes back on top now that `front` has the focus. Never while the shell has
/// it (the taskbar, Start, search, flyouts, jump lists, task view: `system::shell`): those come
/// and go over the companions. Otherwise when `front` covers the overlay (`covers`), or when a taskbar
/// of the overlay's monitor is in front of it (`taskbar_in_front`, asked last: it walks the
/// z-order). A click on the taskbar raises it over the overlays (both are topmost) and nothing
/// else brings them back, so a companion inside its search box stayed hidden behind it.
fn needs_raise(
    front: &Front,
    area: &Rect,
    front_in_front: impl FnOnce() -> bool,
    taskbar_in_front: impl FnOnce() -> bool,
) -> bool {
    let shell = matches!(whose(front.class), Whose::Taskbar | Whose::PopUp);
    !shell && (covers(front, area, front_in_front) || taskbar_in_front())
}

/// Whether `target` is in front of `from`, walking up the z-order with `prev` (the window just
/// in front of one, `None` at the top) at most `Z_LIMIT` steps.
fn in_front<H: Copy + PartialEq>(from: H, target: H, prev: impl Fn(H) -> Option<H>) -> bool {
    let mut h = prev(from);
    for _ in 0..Z_LIMIT {
        match h {
            Some(w) if w == target => return true,
            Some(w) => h = prev(w),
            None => return false,
        }
    }
    false
}

/// Whether the overlay should be raised again now that `active` has the focus (`needs_raise`):
/// `active` covers it (in front of it over part of `area`, not click-through, whether or not it
/// is topmost), or one of `taskbars` (the overlay's monitor's) is in front of it; never while
/// the shell has the focus.
///
/// A window that isn't topmost can be in front of topmost ones. Windows puts a window it brings
/// to the front (created, shown or activated) just before the first window from the top that
/// isn't topmost: normally right after the last topmost one. But a WinUI 3 app's input window
/// (`InputSiteWindowClass`) starts as a top-level window in front of every topmost window, for a
/// few milliseconds until it moves into its app's window. The new Paint creates its main window
/// in that moment, so it lands in front of the input window: above the taskbar and the overlays,
/// though not topmost. Every window activated later lands there too, until a topmost window is
/// raised again. Only reads window state, so it may run under the state lock.
pub fn should_raise(native: &Native, active: u64, area: Rect, taskbars: &[u64]) -> bool {
    let fg = HWND(active as usize as *mut _);
    let ours = native.hwnd();
    if fg.0.is_null() || fg == ours {
        return false;
    }
    // SAFETY: read-only queries on window handles; a window that is gone fails harmlessly.
    unsafe {
        let ex = GetWindowLongPtrW(fg, GWL_EXSTYLE) as u32;
        let class = class_of(fg);
        let front = Front {
            click_through: ex & WS_EX_TRANSPARENT.0 != 0,
            class: &class,
            rect: window_rect(fg),
        };
        let prev = |h: HWND| GetWindow(h, GW_HWNDPREV).ok().filter(|w| !w.0.is_null());
        let taskbar_in_front = || taskbars.iter().any(|&t| in_front(ours, HWND(t as usize as *mut _), prev));
        needs_raise(&front, &area, || in_front(ours, fg, prev), taskbar_in_front)
    }
}

fn buttons_down() -> u8 {
    buttons([VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_XBUTTON1, VK_XBUTTON2].map(|vk| unsafe { GetAsyncKeyState(i32::from(vk.0)) } as u16 & 0x8000 != 0))
}

fn cursor() -> Option<(i32, i32)> {
    let mut pt = POINT::default();
    unsafe { GetCursorPos(&mut pt) }.ok()?;
    Some((pt.x, pt.y))
}

/// The cursor in physical pixels (the app is per-monitor DPI aware) and the buttons that are down.
pub fn pointer() -> Option<Pointer> {
    let (x, y) = cursor()?;
    Some(Pointer { x, y, buttons: buttons_down() })
}

// ---------- measurements ----------

/// QueryPerformanceCounter ticks: the same clock other processes read, for test correlation.
pub fn timestamp() -> i64 {
    let mut t = 0;
    unsafe {
        let _ = QueryPerformanceCounter(&mut t);
    }
    t
}

fn frequency() -> i64 {
    static FREQUENCY: OnceLock<i64> = OnceLock::new();
    *FREQUENCY.get_or_init(|| {
        let mut f = 0;
        unsafe {
            let _ = QueryPerformanceFrequency(&mut f);
        }
        f.max(1)
    })
}

pub fn thread_id() -> u32 {
    unsafe { GetCurrentThreadId() }
}

/// CPU time used by the calling thread so far, in milliseconds.
pub fn thread_cpu_ms() -> f64 {
    let (mut creation, mut exit, mut kernel, mut user) =
        (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
    if unsafe { GetThreadTimes(GetCurrentThread(), &mut creation, &mut exit, &mut kernel, &mut user) }.is_err() {
        return 0.0;
    }
    let ticks = |t: FILETIME| (u64::from(t.dwHighDateTime) << 32) | u64::from(t.dwLowDateTime);
    (ticks(kernel) + ticks(user)) as f64 / 10_000.0
}

/// For the log (null for a window that is gone).
pub fn describe(window: &WebviewWindow) -> Value {
    let Ok(hwnd) = window.hwnd() else { return Value::Null };
    let hwnd = HWND(hwnd.0);
    let mut client = RECT::default();
    unsafe {
        let _ = GetClientRect(hwnd, &mut client);
    }
    json!({
        "hwnd": hwnd.0 as isize,
        "window": window_rect(hwnd),
        "client": [client.right - client.left, client.bottom - client.top],
        "dpi": unsafe { GetDpiForWindow(hwnd) },
        "ex_style": format!("{:#x}", unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) }),
    })
}

pub fn diagnostics() -> Value {
    // 5 = QUNS_ACCEPTS_NOTIFICATIONS; 2 (busy) or 3 (D3D full screen) mean Windows thinks a
    // full-screen app runs.
    let state = unsafe { SHQueryUserNotificationState() }.map(|s| s.0).unwrap_or(-1);
    json!({ "notification_state": state, "qpc_frequency": frequency() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reversed_window_operations_both_apply_the_last_decision() {
        for last in [true, false] {
            let shown = Arc::new(AtomicBool::new(!last));
            let applied = std::cell::RefCell::new(Vec::new());
            let first = visibility(shown.clone(), |value| applied.borrow_mut().push(value));
            shown.store(last, Ordering::SeqCst);
            let second = visibility(shown, |value| applied.borrow_mut().push(value));
            second();
            first();
            assert_eq!(applied.into_inner(), [last, last]);
        }
    }

    /// A z-order from the top: the window in front of `h` is the one before it.
    fn prev_in(order: &[u32]) -> impl Fn(u32) -> Option<u32> + '_ {
        move |h| order.iter().position(|&w| w == h).and_then(|i| i.checked_sub(1)).map(|i| order[i])
    }

    #[test]
    fn in_front_walks_up_the_z_order() {
        // 1 the shell's band, 2 a normal window left in front of the topmost ones, 3 the
        // taskbar, 4 the overlay, 5 a normal window behind it.
        let order = [1, 2, 3, 4, 5];
        assert!(in_front(4, 2, prev_in(&order)));
        assert!(in_front(4, 1, prev_in(&order)));
        assert!(!in_front(4, 5, prev_in(&order)));
        assert!(!in_front(4, 4, prev_in(&order)), "not in front of itself");
        assert!(!in_front(1, 2, prev_in(&order)), "nothing in front of the top");
        // A z-order that changes under the walk into a loop ends without an answer.
        assert!(!in_front(4, 9, |h| Some(if h == 3 { 4 } else { 3 })));
    }

    #[test]
    fn a_window_covers_when_it_is_in_front_and_overlaps_topmost_or_not() {
        let area = Rect::new(-1920, 51, 0, 1130);
        let paint = Front { click_through: false, class: "MSPaintApp", rect: Rect::new(-1880, 120, -505, 1058) };
        // The new Paint isn't topmost: only the z-order says whether it is in front (also while
        // it has the focus but doesn't show yet).
        assert!(covers(&paint, &area, || true));
        assert!(!covers(&paint, &area, || false), "behind the overlay: nothing to do");
        // On another monitor it covers nothing (and the z-order isn't walked).
        let elsewhere = Front { rect: Rect::new(100, 100, 900, 700), ..paint };
        assert!(!covers(&elsewhere, &area, || panic!("walked the z-order")));
        // Click-through (another app's overlay): it goes over the companions.
        let overlay = Front { click_through: true, ..paint };
        assert!(!covers(&overlay, &area, || panic!("walked the z-order")));
        // So does the shell's own pop-up (Start, search, the taskbar and its flyouts, menus).
        for class in ["Shell_TrayWnd", "Windows.UI.Core.CoreWindow", "#32768"] {
            let shell = Front { class, ..paint };
            assert!(!needs_raise(&shell, &area, || panic!("walked the z-order"), || panic!("looked for taskbars")), "{class}");
        }
        assert!(needs_raise(&paint, &area, || true, || panic!("looked for taskbars")), "covered: no need to look further");
    }

    #[test]
    fn a_taskbar_in_front_is_covered_again_once_the_focus_leaves_the_shell() {
        let area = Rect::new(-1920, 51, 0, 1130);
        let notepad = Front { click_through: false, class: "Notepad", rect: Rect::new(-1700, 200, -900, 800) };
        // Notepad has the focus and covers nothing of the overlay; the taskbar a click raised is
        // in front of it: raised again.
        assert!(needs_raise(&notepad, &area, || false, || true));
        assert!(!needs_raise(&notepad, &area, || false, || false), "the taskbar is behind: nothing to do");
        // On another monitor Notepad doesn't count, the taskbar of this one still does.
        let elsewhere = Front { rect: Rect::new(100, 100, 900, 700), ..notepad };
        assert!(needs_raise(&elsewhere, &area, || panic!("walked the z-order"), || true));
        // A click-through window with the focus isn't the shell either.
        assert!(needs_raise(&Front { click_through: true, ..notepad }, &area, || panic!("walked"), || true));
        // While the shell has the focus (the taskbar itself, the other monitor's, Start or search,
        // a flyout, a jump list, task view, a menu) the taskbar stays in front.
        for class in ["Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Windows.UI.Core.CoreWindow", "ControlCenterWindow", "XamlExplorerHostIslandWindow", "#32768"] {
            assert!(!needs_raise(&Front { class, ..notepad }, &area, || true, || true), "{class}");
        }
    }
}
