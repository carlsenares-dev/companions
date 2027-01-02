//! Windows: which windows are the shell's own (the desktop, the taskbar, Alt+Tab, Start …) and when a monitor is in full
//! screen. `windows.rs` reads the windows and asks here; nothing here asks Windows, so its tests run on every system.

use super::{AppWindow, Monitor, Rect, Taskbar};

/// Whose a top-level window is, by its class.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Whose {
    /// The wallpaper and the desktop's icons.
    Desktop,
    Taskbar,
    /// What the shell opens on top of everything and closes again: Start, search, notifications, quick settings, Alt+Tab,
    /// Task View, the choice of windows beside a snapped one, the taskbar's thumbnails, menus. Nothing to stand on, it
    /// hides nobody for longer than it is open, and one over the whole monitor (Alt+Tab, Task View) is no full screen.
    PopUp,
    App,
}

const DESKTOP: [&str; 2] = ["Progman", "WorkerW"];
const TASKBARS: [&str; 2] = ["Shell_TrayWnd", "Shell_SecondaryTrayWnd"];
/// (`Windows.UI.Core.CoreWindow` as a top-level window is only the shell's: a store app's lies inside an
/// `ApplicationFrameWindow`.)
const POP_UPS: [&str; 11] = [
    "Windows.UI.Core.CoreWindow",
    "XamlExplorerHostIslandWindow",
    "MultitaskingViewFrame",
    "TaskSwitcherWnd",
    "NativeHWNDHost",
    "ControlCenterWindow",
    "TaskListThumbnailWnd",
    "NotifyIconOverflowWindow",
    "TopLevelWindowForOverflowXamlIsland",
    "ForegroundStaging",
    "#32768",
];

pub fn whose(class: &str) -> Whose {
    if DESKTOP.contains(&class) {
        Whose::Desktop
    } else if TASKBARS.contains(&class) {
        Whose::Taskbar
    } else if POP_UPS.contains(&class) {
        Whose::PopUp
    } else {
        Whose::App
    }
}

/// The window in front (`Snapshot::foreground`), whose page has its places: the one with the focus, or else the one that owns it
/// (a browser's bubble, a menu with a frame of its own). While the shell has the focus, as somebody clicked the taskbar or opened
/// Start or Alt+Tab, or nobody has it (`focus` 0: Windows says so for a moment while it goes from one to the next), nothing has
/// changed there: it stays the one that was in front `before` (0: nobody knows), also one that is kept on top of the others.
/// When that one is gone it is the frontmost one that isn't kept on top. `windows` are front to back, and `on_top` says which are.
pub fn in_front(windows: &[AppWindow], on_top: &[bool], before: u64, focus: u64, owner: u64, whose: Whose) -> Option<u64> {
    let there = |id: u64| windows.iter().any(|w| w.id == id).then_some(id);
    let below = || windows.iter().zip(on_top).find(|(_, &on_top)| !on_top).map(|(w, _)| w.id);
    let stays = || if focus == 0 || matches!(whose, Whose::Taskbar | Whose::PopUp) { there(before).or_else(below) } else { None };
    there(focus).or_else(|| there(owner)).or_else(stays)
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Notification {
    Presenting,
    Busy,
    Other,
}

/// The focused window.
pub struct Focus<'a> {
    pub window: u64,
    pub pid: u32,
    pub monitor: &'a str,
    pub bounds: Rect,
    pub captioned: bool,
}

/// Whether a monitor is in full screen, and by whose window.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FullScreen {
    No,
    /// Presentation mode, which is the whole desktop's: nobody says which window it is.
    Presentation,
    By { window: u64, pid: u32 },
}

/// Presentation mode clears every screen. Busy or exclusive Direct3D only confirms a focused
/// window with a title bar that fills its monitor (a maximized window can do that too).
pub fn full_screen(monitor: &Monitor, state: Notification, focus: Option<&Focus<'_>>, windows: &[AppWindow], captioned: &[bool], taskbars: &[Taskbar]) -> FullScreen {
    if state == Notification::Presenting {
        return FullScreen::Presentation;
    }
    if let Some(f) = focus.filter(|f| f.monitor == monitor.id) {
        if fills(&f.bounds, monitor, f.captioned) {
            let is = !f.captioned || state == Notification::Busy;
            return if is { FullScreen::By { window: f.window, pid: f.pid } } else { FullScreen::No };
        }
        // A focused pop-up may be absent from the list of ordinary windows.
        if takes_half(&f.bounds, &monitor.bounds) {
            return FullScreen::No;
        }
    }
    full_screen_behind_focus(monitor, windows, captioned, taskbars).map_or(FullScreen::No, |w| FullScreen::By { window: w.id, pid: w.pid })
}

// At fractional scale the two rounded edges can be one pixel farther apart than
// the rounded width or height. Only a borderless window anchored at an edge gets
// that allowance. At whole scales a missing pixel can expose the taskbar.
fn fills(window: &Rect, monitor: &Monitor, captioned: bool) -> bool {
    let b = &monitor.bounds;
    if window.contains(b) {
        return true;
    }
    if captioned || monitor.scale.fract() == 0.0 {
        return false;
    }
    let spans = |lo: i32, hi: i32, start: i32, end: i32| {
        (lo <= start && hi >= end)
            || (lo == start && hi.checked_add(1) == Some(end))
            || (hi == end && start.checked_add(1) == Some(lo))
    };
    spans(window.left, window.right, b.left, b.right) && spans(window.top, window.bottom, b.top, b.bottom)
}

fn takes_half(window: &Rect, monitor: &Rect) -> bool {
    window.intersect(monitor).is_some_and(|r| area(&r) * 2 >= area(monitor))
}

/// The window in full screen behind a small focused one, on another screen or behind Alt+Tab.
/// When a window goes full screen the shell puts that monitor's taskbar behind it,
/// and it stays there after the focus moves on. So: the front-most window covering the whole
/// monitor is borderless and in front of the monitor's taskbar, if it has one (a second monitor often has none), and
/// nothing in front of it takes half the monitor or more (a small window on top, like picture-in-picture, is fine).
/// `windows` are front to back; `captioned` says which have a title bar.
fn full_screen_behind_focus<'a>(monitor: &Monitor, windows: &'a [AppWindow], captioned: &[bool], taskbars: &[Taskbar]) -> Option<&'a AppWindow> {
    let bar = taskbars.iter().find(|t| t.monitor == monitor.id);
    for (w, &title_bar) in windows.iter().zip(captioned) {
        if fills(&w.bounds, monitor, title_bar) {
            return (!title_bar && bar.is_none_or(|bar| w.z > bar.z)).then_some(w);
        }
        if takes_half(&w.bounds, &monitor.bounds) {
            return None;
        }
    }
    None
}

fn area(r: &Rect) -> i64 {
    r.width().max(0) as i64 * r.height().max(0) as i64
}

#[cfg(test)]
mod tests {
    use super::super::Edge;
    use super::*;

    const SCREEN: Rect = Rect::new(0, 0, 1920, 1080);

    #[test]
    fn the_shells_pop_ups_are_no_apps() {
        // Alt+Tab and Task View (Windows 11, 10), Start and search, quick settings, a thumbnail, a menu.
        for class in ["XamlExplorerHostIslandWindow", "MultitaskingViewFrame", "Windows.UI.Core.CoreWindow", "ControlCenterWindow", "TaskListThumbnailWnd", "#32768"] {
            assert_eq!(whose(class), Whose::PopUp, "{class}");
        }
        assert_eq!(whose("Shell_SecondaryTrayWnd"), Whose::Taskbar);
        assert_eq!(whose("WorkerW"), Whose::Desktop);
        // The file explorer belongs to the same program as the taskbar; a store app has a frame of its own.
        for class in ["CabinetWClass", "ApplicationFrameWindow", "Chrome_WidgetWin_1", "Notepad"] {
            assert_eq!(whose(class), Whose::App, "{class}");
        }
    }

    #[test]
    fn full_screen_needs_the_whole_monitor_and_no_title_bar() {
        let full = |bounds, captioned, state| {
            let focus = Focus { window: 4, pid: 40, monitor: "M", bounds, captioned };
            full_screen(&monitor(SCREEN), state, Some(&focus), &[], &[], &[]) != FullScreen::No
        };
        assert!(full(SCREEN, false, Notification::Other));
        assert!(full(Rect::new(-1, -1, 1921, 1081), false, Notification::Other));
        // Maximized with a title bar and the taskbar showing: the work area only.
        assert!(!full(Rect::new(0, 0, 1920, 1032), true, Notification::Busy));
        // Maximized with an auto-hidden taskbar covers everything but has a title bar; the shell decides.
        assert!(!full(SCREEN, true, Notification::Other));
        assert!(full(SCREEN, true, Notification::Busy));
        // One pixel short (apps leave room to reveal an auto-hidden taskbar).
        assert!(!full(Rect::new(0, 0, 1920, 1079), false, Notification::Other));
    }

    #[test]
    fn rounding_does_not_hide_companions_for_a_smaller_or_captioned_window() {
        let m = Monitor { scale: 1.5, ..monitor(SCREEN) };
        let short = Rect { bottom: SCREEN.bottom - 1, ..SCREEN };
        assert!(fills(&short, &m, false));
        assert!(!fills(&short, &m, true));
        assert!(!fills(&Rect { top: 1, ..short }, &m, false));
        assert!(!fills(&Rect { bottom: SCREEN.bottom - 2, ..short }, &m, false));
    }

    #[test]
    fn presentation_mode_alone_clears_the_screen() {
        let slides = Focus { window: 4, pid: 40, monitor: "M", bounds: Rect::new(100, 100, 900, 600), captioned: true };
        let elsewhere = Focus { monitor: "other", ..slides };
        for focus in [Some(&slides), Some(&elsewhere), None] {
            let full = |state| full_screen(&monitor(SCREEN), state, focus, &[], &[], &[]);
            assert_eq!(full(Notification::Presenting), FullScreen::Presentation);
            assert_eq!(full(Notification::Busy), FullScreen::No);
            assert_eq!(full(Notification::Other), FullScreen::No);
        }
    }

    #[test]
    fn a_small_focused_window_leaves_the_video_in_full_screen() {
        let video = win(1, 5, SCREEN);
        let controls = win(2, 6, Rect::new(100, 100, 400, 300));
        let focus = Focus { window: 2, pid: 1, monitor: "M", bounds: controls.bounds, captioned: true };
        let windows = [controls, video];
        let full = |f: &Focus<'_>, titles: &[bool], bars: &[Taskbar]| {
            full_screen(&monitor(SCREEN), Notification::Other, Some(f), &windows, titles, bars) != FullScreen::No
        };
        assert!(full(&focus, &[true, false], &[]));
        assert!(!full(&focus, &[true, true], &[]));
        let bar = Taskbar { id: 9, monitor: "M".into(), bounds: Rect::new(0, 1032, 1920, 1080), edge: Edge::Bottom, auto_hide: false, z: 7, slide: None };
        assert!(!full(&focus, &[true, false], &[bar]));
        let large = Focus { bounds: Rect::new(0, 0, 960, 1080), ..focus };
        assert!(!full(&large, &[true, false], &[]));
    }

    #[test]
    fn full_screen_says_whose_window_it_is_wherever_the_focus_is() {
        let m = monitor(SCREEN);
        let video = AppWindow { pid: 50, ..win(5, 5, SCREEN) };
        let note = AppWindow { pid: 60, ..win(6, 6, Rect::new(100, 100, 400, 300)) };
        let of = |focus: Option<&Focus<'_>>, state| full_screen(&m, state, focus, &[note.clone(), video.clone()], &[true, false], &[]);
        let its = FullScreen::By { window: 5, pid: 50 };
        // The focus is on it, on the small window over it, on another monitor and nowhere.
        let on_it = Focus { window: 5, pid: 50, monitor: "M", bounds: SCREEN, captioned: false };
        assert_eq!(of(Some(&on_it), Notification::Other), its);
        assert_eq!(of(Some(&Focus { window: 6, pid: 60, bounds: note.bounds, captioned: true, ..on_it }), Notification::Other), its);
        assert_eq!(of(Some(&Focus { window: 7, pid: 70, monitor: "other", ..on_it }), Notification::Other), its);
        assert_eq!(of(None, Notification::Other), its);
        // One that is none of the windows in the list.
        assert_eq!(of(Some(&Focus { window: 8, pid: 80, ..on_it }), Notification::Busy), FullScreen::By { window: 8, pid: 80 });
        // In presentation mode nobody knows, whatever fills this one.
        assert_eq!(of(Some(&on_it), Notification::Presenting), FullScreen::Presentation);
    }

    fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
        AppWindow { id, pid: 1, owner: String::new(), class: String::new(), bounds, z, in_parts: None }
    }

    fn monitor(work: Rect) -> Monitor {
        Monitor { id: "M".into(), primary: true, bounds: SCREEN, work, scale: 1.0, dpr: 1.0, cutouts: Vec::new() }
    }

    #[test]
    fn full_screen_behind_the_focus_has_the_taskbar_behind_it() {
        let m = monitor(Rect::new(0, 0, 1920, 1032));
        let bounds = Rect::new(0, 1032, 1920, 1080);
        let bar = |z| vec![Taskbar { id: 9, monitor: "M".into(), bounds, edge: Edge::Bottom, auto_hide: false, z, slide: None }];
        let video = win(1, 5, SCREEN);
        let small = win(2, 6, Rect::new(100, 100, 400, 300));
        let maximized = win(3, 7, Rect::new(0, 0, 1920, 1032));
        // The shell put the taskbar (z 2) behind the video (z 5); a small window on top doesn't matter.
        let full = |windows: &[AppWindow], titles: &[bool], bars: &[Taskbar]| full_screen_behind_focus(&m, windows, titles, bars).map(|w| w.id);
        assert_eq!(full(&[small.clone(), video.clone()], &[true, false], &bar(2)), Some(1));
        // A maximized window in front of it: that is what people see.
        assert_eq!(full(&[maximized, video.clone()], &[true, false], &bar(2)), None);
        // The taskbar is back in front.
        assert_eq!(full(&[small.clone(), video.clone()], &[true, false], &bar(7)), None);
        // A window with a title bar covering the monitor (maximized, auto-hide taskbar).
        assert_eq!(full(&[video], &[true], &bar(2)), None);
        assert_eq!(full(&[small], &[false], &bar(2)), None);
    }

    #[test]
    fn the_window_in_front_stays_that_while_its_bubble_or_the_shell_has_the_focus() {
        let at = Rect::new(100, 100, 900, 700);
        // A small player that is kept on top, a browser and a mail program, front to back.
        let (windows, on_top) = ([win(1, 3, at), win(2, 2, at), win(3, 1, at)], [true, false, false]);
        let front = |focus, owner, whose| in_front(&windows, &on_top, 0, focus, owner, whose);
        assert_eq!(front(2, 2, Whose::App), Some(2));
        assert_eq!(front(1, 1, Whose::App), Some(1));
        // A bubble of the browser's, which is no window of its own here.
        assert_eq!(front(20, 2, Whose::App), Some(2));
        // The taskbar was clicked; Alt+Tab is open.
        assert_eq!(front(90, 90, Whose::Taskbar), Some(2));
        assert_eq!(front(91, 91, Whose::PopUp), Some(2));
        // The focus is on its way from one to the next.
        assert_eq!(front(0, 0, Whose::App), Some(2));
        // The desktop was clicked, or something that is left out.
        for (focus, whose) in [(92, Whose::Desktop), (93, Whose::App)] {
            assert_eq!(front(focus, focus, whose), None);
        }
        assert_eq!(in_front(&windows[..1], &on_top, 0, 90, 90, Whose::Taskbar), None);
    }

    #[test]
    fn the_shell_leaves_the_window_in_front_that_was_there_before() {
        let at = Rect::new(100, 100, 900, 700);
        // A browser that is kept on top, an editor and a mail program, front to back.
        let (windows, on_top) = ([win(1, 3, at), win(2, 2, at), win(3, 1, at)], [true, false, false]);
        let front = |before, focus, whose| in_front(&windows, &on_top, before, focus, focus, whose);
        // Start, the taskbar, and the moment in which nobody has the focus.
        for (focus, whose) in [(91, Whose::PopUp), (90, Whose::Taskbar), (0, Whose::App)] {
            assert_eq!(front(1, focus, whose), Some(1), "the one that is kept on top, {whose:?}");
            // (On another monitor, say: the editor is further in front.)
            assert_eq!(front(3, focus, whose), Some(3), "{whose:?}");
            // It was closed, or nobody knows of one: the frontmost ordinary one.
            assert_eq!([front(7, focus, whose), front(0, focus, whose)], [Some(2); 2], "{whose:?}");
        }
        // Another app has the focus, or the desktop: that counts, whatever was there before.
        assert_eq!(front(1, 3, Whose::App), Some(3));
        assert_eq!(front(1, 92, Whose::Desktop), None);
    }

    /// Windows can show the taskbar on the main monitor only.
    #[test]
    fn full_screen_behind_the_focus_on_a_monitor_without_a_taskbar() {
        let m = monitor(SCREEN);
        let elsewhere = Taskbar { id: 9, monitor: "main".into(), bounds: Rect::new(-1920, 1032, 0, 1080), edge: Edge::Bottom, auto_hide: false, z: 9, slide: None };
        let (video, small) = (win(1, 5, SCREEN), win(2, 6, Rect::new(100, 100, 400, 300)));
        for bars in [vec![], vec![elsewhere]] {
            let full = |windows: &[AppWindow], titles: &[bool]| full_screen_behind_focus(&m, windows, titles, &bars).map(|w| w.id);
            assert_eq!(full(&[small.clone(), video.clone()], &[true, false]), Some(1));
            // A maximized window covers such a monitor too.
            assert_eq!(full(&[video.clone()], &[true]), None);
            assert_eq!(full(&[small.clone()], &[false]), None);
        }
    }
}
