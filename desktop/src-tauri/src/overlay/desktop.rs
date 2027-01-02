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

use super::{
    any_fine, apply, page_gone, platform, start_tracker, transfer, Halves, HostEvent, Look, Overlay, Overlays, Pointer, Shared, State, HALVES_CANVAS,
};
#[cfg(target_os = "macos")]
use super::space::{OwnSpace, IN_THIS_BUILD};
use crate::cast::{ordered, Cast};
use crate::geometry::Rect;
use crate::system::{self, AppWindow, Monitor, Snapshot, World};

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

/// Creates the cast (`on_screen`, dealt over the monitors, unless the debug switch says who is where)
/// and one overlay per monitor, then starts the cursor tracker, the system and session
/// watchers and the once-a-second tick. Call once, from `setup`.
pub fn open(app: &AppHandle, on_screen: Vec<String>) -> tauri::Result<Running> {
    let shared = Arc::clone(&app.state::<Overlays>().shared);
    let first = system::first_look(&shared.apps.rules());
    {
        let mut st = shared.lock();
        let first = match st.split {
            Some(halves) => split(&first, halves),
            None => first,
        };
        let (lists, monitors) = match shared.config.companions.clone() {
            Some(lists) => (lists, monitor_list(app, &first)),
            None => (vec![on_screen], Vec::new()), // (`rebuild` deals them)
        };
        let now = Instant::now();
        let State { cast, rng, .. } = &mut *st;
        *cast = Cast::new(&lists, &monitors, shared.config.wander_every, now, rng);
        st.snapshot = Some(Arc::new(first));
        let saved = app.try_state::<crate::settings::Settings>().and_then(|s| s.get(super::OVER_FULL_SCREEN));
        st.over_full_screen = super::over_full_screen(saved.as_deref());
        let snows = |saved: &crate::settings::Values| crate::snow::can_be(saved, crate::modes::clock(), crate::modes::IN_FORCE);
        st.snowballs.possible = app.try_state::<crate::settings::Settings>().is_some_and(|s| s.look(snows));
        #[cfg(target_os = "macos")]
        match OwnSpace::open(IN_THIS_BUILD && !shared.config.ordinary_spaces, platform::system_version()) {
            Ok(space) => {
                st.space = space;
                shared.apps.watch_spaces(st.in_own_space());
                shared.log(json!({ "kind": "own_space", "on": true }));
            }
            Err(why) => shared.log(json!({ "kind": "own_space", "on": false, "why": why })),
        }
        for (key, value) in app.try_state::<crate::settings::Settings>().map(|s| s.values()).unwrap_or_default() {
            st.sizes.set(&key, &value);
        }
    }
    rebuild(&shared, app);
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
        let overlays = on_change.state::<Overlays>();
        overlays.snapshot(&on_change, snapshot.clone());
        on_change.state::<crate::places::Places>().saw(&on_change, snapshot, overlays.shared.apps.pace());
    });
    let on_event = app.clone();
    let session = system::watch_session(move |event| {
        // Before anybody moves again: Wild can have ended while the computer slept.
        crate::modes::tick(&on_event);
        on_event.state::<Overlays>().session(event)
    });
    let ticking = app.clone();
    let spawned = std::thread::Builder::new().name("companions-tick".into()).spawn(move || loop {
        std::thread::sleep(Duration::from_secs(1));
        let overlays = ticking.state::<Overlays>();
        if overlays.shared.stopping.load(std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        overlays.every_second(&ticking);
        retry_windows(&overlays.shared, &ticking);
        if ticking.state::<crate::instance::Instance>().asked() {
            crate::panel::open(&ticking);
        }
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
    a.len() == b.len() && a.iter().all(|m| b.iter().any(|n| same_monitor(m, n) && m.primary == n.primary))
}

// ---------- building and rebuilding the overlays (main thread) ----------

/// Makes the overlays match the monitors in the latest snapshot: overlays of monitors that are
/// gone or moved or changed scale are closed, new ones open, and companions whose monitor is gone
/// (or who have none yet) appear on the others. Runs on the main thread (window creation and the Win32 subclass need it).
fn rebuild(shared: &Arc<Shared>, app: &AppHandle) {
    let mut retiring = Vec::new();
    let (close, shows, fine) = {
        let mut st = shared.lock();
        st.rebuild = false;
        let Some(snapshot) = st.snapshot.clone() else { return };
        let wanted = monitor_list(app, &snapshot);
        if wanted.is_empty() {
            return; // no monitor for a moment: keep what is there
        }
        let inset = shared.config.inset;
        let primary = st.overlays.iter().find(|o| o.monitor.primary).map(|o| o.label.clone());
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
                        platform::want_click_through(native, true);
                        retiring.push(native.clone());
                    }
                    // (It is one of `closing`.)
                }
            }
        }
        let mut overlays = Vec::new();
        for m in &wanted {
            match kept.iter().position(|o| o.monitor.id == m.id) {
                Some(i) => overlays.push(kept.remove(i)),
                None => {
                    let label = format!("overlay-{}", st.next_label);
                    st.next_label += 1;
                    let o = Overlay::new(label, m.clone(), inset);
                    overlays.push(o);
                }
            }
        }
        st.overlays = overlays;
        st.monitors = wanted;
        primary_changed(shared, &st, primary.as_deref());
        let own = st.in_own_space();
        for o in st.overlays.iter_mut() {
            o.fills(&snapshot, |app| shared.apps.is_window_off(app));
            o.stays_over(&snapshot, own);
        }
        let shows = shared.sync_pause(&mut st);
        let moved = transfer::rehome(&mut st, Instant::now());
        shared.sync_apps(&st);
        let monitors: Vec<_> = st.overlays.iter().map(|o| json!({ "overlay": o.label, "monitor": o.monitor })).collect();
        shared.log(json!({ "kind": "monitors", "overlays": monitors, "closed": gone, "moved": moved }));
        (closing, shows, any_fine(HALVES_CANVAS, &st.monitors))
    };
    // Keep the watch on the old windows until they let go, even when taking one down stalls.
    apply(retiring);
    for (label, held) in close {
        app.state::<Overlays>().window_closed(&label);
        let Some(window) = app.get_webview_window(&label) else { continue };
        if held {
            // Its page heard that the grab is over: a moment for it, out of sight.
            super::hide(&window);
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
    open_due(shared, Instant::now, |label, area, scale| {
        let window = build_window(app, label, area, scale)?;
        // Before its page loads (pages are served from this thread, which is busy here).
        let device_pixels = platform::device_pixels(&window);
        let native = match platform::attach(&window, area) {
            Ok(native) => native,
            Err(error) => {
                crate::take_down::take_down(window);
                return Err(error);
            }
        };
        #[cfg(windows)]
        platform::watch_page(&window);
        let mut st = shared.lock();
        let (over, tray, nobody) = (st.over_full_screen, st.pause.tray, st.nobody_there());
        #[cfg(target_os = "macos")]
        let own = st.in_own_space();
        let Some(o) = st.overlays.iter_mut().find(|o| o.label == label) else {
            // Gone again before it was ready (a monitor unplugged right after it came).
            drop(st);
            crate::take_down::take_down(window);
            return Ok(());
        };
        let hidden = o.hidden(over, tray) || nobody;
        o.device_pixels = device_pixels;
        // macOS: in full-screen Spaces too while the overlays stay over full-screen apps, or in their own. Under
        // the lock, so a change of the setting meanwhile can't be overtaken (it never waits).
        #[cfg(target_os = "macos")]
        platform::join_spaces(&native, over, own);
        shared.log(json!({
            "kind": "overlay", "overlay": label, "monitor": o.monitor.id, "primary": o.monitor.primary, "bounds": area,
            "work": o.monitor.work, "scale": scale, "device_pixels": device_pixels, "full_screen": o.fullscreen,
            "hidden": hidden, "native": platform::describe(&window),
        }));
        o.native = Some(native.clone());
        let hide = hidden && platform::want_shown(&native, false);
        drop(st);
        if hide {
            show(vec![native]);
        }
        Ok(())
    });
    let switches = {
        let mut st = shared.lock();
        shared.reevaluate(&mut st)
    };
    apply(switches);
}

/// A new page gets these in its initial configuration instead.
pub(super) fn primary_changed(shared: &Shared, st: &State, before: Option<&str>) {
    if let Some(o) = st.overlays.iter().find(|o| o.monitor.primary && o.events.is_some() && Some(o.label.as_str()) != before) {
        let revisions = shared.config.companions.is_none().then(|| o.made_revs.clone());
        // (The notice doesn't go by the primary alone: `sync_notice`.)
        o.send(HostEvent::FirstStart { hint: st.hint, notice: None, offer: st.offer, revisions });
    }
}

/// A new monitor gets one immediate attempt and three retries after 1, 2 and 4 seconds.
#[derive(Default)]
pub(super) struct Opening {
    failures: u32,
    next: Option<Instant>,
    finished: bool,
}

impl Opening {
    fn due(&self, now: Instant) -> bool {
        !self.finished && self.next.is_none_or(|at| now >= at)
    }
}

pub(super) fn open_due(shared: &Shared, clock: impl Fn() -> Instant, mut open: impl FnMut(&str, Rect, f64) -> tauri::Result<()>) {
    let now = clock();
    let todo: Vec<_> = shared.lock().overlays.iter().filter(|o| o.opening.due(now))
        .map(|o| (o.label.clone(), o.area, o.scale())).collect();
    for (label, area, scale) in todo {
        let result = open(&label, area, scale);
        let mut st = shared.lock();
        let State { overlays, next_label, .. } = &mut *st;
        let Some(o) = overlays.iter_mut().find(|o| o.label == label) else { continue };
        let attempt = &mut o.opening;
        if let Err(error) = result {
            shared.log(json!({ "kind": "error", "overlay": label, "message": format!("opening the overlay failed: {error}") }));
            // A partially built window can still be going away. Its page must never attach to the replacement.
            o.label = format!("overlay-{}", *next_label);
            *next_label += 1;
            attempt.failures += 1;
            if attempt.failures <= 3 {
                attempt.next = Some(clock() + Duration::from_secs(1 << (attempt.failures - 1)));
                continue;
            }
            o.given_up = true;
        }
        attempt.finished = true;
    }
}

fn retry_windows(shared: &Arc<Shared>, app: &AppHandle) {
    let mut st = shared.lock();
    let now = Instant::now();
    if !st.rebuild && st.overlays.iter().any(|o| o.opening.due(now)) {
        st.rebuild = true;
        drop(st);
        schedule_rebuild(shared, app);
    }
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
pub(super) type Show = platform::Native;

pub(super) fn show(list: Vec<Show>) {
    for s in list {
        platform::show(&s);
    }
}

pub(super) fn on_snapshot(shared: &Arc<Shared>, app: &AppHandle, snapshot: Snapshot) {
    let changes = update(shared, snapshot);
    if changes.fit_settings {
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || crate::panel::fit_open(&handle));
    }
    if changes.rebuild {
        schedule_rebuild(shared, app);
    }
}

/// Work for the window thread after a complete watcher pass.
pub(super) struct Changes {
    pub rebuild: bool,
    pub fit_settings: bool,
}

pub(super) fn update(shared: &Shared, snapshot: Snapshot) -> Changes {
    let (switches, shows, raises, rebuild_now, fit_settings) = {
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
        let fit_settings = !monitors.is_empty() && st.snapshot.as_ref().is_none_or(|before| {
            !same_monitors(&before.monitors, &monitors) || monitors.iter().any(|m| {
                !before.monitors.iter().any(|old| old.id == m.id && old.work == m.work)
            })
        });
        let dragged = dragged(&mut st, &snapshot);
        let at = snapshot.seen.0.map_or(0.0, |seen| seen.saturating_duration_since(shared.started).as_secs_f64() * 1000.0);
        let own = st.in_own_space();
        let now = snapshot.seen.0.unwrap_or_else(Instant::now);
        for o in st.overlays.iter_mut() {
            o.unlisted = !monitors.iter().any(|m| m.id == o.monitor.id);
            if o.slide.looked(own && snapshot.sliding.contains(&o.monitor.id), now) {
                shared.log(json!({ "kind": "slide", "overlay": o.label, "on": o.slide.still }));
            }
        }
        let slides = st.overlays.iter().any(|o| o.slide.still);
        st.before_slide = if slides { st.before_slide.take().or_else(|| st.snapshot.clone()) } else { None };
        let before = st.before_slide.clone();
        for o in st.overlays.iter_mut() {
            if o.events.is_some() && !o.slide.still {
                let stayed = before.as_ref().map(|before| without_sliding(&snapshot, before, &o.monitor.bounds));
                if let Some(world) = world_for(o, stayed.as_ref().unwrap_or(&snapshot)).filter(|w| o.world.as_ref() != Some(w)) {
                    if shared.logging() {
                        shared.log_world(&o.label, &world);
                    }
                    let look = dragged.map(|(id, bounds)| look_at(o, id, bounds, at));
                    o.new_world(world, look);
                }
            }
            if o.fills(&snapshot, |app| shared.apps.is_window_off(app)) {
                shared.log(json!({ "kind": "fullscreen", "overlay": o.label, "on": o.fullscreen }));
            }
            if o.stays_over(&snapshot, own) {
                shared.log(json!({ "kind": "overview", "overlay": o.label, "on": o.overview }));
            }
        }
        // Only this watcher calls back, synchronously. A later wake may still be pending.
        // During docking the monitor list can be empty for one pass. Its return is itself a change.
        if !monitors.is_empty() {
            shared.refreshed(&mut st);
        }
        // (So the next look comes here in any case, and a world that stands still goes on in time when nothing moves until then.)
        if st.overlays.iter().any(|o| o.slide.still) {
            shared.apps.refresh();
        }
        let shows = shared.sync_pause(&mut st);
        let raises = keep_on_top(shared, &mut st, snapshot.active, &snapshot.taskbars, false);
        st.snapshot = Some(snapshot);
        (shared.reevaluate(&mut st), shows, raises, rebuild_now, fit_settings)
    };
    apply(switches);
    show(shows);
    for native in raises {
        platform::raise(&native);
    }
    Changes { rebuild: rebuild_now, fit_settings }
}

fn schedule_rebuild(shared: &Arc<Shared>, app: &AppHandle) {
    let (later, handle) = (Arc::clone(shared), app.clone());
    let scheduled = app.run_on_main_thread(move || rebuild(&later, &handle));
    if scheduled.is_err() {
        shared.lock().rebuild = false;
    }
}

/// What a monitor has while the Spaces of another one slide: in the list the windows and widgets of those can lie over this one then, where
/// nobody sees them. So nothing is on it that wasn't `before`.
fn without_sliding(now: &Snapshot, before: &Snapshot, monitor: &Rect) -> Snapshot {
    let mut stayed = now.clone();
    let on = |bounds: &Rect| bounds.intersect(monitor).is_some();
    stayed.windows.retain(|w| before.windows.iter().any(|b| b.id == w.id && on(&b.bounds)));
    stayed.widgets.retain(|w| before.widgets.iter().any(|b| b.id == w.id && on(&b.bounds)));
    stayed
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

// ---------- the window in the person's hand ----------

/// How far beside the pointer's way a window may be that goes along with it, in logical pixels: the pointer goes a few on its own first.
const ALONG: f64 = 8.0;
/// How long ago the pointer may have been where the window is by now.
const BEHIND: Duration = Duration::from_millis(100);

/// A press that is down. It drags the window in front when that goes the way the pointer went since. Any other one that moves meanwhile is
/// moved by its program or by the system: a window in the back, one that is put into a half of the screen, a Dock.
pub(super) struct Drag {
    /// What was on screen when it began.
    before: Option<Arc<Snapshot>>,
    from: (f64, f64),
    /// The pointer's way, the newest last: no more of it than a window can be behind.
    way: VecDeque<(Instant, (f64, f64))>,
}

impl Drag {
    fn new(p: Pointer, before: Option<Arc<Snapshot>>, now: Instant) -> Drag {
        let from = (f64::from(p.x), f64::from(p.y));
        Drag { before, from, way: VecDeque::from([(now, from)]) }
    }

    fn goes(&mut self, p: Pointer, now: Instant) {
        self.way.push_back((now, (f64::from(p.x), f64::from(p.y))));
        // (The last one before that stays: from there the pointer came.)
        while self.way.get(1).is_some_and(|(at, _)| now.saturating_duration_since(*at) > BEHIND) {
            self.way.pop_front();
        }
    }

    /// The window it drags in `snapshot`, if it does. One that has another size than before isn't dragged any more, but resized, zoomed or
    /// put somewhere by the system.
    fn window<'a>(&self, snapshot: &'a Snapshot, along: f64) -> Option<&'a AppWindow> {
        let front = snapshot.foreground?;
        let is = snapshot.windows.iter().find(|w| w.id == front)?;
        let was = self.before.as_ref()?.windows.iter().find(|w| w.id == front)?;
        if (is.bounds.width(), is.bounds.height()) != (was.bounds.width(), was.bounds.height()) {
            return None;
        }
        // Where the pointer was when the window was there.
        let moved = (f64::from(is.bounds.left - was.bounds.left), f64::from(is.bounds.top - was.bounds.top));
        let there = (self.from.0 + moved.0, self.from.1 + moved.1);
        let on = |a: (f64, f64), b: (f64, f64)| beside(there, a, b) <= along;
        let points = || self.way.iter().map(|(_, at)| *at);
        (points().any(|at| on(at, at)) || points().zip(points().skip(1)).any(|(a, b)| on(a, b))).then_some(is)
    }
}

/// How far a point is from the straight way between two others.
fn beside(p: (f64, f64), a: (f64, f64), b: (f64, f64)) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let long = dx * dx + dy * dy;
    let part = if long > 0.0 { (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / long).clamp(0.0, 1.0) } else { 0.0 };
    (p.0 - a.0 - part * dx).hypot(p.1 - a.1 - part * dy)
}

/// The tracker saw where the pointer is, and whether a button is down.
pub(super) fn pointer_went(st: &mut State, p: Pointer, now: Instant) {
    if !p.pressed() {
        st.drag = None;
    } else if let Some(drag) = st.drag.as_mut() {
        drag.goes(p, now);
    } else {
        st.drag = Some(Drag::new(p, st.snapshot.clone(), now));
    }
}

/// The window a person drags just now, and where it is in `snapshot`.
fn dragged(st: &mut State, snapshot: &Snapshot) -> Option<(u64, Rect)> {
    let drag = st.drag.as_mut()?;
    // (The tracker looked a moment before the windows were read: one that keeps up with the pointer is further on than that already.)
    drag.goes(platform::pointer().filter(|p| p.pressed())?, Instant::now());
    let scale = snapshot.monitors.iter().map(|m| m.scale).filter(|s| s.is_finite()).fold(1.0, f64::max);
    drag.window(snapshot, ALONG * scale).map(|w| (w.id, w.bounds))
}

/// That window as the page of an overlay hears of it.
fn look_at(o: &Overlay, id: u64, bounds: Rect, at: f64) -> Look {
    let (x, y) = o.to_page(bounds.left, bounds.top);
    Look { id: system::window_key(id), at, x, y, w: f64::from(bounds.width()) / o.unit(), h: f64::from(bounds.height()) / o.unit() }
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
        .filter(|o| !o.hidden(over, st.pause.tray))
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
/// the work area, its own copy of the monitor's taskbars, its full screen, its Mission Control and its Spaces that slide; `Left` or `Right`
/// keeps only that half (the other one "unplugged").
pub(super) fn split(snapshot: &Snapshot, halves: Halves) -> Snapshot {
    let mut out = Snapshot {
        monitors: Vec::new(), taskbars: Vec::new(), fullscreen: Vec::new(), fullscreen_owners: Vec::new(), overview: Vec::new(), sliding: Vec::new(),
        ..snapshot.clone()
    };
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
                for owner in snapshot.fullscreen_owners.iter().filter(|o| o.monitor == m.id) {
                    out.fullscreen_owners.push(system::FullScreenOwner { monitor: id.clone(), ..owner.clone() });
                }
                out.fullscreen.push(id.clone());
            }
            if snapshot.overview.contains(&m.id) {
                out.overview.push(id.clone());
            }
            if snapshot.sliding.contains(&m.id) {
                out.sliding.push(id);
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
            fullscreen: vec!["L".into()],
            ..Snapshot::default()
        }
    }

    /// A press at (900, 310), on the title bar of the window in front, with another window behind it; then the pointer every 8 ms.
    struct Hand {
        drag: Drag,
        now: Instant,
    }
    const TITLE: (i32, i32) = (900, 310);

    impl Hand {
        fn new() -> Hand {
            let now = Instant::now();
            Hand { drag: Drag::new(Hand::at(TITLE), Some(Arc::new(two((0, 0), (0, 0)))), now), now }
        }
        fn at((x, y): (i32, i32)) -> Pointer {
            Pointer { x, y, buttons: 1 }
        }
        /// The pointer goes to these places, so far from where it pressed.
        fn goes(&mut self, way: &[(i32, i32)]) -> &mut Hand {
            for (x, y) in way {
                self.now += Duration::from_millis(8);
                self.drag.goes(Hand::at((TITLE.0 + x, TITLE.1 + y)), self.now);
            }
            self
        }
        fn drags(&self, snapshot: &Snapshot) -> Option<u64> {
            self.drag.window(snapshot, ALONG).map(|w| w.id)
        }
    }

    /// Two windows, so far from where they were: 7 in front, 8 behind it.
    fn two(front: (i32, i32), back: (i32, i32)) -> Snapshot {
        let win = |id: u64, z: u32, (x, y): (i32, i32)| AppWindow {
            id,
            pid: id as u32,
            owner: "a.exe".into(),
            class: "A".into(),
            bounds: Rect::new(800 + x, 300 + y, 1200 + x, 700 + y),
            z,
            in_parts: None,
        };
        Snapshot { windows: vec![win(7, 2, front), win(8, 1, back)], foreground: Some(7), ..laptop() }
    }

    #[test]
    fn the_window_in_front_that_goes_the_way_of_the_pointer_is_dragged() {
        let mut hand = Hand::new();
        // Quickly to the right and back again: where the pointer is, where it was a moment ago, and between two looks at it.
        hand.goes(&[(20, 0), (44, 2), (68, 4), (92, 4), (70, 4), (48, 4)]);
        for at in [(48, 4), (70, 4), (92, 4), (80, 4), (32, 1), (44, 9)] {
            assert_eq!(hand.drags(&two(at, (0, 0))), Some(7), "{at:?}");
        }
        // Not where the pointer never was.
        for at in [(120, 4), (60, 30), (-20, 0), (70, -200)] {
            assert_eq!(hand.drags(&two(at, (0, 0))), None, "{at:?}");
        }
    }

    #[test]
    fn a_window_that_moves_by_itself_while_a_button_is_down_is_not_dragged() {
        // The pointer rests, or goes on its own: a program moves its window, the system puts it into a half.
        let mut hand = Hand::new();
        hand.goes(&[(1, 0), (1, 1)]);
        assert_eq!(hand.drags(&two((60, 0), (0, 0))), None);
        assert_eq!(hand.drags(&two((-300, 0), (0, 0))), None);
        // One behind the window in front that goes the pointer's way, and nothing in front at all.
        let way: Vec<(i32, i32)> = (1..=20).map(|n| (3 * n, 0)).collect();
        hand.goes(&way);
        assert_eq!(hand.drags(&two((0, 0), (60, 0))), None);
        let nothing = Snapshot { foreground: None, ..two((60, 0), (0, 0)) };
        assert_eq!(hand.drags(&nothing), None);
        // One that wasn't there when the button went down.
        let mut new = two((60, 0), (0, 0));
        new.windows[0].id = 9;
        new.foreground = Some(9);
        assert_eq!(hand.drags(&new), None);
    }

    #[test]
    fn a_window_of_another_size_is_not_dragged_any_more_and_one_far_behind_the_pointer_neither() {
        let mut hand = Hand::new();
        hand.goes(&[(30, 0), (60, 0)]);
        let mut half = two((60, 0), (0, 0));
        half.windows[0].bounds.bottom += 40;
        assert_eq!(hand.drags(&half), None, "higher, and as wide as before");
        // The pointer went on: the window stayed where it was a while ago.
        let way: Vec<(i32, i32)> = (1..=20).map(|n| (60 + 20 * n, 0)).collect();
        hand.goes(&way);
        assert_eq!(hand.drags(&two((60, 0), (0, 0))), None);
        assert_eq!(hand.drags(&two((440, 0), (0, 0))), Some(7));
    }

    #[test]
    fn a_page_hears_where_the_dragged_window_really_is_and_when() {
        let mut o = Overlay::new("overlay-0".into(), laptop().monitors[0].clone(), 1);
        let bounds = Rect::new(-250, 500, 750, 1500);
        // Beside its monitor, too, and as high as it is.
        let look = |x, y, w, h| Look { id: "win:7".into(), at: 1234.5, x, y, w, h };
        assert_eq!(look_at(&o, 7, bounds, 1234.5), look(-200.0, 400.0, 800.0, 800.0));
        o.device_pixels = true;
        assert_eq!(look_at(&o, 7, bounds, 1234.5), look(-250.0, 500.0, 1000.0, 1000.0));
    }

    #[test]
    fn when_a_snapshot_was_taken_is_no_change() {
        let now = Snapshot { seen: system::Seen::now(), ..laptop() };
        assert!(now.seen.0.is_some());
        assert_eq!(now, laptop());
    }

    #[test]
    fn the_split_halves_a_monitor_and_its_taskbar() {
        let mut screen = laptop();
        let owner = |monitor: &str| system::FullScreenOwner { monitor: monitor.into(), window: 7, pid: 1 };
        screen.fullscreen_owners.push(owner("L"));
        screen.overview.push("L".into());
        screen.sliding.push("L".into());
        let s = split(&screen, Halves::Both);
        let ids: Vec<&str> = s.monitors.iter().map(|m| m.id.as_str()).collect();
        assert_eq!(ids, ["L#1", "L#2"]);
        assert_eq!(s.monitors[0].bounds, Rect::new(0, 0, 960, 1080));
        assert_eq!(s.monitors[1].work, Rect::new(960, 0, 1920, 1020));
        assert!(s.monitors[0].primary && !s.monitors[1].primary);
        assert_eq!(s.fullscreen, ["L#1", "L#2"]);
        assert_eq!(s.fullscreen_owners, [owner("L#1"), owner("L#2")]);
        assert_eq!(s.overview, ["L#1", "L#2"]);
        assert_eq!(s.sliding, ["L#1", "L#2"]);
        // A window across the middle is on both halves, each with its own floor on the taskbar.
        let left = system::to_world(&s, "L#1", 0.0).unwrap();
        let right = system::to_world(&s, "L#2", 0.0).unwrap();
        assert_eq!((left.viewport.width, right.viewport.width), (768.0, 768.0));
        assert_eq!(left.floor.y, 816.0);
        assert_eq!(right.floor.y, 816.0);
        let right_only = split(&screen, Halves::Right);
        assert_eq!(right_only.fullscreen_owners, [owner("L#2")]);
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
        assert_eq!(r, Rect::new(100, 200, 130, 240));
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
            let unit = o.unit();
            let over = |x: f64, y: f64| o.over(Pointer { x: (x * unit).round() as i32, y: (y * unit).round() as i32, buttons: 0 });
            for r in &regions {
                assert!(over(r.x + 1.0, r.y + 1.0) && over(r.x + r.width - 1.0, r.y + r.height - 1.0), "{} at {}", r.id, r.x);
            }
            assert!(over(115.0, 240.0), "where two parts meet");
            assert!(!over(145.0, 220.0) && !over(145.0, 260.0) && !over(175.0, 260.0) && !over(300.0, 220.0), "in the holes");
            assert!(!over(98.0, 220.0) && !over(131.0, 220.0) && !over(159.0, 220.0));
        }
    }

    #[test]
    fn resting_parts_meet_without_a_gap_or_an_extra_strip_at_fractional_scale() {
        let mut o = Overlay::new("overlay-0".into(), laptop().monitors[0].clone(), 1);
        for device_pixels in [true, false] {
            o.device_pixels = device_pixels;
            let mut parts = Vec::new();
            for x in [101.0, 111.0] {
                for y in [201.0, 211.0] {
                    let r = Region { id: "bit".into(), x, y, width: 10.0, height: 10.0, exact: false };
                    parts.push(o.to_physical(&r).unwrap());
                }
            }
            // All four sides and both joins, including 111 * 1.25 = 138.75.
            for x in 96..156 {
                for y in 196..282 {
                    let (px, py) = o.to_page(x, y);
                    let inside = (101.0..121.0).contains(&px) && (201.0..221.0).contains(&py);
                    assert_eq!(parts.iter().filter(|r| r.contains_point(x, y)).count(), usize::from(inside), "{px}, {py}");
                }
            }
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
        assert_eq!(o.to_physical(&part(100.0, 30.0, false)), Some(Rect::new(100, 100, 130, 120)));
        assert_eq!(o.to_physical(&part(1910.0, 30.0, true)), Some(Rect::new(1910, 100, 1920, 120)), "cut off where the overlay ends");
        assert_eq!(o.to_physical(&part(100.2, 0.6, true)), None);
        // In logical pixels at 125 %: 101 to 131 are 126.25 to 163.75.
        o.device_pixels = false;
        assert_eq!(o.to_physical(&part(101.0, 30.0, true)), Some(Rect::new(127, 125, 163, 150)));
        assert_eq!(o.to_physical(&part(101.0, 30.0, false)), Some(Rect::new(127, 125, 164, 150)));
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
        assert_eq!(main.to_physical(&region), Some(Rect::new(100, 50, 160, 90)));
        assert_eq!(laptop.to_physical(&region), Some(Rect::new(-1820, 170, -1760, 210)));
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
        let mut primary = a.clone();
        primary[0].primary = false;
        assert!(same_monitors(&a, &a.clone()));
        assert!(!same_monitors(&a, &moved) && !same_monitors(&a, &scaled));
        assert!(same_monitors(&a, &work), "a taskbar moving only changes the world");
        assert!(!same_monitors(&a, &primary), "a different primary can inherit first-start messages");
        assert!(!same_monitors(&a, &[]));
    }
}
