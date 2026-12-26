//! The desktop as the overlays see it: every system snapshot becomes each overlay's world (sent
//! only when it changed), full screen on a monitor hides and pauses its overlay, overlays covered
//! by a window that was just activated are raised again, and the overlays are rebuilt when
//! monitors come and go or change position or scale.

use std::collections::VecDeque;
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde_json::json;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use super::{any_fine, apply, page_gone, platform, start_tracker, Halves, HostEvent, Overlay, Overlays, Shared, State, HALVES_CANVAS};
use crate::cast::{ordered, Cast};
use crate::geometry::Rect;
use crate::system::{self, Monitor, Snapshot, World};

/// The page that runs the runtime in every overlay (staged into dist/ by scripts/stage.mjs).
const PAGE: &str = "app/overlay.html";

/// Logical pixels trimmed from both ends of a window's top edge: nobody sits on a rounded corner.
const EDGE_INSET: f64 = 4.0;

/// How long the page of an overlay that is taken down has to finish with what was in the hand there.
const FINISHES: Duration = Duration::from_millis(150);

/// Raising the overlays again after another window was activated on top of them: at most once a
/// second and six times a minute, and only when the focus moves, never because a window raised
/// itself. So an app that insists on being on top wins instead of fighting.
const RAISE_GAP: Duration = Duration::from_secs(1);
const RAISES_PER_MINUTE: usize = 6;

// ---------- starting ----------

/// What keeps the desktop watched while the app runs; dropping it stops the watchers.
pub struct Running {
    _windows: system::Watcher,
    _session: system::SessionWatcher,
}

/// Creates the cast (`on_screen`, everyone on the primary monitor, unless the debug switch says
/// otherwise) and one overlay per monitor, then starts the cursor tracker, the system and session
/// watchers and the once-a-second tick. Call once, from `setup`.
pub fn open(app: &AppHandle, on_screen: Vec<String>) -> tauri::Result<Running> {
    let shared = Arc::clone(&app.state::<Overlays>().shared);
    let first = system::snapshot();
    {
        let mut st = shared.lock();
        let first = match st.split {
            Some(halves) => split(&first, halves),
            None => first,
        };
        let monitors = monitor_list(app, &first);
        let lists = shared.config.companions.clone().unwrap_or_else(|| vec![on_screen]);
        let now = Instant::now();
        let State { cast, rng, .. } = &mut *st;
        *cast = Cast::new(&lists, &monitors, shared.config.wander_every, now, rng);
        st.snapshot = Some(Arc::new(first));
        let saved = app.try_state::<crate::settings::Settings>().and_then(|s| s.get(super::OVER_FULL_SCREEN));
        st.over_full_screen = super::over_full_screen(saved.as_deref());
        for key in [super::WEATHER, super::WEATHER_BALLS] {
            let saved = app.try_state::<crate::settings::Settings>().and_then(|s| s.get(key));
            st.snowballs.set(key, saved.as_deref());
        }
        for (key, value) in app.try_state::<crate::settings::Settings>().map(|s| s.values()).unwrap_or_default() {
            st.sizes.set(&key, &value);
        }
    }
    rebuild(&shared, app)?;
    let over_full_screen = shared.lock().over_full_screen;
    shared.log(json!({
        "kind": "start", "poll_ms": shared.config.poll.as_millis() as u64, "over_full_screen": over_full_screen,
        "system": platform::diagnostics(),
    }));
    start_tracker(Arc::clone(&shared));

    let on_change = app.clone();
    let options = system::WatchOptions { apps: shared.config.apps_parts(), control: shared.apps.clone() };
    shared.log(json!({ "kind": "apps", "on": options.apps }));
    let windows = system::watch(options, move |snapshot| {
        #[cfg(target_os = "macos")]
        {
            crate::macos::accessibility::notice(&on_change);
            crate::macos::desktop_pictures::notice(&on_change);
        }
        on_change.state::<crate::places::Places>().saw(&on_change, snapshot);
        on_change.state::<Overlays>().snapshot(&on_change, snapshot.clone());
    });
    let on_event = app.clone();
    let session = system::watch_session(move |event| on_event.state::<Overlays>().session(&on_event, event));
    let ticking = app.clone();
    let spawned = std::thread::Builder::new().name("companions-tick".into()).spawn(move || loop {
        std::thread::sleep(Duration::from_secs(1));
        let overlays = ticking.state::<Overlays>();
        if overlays.shared.stopping.load(std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        overlays.every_second(&ticking);
        retry_on_top(&overlays.shared);
    });
    if let Err(e) = spawned {
        shared.log(json!({ "kind": "error", "message": format!("the tick did not start: {e}") }));
    }
    Ok(Running { _windows: windows, _session: session })
}

/// The monitors to cover: what the system layer reports, or Tauri's list on a system whose
/// layer reports none yet (macOS for now, with Tauri's ids, not the system layer's).
fn monitor_list(app: &AppHandle, snapshot: &Snapshot) -> Vec<Monitor> {
    if !snapshot.monitors.is_empty() {
        return ordered(snapshot.monitors.clone());
    }
    let primary = app.primary_monitor().ok().flatten();
    let list = app.available_monitors().unwrap_or_default().into_iter().map(|m| {
        let (pos, size, work) = (*m.position(), *m.size(), *m.work_area());
        // Tauri gives pixels; desktop units are points on macOS (`system/mod.rs`).
        let pixels = if cfg!(target_os = "macos") { m.scale_factor() } else { 1.0 };
        let unit = |v: f64| (v / pixels).round() as i32;
        let rect = |x: i32, y: i32, w: u32, h: u32| {
            let (x, y) = (f64::from(x), f64::from(y));
            Rect::new(unit(x), unit(y), unit(x + f64::from(w)), unit(y + f64::from(h)))
        };
        Monitor {
            id: m.name().cloned().unwrap_or_default(),
            primary: primary.as_ref().is_some_and(|p| *p.position() == pos && *p.size() == size),
            bounds: rect(pos.x, pos.y, size.width, size.height),
            work: rect(work.position.x, work.position.y, work.size.width, work.size.height),
            scale: m.scale_factor() / pixels,
            dpr: m.scale_factor(),
            cutouts: Vec::new(),
        }
    });
    ordered(list.collect())
}

fn same_monitor(a: &Monitor, b: &Monitor) -> bool {
    a.id == b.id && a.bounds == b.bounds && a.scale == b.scale && a.dpr == b.dpr
}

fn same_monitors(a: &[Monitor], b: &[Monitor]) -> bool {
    a.len() == b.len() && a.iter().all(|m| b.iter().any(|n| same_monitor(m, n)))
}

// ---------- building and rebuilding the overlays (main thread) ----------

/// Makes the overlays match the monitors in the latest snapshot: overlays of monitors that are
/// gone or moved or changed scale are closed, new ones open, and companions whose monitor is gone
/// appear on the primary. Runs on the main thread (window creation and the Win32 subclass need it).
fn rebuild(shared: &Arc<Shared>, app: &AppHandle) -> tauri::Result<()> {
    let (close, open, shows, fine) = {
        let mut st = shared.lock();
        st.rebuild = false;
        let Some(snapshot) = st.snapshot.clone() else { return Ok(()) };
        let wanted = monitor_list(app, &snapshot);
        if wanted.is_empty() {
            return Ok(()); // no monitor for a moment: keep what is there
        }
        let inset = shared.config.inset;
        let gone = |o: &Overlay| !wanted.iter().any(|m| same_monitor(m, &o.monitor));
        let gone: Vec<String> = st.overlays.iter().filter(|o| gone(o)).map(|o| o.label.clone()).collect();
        let closing = closing(shared, &mut st, &gone);
        let mut kept = Vec::new();
        for mut o in std::mem::take(&mut st.overlays) {
            match wanted.iter().find(|m| same_monitor(m, &o.monitor)) {
                Some(m) => {
                    o.monitor = m.clone(); // the work area or the primary may have changed
                    kept.push(o);
                }
                None => {
                    // (What another thread still wants to show doesn't bring it back while it goes.)
                    if let Some(native) = &o.native {
                        platform::want_shown(native, false);
                    }
                    // (It is one of `closing`.)
                }
            }
        }
        let mut overlays = Vec::new();
        let mut open = Vec::new();
        for m in &wanted {
            match kept.iter().position(|o| o.monitor.id == m.id) {
                Some(i) => overlays.push(kept.remove(i)),
                None => {
                    let label = format!("overlay-{}", st.next_label);
                    st.next_label += 1;
                    let o = Overlay::new(label, m.clone(), inset);
                    open.push((o.label.clone(), o.area, o.scale()));
                    overlays.push(o);
                }
            }
        }
        st.overlays = overlays;
        st.monitors = wanted;
        let State { cast, overlays, monitors, .. } = &mut *st;
        let moved = cast.rehome(monitors);
        for id in &moved {
            let Some(m) = cast.get(id) else { continue };
            // An overlay that is up shows it now; a new one gets it when its page attaches.
            if let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) {
                o.send(HostEvent::Appear { id: id.clone() });
            }
        }
        for o in st.overlays.iter_mut() {
            o.fullscreen = snapshot.fullscreen.contains(&o.monitor.id);
        }
        let shows = shared.sync_pause(&mut st);
        let monitors: Vec<_> = st.overlays.iter().map(|o| json!({ "overlay": o.label, "monitor": o.monitor })).collect();
        shared.log(json!({ "kind": "monitors", "overlays": monitors, "closed": gone, "moved": moved }));
        (closing, open, shows, any_fine(HALVES_CANVAS, &st.monitors))
    };
    for (label, held) in close {
        let Some(window) = app.get_webview_window(&label) else { continue };
        if held {
            // Its page heard that the grab is over: a moment for it, out of sight.
            let _ = window.hide();
            let later = window.clone();
            if std::thread::Builder::new()
                .name("companions-closing".into())
                .spawn(move || {
                    std::thread::sleep(FINISHES);
                    crate::take_down::take_down(later);
                })
                .is_ok()
            {
                continue;
            }
        }
        crate::take_down::take_down(window);
    }
    show(shows);
    app.state::<crate::panel::Panel>().fine_screen(fine);
    for (label, area, scale) in open {
        let window = build_window(app, &label, area, scale)?;
        // Before its page loads (pages are served from this thread, which is busy here).
        let device_pixels = platform::device_pixels(&window);
        let native = platform::attach(&window, area)?;
        #[cfg(windows)]
        platform::watch_page(&window, |window| window.state::<Overlays>().page_ended(window.label()));
        let mut st = shared.lock();
        let over = st.over_full_screen;
        let Some(o) = st.overlays.iter_mut().find(|o| o.label == label) else {
            // Gone again before it was ready (a monitor unplugged right after it came).
            drop(st);
            crate::take_down::take_down(window);
            continue;
        };
        let hidden = o.hidden(over);
        o.device_pixels = device_pixels;
        // macOS: in full-screen Spaces too while the overlays stay over full-screen apps. Under
        // the lock, so a change of the setting meanwhile can't be overtaken (it never waits).
        #[cfg(target_os = "macos")]
        platform::over_full_screen(&native, over);
        shared.log(json!({
            "kind": "overlay", "overlay": label, "monitor": o.monitor.id, "primary": o.monitor.primary, "bounds": area,
            "work": o.monitor.work, "scale": scale, "device_pixels": device_pixels, "full_screen": o.fullscreen,
            "hidden": hidden, "native": platform::describe(&native),
        }));
        o.native = Some(native.clone());
        drop(st);
        if hidden && platform::want_shown(&native, false) {
            show(vec![Show { native, shown: false }]);
        }
    }
    let switches = {
        let mut st = shared.lock();
        shared.reevaluate(&mut st)
    };
    apply(switches);
    Ok(())
}

/// The overlays `gone` lose their monitor: what they hold or were playing is over. Their labels, each with whether its page
/// had something in the hand until now.
pub(super) fn closing(shared: &Shared, st: &mut State, gone: &[String]) -> Vec<(String, bool)> {
    let holder = st.hand.grab.as_ref().map(|g| g.holder.clone());
    for label in gone {
        page_gone(shared, st, label, "its monitor is gone");
    }
    gone.iter().map(|label| (label.clone(), holder.as_ref() == Some(label))).collect()
}

fn build_window(app: &AppHandle, label: &str, area: Rect, scale: f64) -> tauri::Result<WebviewWindow> {
    let (w, h) = (f64::from(area.width()) / scale, f64::from(area.height()) / scale);
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(PAGE.into()))
        .title("Companions")
        .position(f64::from(area.left) / scale, f64::from(area.top) / scale)
        .inner_size(w, h)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        // macOS: the overlay is never the key window, so every press is a "first click"; it
        // reaches the page as a normal pointerdown (other systems ignore this).
        .accept_first_mouse(true)
        .additional_browser_args(crate::BROWSER_ARGS)
        // Shown by the platform code without activation, once its styles and bounds are set.
        .visible(false)
        // Before anything of the new page runs (the first one, too, which has nothing to lose yet).
        .on_page_load(|window, load| {
            if load.event() == PageLoadEvent::Started {
                window.state::<Overlays>().page_lost(window.label(), "loads anew");
            }
        })
        .build()
}

// ---------- every snapshot ----------

/// A window to hide (full screen in front) or show again.
pub(super) struct Show {
    pub native: platform::Native,
    pub shown: bool,
}

pub(super) fn show(list: Vec<Show>) {
    for s in list {
        platform::show(&s.native, s.shown);
    }
}

pub(super) fn on_snapshot(shared: &Arc<Shared>, app: &AppHandle, snapshot: Snapshot) {
    let (switches, shows, raises, rebuild_now) = {
        let mut st = shared.lock();
        let snapshot = Arc::new(match st.split {
            Some(halves) => split(&snapshot, halves),
            None => snapshot,
        });
        let monitors = ordered(snapshot.monitors.clone());
        // A system layer that reports no monitors (yet) never takes the overlays away.
        let changed = !monitors.is_empty() && !same_monitors(&st.monitors, &monitors);
        let rebuild_now = changed && !st.rebuild;
        st.rebuild |= changed;
        for o in st.overlays.iter_mut() {
            if o.events.is_some() {
                let world = world_for(o, &snapshot);
                if world.is_some() && world != o.world {
                    if let Some(w) = &world {
                        o.send(HostEvent::World { world: w.clone() });
                        if shared.logging() {
                            shared.log(json!({ "kind": "world", "overlay": o.label, "world": w }));
                        }
                    }
                    o.world = world;
                }
            }
            let full = snapshot.fullscreen.contains(&o.monitor.id);
            if full != o.fullscreen {
                o.fullscreen = full;
                shared.log(json!({ "kind": "fullscreen", "overlay": o.label, "on": full }));
            }
        }
        let shows = shared.sync_pause(&mut st);
        let raises = keep_on_top(shared, &mut st, snapshot.active, &snapshot.taskbars, false);
        st.snapshot = Some(snapshot);
        (shared.reevaluate(&mut st), shows, raises, rebuild_now)
    };
    apply(switches);
    show(shows);
    for native in raises {
        platform::raise(&native);
    }
    if rebuild_now {
        let (later, handle) = (Arc::clone(shared), app.clone());
        let scheduled = app.run_on_main_thread(move || {
            if let Err(e) = rebuild(&later, &handle) {
                later.log(json!({ "kind": "error", "message": format!("rebuilding the overlays failed: {e}") }));
            }
        });
        if scheduled.is_err() {
            shared.lock().rebuild = false;
        }
    }
}

/// The runtime's world for an overlay: its monitor in its page pixels, the viewport exactly the
/// window (which leaves the monitor's bottom rows uncovered).
pub(super) fn world_for(o: &Overlay, snapshot: &Snapshot) -> Option<World> {
    let s = o.unit();
    let mut world = system::to_world_in(snapshot, &o.monitor.id, EDGE_INSET * o.pixel_scale(), s)?;
    world.viewport.width = f64::from(o.area.width()) / s;
    world.viewport.height = f64::from(o.area.height()) / s;
    world.floor.y = world.floor.y.min(world.viewport.height);
    Some(world)
}

// ---------- staying on top ----------

#[derive(Default)]
pub(super) struct OnTop {
    /// The foreground window last seen.
    active: Option<u64>,
    pace: RaisePace,
    /// A raise held back by the pace: the tick tries again.
    pending: bool,
}

/// At most one raise a second and RAISES_PER_MINUTE a minute.
#[derive(Default)]
struct RaisePace {
    /// When the overlays were raised, the last minute's.
    raised: VecDeque<Instant>,
}

impl RaisePace {
    /// Whether a raise may happen now (and counts it if so).
    fn allow(&mut self, now: Instant) -> bool {
        while self.raised.front().is_some_and(|t| now.duration_since(*t) > Duration::from_secs(60)) {
            self.raised.pop_front();
        }
        let too_soon = self.raised.back().is_some_and(|t| now.duration_since(*t) < RAISE_GAP);
        if too_soon || self.raised.len() >= RAISES_PER_MINUTE {
            return false;
        }
        self.raised.push_back(now);
        true
    }
}

/// Overlays to raise again without activating them, now that the focus moved: those a window
/// that was just activated covers (an always-on-top app comes in front of every topmost window
/// when it is activated, and Windows can leave a window that isn't topmost in front of them), and
/// those a taskbar of their monitor (`taskbars`) is in front of, once the focus left the shell
/// (`platform::should_raise`).
fn keep_on_top(shared: &Shared, st: &mut State, active: Option<u64>, taskbars: &[system::Taskbar], retry: bool) -> Vec<platform::Native> {
    if !retry {
        if active == st.on_top.active {
            return Vec::new();
        }
        st.on_top.active = active;
        st.on_top.pending = false;
    }
    let Some(fg) = active else { return Vec::new() };
    let over = st.over_full_screen;
    let covered: Vec<platform::Native> = st
        .overlays
        .iter()
        .filter(|o| !o.hidden(over))
        .filter_map(|o| {
            let bars: Vec<u64> = taskbars.iter().filter(|t| t.monitor == o.monitor.id).map(|t| t.id).collect();
            o.native.as_ref().filter(|n| platform::should_raise(n, fg, o.area, &bars)).cloned()
        })
        .collect();
    if covered.is_empty() {
        st.on_top.pending = false;
        return covered;
    }
    if !st.on_top.pace.allow(Instant::now()) {
        st.on_top.pending = true;
        shared.log(json!({ "kind": "raise", "window": fg, "held_back": true, "last_minute": st.on_top.pace.raised.len() }));
        return Vec::new();
    }
    st.on_top.pending = false;
    shared.log(json!({ "kind": "raise", "window": fg, "overlays": covered.len(), "retry": retry }));
    covered
}

/// A raise the pace held back, tried again from the tick while that window still has the focus.
fn retry_on_top(shared: &Shared) {
    let raises = {
        let mut st = shared.lock();
        if !st.on_top.pending {
            return;
        }
        let active = st.on_top.active;
        let taskbars = st.snapshot.as_ref().map(|s| s.taskbars.clone()).unwrap_or_default();
        keep_on_top(shared, &mut st, active, &taskbars, true)
    };
    for native in raises {
        platform::raise(&native);
    }
}

// ---------- the debug split ----------

/// Every monitor as its left and right halves (ids `<id>#1` and `<id>#2`), each with its part of
/// the work area, its own copy of the monitor's taskbars and its full screen; `Left` or `Right`
/// keeps only that half (the other one "unplugged").
pub(super) fn split(snapshot: &Snapshot, halves: Halves) -> Snapshot {
    let mut out = Snapshot { monitors: Vec::new(), taskbars: Vec::new(), fullscreen: Vec::new(), ..snapshot.clone() };
    for m in &snapshot.monitors {
        let mid = m.bounds.left + m.bounds.width() / 2;
        for (k, (left, right)) in [(m.bounds.left, mid), (mid, m.bounds.right)].into_iter().enumerate() {
            if (k == 0 && halves == Halves::Right) || (k == 1 && halves == Halves::Left) {
                continue;
            }
            let id = format!("{}#{}", m.id, k + 1);
            let bounds = Rect::new(left, m.bounds.top, right, m.bounds.bottom);
            let work = m.work.intersect(&bounds).unwrap_or(bounds);
            out.monitors.push(Monitor { id: id.clone(), primary: m.primary && k == 0, bounds, work, ..m.clone() });
            for t in snapshot.taskbars.iter().filter(|t| t.monitor == m.id) {
                out.taskbars.push(system::Taskbar { monitor: id.clone(), ..t.clone() });
            }
            if snapshot.fullscreen.contains(&m.id) {
                out.fullscreen.push(id);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::super::{Pointer, Region};
    use super::*;
    use crate::system::{AppWindow, Edge, Taskbar};

    fn laptop() -> Snapshot {
        let bounds = Rect::new(0, 0, 1920, 1080);
        Snapshot {
            monitors: vec![Monitor {
                id: "L".into(),
                primary: true,
                bounds,
                work: Rect::new(0, 0, 1920, 1020),
                scale: 1.25,
                dpr: 1.25,
                cutouts: Vec::new(),
            }],
            windows: vec![AppWindow { id: 7, pid: 1, owner: "a.exe".into(), class: "A".into(), bounds: Rect::new(800, 300, 1200, 700), z: 1, in_parts: None }],
            taskbars: vec![Taskbar { id: 9, monitor: "L".into(), bounds: Rect::new(0, 1020, 1920, 1080), edge: Edge::Bottom, auto_hide: false, z: 2, slide: None }],
            foreground: None,
            active: None,
            fullscreen: vec!["L".into()],
            spots: Vec::new(),
            by_hand: false,
            web: Vec::new(),
            over: Vec::new(),
            widgets: Vec::new(),
            desktops: Vec::new(),
        }
    }

    #[test]
    fn the_split_halves_a_monitor_and_its_taskbar() {
        let s = split(&laptop(), Halves::Both);
        let ids: Vec<&str> = s.monitors.iter().map(|m| m.id.as_str()).collect();
        assert_eq!(ids, ["L#1", "L#2"]);
        assert_eq!(s.monitors[0].bounds, Rect::new(0, 0, 960, 1080));
        assert_eq!(s.monitors[1].work, Rect::new(960, 0, 1920, 1020));
        assert!(s.monitors[0].primary && !s.monitors[1].primary);
        assert_eq!(s.fullscreen, ["L#1", "L#2"]);
        // A window across the middle is on both halves, each with its own floor on the taskbar.
        let left = system::to_world(&s, "L#1", 0.0).unwrap();
        let right = system::to_world(&s, "L#2", 0.0).unwrap();
        assert_eq!((left.viewport.width, right.viewport.width), (768.0, 768.0));
        assert_eq!(left.floor.y, 816.0);
        assert_eq!(right.floor.y, 816.0);
        let right_only = split(&laptop(), Halves::Right);
        assert_eq!(right_only.monitors.len(), 1);
        assert_eq!((right_only.monitors[0].id.as_str(), right_only.monitors[0].primary), ("L#2", false));
        let edge = |w: &World| w.surfaces.iter().find(|e| e.id == "win:7:top").map(|e| (e.x1, e.x2));
        assert_eq!(edge(&left), Some((640.0, 768.0)));
        assert_eq!(edge(&right), Some((0.0, 192.0)));
    }

    #[test]
    fn the_world_fits_the_window_above_the_uncovered_row() {
        let snap = laptop();
        let o = Overlay::new("overlay-0".into(), snap.monitors[0].clone(), 1);
        let world = world_for(&o, &snap).unwrap();
        assert_eq!(world.viewport.width, 1536.0);
        assert!((world.viewport.height - 1079.0 / 1.25).abs() < 1e-9);
        assert_eq!(world.floor.y, 816.0);
        // Without a taskbar the floor is the window's bottom.
        let mut bare = snap.clone();
        bare.taskbars.clear();
        bare.monitors[0].work = bare.monitors[0].bounds;
        let world = world_for(&o, &bare).unwrap();
        assert_eq!(world.floor.y, world.viewport.height);
    }

    #[test]
    fn the_world_in_device_pixels() {
        let snap = laptop();
        let mut o = Overlay::new("overlay-0".into(), snap.monitors[0].clone(), 1);
        o.device_pixels = true;
        assert_eq!((o.unit(), o.pixel_scale()), (1.0, 1.25));
        let world = world_for(&o, &snap).unwrap();
        // Physical pixels, the window exactly; the device pixel ratio 1.
        assert_eq!((world.viewport.width, world.viewport.height, world.viewport.dpr), (1920.0, 1079.0, 1.0));
        assert_eq!(world.floor.y, 1020.0);
        // The window's edge with the 4 logical pixels at each end (5 device pixels).
        let edge = world.surfaces.iter().find(|e| e.id == "win:7:top").unwrap();
        assert_eq!((edge.x1, edge.x2, edge.y), (805.0, 1195.0, 300.0));
        let win = world.occluders.iter().find(|w| w.id == "win:7").unwrap();
        assert_eq!((win.l, win.t, win.r, win.b), (800.0, 300.0, 1200.0, 700.0));
        // Points both ways: the cursor in page pixels, hit regions back to the desktop.
        assert_eq!(o.to_page(810, 310), (810.0, 310.0));
        let r = o.to_physical(&Region { id: "c".into(), x: 100.0, y: 200.0, width: 30.0, height: 40.0, exact: false }).unwrap();
        // The 2 logical pixels of margin are 2.5 device pixels, rounded outwards.
        assert_eq!(r, Rect::new(97, 197, 133, 243));
        // Without device pixels, all of it stays logical.
        o.device_pixels = false;
        assert_eq!((o.unit(), o.pixel_scale()), (1.25, 1.0));
        assert_eq!(o.to_page(810, 310), (648.0, 248.0));
        let logical = world_for(&o, &snap).unwrap();
        assert_eq!((logical.viewport.width, logical.viewport.dpr), (1536.0, 1.25));
    }

    #[test]
    fn the_cursor_between_two_parts_of_a_companion_is_over_neither() {
        let mut o = Overlay::new("overlay-0".into(), laptop().monitors[0].clone(), 1);
        let part = |id: &str, x: f64, y: f64| Region { id: id.into(), x, y, width: 30.0, height: 40.0, exact: false };
        // At 125 %, in device pixels and in logical ones: two parts of one companion with a hole between
        // them, a third below that touches the first, and another companion's.
        for device_pixels in [true, false] {
            o.device_pixels = device_pixels;
            let regions = [part("a", 100.0, 200.0), part("a", 160.0, 200.0), part("a", 100.0, 240.0), part("b", 400.0, 200.0)];
            let boxes = regions.iter().filter_map(|r| o.to_physical(r)).collect();
            o.lease.begin(1);
            assert!(o.lease.renew((1, 0, 1), boxes, Instant::now()) && o.lease.boxes().len() == 4);
            let (unit, room) = (o.unit(), super::super::MARGIN * o.pixel_scale());
            let over = |x: f64, y: f64| o.over(Pointer { x: (x * unit).round() as i32, y: (y * unit).round() as i32, buttons: 0 });
            for r in &regions {
                assert!(over(r.x + 1.0, r.y + 1.0) && over(r.x + r.width - 1.0, r.y + r.height - 1.0), "{} at {}", r.id, r.x);
            }
            assert!(over(115.0, 240.0), "where two parts meet");
            assert!(!over(145.0, 220.0) && !over(145.0, 260.0) && !over(175.0, 260.0) && !over(300.0, 220.0), "in the holes");
            // Around each part there is the margin, rounded to whole pixels, and no more.
            assert!(over(130.0 + room - 1.0, 220.0) && over(160.0 - room + 1.0, 220.0));
            assert!(!over(130.0 + room + 2.0, 220.0) && !over(160.0 - room - 2.0, 220.0));
        }
    }

    #[test]
    fn what_is_taken_for_a_thing_is_within_what_the_page_has_of_it() {
        // Boxes of whole page pixels (desktop/app/regions.js), on a monitor left of and above the primary.
        let bounds = Rect::new(-1500, -900, 420, 180);
        let mut rng = crate::cast::Rng::new(5);
        let mut some = |most: f64| (rng.unit() * most).floor();
        for scale in [1.0, 1.25, 1.5, 1.75, 2.0] {
            // The page in device pixels, in logical ones, and on a system whose desktop units are logical.
            for (dpr, device_pixels) in [(scale, true), (scale, false), (1.0, true)] {
                let monitor = Monitor { id: "M".into(), primary: false, bounds, work: bounds, scale, dpr, cutouts: Vec::new() };
                let mut o = Overlay::new("overlay-0".into(), monitor, 1);
                o.device_pixels = device_pixels;
                let mut taken = 0;
                for _ in 0..300 {
                    let r = Region { id: "ball".into(), x: some(1900.0), y: some(1060.0), width: 1.0 + some(40.0), height: 1.0 + some(40.0), exact: true };
                    let Some(rect) = o.to_physical(&r) else { continue };
                    taken += 1;
                    let corners = [(rect.left, rect.top), (rect.right - 1, rect.top), (rect.left, rect.bottom - 1), (rect.right - 1, rect.bottom - 1)];
                    for (x, y) in corners {
                        assert!(o.area.contains_point(x, y));
                        let (px, py) = o.to_page(x, y);
                        let within = |p: f64, from: f64, size: f64| p >= from - 1e-6 && p <= from + size + 1e-6;
                        assert!(within(px, r.x, r.width) && within(py, r.y, r.height), "{scale} {dpr}: {px}, {py} for {r:?}");
                    }
                    // And no whole pixel less than there is room for, but where the overlay ends.
                    let (left, right) = (o.area.left + (r.x * o.unit()).ceil() as i32, o.area.left + ((r.x + r.width) * o.unit()).floor() as i32);
                    assert_eq!((rect.left, rect.right), (left, right.min(o.area.right)));
                }
                assert!(taken > 40, "{scale} {dpr}: {taken}");
            }
        }
    }

    #[test]
    fn a_thing_gets_no_margin_and_one_smaller_than_a_pixel_takes_nothing() {
        let mut o = Overlay::new("overlay-0".into(), laptop().monitors[0].clone(), 1);
        let part = |x: f64, width: f64, exact: bool| Region { id: "ball".into(), x, y: 100.0, width, height: 20.0, exact };
        o.device_pixels = true;
        assert_eq!(o.to_physical(&part(100.0, 30.0, true)), Some(Rect::new(100, 100, 130, 120)));
        assert_eq!(o.to_physical(&part(100.0, 30.0, false)), Some(Rect::new(97, 97, 133, 123)));
        assert_eq!(o.to_physical(&part(1910.0, 30.0, true)), Some(Rect::new(1910, 100, 1920, 120)), "cut off where the overlay ends");
        assert_eq!(o.to_physical(&part(100.2, 0.6, true)), None);
        // In logical pixels at 125 %: 101 to 131 are 126.25 to 163.75.
        o.device_pixels = false;
        assert_eq!(o.to_physical(&part(101.0, 30.0, true)), Some(Rect::new(127, 125, 163, 150)));
    }

    #[test]
    fn a_region_says_whether_it_is_a_thing() {
        let read = |text: &str| serde_json::from_str::<Region>(text).unwrap().exact;
        assert!(!read(r#"{ "id": "bit", "x": 1, "y": 2, "width": 3, "height": 4 }"#));
        assert!(read(r#"{ "id": "ball", "x": 1, "y": 2, "width": 3, "height": 4, "exact": true }"#));
    }

    #[test]
    fn device_pixels_on_monitors_of_different_scale() {
        // The 100 % primary and the 125 % laptop to its left, a little lower.
        let monitor = |id: &str, primary, bounds, scale| Monitor { id: id.into(), primary, bounds, work: bounds, scale, dpr: scale, cutouts: Vec::new() };
        let mut main = Overlay::new("overlay-0".into(), monitor("M", true, Rect::new(0, 0, 1920, 1080), 1.0), 1);
        let mut laptop = Overlay::new("overlay-1".into(), monitor("L", false, Rect::new(-1920, 120, 0, 1200), 1.25), 1);
        main.device_pixels = true;
        laptop.device_pixels = true;
        // Both pages count device pixels from their monitor's corner; sizes scale by 1 and 1.25.
        assert_eq!((main.unit(), laptop.unit()), (1.0, 1.0));
        assert_eq!((main.pixel_scale(), laptop.pixel_scale()), (1.0, 1.25));
        assert_eq!(main.to_page(100, 50), (100.0, 50.0));
        assert_eq!(laptop.to_page(-1820, 170), (100.0, 50.0));
        // A region a page reports comes back to the desktop where that page drew it.
        let region = Region { id: "c".into(), x: 100.0, y: 50.0, width: 60.0, height: 40.0, exact: false };
        assert_eq!(main.to_physical(&region), Some(Rect::new(98, 48, 162, 92)));
        assert_eq!(laptop.to_physical(&region), Some(Rect::new(-1823, 167, -1757, 213)));
        // The cursor dragging a companion across the shared edge: just right of it on the main
        // monitor, just left of it on the laptop, each in its own page's pixels.
        assert_eq!(main.to_page(2, 600), (2.0, 600.0));
        assert_eq!(laptop.to_page(-3, 600), (1917.0, 480.0));
    }

    #[test]
    fn raising_again_is_paced() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        // Focus changes every 250 ms for 3 s: one raise a second.
        let mut pace = RaisePace::default();
        let allowed: Vec<u64> = (0..12).map(|k| k * 250).filter(|&ms| pace.allow(at(ms))).collect();
        assert_eq!(allowed, [0, 1000, 2000]);
        // A minute of a change every 1.5 s: six raises, then none until the first is a minute old.
        let mut pace = RaisePace::default();
        let allowed = (0..40).map(|k| k * 1500).filter(|&ms| pace.allow(at(ms))).count();
        assert_eq!(allowed, RAISES_PER_MINUTE);
        assert!(pace.allow(at(61_000)));
    }

    #[test]
    fn monitors_count_as_changed_when_they_move_or_change_scale() {
        let a = laptop().monitors;
        let mut moved = a.clone();
        moved[0].bounds = Rect::new(-1920, 0, 0, 1080);
        let mut scaled = a.clone();
        scaled[0].scale = 1.5;
        let mut work = a.clone();
        work[0].work = Rect::new(0, 0, 1920, 1080);
        assert!(same_monitors(&a, &a.clone()));
        assert!(!same_monitors(&a, &moved) && !same_monitors(&a, &scaled));
        assert!(same_monitors(&a, &work), "a taskbar moving only changes the world");
        assert!(!same_monitors(&a, &[]));
    }
}
