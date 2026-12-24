//! The window list: `CGWindowListCopyWindowInfo` (on-screen windows without the desktop's, front
//! to back) read into plain values, and the frontmost app. Thread-safe; no titles are read.

use std::collections::HashMap;
use std::ffi::{c_int, c_void};
use std::sync::{LazyLock, Mutex};

use objc2_app_kit::NSWorkspace;
use objc2_core_foundation::{CFArray, CFDictionary, CFIndex, CFNumber, CFString, CFType, CGRect};
use objc2_core_foundation::CFBoolean;
use objc2_core_graphics::{
    kCGDesktopIconWindowLevel, kCGNullWindowID, kCGWindowAlpha, kCGWindowBounds, kCGWindowIsOnscreen, kCGWindowLayer,
    kCGWindowNumber, kCGWindowOwnerName, kCGWindowOwnerPID, CGRectMakeWithDictionaryRepresentation,
    CGWindowListCopyWindowInfo, CGWindowListOption,
};

use super::super::Rect;
use super::display::rect;
use super::{NORMAL_LAYER, OVER_LAYERS};

/// One entry of the window list.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Listed {
    /// CGWindowID.
    pub id: u32,
    pub pid: u32,
    /// The window level: 0 for app windows.
    pub layer: i32,
    pub alpha: f64,
    /// Top-left global points.
    pub bounds: Rect,
    /// The app's name as people see it (localized: "Aperçu" for Preview).
    pub owner: String,
    /// The process's executable file name (not localized), for windows at layer 0 and those above them that our overlays
    /// still cover; else empty.
    pub exe: String,
}

/// Executable names by pid from the last listing (about 5 us each to ask).
static EXES: LazyLock<Mutex<HashMap<u32, String>>> = LazyLock::new(Default::default);

/// The on-screen windows, front to back.
pub(super) fn windows() -> Vec<Listed> {
    let options = CGWindowListOption::OptionOnScreenOnly | CGWindowListOption::ExcludeDesktopElements;
    let Some(array) = CGWindowListCopyWindowInfo(options, kCGNullWindowID) else { return Vec::new() };
    // SAFETY: the window list is an array of dictionaries with string keys.
    let array: &CFArray<CFDictionary<CFString, CFType>> = unsafe { array.cast_unchecked() };
    let mut known = std::mem::take(&mut *EXES.lock().unwrap_or_else(|e| e.into_inner()));
    let mut used: HashMap<u32, String> = HashMap::new();
    let mut list = Vec::with_capacity(array.len());
    for i in 0..array.len() {
        // SAFETY: `i` is in range and nothing mutates the array, which we own.
        let entry = unsafe { array.get_unchecked(i as CFIndex) };
        let Some(mut w) = listed(entry) else { continue };
        if w.layer == NORMAL_LAYER || OVER_LAYERS.contains(&w.layer) {
            let pid = w.pid;
            let exe = used.entry(pid).or_insert_with(|| known.remove(&pid).unwrap_or_else(|| exe_name(pid)));
            w.exe = exe.clone();
        }
        list.push(w);
    }
    *EXES.lock().unwrap_or_else(|e| e.into_inner()) = used;
    list
}

/// One entry, or `None` when it lacks an id, a pid or bounds.
fn listed(entry: &CFDictionary<CFString, CFType>) -> Option<Listed> {
    // SAFETY: the keys are CoreGraphics' constants; the values live as long as the entry.
    let value = |key: &CFString| unsafe { entry.get_unchecked(key) };
    let number = |key: &CFString| value(key).and_then(|v| v.downcast_ref::<CFNumber>());
    // SAFETY: reading CoreGraphics' key constants.
    let (id, pid, layer, alpha, bounds, owner) = unsafe {
        (kCGWindowNumber, kCGWindowOwnerPID, kCGWindowLayer, kCGWindowAlpha, kCGWindowBounds, kCGWindowOwnerName)
    };
    let bounds = value(bounds)?.downcast_ref::<CFDictionary>()?;
    let mut r = CGRect::default();
    // SAFETY: `bounds` is a rectangle's dictionary form and `r` a live local.
    if !unsafe { CGRectMakeWithDictionaryRepresentation(Some(bounds), &mut r) } {
        return None;
    }
    Some(Listed {
        id: u32::try_from(number(id)?.as_i64()?).ok()?,
        pid: u32::try_from(number(pid)?.as_i64()?).ok()?,
        layer: number(layer).and_then(|n| n.as_i64()).map_or(0, |l| l.clamp(i32::MIN as i64, i32::MAX as i64) as i32),
        alpha: number(alpha).and_then(|n| n.as_f64()).unwrap_or(1.0),
        bounds: rect(r),
        owner: value(owner).and_then(|v| v.downcast_ref::<CFString>()).map(|s| s.to_string()).unwrap_or_default(),
        exe: String::new(),
    })
}

/// Whether Finder's desktop icons are on screen: a window of Finder's at the desktop icon level
/// (`kCGDesktopIconWindowLevel`) that the window server shows. Stage Manager (with desktop items
/// off) and full-screen Spaces take it off screen, while Accessibility still reports the icons.
/// `known` keeps those windows' ids between calls: with them, each id's own entry is read (a few
/// microseconds); without (the first call, Finder restarted), the whole list once.
pub(super) fn desktop_icons_shown(finder: u32, known: &mut Vec<u32>) -> bool {
    let icons = |w: &(Listed, bool)| w.0.pid == finder && w.0.layer == kCGDesktopIconWindowLevel;
    if !known.is_empty() {
        let entries: Vec<Option<(Listed, bool)>> = known.iter().map(|&id| entries(CGWindowListOption::OptionIncludingWindow, id).pop()).collect();
        if entries.iter().all(|e| e.as_ref().is_some_and(icons)) {
            return entries.iter().flatten().any(|(_, on)| *on);
        }
    }
    let all = entries(CGWindowListOption::OptionAll, kCGNullWindowID);
    *known = all.iter().filter(|w| icons(w)).map(|(w, _)| w.id).collect();
    all.iter().any(|w| icons(w) && w.1)
}

/// The entries of a window list (any options) with whether each is on screen.
fn entries(options: CGWindowListOption, relative_to: u32) -> Vec<(Listed, bool)> {
    let Some(array) = CGWindowListCopyWindowInfo(options, relative_to) else { return Vec::new() };
    // SAFETY: the window list is an array of dictionaries with string keys.
    let array: &CFArray<CFDictionary<CFString, CFType>> = unsafe { array.cast_unchecked() };
    (0..array.len())
        .filter_map(|i| {
            // SAFETY: `i` is in range and nothing mutates the array, which we own.
            let entry = unsafe { array.get_unchecked(i as CFIndex) };
            // SAFETY: CoreGraphics' key constant; the value lives as long as the entry.
            let on = unsafe { entry.get_unchecked(kCGWindowIsOnscreen) }
                .and_then(|v| v.downcast_ref::<CFBoolean>())
                .is_some_and(|b| b.as_bool());
            listed(entry).map(|w| (w, on))
        })
        .collect()
}

extern "C" {
    /// libproc (part of libSystem): the executable's path of a process.
    fn proc_pidpath(pid: c_int, buffer: *mut c_void, buffersize: u32) -> c_int;
}

/// The executable's file name, or empty when the process is gone.
pub(super) fn exe_name(pid: u32) -> String {
    let Ok(pid) = c_int::try_from(pid) else { return String::new() };
    // PROC_PIDPATHINFO_MAXSIZE
    let mut buf = [0u8; 4096];
    // SAFETY: `buf` is a live local of the size passed.
    let n = unsafe { proc_pidpath(pid, buf.as_mut_ptr().cast(), buf.len() as u32) };
    if n <= 0 {
        return String::new();
    }
    let path = String::from_utf8_lossy(&buf[..(n as usize).min(buf.len())]);
    path.rsplit('/').next().unwrap_or_default().to_string()
}

/// The frontmost app's pid (the one that gets the keys). NSWorkspace may be used from any
/// thread; AppKit updates it from the main run loop.
pub(super) fn frontmost_pid() -> Option<u32> {
    let pid = NSWorkspace::sharedWorkspace().frontmostApplication()?.processIdentifier();
    u32::try_from(pid).ok().filter(|&p| p > 0)
}
