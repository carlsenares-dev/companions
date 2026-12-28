//! Windows: monitors from GDI, windows from `EnumWindows` + DWM, taskbars by their window
//! classes, changes from WinEvent hooks on a thread of its own. Rectangles are physical pixels.

use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::mem::size_of;
use std::sync::{mpsc, LazyLock, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use ::windows::core::{w, BOOL, HSTRING, PCWSTR, PWSTR};
use ::windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, RECT, WPARAM};
use ::windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use ::windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
};
use ::windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE};
use ::windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use ::windows::Win32::System::SystemInformation::GetTickCount;
use ::windows::Win32::System::Threading::{
    CreateWaitableTimerExW, GetCurrentProcessId, GetCurrentThreadId, OpenProcess, QueryFullProcessImageNameW,
    SetWaitableTimer, WaitForSingleObject, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, INFINITE, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION, TIMER_ALL_ACCESS,
};
use ::windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use ::windows::Win32::UI::HiDpi::{
    GetDpiForMonitor, SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    MDT_EFFECTIVE_DPI,
};
use ::windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
use ::windows::Win32::UI::Shell::{
    SHAppBarMessage, SHQueryUserNotificationState, ShellExecuteW, ABM_GETSTATE, ABS_AUTOHIDE, APPBARDATA,
    QUERY_USER_NOTIFICATION_STATE, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
};
use ::windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetAncestor, GetClassNameW, GetDesktopWindow, GetForegroundWindow, GetLayeredWindowAttributes,
    GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
    MsgWaitForMultipleObjectsEx, PeekMessageW, PostThreadMessageW, CHILDID_SELF, EVENT_OBJECT_CLOAKED,
    EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_REORDER,
    EVENT_OBJECT_UNCLOAKED, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND, EVENT_SYSTEM_MINIMIZESTART,
    EVENT_OBJECT_VALUECHANGE, EVENT_SYSTEM_MOVESIZEEND, EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_SCROLLINGEND,
    EVENT_SYSTEM_SCROLLINGSTART, GA_PARENT, GA_ROOT,
    GWL_EXSTYLE, GWL_STYLE, GW_OWNER, LAYERED_WINDOW_ATTRIBUTES_FLAGS, LWA_ALPHA, MONITORINFOF_PRIMARY, MSG,
    MWMO_INPUTAVAILABLE, OBJID_CLIENT, OBJID_CURSOR, OBJID_WINDOW, PM_NOREMOVE, PM_REMOVE, QS_ALLINPUT, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_QUIT,
    SW_SHOWNORMAL, WM_USER, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT,
};

use super::windows_apps::Apps;
use super::{AppWindow, Edge, Monitor, Power, Rect, Seen, Snapshot, Taskbar, WatchOptions};

/// A frame smaller than this (physical pixels) is a helper or a leftover, not a window.
const MIN_WIDTH: i32 = 40;
const MIN_HEIGHT: i32 = 24;
/// Notifications are at least this far apart (about 60 a second).
const FRAME: Duration = Duration::from_micros(16_667);
/// A full look this often even when no event came: monitors, DPI, z-order changes without
/// activation, anything a hook missed.
const RECONCILE: Duration = Duration::from_secs(2);

const DESKTOP_CLASSES: [&str; 2] = ["Progman", "WorkerW"];
const TASKBAR: &str = "Shell_TrayWnd";
const SECONDARY_TASKBAR: &str = "Shell_SecondaryTrayWnd";

// ---------- snapshot ----------

pub fn snapshot() -> Snapshot {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: plain Win32 queries; every pointer passed points at a live local.
    unsafe {
        let monitors = monitors();
        let mut scan = Scan::new(&monitors);
        let mut windows: Vec<AppWindow> = Vec::new();
        let mut captioned: Vec<bool> = Vec::new();
        let mut taskbars: Vec<Taskbar> = Vec::new();
        let mut order: Vec<Slot> = Vec::new();
        let seen = Seen::now();
        for hwnd in top_level_windows() {
            match scan.classify(hwnd) {
                Verdict::Window(w, title_bar) => {
                    order.push(Slot::Window(windows.len()));
                    windows.push(w);
                    captioned.push(title_bar);
                }
                Verdict::Taskbar(t) => {
                    order.push(Slot::Taskbar(taskbars.len()));
                    taskbars.push(t);
                }
                Verdict::Skip(_) => {}
            }
        }
        let own_pid = scan.own_pid;
        drop(scan); // keeps the program names for the next snapshot
        // EnumWindows goes front to back; the front gets the highest z.
        let count = order.len() as u32;
        for (i, slot) in order.iter().enumerate() {
            let z = count - i as u32;
            match *slot {
                Slot::Window(k) => windows[k].z = z,
                Slot::Taskbar(k) => taskbars[k].z = z,
            }
        }
        let fg = GetForegroundWindow();
        let foreground = windows.iter().find(|w| w.id == key(fg)).map(|w| w.id);
        // Where the focus is, the focused window decides; elsewhere what covers the monitor.
        let focus = focused_monitor(fg, own_pid, &monitors);
        let fullscreen = monitors
            .iter()
            .filter(|(_, m)| match &focus {
                Some((id, full)) if *id == m.id => *full,
                _ => full_screen_behind_focus(m, &windows, &captioned, &taskbars),
            })
            .map(|(_, m)| m.id.clone())
            .collect();
        let active = (!fg.0.is_null()).then(|| key(fg));
        Snapshot {
            monitors: monitors.into_iter().map(|(_, m)| m).collect(),
            windows,
            taskbars,
            foreground,
            active,
            fullscreen,
            seen,
            // (The watcher adds the spots. Windows over the others lie above our overlays here, and no widgets lie on the desktop.)
            ..Snapshot::default()
        }
    }
}

/// One line per visible top-level window: its id, class, program, frame and what the snapshot
/// made of it ("window", "taskbar" or why it was left out). Never titles. For diagnostics.
#[allow(dead_code)]
pub(crate) fn survey() -> Vec<(u64, String, String, Rect, &'static str)> {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: as in `snapshot`.
    unsafe {
        let monitors = monitors();
        let mut scan = Scan::new(&monitors);
        let mut lines = Vec::new();
        for hwnd in top_level_windows() {
            if !IsWindowVisible(hwnd).as_bool() {
                continue;
            }
            let verdict = match scan.classify(hwnd) {
                Verdict::Window(..) => "window",
                Verdict::Taskbar(_) => "taskbar",
                Verdict::Skip(why) => why,
            };
            let pid = pid_of(hwnd);
            lines.push((key(hwnd), class_name(hwnd), scan.exe(hwnd, pid), frame_bounds(hwnd), verdict));
        }
        lines
    }
}

enum Slot {
    Window(usize),
    Taskbar(usize),
}

enum Verdict {
    /// The window, and whether it has a title bar.
    Window(AppWindow, bool),
    Taskbar(Taskbar),
    Skip(&'static str),
}

/// Program names by (window, process) from the last scan: asking a process for its name takes
/// about 17 us, and a window never changes process.
static PROGRAMS: LazyLock<Mutex<HashMap<(u64, u32), String>>> = LazyLock::new(Default::default);

struct Scan<'a> {
    own_pid: u32,
    monitors: &'a [(HMONITOR, Monitor)],
    /// Taken from `PROGRAMS` for this scan; the names it used go back when it ends.
    known_programs: HashMap<(u64, u32), String>,
    used_programs: HashMap<(u64, u32), String>,
    /// Asked once per snapshot, when the first taskbar turns up.
    auto_hide: Option<bool>,
}

impl<'a> Scan<'a> {
    fn new(monitors: &'a [(HMONITOR, Monitor)]) -> Scan<'a> {
        // SAFETY: no arguments.
        let own_pid = unsafe { GetCurrentProcessId() };
        let known_programs = std::mem::take(&mut *PROGRAMS.lock().unwrap_or_else(|e| e.into_inner()));
        Scan { own_pid, monitors, known_programs, used_programs: HashMap::new(), auto_hide: None }
    }

    /// Whether a person would see `hwnd` as a window. Cheap checks first. Our own settings window is
    /// a window like any other; the overlays are left out by their style (`not_a_window`).
    unsafe fn classify(&mut self, hwnd: HWND) -> Verdict {
        if !IsWindowVisible(hwnd).as_bool() {
            return Verdict::Skip("hidden");
        }
        let class = class_name(hwnd);
        if class == TASKBAR || class == SECONDARY_TASKBAR {
            return self.taskbar(hwnd);
        }
        if DESKTOP_CLASSES.contains(&class.as_str()) {
            return Verdict::Skip("desktop");
        }
        if IsIconic(hwnd).as_bool() {
            return Verdict::Skip("minimized");
        }
        let pid = pid_of(hwnd);
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let captioned = style & WS_CAPTION.0 == WS_CAPTION.0;
        if let Some(why) = not_a_window(ex) {
            return Verdict::Skip(why);
        }
        // Menus, tooltips and drop-downs are owned and have no title bar; owned dialogs do.
        if GetWindow(hwnd, GW_OWNER).is_ok_and(|owner| !owner.0.is_null()) && !captioned {
            return Verdict::Skip("popup");
        }
        if is_cloaked(hwnd) {
            return Verdict::Skip("cloaked");
        }
        let layered = has(ex, WS_EX_LAYERED.0);
        if layered && fully_transparent(hwnd) {
            return Verdict::Skip("transparent");
        }
        let bounds = frame_bounds(hwnd);
        if bounds.width() < MIN_WIDTH || bounds.height() < MIN_HEIGHT {
            return Verdict::Skip("tiny");
        }
        if !self.monitors.iter().any(|(_, m)| m.bounds.intersect(&bounds).is_some()) {
            return Verdict::Skip("off screen");
        }
        // A see-through layer over a whole screen that stays on top: another app's overlay
        // drawing with per-pixel alpha, which GetLayeredWindowAttributes can't tell us about.
        if layered && has(ex, WS_EX_TOPMOST.0) && self.monitors.iter().any(|(_, m)| bounds.contains(&m.bounds)) {
            return Verdict::Skip("overlay");
        }
        let owner = self.exe(hwnd, pid);
        Verdict::Window(AppWindow { id: key(hwnd), pid, owner, class, bounds, z: 0, in_parts: None }, captioned)
    }

    unsafe fn taskbar(&mut self, hwnd: HWND) -> Verdict {
        let mut r = RECT::default();
        if GetWindowRect(hwnd, &mut r).is_err() {
            return Verdict::Skip("taskbar without bounds");
        }
        let bounds = rect(r);
        let handle = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let Some((_, m)) = self.monitors.iter().find(|(h, _)| *h == handle) else {
            return Verdict::Skip("taskbar off screen");
        };
        // From where it is rather than ABM_GETTASKBARPOS, which only knows the primary taskbar
        // and is a round trip to Explorer (about 0.2 ms).
        let edge = edge_of(&bounds, &m.bounds);
        let auto_hide = *self.auto_hide.get_or_insert_with(|| auto_hide());
        Verdict::Taskbar(Taskbar { id: key(hwnd), monitor: m.id.clone(), bounds, edge, auto_hide, z: 0, slide: None })
    }

    fn exe(&mut self, hwnd: HWND, pid: u32) -> String {
        let at = (key(hwnd), pid);
        if let Some(name) = self.used_programs.get(&at) {
            return name.clone();
        }
        // SAFETY: see `exe_name`.
        let name = self.known_programs.remove(&at).unwrap_or_else(|| unsafe { exe_name(pid) });
        self.used_programs.insert(at, name.clone());
        name
    }
}

impl Drop for Scan<'_> {
    fn drop(&mut self) {
        *PROGRAMS.lock().unwrap_or_else(|e| e.into_inner()) = std::mem::take(&mut self.used_programs);
    }
}

/// Why a window with this extended style is none a person would call one, or `None`.
fn not_a_window(ex: u32) -> Option<&'static str> {
    // Overlay apps (NVIDIA, Game Bar, recorders) cover screens with windows clicks go through.
    if has(ex, WS_EX_TRANSPARENT.0) {
        return Some("click-through");
    }
    // Our overlays too, also while they take clicks (`overlay_ex_style` in overlay/windows.rs).
    (has(ex, WS_EX_TOOLWINDOW.0) && !has(ex, WS_EX_APPWINDOW.0)).then_some("tool window")
}

/// The monitor the focus is on, and whether the focused window fills it: a borderless window
/// covering the whole monitor (a video, a game, a slide show). The shell's notification state
/// adds exclusive Direct3D and windows with a title bar it calls busy. `None` when the focus is
/// on the desktop, a taskbar, our own windows or nothing.
unsafe fn focused_monitor(fg: HWND, own_pid: u32, monitors: &[(HMONITOR, Monitor)]) -> Option<(String, bool)> {
    if fg.0.is_null() || !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() || is_cloaked(fg) {
        return None;
    }
    let class = class_name(fg);
    let shell = DESKTOP_CLASSES.contains(&class.as_str()) || class == TASKBAR || class == SECONDARY_TASKBAR;
    if shell || pid_of(fg) == own_pid {
        return None;
    }
    if has(GetWindowLongPtrW(fg, GWL_EXSTYLE) as u32, WS_EX_TRANSPARENT.0) {
        return None;
    }
    let captioned = GetWindowLongPtrW(fg, GWL_STYLE) as u32 & WS_CAPTION.0 == WS_CAPTION.0;
    let handle = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
    let (_, m) = monitors.iter().find(|(h, _)| *h == handle)?;
    // The shell is asked only when it matters (it takes about 0.1 ms).
    let shell_says_so = || {
        let state = SHQueryUserNotificationState().unwrap_or(QUERY_USER_NOTIFICATION_STATE(0));
        state == QUNS_BUSY || state == QUNS_PRESENTATION_MODE || state == QUNS_RUNNING_D3D_FULL_SCREEN
    };
    Some((m.id.clone(), looks_full_screen(&frame_bounds(fg), &m.bounds, captioned, shell_says_so)))
}

/// A window covering the whole monitor is full screen when it has no title bar (a maximized
/// window with an auto-hidden taskbar also covers it), or when the shell says so (busy,
/// presentation mode, exclusive Direct3D).
fn looks_full_screen(window: &Rect, monitor: &Rect, captioned: bool, shell_says_so: impl FnOnce() -> bool) -> bool {
    window.contains(monitor) && (!captioned || shell_says_so())
}

/// Full screen on a monitor without the focus (a video on the second screen while working on
/// the first). When a window goes full screen the shell puts that monitor's taskbar behind it,
/// and it stays there after the focus moves on. So: the front-most window covering the whole
/// monitor is borderless and in front of the monitor's taskbar, and nothing in front of it
/// takes half the monitor or more (a small window on top, like picture-in-picture, is fine).
/// `windows` are front to back; `captioned` says which have a title bar.
fn full_screen_behind_focus(
    monitor: &Monitor,
    windows: &[AppWindow],
    captioned: &[bool],
    taskbars: &[Taskbar],
) -> bool {
    let Some(bar) = taskbars.iter().find(|t| t.monitor == monitor.id) else { return false };
    let screen = area(&monitor.bounds);
    for (w, &title_bar) in windows.iter().zip(captioned) {
        if w.bounds.contains(&monitor.bounds) {
            return !title_bar && w.z > bar.z;
        }
        if w.bounds.intersect(&monitor.bounds).map_or(0, |r| area(&r)) * 2 >= screen {
            return false;
        }
    }
    false
}

fn area(r: &Rect) -> i64 {
    r.width().max(0) as i64 * r.height().max(0) as i64
}

/// Which side of its monitor a taskbar is on, from where it is.
fn edge_of(bar: &Rect, monitor: &Rect) -> Edge {
    if bar.width() >= bar.height() {
        if (bar.top - monitor.top).abs() <= (monitor.bottom - bar.bottom).abs() { Edge::Top } else { Edge::Bottom }
    } else if (bar.left - monitor.left).abs() <= (monitor.right - bar.right).abs() {
        Edge::Left
    } else {
        Edge::Right
    }
}

// ---------- system helpers ----------

/// Per-monitor-v2 DPI awareness for this thread while it lives, so every coordinate is
/// physical even if the process forgot to set it.
pub(super) struct DpiScope(DPI_AWARENESS_CONTEXT);

impl DpiScope {
    pub(super) fn per_monitor_v2() -> DpiScope {
        // SAFETY: takes a predefined context; returns the previous one or null.
        DpiScope(unsafe { SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) })
    }
}

impl Drop for DpiScope {
    fn drop(&mut self) {
        if !self.0 .0.is_null() {
            // SAFETY: restores the context this thread had.
            unsafe { SetThreadDpiAwarenessContext(self.0) };
        }
    }
}

unsafe fn monitors() -> Vec<(HMONITOR, Monitor)> {
    unsafe extern "system" fn push(h: HMONITOR, _: HDC, _: *mut RECT, list: LPARAM) -> BOOL {
        // SAFETY: `list` is the Vec below, alive for the whole enumeration.
        unsafe { (*(list.0 as *mut Vec<HMONITOR>)).push(h) };
        BOOL(1)
    }
    let mut handles: Vec<HMONITOR> = Vec::new();
    let _ = EnumDisplayMonitors(None, None, Some(push), LPARAM(&mut handles as *mut Vec<HMONITOR> as isize));
    handles
        .into_iter()
        .filter_map(|h| {
            let mut info = MONITORINFOEXW::default();
            info.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
            if !GetMonitorInfoW(h, &mut info.monitorInfo).as_bool() {
                return None;
            }
            let (mut dpi, mut dpi_y) = (0u32, 0u32);
            if GetDpiForMonitor(h, MDT_EFFECTIVE_DPI, &mut dpi, &mut dpi_y).is_err() || dpi == 0 {
                dpi = 96;
            }
            let scale = dpi as f64 / 96.0;
            let monitor = Monitor {
                id: from_wide(&info.szDevice),
                primary: info.monitorInfo.dwFlags & MONITORINFOF_PRIMARY != 0,
                bounds: rect(info.monitorInfo.rcMonitor),
                work: rect(info.monitorInfo.rcWork),
                scale,
                dpr: scale,
                cutouts: Vec::new(),
            };
            Some((h, monitor))
        })
        .collect()
}

/// Top-level windows, front to back.
unsafe fn top_level_windows() -> Vec<HWND> {
    unsafe extern "system" fn push(hwnd: HWND, list: LPARAM) -> BOOL {
        // SAFETY: `list` is the Vec below, alive for the whole enumeration.
        unsafe { (*(list.0 as *mut Vec<HWND>)).push(hwnd) };
        BOOL(1)
    }
    let mut list: Vec<HWND> = Vec::with_capacity(512);
    let _ = EnumWindows(Some(push), LPARAM(&mut list as *mut Vec<HWND> as isize));
    list
}

unsafe fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    let n = GetClassNameW(hwnd, &mut buf).max(0) as usize;
    String::from_utf16_lossy(&buf[..n])
}

unsafe fn pid_of(hwnd: HWND) -> u32 {
    let mut pid = 0u32;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    pid
}

/// Cloaked windows are on another virtual desktop, suspended store apps or shell UI that is
/// closed: present, visible by style, but not drawn.
unsafe fn is_cloaked(hwnd: HWND) -> bool {
    let mut cloaked = 0u32;
    let out = &mut cloaked as *mut u32 as *mut c_void;
    DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out, size_of::<u32>() as u32).is_ok() && cloaked != 0
}

unsafe fn fully_transparent(hwnd: HWND) -> bool {
    let mut alpha = 255u8;
    let mut flags = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0);
    // Fails for windows drawn with UpdateLayeredWindow (per-pixel alpha).
    GetLayeredWindowAttributes(hwnd, None, Some(&mut alpha), Some(&mut flags)).is_ok()
        && has(flags.0, LWA_ALPHA.0)
        && alpha == 0
}

/// The frame people see: DWM's bounds leave out the invisible resize borders (about 7 px each
/// side at 100 %, more at higher DPI) that GetWindowRect includes. Physical pixels.
unsafe fn frame_bounds(hwnd: HWND) -> Rect {
    let mut r = RECT::default();
    let dwm = DwmGetWindowAttribute(
        hwnd,
        DWMWA_EXTENDED_FRAME_BOUNDS,
        &mut r as *mut RECT as *mut c_void,
        size_of::<RECT>() as u32,
    );
    if dwm.is_err() && GetWindowRect(hwnd, &mut r).is_err() {
        return Rect::default();
    }
    rect(r)
}

/// The executable's file name, or empty when the process won't say (protected processes).
unsafe fn exe_name(pid: u32) -> String {
    let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
    let mut buf = [0u16; 1024];
    let mut len = buf.len() as u32;
    let ok = QueryFullProcessImageNameW(process, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
    let _ = CloseHandle(process);
    if !ok {
        return String::new();
    }
    let path = String::from_utf16_lossy(&buf[..(len as usize).min(buf.len())]);
    path.rsplit('\\').next().unwrap_or_default().to_string()
}

/// Auto-hide is one setting for every taskbar.
unsafe fn auto_hide() -> bool {
    let mut data = APPBARDATA { cbSize: size_of::<APPBARDATA>() as u32, ..Default::default() };
    SHAppBarMessage(ABM_GETSTATE, &mut data) as u32 & ABS_AUTOHIDE != 0
}

fn key(hwnd: HWND) -> u64 {
    hwnd.0 as usize as u64
}

fn has(bits: u32, flag: u32) -> bool {
    bits & flag != 0
}

fn rect(r: RECT) -> Rect {
    Rect::new(r.left, r.top, r.right, r.bottom)
}

fn from_wide(s: &[u16]) -> String {
    let end = s.iter().position(|&c| c == 0).unwrap_or(s.len());
    String::from_utf16_lossy(&s[..end])
}

// ---------- idle and power ----------

pub fn idle_ms() -> u64 {
    let mut info = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: `info` is a live local with its size set. Tick counts wrap every 49.7 days.
    unsafe {
        if GetLastInputInfo(&mut info).as_bool() {
            GetTickCount().wrapping_sub(info.dwTime) as u64
        } else {
            0
        }
    }
}

pub fn typed_ms() -> Option<u64> {
    None
}

pub fn presses() -> Option<(u32, u64)> {
    None
}

pub fn power() -> Power {
    let mut status = SYSTEM_POWER_STATUS::default();
    // SAFETY: `status` is a live local.
    if unsafe { GetSystemPowerStatus(&mut status) }.is_err() {
        return Power::default();
    }
    // ACLineStatus: 0 battery, 1 plugged in, 255 unknown. SystemStatusFlag 1: battery/energy saver.
    Power { on_battery: status.ACLineStatus == 0, battery_saver: status.SystemStatusFlag & 1 != 0 }
}

// ---------- a web page ----------

pub fn open_page(address: &str) -> Result<(), String> {
    let address = HSTRING::from(address);
    // On a thread of its own: ShellExecuteW wants COM in an apartment, and that belongs to a whole thread.
    let open = move || {
        // SAFETY: the strings live until the call is back, and COM is given back only when this thread got it.
        unsafe {
            let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok();
            let answer = ShellExecuteW(None, w!("open"), &address, None, None, SW_SHOWNORMAL).0 as usize;
            if com {
                CoUninitialize();
            }
            answer
        }
    };
    // (Above 32 it worked; below, the number says why not.)
    match thread::Builder::new().name("companions-open".into()).spawn(open).map(JoinHandle::join) {
        Ok(Ok(answer)) if answer > 32 => Ok(()),
        Ok(Ok(code)) => Err(format!("Windows didn't open it ({code})")),
        Ok(Err(_)) => Err("opening it panicked".into()),
        Err(e) => Err(e.to_string()),
    }
}

// ---------- watching ----------

/// Stops watching when dropped (and waits for the thread, unless dropped from `on_change`).
pub struct Watcher {
    thread: Option<JoinHandle<()>>,
    thread_id: u32,
}

impl Drop for Watcher {
    fn drop(&mut self) {
        let Some(thread) = self.thread.take() else { return };
        // SAFETY: posting to a thread id; harmless if the thread is already gone.
        let _ = unsafe { PostThreadMessageW(self.thread_id, WM_QUIT, WPARAM(0), LPARAM(0)) };
        if thread.thread().id() != thread::current().id() {
            let _ = thread.join();
        }
    }
}

pub fn watch<F>(options: WatchOptions, on_change: F) -> Watcher
where
    F: FnMut(&Snapshot) + Send + 'static,
{
    let (ready_tx, ready_rx) = mpsc::channel();
    let spawned = thread::Builder::new()
        .name("companions-system-watch".into())
        .spawn(move || watch_thread(options, Box::new(on_change), ready_tx));
    match spawned {
        Ok(thread) => {
            let thread_id = ready_rx.recv().unwrap_or(0);
            Watcher { thread: Some(thread), thread_id }
        }
        // No thread, no notifications: the app still has `snapshot()`.
        Err(_) => Watcher { thread: None, thread_id: 0 },
    }
}

/// The apps thread found new spots (posted to the watch thread).
const WM_SPOTS: u32 = WM_USER + 1;

/// Besides, while spots inside apps are looked for: a value changed (a scroll bar moved), the
/// selection or the text changed, the content scrolled, scrolling started or ended (a web page
/// whose accessibility is on says so about every half a second while it scrolls). Inside apps
/// only, they say "look again"; the scrolls also "not while it scrolls" (`Change`).
const TEXT_SELECTION_CHANGED: u32 = 0x8014;
const CONTENT_SCROLLED: u32 = 0x8015;
const CONTENT_RANGES: [(u32, u32); 3] = [
    (EVENT_OBJECT_VALUECHANGE, EVENT_OBJECT_VALUECHANGE),
    (TEXT_SELECTION_CHANGED, CONTENT_SCROLLED),
    (EVENT_SYSTEM_SCROLLINGSTART, EVENT_SYSTEM_SCROLLINGEND),
];

/// What an event inside a window says about it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Change {
    /// Something in it changed (typed, a value, a page's content).
    Changed,
    /// It scrolled.
    Scrolled,
}

fn change(event: u32) -> Change {
    if event == CONTENT_SCROLLED || event == EVENT_SYSTEM_SCROLLINGSTART || event == EVENT_SYSTEM_SCROLLINGEND {
        Change::Scrolled
    } else {
        Change::Changed
    }
}

/// The events that can change a snapshot, as (first, last) ranges for SetWinEventHook.
const EVENT_RANGES: [(u32, u32); 6] = [
    (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
    (EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND),
    (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
    (EVENT_OBJECT_DESTROY, EVENT_OBJECT_REORDER), // destroy, show, hide, reorder
    (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE),
    (EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED),
];

thread_local! {
    /// Every event the hooks deliver, relevant or not.
    static EVENTS: Cell<u64> = const { Cell::new(0) };
    /// Set by the hook when something relevant happened since the last snapshot.
    static DIRTY: Cell<bool> = const { Cell::new(false) };
    /// Windows and taskbars in the last snapshot, so events about them always count.
    static KNOWN: RefCell<HashSet<u64>> = RefCell::new(HashSet::new());
    /// Whether spots inside apps are looked for (then events inside windows count too).
    static APPS: Cell<bool> = const { Cell::new(false) };
    /// Windows something changed inside of since the apps thread last heard, and of those, the
    /// ones that scrolled.
    static INSIDE: RefCell<HashSet<u64>> = RefCell::new(HashSet::new());
    static SCROLLED: RefCell<HashSet<u64>> = RefCell::new(HashSet::new());
}

fn watch_thread(options: WatchOptions, mut on_change: Box<dyn FnMut(&Snapshot) + Send>, ready: mpsc::Sender<u32>) {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: Win32 calls on this thread's own queue, hooks and timer; all freed by guards.
    unsafe {
        // Make the message queue before handing out the thread id, so WM_QUIT can't get lost.
        let mut msg = MSG::default();
        let _ = PeekMessageW(&mut msg, None, WM_USER, WM_USER, PM_NOREMOVE);
        let me = GetCurrentThreadId();
        let _ = ready.send(me);
        drop(ready);

        // Spots inside apps come from a thread of their own, which wakes this one when it has
        // new ones; it stops (within a second, a call's timeout) when this thread ends.
        let apps = options.apps.map(|parts| {
            Apps::start(parts, options.control.clone(), move || {
                // Posting to a thread id is harmless if the thread is gone.
                let _ = PostThreadMessageW(me, WM_SPOTS, WPARAM(0), LPARAM(0));
            })
        });
        APPS.with(|a| a.set(apps.is_some()));
        let _hooks = Hooks::install(apps.is_some());
        let timer = Timer::new();
        let mut last: Option<Snapshot> = None;
        let mut last_look = Instant::now();
        let mut next_look = Some(last_look); // the first snapshot right away
        let mut next_reconcile = last_look + RECONCILE;
        // Events kept coming last time (the pointer moving, a window dragged): each one costs a
        // wake-up of about 30 us, so take them in batches, a frame at a time. Snapshots are a
        // frame apart anyway, so nothing comes later than it would.
        let mut busy = false;
        loop {
            let now = Instant::now();
            if next_look.is_none() && DIRTY.with(Cell::get) {
                // The first event after a quiet spell is handled at once, a burst once a frame.
                next_look = Some(now.max(last_look + FRAME));
            }
            let due = next_look.map_or(next_reconcile, |t| t.min(next_reconcile));
            if due <= now {
                DIRTY.with(|d| d.set(false));
                next_look = None;
                last_look = now;
                next_reconcile = now + RECONCILE;
                let mut snap = snapshot();
                if let Some(apps) = &apps {
                    apps.see(&snap);
                    snap.spots = apps.place(&snap);
                    snap.web = apps.web(&snap);
                    snap.by_hand = options.control.rules().by_hand;
                }
                KNOWN.with(|k| {
                    if let Ok(mut known) = k.try_borrow_mut() {
                        known.clear();
                        known.extend(snap.windows.iter().map(|w| w.id).chain(snap.taskbars.iter().map(|t| t.id)));
                    }
                });
                if last.as_ref() != Some(&snap) {
                    on_change(&snap);
                    last = Some(snap);
                }
                continue;
            }
            let seen = EVENTS.with(Cell::get);
            if busy {
                // To the next frame after the last look (a full frame if that is past already).
                let frame = if last_look + FRAME > now { last_look + FRAME } else { now + FRAME };
                timer.sleep(due.min(frame) - now);
            } else {
                timer.wait(due - now); // wakes for the first event
            }
            // Hook callbacks run inside PeekMessage.
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                if msg.message == WM_QUIT {
                    return;
                }
                if msg.message == WM_SPOTS {
                    DIRTY.with(|d| d.set(true));
                }
            }
            if let Some(apps) = &apps {
                let inside = INSIDE.with(|i| std::mem::take(&mut *i.borrow_mut()));
                let scrolled = SCROLLED.with(|i| std::mem::take(&mut *i.borrow_mut()));
                apps.nudge(&inside, &scrolled);
            }
            busy = EVENTS.with(Cell::get) != seen;
        }
    }
}

unsafe extern "system" fn on_event(_: HWINEVENTHOOK, event: u32, hwnd: HWND, object: i32, child: i32, _: u32, _: u32) {
    EVENTS.with(|n| n.set(n.get().wrapping_add(1)));
    if event == EVENT_OBJECT_REORDER {
        // The desktop's children changed order: a window was raised or lowered without
        // being activated (activation sends EVENT_SYSTEM_FOREGROUND). Inside apps: ignored.
        // SAFETY: no arguments.
        if object == OBJID_CLIENT.0 && hwnd == unsafe { GetDesktopWindow() } {
            DIRTY.with(|d| d.set(true));
        }
        return;
    }
    if object != OBJID_WINDOW.0 || child != CHILDID_SELF as i32 || hwnd.0.is_null() {
        // Carets, scroll bars and other parts of windows: while spots inside apps are looked
        // for, their window's content changed.
        if APPS.with(Cell::get) && !hwnd.0.is_null() && object != OBJID_CURSOR.0 {
            // SAFETY: a read-only query on a window handle.
            let root = key(unsafe { GetAncestor(hwnd, GA_ROOT) });
            if KNOWN.with(|k| k.try_borrow().is_ok_and(|known| known.contains(&root))) {
                let set = match change(event) {
                    Change::Changed => &INSIDE,
                    Change::Scrolled => &SCROLLED,
                };
                set.with(|i| {
                    if let Ok(mut inside) = i.try_borrow_mut() {
                        inside.insert(root);
                    }
                });
            }
        }
        return;
    }
    if CONTENT_RANGES.iter().any(|&(first, last)| (first..=last).contains(&event)) {
        return; // they only matter inside windows (above)
    }
    let id = key(hwnd);
    let known = KNOWN.with(|k| k.try_borrow().map_or(true, |known| known.contains(&id)));
    let relevant = known
        || match event {
            EVENT_SYSTEM_FOREGROUND => true,
            // Something we don't show went away: nothing changes.
            EVENT_OBJECT_DESTROY | EVENT_OBJECT_HIDE | EVENT_OBJECT_CLOAKED | EVENT_SYSTEM_MINIMIZESTART => false,
            // SAFETY: read-only queries on a window handle (fail harmlessly if it's gone).
            _ => unsafe { may_count(hwnd) },
        };
    if relevant {
        DIRTY.with(|d| d.set(true));
    }
}

/// A quick first look for windows not in the last snapshot: a visible top-level window that
/// isn't a tool window or click-through. `snapshot()` decides the rest.
unsafe fn may_count(hwnd: HWND) -> bool {
    if GetAncestor(hwnd, GA_PARENT) != GetDesktopWindow() || !IsWindowVisible(hwnd).as_bool() {
        return false;
    }
    not_a_window(GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32).is_none()
}

struct Hooks(Vec<HWINEVENTHOOK>);

impl Hooks {
    /// `content`: also the events that say something changed inside a window (not in ours: the
    /// settings window counts as a window, so its moves matter, but it is never looked into).
    unsafe fn install(content: bool) -> Hooks {
        let windows = EVENT_RANGES.iter().map(|range| (range, WINEVENT_OUTOFCONTEXT));
        let inside: &[(u32, u32)] = if content { &CONTENT_RANGES } else { &[] };
        let inside = inside.iter().map(|range| (range, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS));
        Hooks(
            windows
                .chain(inside)
                .map(|(&(first, last), flags)| SetWinEventHook(first, last, None, Some(on_event), 0, 0, flags))
                .filter(|h| !h.is_invalid())
                .collect(),
        )
    }
}

impl Drop for Hooks {
    fn drop(&mut self) {
        for &hook in &self.0 {
            // SAFETY: hooks this thread installed.
            let _ = unsafe { UnhookWinEvent(hook) };
        }
    }
}

/// Waits for a while, with or without waking for messages. A high-resolution waitable timer
/// keeps the 60-a-second pace exact; plain timeouts round up to the 15.6 ms system tick.
struct Timer(Option<HANDLE>);

impl Timer {
    unsafe fn new() -> Timer {
        let access = TIMER_ALL_ACCESS.0;
        let timer = CreateWaitableTimerExW(None, PCWSTR::null(), CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, access)
            .or_else(|_| CreateWaitableTimerExW(None, PCWSTR::null(), 0, access));
        Timer(timer.ok())
    }

    /// The timer, set to go off after `duration`.
    unsafe fn armed(&self, duration: Duration) -> Option<HANDLE> {
        let timer = self.0?;
        let due = -((duration.as_nanos() / 100).clamp(1, i64::MAX as u128) as i64); // relative, 100 ns units
        SetWaitableTimer(timer, &due, 0, None, None, false).is_ok().then_some(timer)
    }

    /// Until `duration` has passed or a message or hook event arrives.
    unsafe fn wait(&self, duration: Duration) {
        match self.armed(duration) {
            Some(timer) => MsgWaitForMultipleObjectsEx(Some(&[timer]), INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE),
            None => MsgWaitForMultipleObjectsEx(None, whole_ms(duration), QS_ALLINPUT, MWMO_INPUTAVAILABLE),
        };
    }

    /// Until `duration` has passed; messages and hook events wait in the queue.
    unsafe fn sleep(&self, duration: Duration) {
        match self.armed(duration) {
            Some(timer) => {
                WaitForSingleObject(timer, INFINITE);
            }
            None => thread::sleep(duration),
        }
    }
}

fn whole_ms(duration: Duration) -> u32 {
    duration.as_micros().div_ceil(1000).clamp(1, (INFINITE - 1) as u128) as u32
}

impl Drop for Timer {
    fn drop(&mut self) {
        if let Some(timer) = self.0 {
            // SAFETY: the timer this struct created.
            let _ = unsafe { CloseHandle(timer) };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ::windows::Win32::UI::WindowsAndMessaging::WS_EX_NOACTIVATE;

    const SCREEN: Rect = Rect::new(0, 0, 1920, 1080);

    #[test]
    fn taskbar_edges_from_geometry() {
        assert_eq!(edge_of(&Rect::new(0, 1032, 1920, 1080), &SCREEN), Edge::Bottom);
        assert_eq!(edge_of(&Rect::new(0, 0, 1920, 48), &SCREEN), Edge::Top);
        assert_eq!(edge_of(&Rect::new(0, 0, 62, 1080), &SCREEN), Edge::Left);
        assert_eq!(edge_of(&Rect::new(1858, 0, 1920, 1080), &SCREEN), Edge::Right);
        // Hidden auto-hide taskbars are mostly off the monitor.
        assert_eq!(edge_of(&Rect::new(0, 1078, 1920, 1126), &SCREEN), Edge::Bottom);
        // A secondary monitor to the left, with a negative origin.
        assert_eq!(edge_of(&Rect::new(-1920, 1020, 0, 1080), &Rect::new(-1920, 0, 0, 1080)), Edge::Bottom);
    }

    #[test]
    fn our_overlays_are_no_windows_and_an_ordinary_window_is_one() {
        let overlay = WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0 | WS_EX_TOPMOST.0;
        assert_eq!(not_a_window(overlay | WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0), Some("click-through"));
        // While it takes clicks (a companion under the pointer).
        assert_eq!(not_a_window(overlay), Some("tool window"));
        // The settings window: in the taskbar.
        assert_eq!(not_a_window(WS_EX_APPWINDOW.0), None);
        assert_eq!(not_a_window(0), None);
    }

    #[test]
    fn full_screen_needs_the_whole_monitor_and_no_title_bar() {
        let never = || -> bool { panic!("the shell is asked only when it matters") };
        assert!(looks_full_screen(&SCREEN, &SCREEN, false, never));
        assert!(looks_full_screen(&Rect::new(-1, -1, 1921, 1081), &SCREEN, false, never));
        // Maximized with a title bar and the taskbar showing: the work area only.
        assert!(!looks_full_screen(&Rect::new(0, 0, 1920, 1032), &SCREEN, true, never));
        // Maximized with an auto-hidden taskbar covers everything but has a title bar; the shell decides.
        assert!(!looks_full_screen(&SCREEN, &SCREEN, true, || false));
        assert!(looks_full_screen(&SCREEN, &SCREEN, true, || true));
        // One pixel short (apps leave room to reveal an auto-hidden taskbar).
        assert!(!looks_full_screen(&Rect::new(0, 0, 1920, 1079), &SCREEN, false, never));
    }

    #[test]
    fn full_screen_behind_the_focus_needs_the_taskbar_behind_it() {
        let work = Rect::new(0, 0, 1920, 1032);
        let m = Monitor { id: "M".into(), primary: true, bounds: SCREEN, work, scale: 1.0, dpr: 1.0, cutouts: Vec::new() };
        let win = |id, z, bounds| AppWindow { id, pid: 1, owner: String::new(), class: String::new(), bounds, z, in_parts: None };
        let bounds = Rect::new(0, 1032, 1920, 1080);
        let bar = |z| vec![Taskbar { id: 9, monitor: "M".into(), bounds, edge: Edge::Bottom, auto_hide: false, z, slide: None }];
        let video = win(1, 5, SCREEN);
        let small = win(2, 6, Rect::new(100, 100, 400, 300));
        let maximized = win(3, 7, Rect::new(0, 0, 1920, 1032));
        // The shell put the taskbar (z 2) behind the video (z 5); a small window on top doesn't matter.
        assert!(full_screen_behind_focus(&m, &[small.clone(), video.clone()], &[true, false], &bar(2)));
        // A maximized window in front of it: that is what people see.
        assert!(!full_screen_behind_focus(&m, &[maximized, video.clone()], &[true, false], &bar(2)));
        // The taskbar is back in front.
        assert!(!full_screen_behind_focus(&m, &[small.clone(), video.clone()], &[true, false], &bar(7)));
        // A window with a title bar covering the monitor (maximized, auto-hide taskbar).
        assert!(!full_screen_behind_focus(&m, &[video.clone()], &[true], &bar(2)));
        // No taskbar on this monitor: nothing to compare with.
        assert!(!full_screen_behind_focus(&m, &[video], &[false], &[]));
        assert!(!full_screen_behind_focus(&m, &[small], &[false], &bar(2)));
    }

    #[test]
    fn scrolling_is_told_from_other_changes_inside_a_window() {
        // A page whose accessibility is on: about every half a second while it scrolls.
        assert_eq!(change(EVENT_SYSTEM_SCROLLINGEND), Change::Scrolled);
        assert_eq!(change(EVENT_SYSTEM_SCROLLINGSTART), Change::Scrolled);
        assert_eq!(change(CONTENT_SCROLLED), Change::Scrolled);
        // A new message (shown), typing, a value.
        for event in [EVENT_OBJECT_VALUECHANGE, TEXT_SELECTION_CHANGED, 0x8002, 0x8003, EVENT_OBJECT_LOCATIONCHANGE] {
            assert_eq!(change(event), Change::Changed, "{event:#x}");
        }
        // Every content event is hooked only while spots inside apps are looked for.
        for event in [EVENT_SYSTEM_SCROLLINGSTART, EVENT_SYSTEM_SCROLLINGEND, CONTENT_SCROLLED, EVENT_OBJECT_VALUECHANGE] {
            assert!(CONTENT_RANGES.iter().any(|&(a, b)| (a..=b).contains(&event)), "{event:#x}");
            assert!(!EVENT_RANGES.iter().any(|&(a, b)| (a..=b).contains(&event)), "{event:#x}");
        }
    }
}
