//! macOS: monitors from CoreGraphics and `NSScreen`, windows from the CoreGraphics window list,
//! the Dock as the taskbar, changes from a poll that speeds up while things move plus AppKit's
//! notifications. Rectangles are points in the global display space ((0, 0) at the main
//! display's top-left, y down), `scale` 1 and `dpr` the screen's backing scale. The snapshot
//! needs no permission: no window titles, no screen recording, no Accessibility, no input
//! monitoring. Spots inside apps (`apps/`) need Accessibility and read nothing without it
//! (`trusted`); the watcher adds them to its snapshots.
//!
//! What the window list shows (`CGWindowListCopyWindowInfo`, on-screen windows, front to back), on
//! macOS 26 with a notched display:
//!
//! - App windows are at layer 0. Higher layers are the system's and apps' extras: the menu bar
//!   (24, owner "Window Server"), menu bar items (25), menus and pop-ups (101), the Dock (20,
//!   a window as big as the screen, so it says nothing about where the Dock is), and below 0 the
//!   wallpaper, desktop icons and widgets.
//! - The desktop's icons are Finder's: one window per display, as large as it, also while nothing of them shows. While
//!   Stage Manager hides them, a window of its own ("WindowManager") as large as the display is at the same level; the
//!   moment somebody clicks the wallpaper and they show, it is gone. See `desktops`.
//! - Every widget on the desktop is a window of Notification Center, two levels above the icons. It is
//!   a little larger than the card people see. See `widgets`.
//! - Layer 0 also has system UI: Stage Manager's strip ("WindowManager": a frame per thumbnail,
//!   with the app's real window, scaled down, at exactly the same bounds behind it), the text
//!   cursor's bubbles ("CursorUIViewService", 64x64) and helpers with an alpha of 0 (an app's
//!   invisible title bar strip). These are left out by executable name (owner names are
//!   localized: "Centre de contrôle" is ControlCenter), by the matching Stage Manager frame, by
//!   alpha and by size.
//! - A window that somebody drags out of the strip keeps such a frame until they let go. Meanwhile it grows to its own size and
//!   is listed in front of all others, with its place right all the time: a window like them. See `in_strip`.
//!   (One that is clicked there is listed at its last place the moment it sets out, without a frame.)
//! - A native full-screen window lives in a Space of its own. On a notched display it stops
//!   below the menu bar, exactly like a zoomed window when
//!   the Dock hides itself, but its app then also owns an invisible window above the menu bar
//!   (layer 26) across the menu bar's strip: the title bar that slides down on hover. The menu
//!   bar items are off screen there. See `covers`.
//! - Chrome's window comes in parts there, each a window at layer 0 as wide as the screen: the tabs, the
//!   toolbar and the page, one below the other, and maybe one more over the first two and the page's top. For
//!   Accessibility it is one window, the page's. Safari's comes in two on a display without a notch, all of it and its toolbar
//!   over that. Such a display has no title bar strip and no menu bar there until the pointer is at the top. See `join_parts`.
//! - Layers 1 to 20 are above every app window and below our overlays (21): what an app keeps in
//!   front, palettes and small players (3), its dialogs (8), helpers (19). See `over`.
//! - While Mission Control, one app's windows or the desktop show, a window of the system as large as the display is above all others,
//!   one on each display: the Dock's at layer 18, on macOS 27 WindowManager's at 19 (18 for the desktop). It is there 16 to 280 ms after
//!   that began and goes 60 to 340 ms after its end began. (WindowManager has one at layer 1500 as well, but only for the 0.6 s in which
//!   the windows move.) See `overview`.
//! - When a Space slides away and another one comes, everything in both goes along, the desktop's own windows too (the picture, the
//!   icons): as large as the display, they lie beside it from the first look to the last, and nowhere else at any other time. Where the
//!   app's windows are says less: one that goes to full screen can stay where it was until the end, and the others are then only one that
//!   moves. Each display has Spaces of its own: on the others nothing moves. Seen on macOS 26 and 27, for 250 to 750 ms. See `sliding`.
//!
//! The work area is `NSScreen.visibleFrame`, which AppKit wants read on the main thread
//! (objc2's `MainThreadMarker`): `display` keeps the last reading for the other threads and
//! asks the main thread for a new one when it is two seconds old or misses a display.

mod apps;
mod calls;
mod desktop_folder;
mod display;
mod icon;
mod installed;
mod list;
mod observers;
mod session;
mod watch;

#[cfg(test)]
mod tests;

pub use self::apps::{take_stats as take_apps_stats, trusted, try_one_picture, Processes};
pub use self::calls::in_call;
pub use self::desktop_folder::{desktop_folder, desktop_path, open_folder, Access};
pub use self::icon::{app_icon, program_file};
pub use self::installed::{installed_apps, installed_icon};
pub use self::observers::Observers;
pub use self::session::{idle_ms, power, presses, session_now, typed_ms, watch_session, SessionWatcher};
pub use self::watch::{pointer_at, watch, Watcher};

pub fn open_page(address: &str) -> Result<(), String> {
    let url = NSURL::URLWithString(&NSString::from_str(address)).ok_or("not an address")?;
    NSWorkspace::sharedWorkspace().openURL(&url).then_some(()).ok_or_else(|| "macOS didn't open it".into())
}

use std::collections::{HashMap, HashSet};
use std::ops::RangeInclusive;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use objc2_app_kit::NSWorkspace;
use objc2_core_graphics::{kCGDesktopIconWindowLevel, kCGDockWindowLevel, kCGScreenSaverWindowLevel};
use objc2_foundation::{NSString, NSURL};

use super::{AppWindow, Desktop, Edge, FullScreenOwner, InParts, Monitor, Rect, Seen, Snapshot, Taskbar, Widget};
use display::{Display, DockPrefs};
use list::Listed;

/// `kCGNormalWindowLevel`: where app windows are.
const NORMAL_LAYER: i32 = 0;
/// The layers above app windows and below our overlays, which are right above the Dock's (`LEVEL` in `overlay/macos.rs`).
const OVER_LAYERS: RangeInclusive<i32> = NORMAL_LAYER + 1..=kCGDockWindowLevel;
/// Where the desktop's icons are, and their process.
const ICONS_LAYER: i32 = kCGDesktopIconWindowLevel;
const ICONS_HOST: &str = "Finder";
/// Where its widgets are: above the icons, below every app window.
const WIDGETS_LAYER: i32 = ICONS_LAYER + 2;
/// The lowest layer of the desktop's pictures (the Dock's, WindowManager's, and one that is there only while a Space slides). Below it is what
/// the window server itself has behind everything, which never moves.
const PICTURES_LAYER: i32 = ICONS_LAYER - 22;
/// The process whose windows they are, and how far each window reaches beyond its card on every side (seen on macOS 26 with a
/// small one: 180x180 points for a card of 164x164).
const WIDGETS_HOST: &str = "NotificationCenter";
const WIDGET_MARGIN: i32 = 8;
/// `kCGMainMenuWindowLevel`: the menu bar. Above it, across the menu bar's strip, is the title bar
/// a full-screen window shows on hover.
const MENU_BAR_LAYER: i32 = 24;
/// A window smaller than this (points) is a helper or a leftover, not a window.
const MIN_WIDTH: i32 = 40;
const MIN_HEIGHT: i32 = 24;
/// Processes (by executable file name, which isn't localized) whose layer-0 windows are system UI,
/// not windows: the Dock, Stage Manager, menu bar items, Notification Center, Spotlight, the
/// text cursor's bubbles, the screenshot tool, the window server itself.
const SYSTEM_UI: [&str; 10] = [
    "Dock",
    "WindowManager",
    "ControlCenter",
    "NotificationCenter",
    "SystemUIServer",
    "Spotlight",
    "CursorUIViewService",
    "ThemeWidgetControlViewService",
    "screencaptureui",
    "WindowServer",
];
/// Of those, whose windows are the Dock's or the menu bar's own.
const BARS: [&str; 4] = ["Dock", "WindowServer", "ControlCenter", "SystemUIServer"];
/// A window over a whole monitor can leave out this many rows (points) at the bottom, as ours do, so that nobody takes it for
/// full screen.
const SPARE_ROWS: i32 = 2;
/// Stage Manager: a thumbnail in its strip is a frame of this process with the app's window at
/// exactly the same bounds, and it hides the desktop's icons with a window (`desktops`).
const STAGE_MANAGER: &str = "WindowManager";
/// The Dock's process, and the layer of its window over a display whose windows are put aside (`overview`). The same of Stage Manager's
/// process, which has that window on macOS 27: for the desktop it is at the Dock's layer, else one higher.
const DOCK: &str = "Dock";
const ASIDE_LAYER: i32 = kCGDockWindowLevel - 2;
/// The process that has the lock screen and the screen saver. Their windows are at this layer and above it.
const LOGIN_WINDOW: &str = "loginwindow";
const LOCKED_LAYER: i32 = kCGScreenSaverWindowLevel;
/// How long ago the windows may have been read for what is on screen of our own (`own_on_screen`).
const OWN_FOR: Duration = Duration::from_secs(1);
/// The Dock's id as a taskbar. Window ids (CGWindowID) are 32-bit, so these never collide.
const DOCK_ID: u64 = 2 << 32;
/// `active` for an app that has no window on screen: this plus its pid.
const APP_ID: u64 = 1 << 32;

/// What full screen needs from one look at the windows to the next.
static HELD: LazyLock<Mutex<Held>> = LazyLock::new(Default::default);

pub fn snapshot() -> Snapshot {
    objc2::rc::autoreleasepool(|_| {
        let displays = display::displays();
        let seen = Seen::now();
        let listed = list::windows();
        let mut held = HELD.lock().unwrap_or_else(|e| e.into_inner());
        let mut snapshot = build(&displays, &listed, &display::dock_prefs(), list::frontmost_pid(), &mut held);
        snapshot.over = over(&listed, &snapshot.monitors, std::process::id());
        if let Some(spaces) = &mut held.spaces {
            spaces.own = (!listed.is_empty()).then(|| (Instant::now(), own(&listed, std::process::id())));
        }
        snapshot.seen = seen;
        snapshot
    })
}

/// Whether each look from now on also sees what the system does with the Spaces (`Spaces`): only for somebody who needs it.
fn watch_spaces(on: bool) {
    HELD.lock().unwrap_or_else(|e| e.into_inner()).watch(on);
}

/// Our own windows that are on the screen, by the last look at all of them. `None` when nobody looked for them lately (`watch_spaces`), or
/// when the system listed none at all: that says nothing.
pub fn own_on_screen() -> Option<Vec<u64>> {
    let held = HELD.lock().unwrap_or_else(|e| e.into_inner());
    held.spaces.as_ref()?.own.as_ref().filter(|(at, _)| at.elapsed() < OWN_FOR).map(|(_, windows)| windows.clone())
}

fn own(listed: &[Listed], own_pid: u32) -> Vec<u64> {
    listed.iter().filter(|w| w.pid == own_pid).map(|w| u64::from(w.id)).collect()
}

/// The snapshot from what the system said (pure but for `held`, which carries what full screen
/// needs from one snapshot to the next): the displays, the window list (front to back), the
/// Dock's settings and the frontmost app's pid.
fn build(
    displays: &[Display],
    listed: &[Listed],
    dock: &DockPrefs,
    front_pid: Option<u32>,
    held: &mut Held,
) -> Snapshot {
    let mut monitors: Vec<Monitor> = displays.iter().map(monitor).collect();
    let stage = stage_frames(listed);
    let mut windows: Vec<AppWindow> = listed
        .iter()
        .filter(|w| skip_reason(w, &stage, &monitors).is_none())
        .map(|w| AppWindow {
            id: w.id as u64,
            pid: w.pid,
            owner: w.owner.clone(),
            class: String::new(),
            bounds: w.bounds,
            z: 0,
            in_parts: None,
        })
        .collect();
    let front = front_pid.and_then(|pid| windows.iter().find(|w| w.pid == pid)).map(|w| w.id);
    for m in &monitors {
        join_parts(m, &mut windows, listed, held);
    }
    let widgets = widgets(listed, &monitors);
    // Front to back; the front gets the highest z, the Dock is in front of every window.
    let count = windows.len() as u32;
    for (i, w) in windows.iter_mut().enumerate() {
        w.z = count - i as u32;
    }
    let mut fullscreen = Vec::new();
    let mut fullscreen_owners = Vec::new();
    for m in &mut monitors {
        let window = full_screen(m, &windows, listed, held).map(|w| (w.id, w.pid));
        if let Some((window, pid)) = window.or_else(|| game_over_screen(m, listed, front_pid).map(|w| (u64::from(w.id), w.pid))) {
            fullscreen.push(m.id.clone());
            fullscreen_owners.push(FullScreenOwner { monitor: m.id.clone(), window, pid });
            // A Dock that stays up isn't there over a full-screen app, whatever the visible frame
            // says: the floor is the screen's bottom edge, all along it.
            m.work = Rect::new(m.bounds.left, m.work.top, m.bounds.right, m.bounds.bottom);
        }
    }
    let taskbars = dock_bar(&monitors, dock, count + 1).into_iter().collect();
    // (Of a window in parts any of them can be the one in front: that is the window.)
    let whole = |id: u64| windows.iter().find(|w| w.in_parts.as_ref().is_some_and(|p| p.others.contains(&id))).map_or(id, |w| w.id);
    let foreground = front.map(whole);
    let active = front_pid.map(|pid| active_of(pid, listed));
    // Spots inside apps: the watcher adds them (`apps::Apps::place`).
    let desktops = desktops(listed, &monitors);
    let (overview, sliding) = held.spaces.as_mut().map(|spaces| spaces.looked(listed, &monitors)).unwrap_or_default();
    Snapshot { monitors, windows, taskbars, foreground, active, fullscreen, fullscreen_owners, widgets, desktops, overview, sliding, ..Snapshot::default() }
}

/// The monitors whose windows the system has put aside or lies over (`Snapshot::overview`), told by its own window over all of them, or
/// over all below the menu bar and the notch.
fn overview(listed: &[Listed], monitors: &[Monitor]) -> Vec<String> {
    let its = |w: &&Listed| match w.exe.as_str() {
        DOCK => w.layer == ASIDE_LAYER,
        STAGE_MANAGER => w.layer == ASIDE_LAYER || w.layer == ASIDE_LAYER + 1,
        LOGIN_WINDOW => w.layer >= LOCKED_LAYER && w.alpha > 0.0,
        _ => false,
    };
    let below = |m: &Monitor| Rect { top: m.cutouts.iter().map(|c| c.bottom).fold(m.work.top, i32::max), ..m.bounds };
    monitors.iter().filter(|m| listed.iter().filter(its).any(|w| w.bounds.contains(&below(m)))).map(|m| m.id.clone()).collect()
}

/// The monitors on which a Space slides away and another one comes (`Snapshot::sliding`): a window of the desktop, as large as the display,
/// lies to the side of it, and is none of another one. Of displays as large and as high up as each other it can be either's. It is that of
/// one with no such window in its place, and at the last look, when the one that came is there already, of one that slid at the look
/// `before`.
fn sliding(listed: &[Listed], monitors: &[Monitor], before: &[String]) -> Vec<String> {
    let pictures: Vec<Rect> = listed.iter().filter(|w| (PICTURES_LAYER..=ICONS_LAYER).contains(&w.layer)).map(|w| w.bounds).collect();
    let mut found: Vec<&Monitor> = Vec::new();
    for w in pictures.iter().filter(|w| !monitors.iter().any(|m| m.bounds == **w)) {
        let could: Vec<&Monitor> = monitors.iter().filter(|m| (w.top, w.width(), w.height()) == (m.bounds.top, m.bounds.width(), m.bounds.height())).collect();
        let only = |is: &dyn Fn(&Monitor) -> bool| could.iter().copied().filter(|m| is(m)).collect::<Vec<_>>();
        let (empty, slid) = (only(&|m| !pictures.contains(&m.bounds)), only(&|m| before.contains(&m.id)));
        found.extend([empty, slid, could].into_iter().find(|those| !those.is_empty()).unwrap_or_default());
    }
    monitors.iter().filter(|m| found.iter().any(|f| f.id == m.id)).map(|m| m.id.clone()).collect()
}

/// The monitors whose desktop is on screen (not one that shows a full-screen app's Space), and whether Stage Manager
/// hides its icons.
fn desktops(listed: &[Listed], monitors: &[Monitor]) -> Vec<Desktop> {
    let of = |exe: &'static str| listed.iter().filter(move |w| w.layer == ICONS_LAYER && w.exe == exe && w.alpha > 0.0);
    monitors
        .iter()
        .filter(|m| of(ICONS_HOST).any(|w| w.bounds.intersect(&m.bounds).is_some()))
        .map(|m| Desktop { monitor: m.id.clone(), icons_hidden: of(STAGE_MANAGER).any(|w| fills(&w.bounds, m)) })
        .collect()
}

/// The desktop's widgets, each by its card. Something of the same process as large as a monitor is no widget.
fn widgets(listed: &[Listed], monitors: &[Monitor]) -> Vec<Widget> {
    listed
        .iter()
        .filter(|w| w.layer == WIDGETS_LAYER && w.exe == WIDGETS_HOST && w.alpha > 0.0)
        .filter(|w| !monitors.iter().any(|m| fills(&w.bounds, m)))
        .map(|w| Widget { id: w.id as u64, bounds: within(&w.bounds, WIDGET_MARGIN) })
        .filter(|w| monitors.iter().any(|m| m.bounds.intersect(&w.bounds).is_some()))
        .collect()
}

/// A rectangle without `margin` on every side.
fn within(r: &Rect, margin: i32) -> Rect {
    Rect::new(r.left + margin, r.top + margin, r.right - margin, r.bottom - margin)
}

/// What lies above the windows and below our overlays (`Snapshot::over`), front to back. Left out are our own (`own_pid`), the
/// Dock's and the menu bar's, what nobody can see, and what covers a whole monitor: that is another program's overlay, and
/// presses go through it. The list doesn't tell whether they go through a smaller one too, so that counts.
fn over(listed: &[Listed], monitors: &[Monitor], own_pid: u32) -> Vec<Rect> {
    listed
        .iter()
        .filter(|w| OVER_LAYERS.contains(&w.layer) && w.alpha > 0.0 && w.pid != own_pid)
        .filter(|w| !BARS.contains(&w.exe.as_str()) && !monitors.iter().any(|m| fills(&w.bounds, m)))
        .map(|w| w.bounds)
        .collect()
}

/// Whether it covers a monitor, all of it or all below the menu bar.
fn fills(bounds: &Rect, m: &Monitor) -> bool {
    bounds.contains(&Rect::new(m.bounds.left, m.work.top, m.bounds.right, m.bounds.bottom - SPARE_ROWS))
}

fn monitor(d: &Display) -> Monitor {
    Monitor {
        id: format!("display:{}", d.id),
        primary: d.main,
        bounds: d.bounds,
        work: d.work,
        scale: 1.0,
        dpr: d.scale,
        cutouts: d.notch.into_iter().collect(),
    }
}

fn stage_frames(listed: &[Listed]) -> Vec<Rect> {
    listed.iter().filter(|w| w.layer == NORMAL_LAYER && w.exe == STAGE_MANAGER).map(|w| w.bounds).collect()
}

/// Whether something of Stage Manager's lies in its strip, along the left or the right side of a monitor. The strip takes an
/// eighth of the width at most; what reaches further in than a quarter was dragged out of it and is in somebody's hand.
fn in_strip(r: &Rect, monitors: &[Monitor]) -> bool {
    let out = |m: &Monitor| (r.right - m.bounds.left).min(m.bounds.right - r.left) > m.bounds.width() / 4;
    !monitors.iter().any(|m| m.bounds.intersect(r).is_some() && out(m))
}

/// Why a listed window is not one a person would call a window, or `None` when it is.
/// `stage` are Stage Manager's frames (`stage_frames`). Our own settings window is a window like
/// any other; the overlays are left out by their level (`overlay/macos.rs`).
fn skip_reason(w: &Listed, stage: &[Rect], monitors: &[Monitor]) -> Option<&'static str> {
    if w.layer != NORMAL_LAYER {
        return Some("layer");
    }
    if !(w.alpha > 0.0) {
        return Some("transparent");
    }
    if w.bounds.width() < MIN_WIDTH || w.bounds.height() < MIN_HEIGHT {
        return Some("tiny");
    }
    if SYSTEM_UI.contains(&w.exe.as_str()) {
        return Some("system UI");
    }
    if stage.contains(&w.bounds) && in_strip(&w.bounds, monitors) {
        return Some("stage manager thumbnail");
    }
    if !monitors.iter().any(|m| m.bounds.intersect(&w.bounds).is_some()) {
        return Some("off screen");
    }
    if monitors.iter().any(|m| menu_bar(m).is_some_and(|bar| bar.contains(&w.bounds))) {
        return Some("menu bar");
    }
    None
}

/// The strip above a monitor's work area (the menu bar), or `None` when there is none.
fn menu_bar(m: &Monitor) -> Option<Rect> {
    let bar = Rect::new(m.bounds.left, m.bounds.top, m.bounds.right, m.work.top);
    (!bar.is_empty()).then_some(bar)
}

/// The game that fills a monitor above the ordinary windows, if any.
/// Games can draw above layer zero. So can screen-sized helpers, including our overlays.
/// Require a window of the active app at full opacity matching exactly one display. It
/// doesn't become a window to stand on, and nothing is remembered when focus moves on.
fn game_over_screen<'a>(m: &Monitor, listed: &'a [Listed], front_pid: Option<u32>) -> Option<&'a Listed> {
    let pid = front_pid.filter(|&pid| pid != std::process::id())?;
    listed.iter().find(|w| {
        w.pid == pid && w.layer > NORMAL_LAYER && w.alpha == 1.0 && w.bounds == m.bounds
            && !w.exe.is_empty() && w.exe != ICONS_HOST && !SYSTEM_UI.contains(&w.exe.as_str())
    })
}

/// Full screen on a monitor: the front-most window that covers it (`covers`), with nothing in
/// front of it that takes half the monitor or more (a small window on top is fine). Native full
/// screen has a Space of its own, so only that app's windows are on that monitor then; a video,
/// a game or a slide show in a borderless window covers the whole monitor anyway. A zoomed window with the
/// Dock and the menu bar both set to hide covers the whole monitor and counts.
fn full_screen<'a>(m: &Monitor, windows: &'a [AppWindow], listed: &[Listed], held: &mut Held) -> Option<&'a AppWindow> {
    let screen = area(&m.bounds);
    for w in windows {
        let Some(seen) = w.bounds.intersect(&m.bounds) else { continue };
        match covers(w, m) {
            Cover::Whole => return Some(w),
            Cover::BelowMenuBar if held.has_space_of_its_own(w, m, listed) => return Some(w),
            Cover::BelowMenuBar | Cover::No => {}
        }
        if area(&seen) * 2 >= screen {
            return None;
        }
    }
    None
}

enum Cover {
    /// All of the monitor.
    Whole,
    /// All of it below the menu bar: a full-screen window on a notched display, or a zoomed one
    /// with the Dock hidden.
    BelowMenuBar,
    No,
}

/// How much of a monitor a window covers.
fn covers(w: &AppWindow, m: &Monitor) -> Cover {
    if w.bounds.contains(&m.bounds) {
        return Cover::Whole;
    }
    let Some(bar) = menu_bar(m) else { return Cover::No };
    let below = Rect::new(m.bounds.left, bar.bottom, m.bounds.right, m.bounds.bottom);
    if w.bounds.contains(&below) { Cover::BelowMenuBar } else { Cover::No }
}

/// Makes one window of the parts of each that is in native full screen on this monitor (`AppWindow::in_parts`): the page's, as large as
/// all of them, in the page's place among the others. Parts are windows of one process as wide as the monitor, one below the other from
/// its top to its bottom edge (`way_down`), and only where that process shows one in a Space of its own (`Held::has_space_of_its_own`):
/// two real windows one above the other, or a palette over a document, lie in a Space without that. On a display without a notch macOS has
/// no strip there to tell by, but the menu bar goes away and the parts take the monitor up to its very top, which no window does under a menu
/// bar. (Where that is hidden on the desktop as well, two real windows can: `stay_apart` tells.) When the pointer brings it back, tabs and
/// toolbar slide down over the page, which stays where it is: they are parts of it all the time (`Held::joined`). What isn't as wide as the
/// monitor (a menu, a dialog, one half of a Split View) stays a window as ever.
fn join_parts(m: &Monitor, windows: &mut Vec<AppWindow>, listed: &[Listed], held: &mut Held) {
    let across = |w: &AppWindow| w.bounds.left <= m.bounds.left && w.bounds.right >= m.bounds.right && w.bounds.intersect(&m.bounds).is_some();
    let mut pids: Vec<u32> = windows.iter().filter(|w| across(w)).map(|w| w.pid).collect();
    pids.sort_unstable();
    pids.dedup();
    for pid in pids {
        let parts: Vec<AppWindow> = windows.iter().filter(|w| w.pid == pid && across(w)).cloned().collect();
        if parts.len() < 2 {
            continue;
        }
        let frames: Vec<Rect> = parts.iter().map(|w| w.bounds).collect();
        let slid = held.joined.get(&m.id).filter(|j| j.still(&parts, m, listed)).map(|j| (j.page, j.top));
        let Some((id, top)) = slid.or_else(|| way_down(&frames, m).and_then(|way| Some((parts[*way.last()?].id, frames[*way.first()?].top)))) else { continue };
        let Some(page) = parts.iter().find(|w| w.id == id) else { continue };
        let mut others: Vec<u64> = parts.iter().map(|w| w.id).filter(|id| *id != page.id).collect();
        others.sort_unstable();
        if others.iter().any(|id| held.apart.contains(id)) {
            continue;
        }
        let whole = AppWindow {
            bounds: Rect { top, ..page.bounds },
            in_parts: Some(InParts { page: page.bounds, others: others.clone() }),
            ..page.clone()
        };
        if matches!(covers(&whole, m), Cover::Whole) {
            held.joined.insert(m.id.clone(), Joined { page: page.id, bounds: page.bounds, others, top });
        } else if !held.has_space_of_its_own(&whole, m, listed) {
            continue;
        }
        windows.retain(|w| w.id == whole.id || !parts.iter().any(|p| p.id == w.id));
        if let Some(w) = windows.iter_mut().find(|w| w.id == whole.id) {
            *w = whole;
        }
    }
}

/// Which of these frames, all as wide as the monitor, lie one below the other without a gap from its top or its menu bar to its bottom
/// edge, from the top one down. `None` when none do, when that isn't the only way down, or when another one lies across them that
/// doesn't hang from the top as well (tabs and a toolbar that slid down over the page do).
fn way_down(frames: &[Rect], m: &Monitor) -> Option<Vec<usize>> {
    let mut down: Vec<usize> = (0..frames.len()).collect();
    down.sort_by_key(|&i| frames[i].top);
    let (mut hangs, mut reaches) = (vec![false; frames.len()], vec![false; frames.len()]);
    for &i in &down {
        hangs[i] = frames[i].top <= m.work.top || down.iter().any(|&k| hangs[k] && frames[k].bottom == frames[i].top);
    }
    for &i in down.iter().rev() {
        reaches[i] = frames[i].bottom >= m.bounds.bottom || down.iter().any(|&k| reaches[k] && frames[k].top == frames[i].bottom);
    }
    if hangs.contains(&false) {
        return None;
    }
    let mut way: Vec<usize> = Vec::new();
    loop {
        let above = way.last().map(|&i| frames[i].bottom);
        let next = |i: &usize| reaches[*i] && above.map_or(frames[*i].top == m.bounds.top || frames[*i].top == m.work.top, |y| frames[*i].top == y);
        let mut on = down.iter().copied().filter(next);
        let i = on.next()?;
        if on.next().is_some() {
            return None;
        }
        way.push(i);
        if frames[i].bottom >= m.bounds.bottom {
            // (Another one down to the bottom that begins somewhere else is no part of this.)
            return (frames.iter().filter(|f| f.bottom >= m.bounds.bottom).count() == 1).then_some(way);
        }
    }
}

/// Accessibility lists these as windows of their own, though they lie like the parts of one (`join_parts`).
fn stay_apart(ids: impl IntoIterator<Item = u64>) {
    HELD.lock().unwrap_or_else(|e| e.into_inner()).apart.extend(ids);
}

/// The strip of a monitor that its menu bar takes, or its first row where the monitor says that nothing does.
fn top_strip(m: &Monitor) -> Rect {
    menu_bar(m).unwrap_or(Rect { bottom: m.bounds.top + 1, ..m.bounds })
}

/// What tells a full-screen window below the menu bar from a zoomed one: its app owns a window
/// above the menu bar's layer across the menu bar's whole strip, the title bar a full-screen
/// window shows on hover (invisible until then).
fn title_bar_strip(w: &AppWindow, m: &Monitor, listed: &[Listed]) -> bool {
    let bar = top_strip(m);
    listed.iter().any(|t| t.pid == w.pid && t.layer > MENU_BAR_LAYER && t.bounds.contains(&bar))
}

/// The menu bar's own window on a monitor (layer 24, the window server's). Every Space has one
/// of its own, so its id says which Space the monitor shows.
fn menu_bar_window(m: &Monitor, listed: &[Listed]) -> Option<u32> {
    let bar = top_strip(m);
    listed.iter().find(|t| t.layer == MENU_BAR_LAYER && t.bounds.contains(&bar)).map(|t| t.id)
}

/// What is known from the looks before.
#[derive(Debug, Default)]
struct Held {
    /// A full-screen window last seen with its title bar strip, per monitor. AppKit takes the strip
    /// away while the menu bar is down (the pointer at the top, a menu open) and makes a new one
    /// when it has gone up again, after about 1.2 s, or as long as a menu stays open. Meanwhile
    /// nothing in the list tells the window from a zoomed one, so a monitor stays full screen while
    /// the same window has the same bounds in the same Space (the same menu bar window). Leaving the
    /// Space or moving the window ends it at once; no timer is involved.
    full: HashMap<String, Hold>,
    /// Windows that are no parts of another (`stay_apart`).
    apart: HashSet<u64>,
    /// The window in parts last seen over all of a monitor, up to its very top, per monitor.
    joined: HashMap<String, Joined>,
    /// What the system does with the Spaces, while somebody needs it (`watch_spaces`).
    spaces: Option<Spaces>,
}

/// Looked at only for windows of ours in a Space of their own (`overlay/space.rs`).
#[derive(Debug, Default)]
struct Spaces {
    /// The monitors whose windows were put aside (`overview`), and those whose Spaces were sliding.
    overview: Vec<String>,
    sliding: Vec<String>,
    /// Our own windows on the screen, and when that was (`own_on_screen`).
    own: Option<(Instant, Vec<u64>)>,
}

impl Spaces {
    /// `Snapshot::overview` and `sliding` by now. (A list without a single window says nothing: they stay as they were.)
    fn looked(&mut self, listed: &[Listed], monitors: &[Monitor]) -> (Vec<String>, Vec<String>) {
        if !listed.is_empty() {
            self.overview = overview(listed, monitors);
            self.sliding = sliding(listed, monitors, &self.sliding);
        }
        (self.overview.clone(), self.sliding.clone())
    }
}

/// The parts of a window that took all of its monitor (`join_parts`): the page's window and its frame, the others, and where the whole began.
#[derive(Clone, Debug, PartialEq)]
struct Joined {
    page: u64,
    bounds: Rect,
    others: Vec<u64>,
    top: i32,
}

impl Joined {
    /// Whether these are still the same: every one of them is there and no other, the page is where it was, and what lies above or over it
    /// slid down no further than the menu bar did. (That is seen from its own window: in a full-screen Space the work area can begin at the
    /// monitor's top.)
    fn still(&self, parts: &[AppWindow], m: &Monitor, listed: &[Listed]) -> bool {
        let across = |t: &&Listed| t.layer == MENU_BAR_LAYER && t.bounds.left <= m.bounds.left && t.bounds.right >= m.bounds.right && t.bounds.intersect(&m.bounds).is_some();
        let down = listed.iter().filter(across).map(|t| t.bounds.bottom).min().unwrap_or(m.bounds.top).max(top_strip(m).bottom);
        let slid = |w: &AppWindow| self.others.contains(&w.id) && w.bounds.top >= m.bounds.top && w.bounds.bottom < m.bounds.bottom;
        let first = parts.iter().filter(|w| w.id != self.page).map(|w| w.bounds.top).min();
        parts.len() == self.others.len() + 1
            && parts.iter().all(|w| if w.id == self.page { w.bounds == self.bounds } else { slid(w) })
            && first.is_some_and(|top| top <= down)
    }
}

impl Held {
    fn watch(&mut self, spaces: bool) {
        if spaces {
            self.spaces.get_or_insert_default();
        } else {
            self.spaces = None;
        }
    }

    /// Whether this window, which takes all of a monitor below the menu bar or all of it, is in native full screen: its app has the title
    /// bar strip there, or it is as it was when that was last there.
    fn has_space_of_its_own(&mut self, w: &AppWindow, m: &Monitor, listed: &[Listed]) -> bool {
        let space = menu_bar_window(m, listed);
        let now = Hold { window: w.id, bounds: w.bounds, menu_bar: space };
        if title_bar_strip(w, m, listed) {
            if space.is_some() {
                self.full.insert(m.id.clone(), now);
            }
            return true;
        }
        space.is_some() && self.full.get(&m.id) == Some(&now)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Hold {
    window: u64,
    bounds: Rect,
    menu_bar: Option<u32>,
}

fn area(r: &Rect) -> i64 {
    r.width().max(0) as i64 * r.height().max(0) as i64
}

/// The Dock as a taskbar. A Dock that stays up takes its strip out of one monitor's visible
/// frame (bottom, left or right; the top is the menu bar), so that strip is where it is. The
/// window list can't say more: the Dock's own window is as big as the screen. The strip is the
/// monitor's whole side, though the Dock itself is usually narrower (its icons, centred). A Dock
/// that hides itself takes nothing: it is reported on the monitor with a strip (older systems
/// keep a few points), else the primary, just outside the monitor on its side (from the Dock's
/// settings), like a hidden Windows taskbar. Where it shows up when the pointer reaches it isn't
/// known.
fn dock_bar(monitors: &[Monitor], prefs: &DockPrefs, z: u32) -> Option<Taskbar> {
    let reserved = monitors.iter().find_map(|m| reserved_strip(m).map(|(edge, strip)| (m, edge, strip)));
    let bar = |m: &Monitor, edge, bounds, auto_hide| Taskbar {
        id: DOCK_ID,
        monitor: m.id.clone(),
        bounds,
        edge,
        auto_hide,
        z,
        slide: None,
    };
    if !prefs.auto_hide {
        return reserved.map(|(m, edge, strip)| bar(m, edge, strip, false));
    }
    let (m, edge) = match reserved {
        Some((m, edge, _)) => (m, edge),
        None => (monitors.iter().find(|m| m.primary).or(monitors.first())?, prefs.edge),
    };
    Some(bar(m, edge, hidden_strip(m, edge, prefs.thickness()), true))
}

/// The side of a monitor its visible frame leaves out besides the menu bar, and that strip.
fn reserved_strip(m: &Monitor) -> Option<(Edge, Rect)> {
    let (b, w) = (&m.bounds, &m.work);
    if w.bottom < b.bottom {
        Some((Edge::Bottom, Rect::new(b.left, w.bottom, b.right, b.bottom)))
    } else if w.left > b.left {
        Some((Edge::Left, Rect::new(b.left, w.top, w.left, b.bottom)))
    } else if w.right < b.right {
        Some((Edge::Right, Rect::new(w.right, w.top, b.right, b.bottom)))
    } else {
        None
    }
}

/// Where a hidden Dock waits: just outside the monitor on its side.
fn hidden_strip(m: &Monitor, edge: Edge, thickness: i32) -> Rect {
    let b = &m.bounds;
    match edge {
        Edge::Left => Rect::new(b.left - thickness, m.work.top, b.left, b.bottom),
        Edge::Right => Rect::new(b.right, m.work.top, b.right + thickness, b.bottom),
        Edge::Top | Edge::Bottom => Rect::new(b.left, b.bottom, b.right, b.bottom + thickness),
    }
}

/// Some id that changes whenever the focus does. macOS doesn't say which window has the keyboard
/// focus without Accessibility, so: the frontmost app's front-most window at layer 0 (it comes
/// to the front when it gets the focus), else its front-most window at any layer (a menu, a
/// panel), else `APP_ID` plus its pid (an app with no window on screen). Our own windows count.
fn active_of(pid: u32, listed: &[Listed]) -> u64 {
    let shown = |w: &&Listed| w.pid == pid && w.layer >= NORMAL_LAYER && w.alpha > 0.0 && !w.bounds.is_empty();
    listed
        .iter()
        .filter(shown)
        .find(|w| w.layer == NORMAL_LAYER)
        .or_else(|| listed.iter().find(shown))
        .map_or(APP_ID | pid as u64, |w| w.id as u64)
}
