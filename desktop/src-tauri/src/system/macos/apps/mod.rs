//! macOS: spots inside apps, on desktop icons and on the Dock through the Accessibility API
//! (`system/mod.rs` documents `Spot`; `spots.rs` decides which are kept and how often to look).
//!
//! Everything runs on a thread of its own with its own run loop: each call waits on the other
//! app's main thread and gives up after a quarter of a second (`ax::TIMEOUT_SECONDS`); an app
//! that fails or is slow is left alone for a while, longer each time (`spots::backoff`, per app,
//! as every call to it waits on the same thread); each wake-up spends a bounded time, the
//! foreground window first, and a walk stops at 1,500 elements or 30 ms. The run loop delivers
//! the notifications of the apps whose text is read (typing, the caret, scroll bars) and of the
//! Dock (items, showing and hiding), debounced to one pass every 50 ms at most. Nothing is read
//! without the Accessibility permission (`trusted`, asked once a second: granted while the app
//! runs, it starts; revoked, it stops and forgets), and nothing at all while the app says so
//! (`AppsControl`: nobody on screen, paused, locked, asleep, display off); less often on battery.
//!
//! - Windows are those on screen in the snapshot (CoreGraphics). An app's window elements are
//!   matched to them by CGWindowID (`ax::window_id`): Accessibility lists windows of other Stage
//!   Manager stages too (and `AXFocusedWindow` gives a believable frame for them), so it never
//!   decides what shows.
//! - `controls.rs`: the walk and the fields; `text.rs`: lines of text; `icons.rs`: desktop icons;
//!   `dock.rs`: the Dock's icons; `ax.rs`: the calls; `observe.rs`: notifications.
//!
//! Spots on a window are kept relative to where it was when they were found, so they move with
//! it at once (`Apps::place`); a window that changes size has none until it is looked at again.
//! While a Dock that hides itself shows, its taskbar takes the Dock's real frame (the snapshot
//! can't know it), so the Dock hides what is behind it and its icons are in front.

mod ax;
mod controls;
mod dock;
mod icons;
mod observe;
mod text;

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use objc2_application_services::AXError;
use objc2_core_foundation::{kCFRunLoopDefaultMode, CFAbsoluteTimeGetCurrent, CFRetained, CFRunLoop, CFRunLoopRunResult, CFRunLoopTimer};

use super::super::spots::{backoff, choose, full_rows, line_seats, merge_lines, scrolled, AppsControl, AppsPace, Cadence, SpotRules};
use super::super::{AppParts, AppWindow, On, Rect, Snapshot, Spot, DEFAULT_SIZE};
use super::DOCK_ID;
use self::ax::{Element, Program};
use self::dock::{Dock, Shows};
use self::observe::{Heard, Observer};

/// Points per pixel of a companion at the default size: a Mac's desktop units are points and
/// its overlays' logical pixels too (`Monitor::scale` 1).
const S: f64 = DEFAULT_SIZE;
/// The thread looks at least this often to see what is due (less often while it may not look).
const TICK: Duration = Duration::from_millis(100);
const TICK_OFF: Duration = Duration::from_millis(500);
/// Passes are at least this far apart (notifications come in bursts).
const MIN_PASS: Duration = Duration::from_millis(50);
/// Time one pass may spend calling into apps (what is started is finished).
const BUDGET: Duration = Duration::from_millis(60);
/// A look slower than this counts as slow: the app is left alone for a while.
const SLOW: Duration = Duration::from_millis(250);
/// A window is looked at a second time this soon after its first look (it may still be
/// building what it shows).
const SETTLE: Duration = Duration::from_secs(1);
/// Windows behind the foreground one that are looked into (those showing the most).
const BACK_WINDOWS: usize = 4;
/// An app's windows are listed again at most this often while one of them isn't known.
const LIST_AGAIN: Duration = Duration::from_secs(2);
/// How often to ask CoreGraphics whether the desktop's icons show, and to look at the frame of a
/// Dock that hides itself, at the pace of the mains (twice as long on battery, three times with
/// energy saver). Notifications make the Dock's look come at once.
const DESKTOP_GATE: Duration = Duration::from_millis(500);
const DOCK_IDLE: Duration = Duration::from_secs(1);
/// How often the permission is asked.
const TRUST_EVERY: Duration = Duration::from_secs(1);
/// Running apps (the Dock, Finder) are looked for again at most this often while not found.
const FIND_AGAIN: Duration = Duration::from_secs(5);

// ---------- the permission ----------

static TRUST: Mutex<Option<(Instant, bool)>> = Mutex::new(None);

/// Whether this process may use Accessibility (System Settings > Privacy & Security >
/// Accessibility). Asked at most once a second (the answer is kept that long), from any thread;
/// it never prompts. The spot finder reads nothing without it.
pub fn trusted() -> bool {
    let mut kept = TRUST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((at, answer)) = *kept {
        if at.elapsed() < TRUST_EVERY {
            return answer;
        }
    }
    // SAFETY: a plain query of this process's permission.
    let answer = unsafe { objc2_application_services::AXIsProcessTrusted() };
    *kept = Some((Instant::now(), answer));
    answer
}

// ---------- the watcher's side ----------

/// The latest numbers (`Looker::log_stats`), taken by `take_stats` for the debug log.
static STATS: Mutex<Option<serde_json::Value>> = Mutex::new(None);

/// What looking into apps cost in the last 10 s and what it found per window, once.
pub fn take_stats() -> Option<serde_json::Value> {
    STATS.lock().unwrap_or_else(|e| e.into_inner()).take()
}

/// Finds spots on its own thread while it lives; dropping it stops and joins the thread.
pub(super) struct Apps {
    shared: Arc<Shared>,
    control: AppsControl,
    thread: Option<JoinHandle<()>>,
}

struct Shared {
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    stop: bool,
    /// The latest snapshot from the watcher (its own spots left out).
    snapshot: Option<Arc<Snapshot>>,
    found: Arc<Found>,
    /// The thread's run loop, to wake it when it should stop.
    waker: Option<Waker>,
}

/// A run loop another thread may stop (CFRunLoopStop is thread-safe).
struct Waker(CFRetained<CFRunLoop>);
// SAFETY: only `stop` is called from other threads, which Core Foundation allows.
unsafe impl Send for Waker {}

/// What was found, as the watcher places it.
#[derive(Default, PartialEq)]
struct Found {
    /// Per window: its spots and where it was when they were found.
    windows: HashMap<u64, Placed>,
    desktop: Vec<Spot>,
    /// The Dock while it shows or slides: its frame, and its icons while it holds still.
    dock: Option<(Rect, Vec<Spot>)>,
}

#[derive(Clone, PartialEq)]
struct Placed {
    at: Rect,
    spots: Vec<Spot>,
}

impl Apps {
    /// Starts looking; `changed` is called on the thread whenever what was found changed.
    pub(super) fn start(parts: AppParts, control: AppsControl, changed: impl Fn() + Send + 'static) -> Apps {
        let shared = Arc::new(Shared { state: Mutex::new(State::default()) });
        let (inner, pace) = (Arc::clone(&shared), control.clone());
        let thread = thread::Builder::new()
            .name("companions-apps".into())
            .spawn(move || run(inner, parts, pace, Box::new(changed)))
            .ok();
        // The user's switches changed: the thread follows at once (it stops waiting).
        let weak = Arc::downgrade(&shared);
        control.set_waker(Some(Box::new(move || {
            if let Some(shared) = weak.upgrade() {
                shared.wake();
            }
        })));
        Apps { shared, control, thread }
    }

    /// The latest windows and taskbars, for the thread to look into.
    pub(super) fn see(&self, snapshot: &Snapshot) {
        let mut snap = snapshot.clone();
        snap.spots.clear();
        self.shared.lock().snapshot = Some(Arc::new(snap));
    }

    /// Puts into the snapshot the spots as `spots::choose` keeps them: those of its windows
    /// moved with them (a window that changed size has none until it was looked at again), the
    /// desktop's and the Dock's; and the Dock's frame while a Dock that hides itself shows or slides.
    pub(super) fn place(&self, snapshot: &mut Snapshot) {
        let found = Arc::clone(&self.shared.lock().found);
        place(&found, snapshot, &self.control.rules());
    }
}

/// `Apps::place` (pure, for the tests).
fn place(found: &Found, snapshot: &mut Snapshot, rules: &SpotRules) {
    let mut out = Vec::new();
    for w in &snapshot.windows {
        let Some(p) = found.windows.get(&w.id) else { continue };
        if p.at.width() != w.bounds.width() || p.at.height() != w.bounds.height() {
            continue;
        }
        let (dx, dy) = (w.bounds.left - p.at.left, w.bounds.top - p.at.top);
        out.extend(p.spots.iter().map(|s| moved(s, dx, dy)));
    }
    if let Some((frame, spots)) = &found.dock {
        if let Some(bar) = snapshot.taskbars.iter_mut().find(|t| t.id == DOCK_ID) {
            if bar.auto_hide {
                bar.bounds = *frame;
            }
            out.extend(spots.iter().map(|s| Spot { on: On::Taskbar(bar.id), ..s.clone() }));
        }
    }
    out.extend(found.desktop.iter().cloned());
    snapshot.spots = choose(out, rules);
}

impl Drop for Apps {
    fn drop(&mut self) {
        self.control.set_waker(None);
        self.shared.lock().stop = true;
        self.shared.wake();
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Stops the thread's wait (if it is waiting; else its next wait is at most a tick).
    fn wake(&self) {
        if let Some(w) = &self.lock().waker {
            w.0.stop();
        }
    }
}

fn moved(s: &Spot, dx: i32, dy: i32) -> Spot {
    let mut s = s.clone();
    s.x1 += dx;
    s.x2 += dx;
    s.y += dy;
    s.bar = s.bar.map(|b| shift(&b, dx, dy));
    s
}

fn shift(r: &Rect, dx: i32, dy: i32) -> Rect {
    Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy)
}

// ---------- the thread ----------

fn run(shared: Arc<Shared>, parts: AppParts, control: AppsControl, changed: Box<dyn Fn() + Send>) {
    ax::set_default_timeout();
    let Some(run_loop) = CFRunLoop::current() else { return };
    // A timer that never fires keeps the run loop waiting (a run loop without sources returns
    // at once) while no app is observed.
    // SAFETY: a one-shot timer far in the future with a callback that does nothing.
    let keep = unsafe { CFRunLoopTimer::new(None, CFAbsoluteTimeGetCurrent() + 1e9, 0.0, 0, 0, Some(nothing), std::ptr::null_mut()) };
    if let Some(keep) = &keep {
        // SAFETY: reading CoreFoundation's mode constant.
        run_loop.add_timer(Some(keep), unsafe { kCFRunLoopDefaultMode });
    }
    shared.lock().waker = Some(Waker(run_loop));
    let mut looker = Looker::new(parts, control);
    let mut published = Arc::new(Found::default());
    let mut last_pass: Option<Instant> = None;
    loop {
        let tick = if looker.off { TICK_OFF } else { TICK };
        if let Some(t) = last_pass {
            // Until the next tick, or until an app says something.
            run_loop_for((t + tick).saturating_duration_since(Instant::now()), true);
            if shared.lock().stop {
                return;
            }
            // The rest of a burst comes with it.
            let since = t.elapsed();
            if since < MIN_PASS {
                run_loop_for(MIN_PASS - since, false);
            }
        }
        let snapshot = {
            let st = shared.lock();
            if st.stop {
                return;
            }
            st.snapshot.clone()
        };
        last_pass = Some(Instant::now());
        let heard = observe::take_heard();
        objc2::rc::autoreleasepool(|_| looker.step(snapshot.as_deref(), &heard));
        let found = Arc::new(snapshot.as_deref().map(|s| looker.found(s)).unwrap_or_default());
        if found != published {
            published = Arc::clone(&found);
            shared.lock().found = found;
            changed();
        }
        looker.log_stats();
    }
}

unsafe extern "C-unwind" fn nothing(_: *mut CFRunLoopTimer, _: *mut std::ffi::c_void) {}

/// Runs this thread's run loop (apps' notifications) for up to `wait`; with `until_heard` it
/// returns after the first one.
fn run_loop_for(wait: Duration, until_heard: bool) {
    if wait.is_zero() {
        return;
    }
    let started = Instant::now();
    // SAFETY: reading CoreFoundation's mode constant.
    let r = CFRunLoop::run_in_mode(unsafe { kCFRunLoopDefaultMode }, wait.as_secs_f64(), until_heard);
    if r == CFRunLoopRunResult::Finished {
        // No source at all (the keep-alive timer is missing): wait plainly.
        thread::sleep(wait.saturating_sub(started.elapsed()));
    }
}

/// What the thread keeps about one app between looks.
struct App {
    element: Element,
    program: Program,
    /// Its window elements by CGWindowID, as last listed.
    windows: HashMap<u32, Element>,
    listed: Option<Instant>,
    /// Left alone until then (it failed or was slow), and how often in a row.
    rest_until: Option<Instant>,
    strikes: u32,
    /// Heard while one of its windows has text that is read (`observed`: tried since).
    observer: Option<Observer>,
    observed: bool,
}

impl App {
    fn new(pid: u32, program: Program) -> App {
        App {
            element: ax::application(pid),
            program,
            windows: HashMap::new(),
            listed: None,
            rest_until: None,
            strikes: 0,
            observer: None,
            observed: false,
        }
    }

    /// The element of the window with this CGWindowID: from the last list, else from a new one
    /// (at most every `LIST_AGAIN`), keeping only windows on screen (`on_screen`). None when
    /// Accessibility doesn't list it.
    fn window(&mut self, id: u32, on_screen: &HashSet<u64>, now: Instant) -> Result<Option<Element>, AXError> {
        if let Some(e) = self.windows.get(&id) {
            return Ok(Some(e.clone()));
        }
        if !due(self.listed, LIST_AGAIN, now) {
            return Ok(None);
        }
        self.listed = Some(now);
        let list = ax::attr(&self.element, ax::Name::Windows)?;
        self.windows = matched(ax::elements(Some(&list)).into_iter().map(|w| (ax::window_id(&w), w)), on_screen);
        Ok(self.windows.get(&id).cloned())
    }

    /// Left alone for a while after a failure or a slow look, longer each time in a row.
    fn strike(&mut self) {
        self.strikes = self.strikes.saturating_add(1);
        self.rest_until = Some(Instant::now() + backoff(self.strikes));
    }
}

/// An app's window elements by CGWindowID, only those on screen in the snapshot: Accessibility
/// also lists windows in other Stage Manager stages and Spaces, and a window it can't name.
fn matched<T>(windows: impl IntoIterator<Item = (Option<u32>, T)>, on_screen: &HashSet<u64>) -> HashMap<u32, T> {
    windows.into_iter().filter_map(|(id, w)| id.filter(|id| on_screen.contains(&(*id as u64))).map(|id| (id, w))).collect()
}

/// What the thread keeps about one window between looks.
struct Seen {
    pid: u32,
    at: Rect,
    controls: Vec<Spot>,
    lines: Vec<Spot>,
    docs: Vec<Doc>,
    looked: Option<Instant>,
    /// Looks so far: a new window is looked at again soon.
    looks: u32,
    read: Option<Instant>,
    /// The last walk stopped early; web areas it met and didn't enter.
    cut_short: bool,
    web: u32,
}

/// A text view whose visible lines are read again and again.
struct Doc {
    element: Element,
    id: u64,
    /// Its whole frame (newlines reach its right side) and the part of it that shows.
    area: Rect,
    shown: Rect,
    glance: Option<text::Glance>,
    /// The visible lines (to tell a scroll from typing), the ids' generation, the seats.
    lines: Vec<Rect>,
    generation: u32,
    seats: Vec<Spot>,
    /// Every line is as wide as the text (a terminal's rows): not read again until the window
    /// is looked at again.
    full_rows: bool,
}

impl Doc {
    /// Moved with its window. (The glance is relative to the window already.)
    fn shift(&mut self, dx: i32, dy: i32) {
        if dx == 0 && dy == 0 {
            return;
        }
        self.area = shift(&self.area, dx, dy);
        self.shown = shift(&self.shown, dx, dy);
        self.lines = self.lines.iter().map(|r| shift(r, dx, dy)).collect();
        self.seats = self.seats.iter().map(|s| moved(s, dx, dy)).collect();
    }
}

/// Numbers for the debug log.
#[derive(Default)]
struct Stats {
    looks: u32,
    reads: u32,
    failures: u32,
    dock_looks: u32,
    desktop_looks: u32,
}

struct Looker {
    parts: AppParts,
    control: AppsControl,
    apps: HashMap<u32, App>,
    /// Which app each process on screen is (asked once per process).
    programs: HashMap<u32, Program>,
    seen: HashMap<u64, Seen>,
    /// The windows on screen in the snapshot of this pass.
    on_screen: HashSet<u64>,
    /// Finder (desktop icons) and the Dock, found by bundle id.
    finder: Option<(u32, Element, Program)>,
    finder_sought: Option<Instant>,
    desktop: Vec<Spot>,
    desktop_looked: Option<Instant>,
    desktop_checked: Option<Instant>,
    desktop_shown: bool,
    /// Finder's desktop icon windows (CGWindowIDs), for the on-screen check.
    icon_windows: Vec<u32>,
    dock: Option<Dock>,
    dock_sought: Option<Instant>,
    /// The user's switches as last followed.
    rules: SpotRules,
    /// Whether the last pass was told not to look, or had no permission; whether it was told
    /// (the permission isn't asked then).
    off: bool,
    paused: bool,
    trusted: bool,
    stats: Stats,
    stats_since: Instant,
}

impl Looker {
    fn new(parts: AppParts, control: AppsControl) -> Looker {
        Looker {
            parts,
            control,
            apps: HashMap::new(),
            programs: HashMap::new(),
            seen: HashMap::new(),
            on_screen: HashSet::new(),
            finder: None,
            finder_sought: None,
            desktop: Vec::new(),
            desktop_looked: None,
            desktop_checked: None,
            desktop_shown: false,
            icon_windows: Vec::new(),
            dock: None,
            dock_sought: None,
            rules: SpotRules::default(),
            off: false,
            paused: false,
            trusted: false,
            stats: Stats::default(),
            stats_since: Instant::now(),
        }
    }

    /// One pass: nothing while the app says so or without the permission; else the foreground
    /// window first, then the windows behind, the desktop and the Dock, while the budget lasts.
    fn step(&mut self, snapshot: Option<&Snapshot>, heard: &[(u32, Heard)]) {
        // The user's switches first, also while nothing is looked at: what they switched off
        // is gone from the next snapshot.
        self.follow(self.control.rules());
        // Nothing is looked at while nobody watches or everything is switched off (not even the
        // permission); coming back, everything is looked at afresh (windows may have changed
        // meanwhile).
        let Some(cadence) = Cadence::at(self.control.pace()).filter(|_| !self.rules.nowhere()) else {
            if !self.off {
                self.quiet();
            }
            (self.off, self.paused) = (true, true);
            return;
        };
        self.paused = false;
        if !trusted() {
            if self.trusted || !self.off {
                self.forget();
            }
            (self.trusted, self.off) = (false, true);
            return;
        }
        self.trusted = true;
        if std::mem::take(&mut self.off) {
            for s in self.seen.values_mut() {
                (s.looked, s.read) = (None, None);
            }
            (self.desktop_looked, self.desktop_checked) = (None, None);
            if let Some(d) = &mut self.dock {
                d.looked = None;
                d.observe();
            }
        }
        let Some(snapshot) = snapshot else { return };
        self.pass(snapshot, heard, &cadence);
    }

    /// The user's switches changed: what was switched off is forgotten (no spots, no elements of
    /// it kept, no notifications), what was switched on is due at once.
    fn follow(&mut self, rules: SpotRules) {
        if rules == self.rules {
            return;
        }
        let was = std::mem::replace(&mut self.rules, rules);
        let rules = &self.rules;
        if !rules.icons {
            self.desktop.clear();
            self.desktop_shown = false;
        } else if !was.icons {
            (self.desktop_looked, self.desktop_checked) = (None, None);
        }
        if !rules.taskbar {
            self.dock = None;
        } else if !was.taskbar {
            self.dock_sought = None;
        }
        // Apps switched off (or all of them): their windows and elements go; the rest are
        // looked at as they come.
        self.apps.retain(|_, a| rules.app_on(&a.program.bundle));
        let apps = &self.apps;
        self.seen.retain(|_, s| apps.contains_key(&s.pid));
    }

    /// The app a process is (its bundle id and name), asked once while it is on screen.
    fn program(&mut self, pid: u32) -> &Program {
        self.programs.entry(pid).or_insert_with(|| ax::program(pid, || super::list::exe_name(pid)))
    }

    /// Nobody watches: no notifications either until they do.
    fn quiet(&mut self) {
        for app in self.apps.values_mut() {
            (app.observer, app.observed) = (None, false);
        }
        if let Some(d) = &mut self.dock {
            d.unobserve();
        }
    }

    /// No permission (revoked, or not yet given): everything found and every element goes.
    fn forget(&mut self) {
        self.apps.clear();
        self.seen.clear();
        (self.finder, self.dock) = (None, None);
        self.desktop.clear();
        self.desktop_shown = false;
    }

    fn pass(&mut self, snapshot: &Snapshot, heard: &[(u32, Heard)], cadence: &Cadence) {
        let started = Instant::now();
        self.on_screen = snapshot.windows.iter().map(|w| w.id).collect();
        let alive = &self.on_screen;
        self.seen.retain(|id, _| alive.contains(id));
        let pids: HashSet<u32> = snapshot.windows.iter().map(|w| w.pid).collect();
        self.apps.retain(|pid, _| pids.contains(pid));
        self.programs.retain(|pid, _| pids.contains(pid));
        for app in self.apps.values_mut() {
            app.windows.retain(|id, _| alive.contains(&(*id as u64)));
        }
        let rules = self.rules.clone();
        let changed: HashSet<u32> = heard.iter().filter(|(_, h)| *h == Heard::Changed).map(|(pid, _)| *pid).collect();

        if (self.parts.controls || self.parts.text) && rules.apps && ax::can_match_windows() {
            // Windows of apps switched off are passed over by their process alone (its bundle
            // id; no Accessibility), and leave their turn to the others.
            let mut off: HashSet<u32> = HashSet::new();
            if rules.some_apps_off() {
                for pid in pids {
                    if !rules.app_on(&self.program(pid).bundle) {
                        off.insert(pid);
                    }
                }
            }
            for w in order(snapshot, BACK_WINDOWS, |w| !off.contains(&w.pid)) {
                if started.elapsed() >= BUDGET {
                    break;
                }
                let front = Some(w.id) == snapshot.foreground;
                self.window(w, front, changed.contains(&w.pid), cadence);
            }
        }
        self.observe_text();
        if self.parts.desktop && rules.icons {
            self.desktop(snapshot, cadence, started);
        }
        if self.parts.taskbar && rules.taskbar {
            self.dock(snapshot, heard, cadence);
        }
    }

    /// Looks into one window when it is due: its controls now and then, its text more often.
    fn window(&mut self, w: &AppWindow, front: bool, changed: bool, cadence: &Cadence) {
        let now = Instant::now();
        let program = self.program(w.pid).clone();
        let app = self.apps.entry(w.pid).or_insert_with(|| App::new(w.pid, program));
        if app.rest_until.is_some_and(|t| now < t) {
            return;
        }
        let seen = self.seen.entry(w.id).or_insert_with(|| Seen {
            pid: w.pid,
            at: w.bounds,
            controls: Vec::new(),
            lines: Vec::new(),
            docs: Vec::new(),
            looked: None,
            looks: 0,
            read: None,
            cut_short: false,
            web: 0,
        });
        let resized = seen.at.width() != w.bounds.width() || seen.at.height() != w.bounds.height();
        let (controls_every, text_every) = if front { (cadence.front_controls, cadence.front_text) } else { (cadence.back_controls, cadence.back_text) };
        let settling = seen.looks == 1 && due(seen.looked, SETTLE, now);
        let look = resized || settling || due(seen.looked, controls_every, now);
        let read = seen.docs.iter().any(|d| !d.full_rows)
            && (due(seen.read, text_every, now) || (changed && due(seen.read, cadence.nudge_text, now)));
        if look {
            self.look(w);
        } else if read {
            self.read(w, changed, false);
        }
    }

    /// The window's elements in one walk: its fields and its text views.
    fn look(&mut self, w: &AppWindow) {
        let t0 = Instant::now();
        let parts = self.parts;
        let Some(app) = self.apps.get_mut(&w.pid) else { return };
        let result = match app.window(w.id as u32, &self.on_screen, t0) {
            Ok(Some(window)) => controls::walk(&window, &w.bounds).map(Some),
            Ok(None) => Ok(None),
            Err(e) => Err(e),
        };
        let took = t0.elapsed();
        self.stats.looks += 1;
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        // A window's first look is often slow (the connection to its app is made, it is still
        // opening): only later ones count as slow.
        let first = seen.looked.is_none();
        seen.looked = Some(Instant::now());
        seen.looks = seen.looks.saturating_add(1);
        let (dx, dy) = (w.bounds.left - seen.at.left, w.bounds.top - seen.at.top);
        let resized = seen.at.width() != w.bounds.width() || seen.at.height() != w.bounds.height();
        seen.at = w.bounds;
        let walk = match result {
            Ok(Some(walk)) => walk,
            other => {
                // Not listed (another stage, a panel), gone, or the app didn't answer: nothing.
                if let Err(e) = other {
                    self.stats.failures += 1;
                    if ax::timed_out(e) {
                        app.strike();
                    } else {
                        app.windows.remove(&(w.id as u32));
                    }
                }
                seen.controls.clear();
                seen.lines.clear();
                seen.docs.clear();
                return;
            }
        };
        if took > SLOW && !first {
            app.strike();
        } else {
            app.strikes = 0;
        }
        (seen.cut_short, seen.web) = (walk.cut_short, walk.web);
        seen.controls = if parts.controls { controls::field_spots(&walk.els, &w.bounds, S, &app.program) } else { Vec::new() };
        let mut docs = Vec::new();
        if parts.text && !text::terminal(&app.program.bundle) {
            for (i, shown) in controls::documents(&walk.els, &w.bounds, S) {
                let e = &walk.els[i];
                let (Some(element), Some(area)) = (e.element.clone(), e.rect) else { continue };
                let old = seen.docs.iter().position(|d| d.id == e.id).map(|k| seen.docs.swap_remove(k)).map(|mut d| {
                    d.shift(dx, dy);
                    d
                });
                docs.push(match old {
                    // The same text view where it was: its glance says whether its lines changed.
                    Some(d) if !resized && !d.full_rows && d.area == area && d.shown == shown => Doc { element, ..d },
                    // Read once more (a text view that moved or changed, a terminal's rows).
                    Some(d) => Doc { element, area, shown, glance: None, seats: Vec::new(), full_rows: false, ..d },
                    None => Doc { element, id: e.id, area, shown, glance: None, lines: Vec::new(), generation: 0, seats: Vec::new(), full_rows: false },
                });
            }
        }
        seen.docs = docs;
        if seen.docs.is_empty() {
            seen.lines.clear();
        } else {
            self.read(w, false, first);
        }
    }

    /// The text views' visible lines: a glance first, the lines when something changed.
    fn read(&mut self, w: &AppWindow, changed: bool, first: bool) {
        let t0 = Instant::now();
        let Some(app) = self.apps.get_mut(&w.pid) else { return };
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        // Everything of a window is kept relative to where it is now (it may have moved).
        let (dx, dy) = (w.bounds.left - seen.at.left, w.bounds.top - seen.at.top);
        if dx != 0 || dy != 0 {
            seen.controls = seen.controls.iter().map(|s| moved(s, dx, dy)).collect();
            for d in seen.docs.iter_mut() {
                d.shift(dx, dy);
            }
            seen.at = w.bounds;
        }
        let mut failed: Option<AXError> = None;
        let mut spots = Vec::new();
        for (k, doc) in seen.docs.iter_mut().enumerate() {
            if doc.full_rows {
                continue;
            }
            match text::glance(&doc.element, &w.bounds) {
                Ok(g) if !changed && doc.glance == Some(g) => {
                    spots.extend(doc.seats.iter().cloned());
                    continue;
                }
                Ok(g) => doc.glance = Some(g),
                Err(e) => {
                    failed = Some(e);
                    continue;
                }
            }
            let rects = match text::lines(&doc.element, &doc.area) {
                Ok(r) => r,
                Err(e) => {
                    failed = Some(e);
                    continue;
                }
            };
            let lines = merge_lines(&rects, &doc.shown);
            if scrolled(&doc.lines, &lines) {
                doc.generation = doc.generation.wrapping_add(1);
            }
            doc.lines = lines;
            doc.full_rows = full_rows(&doc.lines, &doc.shown);
            doc.seats = if doc.full_rows {
                Vec::new()
            } else {
                line_seats(&doc.lines, &doc.shown, S, k, doc.generation, (&app.program.bundle, &app.program.name))
            };
            spots.extend(doc.seats.iter().cloned());
        }
        seen.read = Some(Instant::now());
        seen.lines = spots;
        let took = t0.elapsed();
        if let Some(e) = failed {
            self.stats.failures += 1;
            if ax::timed_out(e) {
                app.strike();
            } else {
                // A text view that went away: the next look finds what is there now.
                seen.looked = None;
            }
        } else if took > SLOW && !first {
            app.strike();
        }
        self.stats.reads += 1;
    }

    /// An app is heard while one of its windows has text that is read (typing and scrolling
    /// say "read again"); otherwise not at all.
    fn observe_text(&mut self) {
        let wanted: HashSet<u32> = self.seen.values().filter(|s| s.docs.iter().any(|d| !d.full_rows)).map(|s| s.pid).collect();
        for (pid, app) in self.apps.iter_mut() {
            if !wanted.contains(pid) {
                (app.observer, app.observed) = (None, false);
            } else if !app.observed {
                app.observer = Observer::new(*pid, &app.element, &[Heard::Changed]);
                app.observed = true;
            }
        }
    }

    /// Desktop icons, while no setting hides them, Finder's desktop window is on screen and some
    /// of the desktop shows.
    fn desktop(&mut self, snapshot: &Snapshot, cadence: &Cadence, started: Instant) {
        let now = Instant::now();
        let k = factor(self.control.pace());
        if due(self.desktop_checked, DESKTOP_GATE * k, now) {
            self.desktop_checked = Some(now);
            // A setting (Stage Manager's) can hide them while Finder's window stays on screen.
            let shown = match self.finder(now) {
                Some(pid) => {
                    icons_always()
                        || (!super::display::desktop_icons_hidden()
                            && super::list::desktop_icons_shown(pid, &mut self.icon_windows)
                            && desktop_shows(snapshot))
                }
                None => false,
            };
            if shown && !self.desktop_shown {
                self.desktop_looked = None; // coming back into view: at once
            }
            self.desktop_shown = shown;
        }
        if !self.desktop_shown {
            self.desktop.clear();
            return;
        }
        if started.elapsed() >= BUDGET || !due(self.desktop_looked, cadence.desktop, now) {
            return;
        }
        self.desktop_looked = Some(now);
        let Some((_, element, program)) = &self.finder else { return };
        self.stats.desktop_looks += 1;
        match icons::pictures(element) {
            Ok(pictures) => self.desktop = icons::icon_spots(&pictures, S, program),
            Err(e) => {
                self.stats.failures += 1;
                self.desktop.clear();
                if !ax::timed_out(e) {
                    self.finder = None; // Finder restarted: found again
                }
            }
        }
    }

    /// Finder's pid (its element kept), looked for again at most every `FIND_AGAIN`.
    fn finder(&mut self, now: Instant) -> Option<u32> {
        if self.finder.is_none() && due(self.finder_sought, FIND_AGAIN, now) {
            self.finder_sought = Some(now);
            self.icon_windows.clear();
            self.finder = ax::pid_of(icons::FINDER).map(|pid| (pid, ax::application(pid), ax::program(pid, String::new)));
        }
        self.finder.as_ref().map(|(pid, ..)| *pid)
    }

    /// The Dock's icons, while it shows.
    fn dock(&mut self, snapshot: &Snapshot, heard: &[(u32, Heard)], cadence: &Cadence) {
        let now = Instant::now();
        let Some(bar) = snapshot.taskbars.iter().find(|t| t.id == DOCK_ID) else { return };
        if self.dock.is_none() && due(self.dock_sought, FIND_AGAIN, now) {
            self.dock_sought = Some(now);
            self.dock = ax::pid_of(dock::BUNDLE).map(Dock::new);
            if let Some(d) = &mut self.dock {
                d.observe();
            }
        }
        let Some(dock) = &mut self.dock else { return };
        let mut poke = false;
        for (pid, h) in heard {
            if *pid == dock.pid {
                match h {
                    Heard::Items => dock.items_changed(),
                    Heard::Shown => poke = true,
                    Heard::Changed => {}
                }
            }
        }
        // While it slides, every pass; else now and then (a Dock that stays up changes only
        // when items come or go, which it says).
        let every = match dock.state {
            Shows::Sliding(_) => Duration::ZERO,
            _ if bar.auto_hide => DOCK_IDLE * factor(self.control.pace()),
            _ => cadence.taskbar,
        };
        if !poke && !due(dock.looked, every, now) {
            return;
        }
        let screens: Vec<Rect> = snapshot.monitors.iter().map(|m| m.bounds).collect();
        self.stats.dock_looks += 1;
        if let Err(e) = dock.look(&screens) {
            self.stats.failures += 1;
            dock.state = Shows::Hidden;
            if !ax::timed_out(e) && ax::pid_of(dock::BUNDLE) != Some(dock.pid) {
                self.dock = None; // the Dock restarted: found again
            }
        }
    }

    fn found(&self, snapshot: &Snapshot) -> Found {
        let mut windows = HashMap::new();
        for w in &snapshot.windows {
            let Some(seen) = self.seen.get(&w.id) else { continue };
            if seen.controls.is_empty() && seen.lines.is_empty() {
                continue;
            }
            let spots = seen.controls.iter().chain(&seen.lines).map(|s| Spot { on: On::Window(w.id), ..s.clone() }).collect();
            windows.insert(w.id, Placed { at: seen.at, spots });
        }
        let dock = self.dock.as_ref().and_then(|d| match d.state {
            Shows::Shown(frame) | Shows::Sliding(Some(frame)) => Some((frame, d.spots(S))),
            _ => None,
        });
        Found { windows, desktop: self.desktop.clone(), dock }
    }

    /// Every 10 s: what the last 10 s cost and what each window has, for the debug log.
    fn log_stats(&mut self) {
        let span = self.stats_since.elapsed();
        if span < Duration::from_secs(10) {
            return;
        }
        let now = Instant::now();
        let tally = ax::take_tally();
        let windows: Vec<serde_json::Value> = self
            .seen
            .values()
            .map(|s| {
                let app = self.apps.get(&s.pid);
                serde_json::json!({
                    "app": app.map(|a| a.program.bundle.as_str()), "controls": s.controls.len(), "lines": s.lines.len(),
                    "docs": s.docs.len(), "cut_short": s.cut_short, "web_areas": s.web,
                })
            })
            .collect();
        let resting: Vec<&str> =
            self.apps.values().filter(|a| a.rest_until.is_some_and(|t| t > now)).map(|a| a.program.bundle.as_str()).collect();
        let ms = |d: Duration| (d.as_secs_f64() * 1e4).round() / 10.0;
        let dock = self.dock.as_ref().map(|d| match d.state {
            Shows::Hidden => "hidden",
            Shows::Sliding(_) => "sliding",
            Shows::Shown(_) => "shown",
        });
        let entry = serde_json::json!({
            "kind": "apps", "ms": span.as_millis() as u64, "pace": self.control.pace(), "rules": self.rules, "trusted": (!self.paused).then_some(self.trusted),
            "calls": tally.calls, "ax_ms": ms(tally.time), "slowest_ms": ms(tally.slowest), "timeouts": tally.timeouts,
            "looks": self.stats.looks, "reads": self.stats.reads, "failures": self.stats.failures,
            "dock_looks": self.stats.dock_looks, "desktop_looks": self.stats.desktop_looks,
            "desktop": self.desktop.len(), "desktop_shown": self.desktop_shown, "dock": dock, "resting": resting,
            "windows": windows,
        });
        *STATS.lock().unwrap_or_else(|e| e.into_inner()) = Some(entry);
        self.stats = Stats::default();
        self.stats_since = Instant::now();
    }
}

fn due(last: Option<Instant>, every: Duration, now: Instant) -> bool {
    last.is_none_or(|t| now.duration_since(t) >= every)
}

/// How much slower than on the mains: 2 on battery, 3 with energy saver (as `Cadence::at`).
fn factor(pace: AppsPace) -> u32 {
    match pace {
        AppsPace::Battery => 2,
        AppsPace::Saver => 3,
        AppsPace::Off | AppsPace::Mains => 1,
    }
}

/// The foreground window, then up to `back` windows behind it that show the most, of those
/// `allowed` (the same as the Windows finder's; both could move to `spots.rs`).
/// Our own settings window is among a snapshot's windows but is never looked into: its top is its
/// only place, and it isn't an app in the list of where companions go.
fn order(snapshot: &Snapshot, back: usize, allowed: impl Fn(&AppWindow) -> bool) -> Vec<&AppWindow> {
    let own = std::process::id();
    let allowed = |w: &AppWindow| w.pid != own && allowed(w);
    let mut out: Vec<&AppWindow> = snapshot.windows.iter().filter(|w| Some(w.id) == snapshot.foreground && allowed(w)).collect();
    let mut rest: Vec<(&AppWindow, i64)> = snapshot
        .windows
        .iter()
        .filter(|w| Some(w.id) != snapshot.foreground && allowed(w))
        .map(|w| (w, shown_area(w, &snapshot.windows)))
        .filter(|(_, a)| *a > 0)
        .collect();
    rest.sort_by(|a, b| b.1.cmp(&a.1));
    out.extend(rest.into_iter().take(back).map(|(w, _)| w));
    out
}

/// Roughly how much of a window shows (a grid of points not under a window in front).
fn shown_area(w: &AppWindow, windows: &[AppWindow]) -> i64 {
    let front: Vec<&Rect> = windows.iter().filter(|o| o.z > w.z).map(|o| &o.bounds).collect();
    let mut shown = 0;
    for i in 0..8 {
        for j in 0..8 {
            let x = w.bounds.left + (w.bounds.width() * (2 * i + 1)) / 16;
            let y = w.bounds.top + (w.bounds.height() * (2 * j + 1)) / 16;
            if !front.iter().any(|r| x >= r.left && x < r.right && y >= r.top && y < r.bottom) {
                shown += 1;
            }
        }
    }
    shown * (w.bounds.width() as i64 * w.bounds.height() as i64) / 64
}

/// Whether any of the desktop shows (not every monitor's work area covered by a window).
fn desktop_shows(snapshot: &Snapshot) -> bool {
    snapshot.monitors.iter().any(|m| !snapshot.windows.iter().any(|w| w.bounds.contains(&m.work)))
}

/// Test switch `COMPANIONS_DEBUG_APPS_ICONS=always`: read the desktop's icons even where they
/// don't show (Stage Manager, windows over them; the engine still keeps companions off what is
/// hidden), to try them on a desktop in use.
fn icons_always() -> bool {
    static ALWAYS: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ALWAYS.get_or_init(|| std::env::var("COMPANIONS_DEBUG_APPS_ICONS").is_ok_and(|v| v.trim() == "always"))
}

#[cfg(test)]
mod tests;
