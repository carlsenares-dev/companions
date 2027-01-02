//! The displays: where they are from CoreGraphics (any thread; top-left global points already),
//! their work areas and backing scales from `NSScreen`, which AppKit wants read on the main
//! thread. The last reading is kept here for the other threads, and they ask the main thread for
//! a new one (`CFRunLoopPerformBlock` on the main run loop) when it is `FRESH` old or a display
//! came. Until there is a reading (or with no main run loop, as in `cargo test`) a display's work
//! area is all of it and its scale comes from its display mode. Also the Dock's settings.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2_app_kit::NSScreen;
use objc2_core_foundation::{
    kCFRunLoopCommonModes, CFBoolean, CFDictionary, CFNumber, CFPreferencesAppSynchronize, CFPreferencesCopyAppValue, CFRetained,
    CFRunLoop, CFString, CFType, CGRect,
};
use objc2_core_graphics::{
    CGDirectDisplayID, CGDisplayBounds, CGDisplayCopyDisplayMode, CGDisplayIsAsleep, CGDisplayMirrorsDisplay, CGDisplayMode, CGError,
    CGGetActiveDisplayList, CGGetOnlineDisplayList, CGMainDisplayID,
};
use objc2_foundation::{ns_string, NSNumber};

use super::super::{Edge, Rect};

/// A reading of `NSScreen` (or of the Dock's settings) is used for this long; the work area
/// changes with the Dock's size or side without any display changing.
const FRESH: Duration = Duration::from_secs(2);
/// More displays than anyone has.
const MAX_DISPLAYS: usize = 32;

/// One display as the snapshot sees it, in desktop coordinates (points).
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Display {
    pub id: CGDirectDisplayID,
    /// The main display: the menu bar's, with the origin at its top-left.
    pub main: bool,
    pub bounds: Rect,
    /// Without the menu bar and a Dock that stays up.
    pub work: Rect,
    /// Device pixels per point.
    pub scale: f64,
    /// The camera notch, if the display has one.
    pub notch: Option<Rect>,
}

/// What `NSScreen` said about one screen, flipped into desktop coordinates.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Screen {
    pub display: CGDirectDisplayID,
    pub frame: Rect,
    pub visible: Rect,
    pub scale: f64,
    /// The camera notch: the gap between the menu bar's two parts beside it.
    pub notch: Option<Rect>,
}

struct Reading {
    at: Instant,
    screens: Vec<Screen>,
}

static SCREENS: Mutex<Option<Reading>> = Mutex::new(None);
/// A new reading was asked of the main thread and hasn't happened yet.
static ASKED: AtomicBool = AtomicBool::new(false);

pub(super) fn displays() -> Vec<Display> {
    let active = active_displays();
    let screens = screens(&active);
    active
        .into_iter()
        .map(|(id, main, bounds)| match screens.iter().find(|s| s.display == id) {
            Some(s) => Display {
                id,
                main,
                bounds,
                work: work_area(bounds, s),
                scale: s.scale,
                notch: s.notch.map(|n| moved(n, s.frame, bounds)),
            },
            None => Display { id, main, bounds, work: bounds, scale: mode_scale(id), notch: None },
        })
        .collect()
}

/// The displays that one of CoreGraphics' lists has.
fn listed(list: unsafe extern "C-unwind" fn(u32, *mut CGDirectDisplayID, *mut u32) -> CGError) -> Vec<CGDirectDisplayID> {
    let mut ids = [0 as CGDirectDisplayID; MAX_DISPLAYS];
    let mut count = 0u32;
    // SAFETY: `ids` has room for MAX_DISPLAYS entries and `count` is a live local.
    let error = unsafe { list(MAX_DISPLAYS as u32, ids.as_mut_ptr(), &mut count) };
    if error == CGError::Success { ids[..(count as usize).min(MAX_DISPLAYS)].to_vec() } else { Vec::new() }
}

/// The active displays (id, main, bounds), leaving out those that mirror another one.
fn active_displays() -> Vec<(CGDirectDisplayID, bool, Rect)> {
    let main = CGMainDisplayID();
    listed(CGGetActiveDisplayList)
        .into_iter()
        .filter(|&id| CGDisplayMirrorsDisplay(id) == 0)
        .map(|id| (id, id == main, rect(CGDisplayBounds(id))))
        .collect()
}

/// Whether a display is on. (One that sleeps is online, but not active.)
pub(super) fn any_awake() -> bool {
    listed(CGGetOnlineDisplayList).into_iter().any(|id| !CGDisplayIsAsleep(id))
}

/// Device pixels per point from the display mode (3024 pixels for 1512 points is 2), for a
/// display `NSScreen` hasn't been read for yet. The same as `backingScaleFactor` for Retina,
/// scaled ("looks like") and plain modes.
fn mode_scale(id: CGDirectDisplayID) -> f64 {
    let Some(mode) = CGDisplayCopyDisplayMode(id) else { return 1.0 };
    let points = CGDisplayMode::width(Some(&mode));
    let pixels = CGDisplayMode::pixel_width(Some(&mode));
    if points > 0 && pixels > 0 {
        pixels as f64 / points as f64
    } else {
        1.0
    }
}

/// The work area of a display at `bounds`: the reading's visible frame, moved along if the
/// display moved since (its insets stay).
pub(super) fn work_area(bounds: Rect, s: &Screen) -> Rect {
    let (f, v) = (&s.frame, &s.visible);
    let work = Rect::new(
        bounds.left + (v.left - f.left).max(0),
        bounds.top + (v.top - f.top).max(0),
        bounds.right - (f.right - v.right).max(0),
        bounds.bottom - (f.bottom - v.bottom).max(0),
    );
    if work.is_empty() {
        bounds
    } else {
        work
    }
}

/// A rectangle read with a screen's `frame`, moved along with the display to `bounds`.
fn moved(r: Rect, frame: Rect, bounds: Rect) -> Rect {
    let (dx, dy) = (bounds.left - frame.left, bounds.top - frame.top);
    Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy)
}

/// The camera notch from the menu bar's areas left and right of it (`auxiliaryTopLeftArea` and
/// `auxiliaryTopRightArea`, macOS 12 and later; the app needs 13), flipped; they are empty on
/// displays without one. The notch is the gap between them, as tall as they are: 665 to 850 and
/// 32 points high on a notched 1512x982-point display (its menu bar is 33).
pub(super) fn notch_between(left: Rect, right: Rect) -> Option<Rect> {
    if left.is_empty() || right.is_empty() || right.left <= left.right {
        return None;
    }
    Some(Rect::new(left.right, left.top.min(right.top), right.left, left.bottom.max(right.bottom)))
}

/// The screens as last read: read now on the main thread, else the kept reading (and a new one
/// asked for when it is old or misses a display).
fn screens(active: &[(CGDirectDisplayID, bool, Rect)]) -> Vec<Screen> {
    if let Some(mtm) = MainThreadMarker::new() {
        return refresh(mtm);
    }
    let kept = SCREENS.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|r| (r.at, r.screens.clone()));
    let stale = kept.as_ref().is_none_or(|(at, screens)| {
        at.elapsed() >= FRESH || active.iter().any(|(id, ..)| !screens.iter().any(|s| s.display == *id))
    });
    if stale {
        ask_main_thread();
    }
    kept.map(|(_, screens)| screens).unwrap_or_default()
}

/// Reads `NSScreen` and keeps the reading. Main thread only (the marker says so).
pub(super) fn refresh(mtm: MainThreadMarker) -> Vec<Screen> {
    let screens = objc2::rc::autoreleasepool(|_| read_screens(mtm));
    *SCREENS.lock().unwrap_or_else(|e| e.into_inner()) = Some(Reading { at: Instant::now(), screens: screens.clone() });
    screens
}

fn read_screens(mtm: MainThreadMarker) -> Vec<Screen> {
    let screens = NSScreen::screens(mtm);
    // The first screen has the menu bar and the origin; AppKit's y goes up from its bottom.
    let Some(main_height) = screens.iter().next().map(|s| s.frame().size.height) else { return Vec::new() };
    screens
        .iter()
        .filter_map(|s| {
            let number = s.deviceDescription().objectForKey(ns_string!("NSScreenNumber"))?;
            let display = number.downcast::<NSNumber>().ok()?.unsignedIntValue();
            let aside = |r: CGRect| flip(r, main_height);
            Some(Screen {
                display,
                frame: flip(s.frame(), main_height),
                visible: flip(s.visibleFrame(), main_height),
                scale: s.backingScaleFactor(),
                notch: notch_between(aside(s.auxiliaryTopLeftArea()), aside(s.auxiliaryTopRightArea())),
            })
        })
        .collect()
}

/// Has the main thread read `NSScreen` again soon, once at a time. Without a running main run
/// loop the block never runs and the kept reading stays.
fn ask_main_thread() {
    if ASKED.swap(true, Ordering::AcqRel) {
        return;
    }
    // SAFETY: reading CoreFoundation's constant.
    let common = unsafe { kCFRunLoopCommonModes };
    let (Some(main), Some(modes)) = (CFRunLoop::main(), common) else {
        ASKED.store(false, Ordering::Release);
        return;
    };
    let block = RcBlock::new(|| {
        ASKED.store(false, Ordering::Release);
        if let Some(mtm) = MainThreadMarker::new() {
            refresh(mtm);
        }
    });
    let modes: &CFType = modes;
    // SAFETY: the common modes are a valid mode for any run loop; CFRunLoopPerformBlock copies
    // the block, which captures nothing.
    unsafe { main.perform_block(Some(modes), Some(&block)) };
    main.wake_up();
}

/// An AppKit rectangle (origin bottom-left, y up from the main screen's bottom) in desktop
/// coordinates (origin top-left of the main screen, y down), rounded to whole points.
pub(super) fn flip(r: CGRect, main_height: f64) -> Rect {
    let left = r.origin.x;
    let top = main_height - (r.origin.y + r.size.height);
    Rect::new(
        left.round() as i32,
        top.round() as i32,
        (left + r.size.width).round() as i32,
        (top + r.size.height).round() as i32,
    )
}

/// A CoreGraphics rectangle (already top-left global points), rounded to whole points.
pub(super) fn rect(r: CGRect) -> Rect {
    let (x, y) = (r.origin.x, r.origin.y);
    Rect::new(x.round() as i32, y.round() as i32, (x + r.size.width).round() as i32, (y + r.size.height).round() as i32)
}

// ---------- the Dock's settings ----------

/// The Dock's settings (`com.apple.dock`), as far as the snapshot needs them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct DockPrefs {
    pub auto_hide: bool,
    /// Its side: `orientation` (bottom, left or right).
    pub edge: Edge,
    /// The icons' size in points (`tilesize`).
    pub tile_size: f64,
}

impl Default for DockPrefs {
    fn default() -> DockPrefs {
        DockPrefs { auto_hide: false, edge: Edge::Bottom, tile_size: 48.0 }
    }
}

impl DockPrefs {
    /// About how thick the Dock is: its icons and a margin around them. Only for a hidden Dock,
    /// which is reported just outside its monitor.
    pub fn thickness(&self) -> i32 {
        let tile = if self.tile_size.is_finite() { self.tile_size.clamp(16.0, 128.0) } else { 48.0 };
        (tile + 16.0).round() as i32
    }
}

static DOCK: Mutex<Option<(Instant, DockPrefs)>> = Mutex::new(None);

/// The Dock's settings, read again (about 30 us) when the last reading is `FRESH` old.
/// CFPreferences may be used from any thread.
pub(super) fn dock_prefs() -> DockPrefs {
    let mut kept = DOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((at, prefs)) = *kept {
        if at.elapsed() < FRESH {
            return prefs;
        }
    }
    let prefs = read_dock_prefs();
    *kept = Some((Instant::now(), prefs));
    prefs
}

fn read_dock_prefs() -> DockPrefs {
    let dock = CFString::from_static_str("com.apple.dock");
    // Another app's settings: synchronize, or the values this process read first stay.
    CFPreferencesAppSynchronize(&dock);
    let value = |key: &'static str| CFPreferencesCopyAppValue(&CFString::from_static_str(key), &dock);
    let defaults = DockPrefs::default();
    DockPrefs {
        auto_hide: value("autohide").as_deref().and_then(flag).unwrap_or(defaults.auto_hide),
        edge: edge_of(
            value("orientation")
                .as_deref()
                .and_then(|v| v.downcast_ref::<CFString>())
                .map(|s| s.to_string())
                .as_deref(),
        ),
        tile_size: value("tilesize")
            .as_deref()
            .and_then(|v| v.downcast_ref::<CFNumber>())
            .and_then(|n| n.as_f64())
            .unwrap_or(defaults.tile_size),
    }
}

/// What the settings say about the desktop's icons.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Icons {
    Show,
    /// Stage Manager is on and hides them, until somebody clicks the wallpaper: whether they show just now the window
    /// list tells (`Desktop::icons_hidden`).
    HiddenInStage,
    Hidden,
}

/// Whether Finder draws what is in a file in its icon on the desktop (its View Options: Show icon preview; on until switched
/// off).
pub(super) fn icon_previews() -> bool {
    let finder = CFString::from_static_str("com.apple.finder");
    CFPreferencesAppSynchronize(&finder);
    previews_by(CFPreferencesCopyAppValue(&CFString::from_static_str("DesktopViewSettings"), &finder).as_deref())
}

/// `icon_previews` from the desktop's view settings.
pub(super) fn previews_by(desktop: Option<&CFType>) -> bool {
    fn inside(of: &CFType, key: &'static str) -> Option<CFRetained<CFType>> {
        let of = of.downcast_ref::<CFDictionary>()?;
        // SAFETY: settings are property lists: their keys are strings, their values objects.
        let of: &CFDictionary<CFString, CFType> = unsafe { of.cast_unchecked() };
        of.get(&CFString::from_static_str(key))
    }
    desktop.and_then(|d| inside(d, "IconViewSettings")).and_then(|icons| flag(&*inside(&icons, "showIconPreview")?)).unwrap_or(true)
}

static ICONS: Mutex<Option<(Instant, Icons)>> = Mutex::new(None);

/// Whether a setting hides the desktop's icons: Finder draws none (`CreateDesktop` false), Stage
/// Manager hides them while it is on (`HideDesktop`: Desktop & Dock > Show Items > On Desktop
/// switched off for Stage Manager), or they are hidden without it (`StandardHideDesktopIcons`;
/// that a click on the wallpaper shows them then, too, isn't seen).
/// Finder's desktop window stays on screen meanwhile. Read again when the last reading is `FRESH`
/// old (any thread).
pub(super) fn desktop_icons() -> Icons {
    let mut kept = ICONS.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((at, icons)) = *kept {
        if at.elapsed() < FRESH {
            return icons;
        }
    }
    let finder = CFString::from_static_str("com.apple.finder");
    let manager = CFString::from_static_str("com.apple.WindowManager");
    CFPreferencesAppSynchronize(&finder);
    CFPreferencesAppSynchronize(&manager);
    let value = |key: &'static str, app: &CFString| {
        CFPreferencesCopyAppValue(&CFString::from_static_str(key), app).as_deref().and_then(flag)
    };
    let icons = icons_by(
        value("CreateDesktop", &finder),
        value("GloballyEnabled", &manager),
        value("HideDesktop", &manager),
        value("StandardHideDesktopIcons", &manager),
    );
    *kept = Some((Instant::now(), icons));
    icons
}

/// `desktop_icons` from the settings (absent: macOS's defaults).
pub(super) fn icons_by(create_desktop: Option<bool>, stage_manager: Option<bool>, hide_in_stage: Option<bool>, hide_standard: Option<bool>) -> Icons {
    if create_desktop == Some(false) {
        return Icons::Hidden;
    }
    match (stage_manager.unwrap_or(false), hide_in_stage.unwrap_or(false), hide_standard.unwrap_or(false)) {
        (true, true, _) => Icons::HiddenInStage,
        (false, _, true) => Icons::Hidden,
        _ => Icons::Show,
    }
}

/// A setting written as a boolean or as a number (`defaults write -int 1`).
fn flag(v: &CFType) -> Option<bool> {
    if let Some(b) = v.downcast_ref::<CFBoolean>() {
        return Some(b.as_bool());
    }
    v.downcast_ref::<CFNumber>().and_then(|n| n.as_i64()).map(|n| n != 0)
}

/// The Dock's side from its `orientation` setting (absent: the bottom).
pub(super) fn edge_of(orientation: Option<&str>) -> Edge {
    match orientation {
        Some("left") => Edge::Left,
        Some("right") => Edge::Right,
        _ => Edge::Bottom,
    }
}
