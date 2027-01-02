//! macOS: spots inside apps, on desktop icons and on the Dock through the Accessibility API
//! (`system/mod.rs` documents `Spot`; `spots.rs` decides which are kept and how often to look).
//!
//! Everything runs on a thread of its own with its own run loop: each call waits on the other
//! app's main thread and gives up after a quarter of a second (`ax::TIMEOUT_SECONDS`); an app
//! that fails or is slow is left alone for a while, longer each time (`spots::backoff`, per app,
//! as every call to it waits on the same thread); each wake-up spends a bounded time, the
//! foreground window first, and a walk stops at 1,500 elements or 30 ms (it goes on with the next
//! pass, up to 150 ms in all). The run loop delivers
//! the notifications of the apps whose text is read (typing, the caret, scroll bars), of the window
//! whose page is read (that it has another title) and of the
//! Dock (items, showing and hiding), debounced to one pass every 50 ms at most. Nothing is read
//! without the Accessibility permission (`trusted`, asked once a second: granted while the app
//! runs, it starts; revoked, it stops and forgets), and nothing at all while the app says so
//! (`AppsControl`: nobody on screen, paused, locked, asleep, display off); less often on battery.
//!
//! - Windows are those on screen in the snapshot (CoreGraphics). An app's window elements are
//!   matched to them by CGWindowID (`ax::window_id`): Accessibility lists windows of other Stage
//!   Manager stages too (and `AXFocusedWindow` gives a believable frame for them), so it never
//!   decides what shows.
//! - The window in front and those behind it that show a third or more are read for every free edge
//!   and the lines by hand, the others behind it for their fields only. A window that moves or
//!   changes its size isn't read before it holds still; until then it keeps what is known of it. After a change of size it is
//!   read again soon, and nobody comes down on a place in it before two reads have found it (`Refit`).
//! - What a window shows of the web is read by `page.rs`, only while the window is in front and the
//!   app's pages are on: at most once a second, not while the page moves (`spots::page_step`). The
//!   places in it are gone when the window isn't in front any more, when it shows another tab (`tab.rs`),
//!   and while its app is left alone.
//! - `controls.rs`: the walk, and what its elements are for the shared rules; `text.rs`: lines of text; `icons.rs`: desktop icons;
//!   `pictures.rs`, `address.rs`, `head.rs`: how wide and high the pictures on the desktop are, on a thread of their own;
//!   `dock.rs`: the Dock's icons; `ax.rs`: the calls; `observe.rs`: notifications.
//!
//! Spots on a window are kept relative to where it was when they were found, so they move with
//! it at once (`Apps::place`); a window that changes size has none until it is looked at again.
//! While a Dock that hides itself shows, its taskbar takes the Dock's real frame (the snapshot
//! can't know it), so the Dock hides what is behind it and its icons are in front.

mod address;
mod ax;
mod controls;
mod dock;
mod head;
mod icons;
mod observe;
mod page;
mod pictures;
mod tab;
mod text;

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use objc2_application_services::AXError;
use objc2_core_foundation::{kCFRunLoopDefaultMode, CFAbsoluteTimeGetCurrent, CFRetained, CFRunLoop, CFRunLoopRunResult, CFRunLoopTimer};

use super::super::covered::Cover;
use super::super::lines;
use super::super::programs;
use super::super::spots::{
    backoff, choose, join_page, page_step, shows_a_third, window_spots, Allowance, AppsControl, Cadence, Find, Measure, PageStep, Part, Scroll, SpotRules,
    READS,
};
use super::super::{AppParts, AppWindow, Engine, Hold, On, OnDesktop, Rect, Slide, Snapshot, Spot, SpotKind, WebWindow, DEFAULT_SIZE};
use super::desktop_folder::{desktop_folder, Access};
use super::DOCK_ID;
use self::ax::{Application, Element, Name, Program};
use self::controls::{Depth, Turn, Walk};
use self::dock::{Dock, Shows};
use self::icons::InSight;
use self::observe::{Heard, Observer};
use self::page::{Area, Asking, Glance, Watched, Web};
use self::pictures::Pictures;
use self::tab::Tab;
pub use self::pictures::try_one as try_one_picture;

/// Points per pixel of a companion at the default size: a Mac's desktop units are points and
/// its overlays' logical pixels too (`Monitor::scale` 1).
const S: f64 = DEFAULT_SIZE;
/// The thread looks at least this often to see what is due (less often while it may not look, every `MIN_PASS` while
/// a Dock that hides itself shows or may come out).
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
/// A window that changed its size is read again this soon after the first read of it as it is now, and once more when the two found
/// different places: its frame holds still before its app has laid out all that is in it.
const REFIT: Duration = Duration::from_millis(300);
const REFIT_READS: u32 = 3;
/// Windows behind the foreground one that are looked into (those showing the most).
const BACK_WINDOWS: usize = 4;
/// An app's windows are listed again at most this often while one of them isn't known.
const LIST_AGAIN: Duration = Duration::from_secs(2);
/// How often to check whether a setting hides the desktop's icons, at the pace of the mains (twice as
/// long on battery, three times with energy saver). What the window list says of the icons is
/// followed at once.
const DESKTOP_GATE: Duration = Duration::from_millis(500);
/// How often a page is looked at to notice that it moved: while somebody is in it or it moves, and
/// else. The pace of the mains, as above.
const GLANCE: Duration = Duration::from_millis(250);
const GLANCE_IDLE: Duration = Duration::from_secs(1);
/// How long a pass asks a page what lies over its lines.
const ASKING: Duration = Duration::from_millis(40);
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

// ---------- which app a window is of ----------

/// The processes of this Mac, as `programs.rs` asks about them. That needs no permission.
pub struct Processes;

impl programs::Ask for Processes {
    fn program(&mut self, pid: u32) -> Option<programs::Program> {
        let Program { bundle, name, .. } = ax::program(pid, || super::list::exe_name(pid));
        (!bundle.is_empty()).then_some(programs::Program { app: bundle, name })
    }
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
    /// Where the pointer is for a Dock that hides itself.
    pointer: dock::Pointer,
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
    /// Where the desktop's icons are, while text is kept free (`SpotRules::keep_free`).
    icons: Vec<OnDesktop>,
    /// The Dock while it shows or slides: its frame, and its icons.
    dock: Option<(Rect, Vec<Spot>)>,
    /// The last look at the Dock while it was on its way (`Dock::slide`).
    slide: Option<Slide>,
    /// Windows that show web content (which one is in front, the snapshot says).
    web: Vec<WebWindow>,
}

#[derive(Clone, PartialEq)]
struct Placed {
    at: Rect,
    /// `shape` of the window then.
    shape: [i32; 4],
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

    /// The pointer is at `at` now (asked only while there is a Dock that hides itself): near that the thread looks at it
    /// with every pass, from now on.
    pub(super) fn pointer(&self, snapshot: &Snapshot, at: impl FnOnce() -> Option<(i32, i32)>) {
        let bar = snapshot.taskbars.iter().find(|t| t.id == DOCK_ID && t.auto_hide);
        let is = bar.and_then(|bar| Some(dock::pointer(bar, &snapshot.monitors, at()?))).unwrap_or_default();
        let was = std::mem::replace(&mut self.shared.lock().pointer, is);
        if is != was {
            self.shared.wake();
        }
    }

    /// Puts into the snapshot the spots as `spots::choose` keeps them: those of its windows
    /// moved with them (a window that changed size has none until it was looked at again), the
    /// desktop's and the Dock's; and the Dock's frame while a Dock that hides itself shows or slides.
    pub(super) fn place(&self, snapshot: &mut Snapshot) {
        let found = Arc::clone(&self.shared.lock().found);
        place(&found, snapshot, &self.control.rules(), &self.control.bodies());
    }
}

/// `Apps::place` (pure, for the tests).
fn place(found: &Found, snapshot: &mut Snapshot, rules: &SpotRules, bodies: &[Rect]) {
    let mut out = Vec::new();
    for w in &snapshot.windows {
        let Some(p) = found.windows.get(&w.id) else { continue };
        if p.shape != shape(w) {
            continue;
        }
        let (dx, dy) = (w.bounds.left - p.at.left, w.bounds.top - p.at.top);
        out.extend(p.spots.iter().map(|s| moved(s, dx, dy)));
    }
    if let Some((frame, spots)) = &found.dock {
        if let Some(bar) = snapshot.taskbars.iter_mut().find(|t| t.id == DOCK_ID) {
            // (One that stays up keeps its strip, the floor: no look at it, a failed one or none, changes that.)
            if bar.auto_hide {
                (bar.bounds, bar.slide) = (*frame, found.slide);
            }
            out.extend(spots.iter().map(|s| Spot { on: On::Taskbar(bar.id), ..s.clone() }));
        }
    }
    let front = |w: &WebWindow| snapshot.foreground == Some(w.id);
    snapshot.web = found.web.iter().filter(|x| snapshot.windows.iter().any(|w| w.id == x.id)).map(|x| WebWindow { front: front(x), ..x.clone() }).collect();
    let shows = |x1, x2, y| icons_always() || icons::shows(x1, x2, y, snapshot);
    out.extend(found.desktop.iter().filter(|s| shows(s.x1, s.x2, s.y)).cloned());
    if rules.keep_free {
        let icons: Vec<OnDesktop> = found.icons.iter().filter(|i| shows(i.bounds.left, i.bounds.right, i.bounds.top)).cloned().collect();
        snapshot.icons.extend(icons); // (after the widgets nobody goes to: `keep_widgets`)
    }
    snapshot.spots = choose(out, rules, bodies);
    snapshot.by_hand = rules.by_hand();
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

/// What of a window stays the same when it only moves: how wide and high it is, and from where to where the one its app knows reaches in it
/// (all of it but for one in parts: tabs and a toolbar that go leave the page more).
fn shape(w: &AppWindow) -> [i32; 4] {
    let (all, own) = (&w.bounds, w.own());
    [all.width(), all.height(), own.top - all.top, own.bottom - all.top]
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
        let tick = looker.tick();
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
            looker.dock_pace.pointer_at(st.pointer, Instant::now());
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
    element: Application,
    program: Program,
    web: Web,
    asking: Asking,
    /// Its window elements by CGWindowID, as last listed.
    windows: HashMap<u32, Element>,
    listed: Option<Instant>,
    /// The parts of its full-screen window it was last asked about (`apart`).
    parts: Vec<u64>,
    /// Left alone until then (it failed or was slow), and how often in a row.
    rest_until: Option<Instant>,
    strikes: u32,
    /// Heard while one of its windows has text that is read (`observed`: tried since).
    observer: Option<Observer>,
    observed: bool,
    /// The window whose title is heard, while its page is read (None in it: it can't be heard).
    titles: Option<(u64, Option<Observer>)>,
}

impl App {
    /// Whether the web pages it shows are read.
    fn pages_on(&self, rules: &SpotRules) -> bool {
        self.web.engine().is_some_and(|e| rules.page_on(&self.program.bundle, e))
    }

    fn new(pid: u32, program: Program) -> App {
        App {
            element: Application::new(pid),
            web: page::web_of(&program.path),
            asking: Asking::default(),
            program,
            windows: HashMap::new(),
            listed: None,
            parts: Vec::new(),
            rest_until: None,
            strikes: 0,
            observer: None,
            observed: false,
            titles: None,
        }
    }

    fn rests(&self, now: Instant) -> bool {
        self.rest_until.is_some_and(|t| now < t)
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
        self.windows = matched(self.element.windows()?.into_iter().map(|w| (ax::window_id(&w), w)), on_screen);
        Ok(self.windows.get(&id).cloned())
    }

    /// Which parts of this window (`AppWindow::in_parts`) are windows of their own for the app after all. Asked once for the same parts.
    fn apart(&mut self, w: &AppWindow) -> Result<Vec<u64>, AXError> {
        let Some(parts) = w.in_parts.as_ref().filter(|p| p.others != self.parts) else { return Ok(Vec::new()) };
        let mut own = Vec::new();
        for window in self.element.windows()? {
            let Some(id) = ax::window_id(&window).map(u64::from).filter(|id| parts.others.contains(id)) else { continue };
            // (What an app shows of a full-screen window's bars is no standard window, should it list them.)
            if ax::string(ax::attrs(&window, &[Name::Subrole])?[0].as_deref()) == "AXStandardWindow" {
                own.push(id);
            }
        }
        self.parts = parts.others.clone();
        Ok(own)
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
    /// Where it was when what is kept here was found, and its `shape` then; where it and its app's own frame were at the last pass.
    at: Rect,
    shape: [i32; 4],
    last: (Rect, Rect),
    /// The walk through it that goes on with this pass, and how far the last one went.
    walk: Option<Walk>,
    depth: Depth,
    controls: Vec<Spot>,
    lines: Vec<Spot>,
    docs: Vec<Doc>,
    /// Which of them the next turn begins with (`lines::turn`).
    first_doc: usize,
    /// What its elements are for the rules, and where among them it shows the web (`page`: while
    /// that is read).
    parts: Vec<Part>,
    area: Option<Area>,
    page: Option<Page>,
    /// Whether that is still the page it shows.
    tab: Tab,
    /// What its last walk cost.
    cost: Cost,
    looked: Option<Instant>,
    /// Looks so far: a new window is looked at again soon.
    looks: u32,
    /// Since it changed its size, until its places are known to be where they were found.
    refit: Option<Refit>,
    read: Option<Instant>,
    /// The last walk stopped early; web areas it met and didn't enter; its app was asked for them.
    cut_short: bool,
    web: u32,
    asked: bool,
}

impl Seen {
    /// A window nothing is known of yet.
    fn new(w: &AppWindow, depth: Depth) -> Seen {
        Seen {
            pid: w.pid,
            at: w.bounds,
            shape: shape(w),
            last: (w.bounds, w.own()),
            walk: None,
            depth,
            controls: Vec::new(),
            lines: Vec::new(),
            docs: Vec::new(),
            first_doc: 0,
            parts: Vec::new(),
            area: None,
            page: None,
            tab: Tab::default(),
            cost: Cost::default(),
            looked: None,
            looks: 0,
            refit: None,
            read: None,
            cut_short: false,
            web: 0,
            asked: false,
        }
    }

    /// Its text views are to be read, or to be looked at whether they changed.
    fn ask(&mut self) {
        self.docs.iter_mut().for_each(|d| d.text.lines.ask());
    }

    /// Everything found in it goes with it when it only moved.
    fn go_to(&mut self, bounds: &Rect) {
        let (dx, dy) = (bounds.left - self.at.left, bounds.top - self.at.top);
        if dx == 0 && dy == 0 {
            return;
        }
        self.at = shift(&self.at, dx, dy);
        let go = |parts: &mut Vec<Part>| parts.iter_mut().for_each(|p| p.rect = shift(&p.rect, dx, dy));
        for s in self.controls.iter_mut().chain(&mut self.lines) {
            *s = moved(s, dx, dy);
        }
        self.docs.iter_mut().for_each(|d| d.shift(dx, dy));
        go(&mut self.parts);
        if let Some(a) = &mut self.area {
            a.view = shift(&a.view, dx, dy);
        }
        if let Some(p) = &mut self.page {
            for w in &mut p.watched {
                w.at = shift(&w.at, dx, dy);
            }
            p.cover.shift(&mut p.parts, dx, dy);
        }
    }

    /// Whether what was read earlier stays when a new walk through it found `read` elements: when
    /// it stopped early, having found less than one before that didn't (its app was busy for a
    /// moment). Once: if the next one stops early too, there is only that much to know. Never what
    /// was read before the window changed its size (`resized`): nothing is where it was then.
    /// Either way it is looked at again soon.
    fn keeps(&mut self, read: usize, cut_short: bool, resized: bool) -> bool {
        let less = cut_short && !self.cut_short && read < self.parts.len();
        if less {
            (self.cut_short, self.looks) = (true, 1);
        }
        less && !resized
    }

    /// Whether it is looked at again soon: once after its first look (it may still have been
    /// opening), a few times while that stopped early or its app was just asked for its page, and after a change of size (`Refit`).
    fn settling(&self, now: Instant) -> bool {
        let soon = if self.cut_short || self.asked { 3 } else { 1 };
        let refits = self.refit.as_ref().is_some_and(|r| r.reads < REFIT_READS);
        ((1..=soon).contains(&self.looks) && due(self.looked, SETTLE, now)) || (refits && due(self.looked, REFIT, now))
    }

    /// The places in it that catch a fall, as the last read found them.
    fn catches(&self) -> Vec<Place> {
        self.controls.iter().filter(|s| !s.by_hand && s.hold != Hold::Leaving).map(|s| place_in(s, &self.at)).collect()
    }

    /// A read of it is over, and what it found isn't among its places yet: they are still those of the read before. `resized`: the first one
    /// since it changed its size, so there is none before.
    fn was_read(&mut self, resized: bool) {
        if resized {
            self.refit = Some(Refit::default());
        }
        let before = if self.refit.is_some() && !resized { self.catches() } else { Vec::new() };
        let Some(refit) = &mut self.refit else { return };
        refit.reads += 1;
        if refit.reads > REFIT_READS {
            self.refit = None; // one of its regular reads: its places count like any window's
            return;
        }
        (refit.before, refit.compare) = (before, true);
    }

    /// Compares what the last read found with the read before, once its page was read again as well (and answered). A place that both found
    /// is one, and when they found the same there is nothing more to wait for.
    fn agree(&mut self) {
        let page_read = self.page.as_ref().is_none_or(|p| p.read.is_some() && p.strikes == 0);
        if !page_read || !self.refit.as_ref().is_some_and(|r| r.compare) {
            return;
        }
        let now = self.catches();
        let Some(refit) = &mut self.refit else { return };
        refit.compare = false;
        if refit.reads > 1 && now.iter().all(|p| lies_in(p, &refit.before)) && refit.before.iter().all(|p| lies_in(p, &now)) {
            self.refit = None;
        } else {
            refit.sure = now.into_iter().filter(|p| lies_in(p, &refit.before)).collect();
        }
    }

    /// Its places as they are told: only for whoever is there or is put there as long as nobody knows whether they stay where they are. (Its
    /// lines of text catch nobody.)
    fn told(&self, on: On) -> Vec<Spot> {
        let sure = |s: &Spot| self.refit.as_ref().is_none_or(|r| lies_in(&place_in(s, &self.at), &r.sure));
        let hold = |s: &Spot| if s.hold == Hold::No && !sure(s) { Hold::Unsure } else { s.hold };
        let controls = self.controls.iter().map(|s| Spot { on, hold: hold(s), ..s.clone() });
        controls.chain(self.lines.iter().map(|s| Spot { on, ..s.clone() })).collect()
    }

    /// The places among its elements and those of its page. `bodies`: where companions are; the place of a page one of
    /// them is on doesn't go at once (`Cover::keep`).
    fn places(&mut self, m: Measure, program: &Program, find: Find, bodies: &[Rect]) {
        let page = self.page.as_ref().map(|p| &p.parts).filter(|p| !p.is_empty());
        let joined = self.area.as_ref().zip(page).map(|(a, page)| {
            // The page takes the place of the web area, which is kept free as a whole otherwise.
            let mut own = self.parts.clone();
            own[a.index].hidden = true;
            join_page(&own, page, own[a.index].parent.unwrap_or(0))
        });
        let now = window_spots(joined.as_ref().unwrap_or(&self.parts), &self.at, m, (&program.bundle, &program.name), find);
        let was = std::mem::replace(&mut self.controls, now);
        // (Not while it scrolls: they are somewhere else then.)
        if let Some(p) = self.page.as_mut().filter(|p| p.read.is_some()) {
            p.keeps = p.cover.keep(&p.parts, &was, &mut self.controls, bodies, Instant::now());
        }
    }

    /// Nobody knows any more what shows where its page was: every place within that frame goes, also on what the window itself lays over
    /// the page (a bubble with a link's address, say). Those beside it stay.
    fn lose_places(&mut self, m: Measure, program: &Program, find: Find) {
        self.places(m, program, find, &[]);
        if let Some(view) = self.area.as_ref().map(|a| a.view) {
            self.controls.retain(|s| s.y <= view.top || s.y >= view.bottom || s.x2 <= view.left || s.x1 >= view.right);
        }
    }
}

/// A place in a window: its kind, from where to where it reaches and how low it lies, from the window's top left corner on.
type Place = (SpotKind, i32, i32, i32);

fn place_in(s: &Spot, window: &Rect) -> Place {
    (s.kind, s.x1 - window.left, s.x2 - window.left, s.y - window.top)
}

/// Whether all of a place is part of one of these.
fn lies_in(p: &Place, among: &[Place]) -> bool {
    among.iter().any(|q| q.0 == p.0 && q.3 == p.3 && q.1 <= p.1 && q.2 >= p.2)
}

/// A window since it changed its size: the first read may find things where they were a moment before its app moved them, so nobody comes
/// down on a place before the next read has found it, too.
#[derive(Debug, Default)]
struct Refit {
    /// How often it was read since (`REFIT_READS` at most, soon after each other).
    reads: u32,
    /// The places before the last read, and whether that is to be compared with them (`Seen::agree`).
    before: Vec<Place>,
    compare: bool,
    /// Those that two reads in a row have found.
    sure: Vec<Place>,
}

/// What reading a window or its page cost: its elements, the calls to the app, the time in them.
#[derive(Clone, Copy, Debug, Default)]
struct Cost {
    elements: usize,
    calls: u32,
    time: Duration,
}

impl Cost {
    /// More calls since `before` (`ax::tally`).
    fn add(&mut self, before: (u32, Duration)) {
        let now = ax::tally();
        self.calls += now.0.saturating_sub(before.0);
        self.time += now.1.saturating_sub(before.1);
    }

    fn json(&self) -> serde_json::Value {
        serde_json::json!({ "elements": self.elements, "calls": self.calls, "ms": (self.time.as_secs_f64() * 1e4).round() / 10.0 })
    }
}

/// The web page a window shows, while its window is in front and its app's pages are on.
#[derive(Default)]
struct Page {
    /// What of it shows; empty until it was read, and while it scrolls.
    parts: Vec<Part>,
    read: Option<Instant>,
    /// How often in a row a read found nothing, and how often the app didn't answer in time.
    misses: u32,
    strikes: u32,
    rest_until: Option<Instant>,
    watched: Vec<Watched>,
    glanced: Option<Instant>,
    scroll: Scroll,
    changed: bool,
    /// What moved is read whatever it costs; other changes in it so often (`READS`).
    jumped: bool,
    reads: Allowance,
    /// What lies over its lines; whether a place stays only for whoever is on it; its pictures that are photos (`page::at`).
    cover: Cover,
    keeps: bool,
    photos: HashSet<u64>,
    cost: Cost,
}

impl Page {
    /// The app didn't answer in time (a page too large to search in a quarter of a second, or a busy
    /// one): it isn't read again for a while, longer each time in a row. What is known stays until it moves.
    fn strike(&mut self, now: Instant) {
        self.strikes = self.strikes.saturating_add(1);
        self.rest_until = Some(now + backoff(self.strikes));
    }

    /// Where its places are nobody knows for now: they go, and it is read again when its app is asked again. False: it was lost before.
    fn lose(&mut self) -> bool {
        let any = self.read.is_some() || !self.parts.is_empty();
        self.parts.clear();
        self.watched.clear();
        self.read = None;
        self.cover.scrolled();
        any
    }

    /// What a glance at it said. Also after a single jump, which leaves its places at first, it is
    /// read as soon as it holds still: they are somewhere else now.
    fn saw(&mut self, glance: Glance, now: Instant, quiet: Duration) {
        if glance == Glance::Moved {
            self.scroll.heard(now, quiet);
            self.jumped = true;
        }
        self.changed |= glance != Glance::Still;
    }
}

/// A text view whose visible lines are read again and again.
struct Doc {
    element: Element,
    id: u64,
    /// Its whole frame (newlines reach its right side) and the part of it that shows.
    area: Rect,
    shown: Rect,
    text: text::Text,
}

impl Doc {
    /// Moved with its window.
    fn shift(&mut self, dx: i32, dy: i32) {
        if dx == 0 && dy == 0 {
            return;
        }
        self.area = shift(&self.area, dx, dy);
        self.shown = shift(&self.shown, dx, dy);
        self.text.shift(dx, dy);
    }
}

/// Numbers for the debug log.
#[derive(Default)]
struct Stats {
    looks: u32,
    reads: u32,
    pages: u32,
    /// How often an app was asked for its pages.
    asks: u32,
    failures: u32,
    dock_looks: u32,
    desktop_looks: u32,
}

struct Looker {
    parts: AppParts,
    control: AppsControl,
    /// The smallest size on screen that places are measured for (`AppsControl::size`).
    size: f64,
    apps: HashMap<u32, App>,
    /// Which app each process on screen is (asked once per process).
    programs: HashMap<u32, Program>,
    seen: HashMap<u64, Seen>,
    /// The windows on screen in the snapshot of this pass.
    on_screen: HashSet<u64>,
    /// Finder (desktop icons) and the Dock, found by bundle id.
    finder: Option<(Application, Program)>,
    finder_sought: Option<Instant>,
    desktop: Vec<Spot>,
    desktop_looked: Option<Instant>,
    background: super::super::spots::Background,
    in_sight: InSight,
    /// The desktop's icons at the last look (id, square); what is known of the pictures among them, and what was known
    /// of the permission for that.
    icons: Vec<(u64, Rect)>,
    pictures: Pictures,
    access: Access,
    dock: Option<Dock>,
    dock_sought: Option<Instant>,
    dock_pace: dock::Pace,
    /// Whether a page is asked what is at a point, and has the answer with the next pass (`covered`).
    asking: bool,
    /// Whether the Dock is looked at with every pass, and whether what takes long waits for it.
    dock_close: bool,
    dock_first: bool,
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
            size: control.size(),
            control,
            apps: HashMap::new(),
            programs: HashMap::new(),
            seen: HashMap::new(),
            on_screen: HashSet::new(),
            finder: None,
            finder_sought: None,
            desktop: Vec::new(),
            desktop_looked: None,
            background: Default::default(),
            in_sight: InSight::default(),
            icons: Vec::new(),
            pictures: Pictures::default(),
            access: Access::default(),
            dock: None,
            dock_sought: None,
            dock_pace: dock::Pace::default(),
            asking: false,
            dock_close: false,
            dock_first: false,
            rules: SpotRules::default(),
            off: false,
            paused: false,
            trusted: false,
            stats: Stats::default(),
            stats_since: Instant::now(),
        }
    }

    /// How long after this pass the next one is, unless an app says something before.
    fn tick(&self) -> Duration {
        if self.off {
            TICK_OFF
        } else if self.dock_close || (self.asking && self.control.pace().factor() == 1) {
            MIN_PASS
        } else {
            TICK
        }
    }

    /// One pass: nothing while the app says so or without the permission; else the foreground
    /// window first, then the windows behind, the desktop and the Dock, while the budget lasts.
    fn step(&mut self, snapshot: Option<&Snapshot>, heard: &[(u32, Heard)]) {
        // The user's switches first, also while nothing is looked at: what they switched off
        // is gone from the next snapshot.
        self.follow(self.control.rules());
        self.measure_with(self.control.size());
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
            self.desktop_looked = None;
            self.in_sight.forget();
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
        if !self.rules.looks_at_icons() || !was.looks_at_icons() {
            self.leave_desktop();
            self.pictures.forget();
            self.desktop_looked = None;
            self.in_sight.forget();
        } else if self.rules.icons != was.icons {
            // Where they are stays known, to keep them free. Nothing is asked about files that nobody stands on.
            self.pictures.forget();
            self.desktop_looked = None;
        }
        let rules = &self.rules;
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

    /// The smallest size on screen changed: every window is due (what it has stays until then).
    fn measure_with(&mut self, size: f64) {
        if size == self.size {
            return;
        }
        self.size = size;
        for s in self.seen.values_mut() {
            (s.looked, s.walk) = (None, None);
        }
    }

    /// The app a process is (its bundle id and name), asked once while it is on screen.
    fn program(&mut self, pid: u32) -> &Program {
        self.programs.entry(pid).or_insert_with(|| ax::program(pid, || super::list::exe_name(pid)))
    }

    /// Nobody watches: no notifications either until they do.
    fn quiet(&mut self) {
        for app in self.apps.values_mut() {
            (app.observer, app.observed, app.titles) = (None, false, None);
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
        self.leave_desktop();
        self.pictures.forget();
        self.in_sight.forget();
    }

    fn pass(&mut self, snapshot: &Snapshot, heard: &[(u32, Heard)], cadence: &Cadence) {
        let started = Instant::now();
        self.on_screen = snapshot.windows.iter().map(|w| w.id).collect();
        let alive = &self.on_screen;
        self.seen.retain(|id, _| alive.contains(id));
        self.background.retain(alive);
        let pids: HashSet<u32> = snapshot.windows.iter().map(|w| w.pid).collect();
        self.apps.retain(|pid, _| pids.contains(pid));
        self.programs.retain(|pid, _| pids.contains(pid));
        for app in self.apps.values_mut() {
            app.windows.retain(|id, _| alive.contains(&(*id as u64)));
        }
        self.leave_pages(snapshot.foreground);
        let rules = self.rules.clone();
        // (First: it can be gone again before a window or a page is read.)
        (self.dock_close, self.dock_first, self.asking) = (false, false, false);
        if self.parts.taskbar && rules.taskbar {
            self.dock(snapshot, heard, cadence);
        }
        let changed: HashSet<u32> = heard.iter().filter(|(_, h)| *h == Heard::Changed).map(|(pid, _)| *pid).collect();

        if (self.parts.controls || self.parts.edges || self.parts.text) && rules.inside() && ax::can_match_windows() {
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
            self.follow_tab(snapshot.foreground, heard, ax::held);
            let windows = self.background.select(snapshot, BACK_WINDOWS, |w| !off.contains(&w.pid),
                |id| self.seen.get(&id).and_then(|s| s.looked), started, cadence.back_controls);
            for (w, area) in windows {
                if started.elapsed() >= BUDGET {
                    break;
                }
                let front = Some(w.id) == snapshot.foreground;
                let all = self.parts.edges && (front || shows_a_third(w, area));
                self.window(w, front, if all { Depth::All } else { Depth::Fields }, changed.contains(&w.pid), cadence);
            }
        }
        for (id, s) in &mut self.seen {
            if Some(*id) != snapshot.foreground {
                super::super::spots::expire(&mut s.lines, s.read, started, cadence.back_text, &self.control);
                super::super::spots::expire(&mut s.controls, s.looked, started, cadence.back_controls, &self.control);
            }
        }
        self.observe_text();
        if self.parts.desktop && rules.looks_at_icons() {
            self.desktop(snapshot, cadence, started);
        }
    }

    /// Pages count only while their window is in front and their app's pages are on: all others go,
    /// however far behind they are. One whose app is left alone has no places as long: nobody sees it scroll or go.
    fn leave_pages(&mut self, front: Option<u64>) {
        let (measure, now) = (Measure { unit: 1.0, size: self.size }, Instant::now());
        for (id, seen) in self.seen.iter_mut().filter(|(_, s)| s.page.is_some()) {
            let Some(app) = self.apps.get(&seen.pid) else { continue };
            if Some(*id) != front || !app.pages_on(&self.rules) {
                seen.page = None;
                seen.places(measure, &app.program, find(self.parts, seen.depth), &[]);
            } else if app.rests(now) && seen.page.as_mut().is_some_and(Page::lose) {
                seen.lose_places(measure, &app.program, find(self.parts, seen.depth));
            }
        }
    }

    /// Whether the window in front still shows its page (`Tab`). When it doesn't, the page's places go at once, and a moment later
    /// the window is looked at for the page that is there now. `held`: what an element holds.
    fn follow_tab(&mut self, front: Option<u64>, heard: &[(u32, Heard)], held: impl FnMut(&Element) -> Result<Vec<Element>, AXError>) {
        let now = Instant::now();
        if let Some(seen) = front.and_then(|id| self.seen.get_mut(&id)).filter(|s| heard.contains(&(s.pid, Heard::Title))) {
            seen.tab.retitled(now);
        }
        if self.dock_first {
            return;
        }
        self.hear_titles(front, now);
        let Some(seen) = front.and_then(|id| self.seen.get_mut(&id)).filter(|s| s.area.is_some()) else { return };
        let Some(app) = self.apps.get_mut(&seen.pid).filter(|a| !a.rests(now)) else { return };
        match seen.tab.left(self.control.pace().factor(), now, held) {
            Ok(false) => {}
            Ok(true) => {
                (seen.walk, seen.page) = (None, None);
                seen.lose_places(Measure { unit: 1.0, size: self.size }, &app.program, find(self.parts, seen.depth));
            }
            Err(_) => {
                self.stats.failures += 1;
                app.strike();
            }
        }
    }

    /// Hears when the window in front has another title, while its page is read, and no other window. Nobody heard what came before,
    /// so that counts as another title once.
    fn hear_titles(&mut self, front: Option<u64>, now: Instant) {
        let wanted = front.and_then(|id| {
            let seen = self.seen.get(&id).filter(|s| s.area.is_some() && self.parts.edges)?;
            self.apps.get(&seen.pid)?.pages_on(&self.rules).then_some((seen.pid, id))
        });
        for (pid, app) in &mut self.apps {
            if app.titles.as_ref().is_some_and(|(id, _)| wanted != Some((*pid, *id))) {
                app.titles = None;
            }
        }
        let Some((pid, id)) = wanted else { return };
        let (Some(app), Some(seen)) = (self.apps.get_mut(&pid), self.seen.get_mut(&id)) else { return };
        if app.titles.is_some() || app.rests(now) {
            return;
        }
        let Some(window) = app.windows.get(&(id as u32)) else { return };
        app.titles = Some((id, Observer::of_window(pid, window)));
        seen.tab.retitled(now);
    }

    /// Looks into one window when it is due: its controls now and then, its text more often.
    fn window(&mut self, w: &AppWindow, front: bool, depth: Depth, changed: bool, cadence: &Cadence) {
        let now = Instant::now();
        let program = self.program(w.pid).clone();
        let app = self.apps.entry(w.pid).or_insert_with(|| App::new(w.pid, program));
        // Of an app that isn't WebKit's only its own fields, as long as its pages aren't on.
        let depth = if app.web == Web::WebKit || app.pages_on(&self.rules) { depth } else { Depth::Fields };
        if app.rests(now) {
            return;
        }
        let seen = self.seen.entry(w.id).or_insert_with(|| Seen::new(w, depth));
        let resized = seen.shape != shape(w);
        let (controls_every, text_every) = if front { (cadence.front_controls, cadence.front_text) } else { (cadence.back_controls, cadence.back_text) };
        // While it moves or changes its size its frames would be read here and there.
        let still = seen.last == (w.bounds, w.own());
        seen.last = (w.bounds, w.own());
        if !still {
            seen.walk = None;
        }
        if !resized {
            seen.go_to(&w.bounds);
        }
        let settling = !self.background.rotating(w.id) && seen.settling(now);
        let deeper = depth == Depth::All && seen.depth == Depth::Fields;
        let look = still && !self.dock_first && (seen.walk.is_some() || resized || deeper || settling || seen.tab.look_due(now) || due(seen.looked, controls_every, now));
        for d in &mut seen.docs {
            d.text.lines.again |= changed;
        }
        let soon = due(seen.read, cadence.nudge_text, now);
        if due(seen.read, text_every, now) || (changed && soon) {
            seen.ask();
        }
        // (What the last turn had no time for goes on as soon as after a change.)
        let read = !resized && soon && seen.docs.iter().any(|d| d.text.lines.due);
        if look {
            self.look(w, depth);
        } else if read {
            self.read(w, false);
        }
        if self.apps.get(&w.pid).is_some_and(|a| a.rests(Instant::now())) {
            return;
        }
        if front && still && !resized {
            self.ask(w);
        }
        self.page(w, front, still && !resized, cadence);
        if let Some(seen) = self.seen.get_mut(&w.id) {
            seen.agree();
        }
    }

    /// Asks an app of Chromium's to tell of its pages: only while they are on, and when its
    /// window in front was read and has none. (What nobody watches isn't looked at: `step`.)
    fn ask(&mut self, w: &AppWindow) {
        let (Some(app), Some(seen)) = (self.apps.get_mut(&w.pid), self.seen.get_mut(&w.id)) else { return };
        if !matches!(app.web, Web::Chromium { .. }) || !app.pages_on(&self.rules) || !self.parts.edges {
            return;
        }
        if seen.web > 0 {
            app.asking.answered();
            seen.asked = false;
            return;
        }
        let read = seen.walk.is_none() && seen.depth == Depth::All && !seen.parts.is_empty();
        let now = Instant::now();
        if !read || !app.asking.due((w.id, w.bounds.width(), w.bounds.height(), seen.parts.len()), now) {
            return;
        }
        self.stats.asks += 1;
        // It is there a moment later: the window is looked at again soon.
        (seen.looked, seen.looks, seen.asked) = (Some(now), 1, true);
        if let Err(e) = app.element.ask_for_pages() {
            self.stats.failures += 1;
            if ax::timed_out(e) {
                app.strike();
            }
        }
    }

    /// The web page a window shows: read, looked at to see it move, or let go, as `page_step` says.
    fn page(&mut self, w: &AppWindow, front: bool, still: bool, cadence: &Cadence) {
        let now = Instant::now();
        let (Some(app), Some(seen)) = (self.apps.get_mut(&w.pid), self.seen.get_mut(&w.id)) else { return };
        let on = front && app.pages_on(&self.rules);
        let area = seen.area.clone().filter(|_| on && self.parts.edges && !seen.tab.behind());
        let (measure, find) = (Measure { unit: 1.0, size: self.size }, find(self.parts, seen.depth));
        let Some(area) = area else {
            if seen.page.take().is_some() {
                seen.places(measure, &app.program, find, &[]);
            }
            return;
        };
        if !still {
            return; // its frames would be read here and there
        }
        let page = seen.page.get_or_insert_with(Page::default);
        let moving = page.scroll.moving(now, cadence.page_quiet);
        let every = if moving.is_some() || self.control.anyone_in(&area.view) { GLANCE } else { GLANCE_IDLE };
        if !page.watched.is_empty() && due(page.glanced, every * self.control.pace().factor(), now) {
            page.glanced = Some(now);
            match page::glance(&mut page.watched) {
                Ok(glance) => page.saw(glance, now, cadence.page_quiet),
                // No answer (another tab is in front, or the page hangs): where its places are now nobody knows.
                Err(_) => {
                    app.strike();
                    seen.page = None;
                    return seen.lose_places(measure, &app.program, find);
                }
            }
        }
        // One that told nothing may still be building it: asked again soon.
        let since = page.read.map(|t| now.duration_since(t)).filter(|d| page::again(page.misses).is_none_or(|soon| *d < soon));
        // One that takes long to read is read less often.
        let may = page.jumped || page.reads.left(READS, self.control.pace().factor(), now);
        let changed = page.changed && may && since.is_some_and(|d| d >= page.cost.time * 10);
        match page_step(true, since, changed, page.scroll.moving(now, cadence.page_quiet), cadence) {
            PageStep::Off => return,
            // (The Dock may be on its way just now: that is looked at first, and nothing is asked of a page.)
            PageStep::Keep | PageStep::Read if self.dock_first => return,
            PageStep::Keep => return self.uncover(w, measure, find),
            PageStep::Read if page.rest_until.is_some_and(|t| now < t) => return,
            PageStep::Scrolling if page.parts.is_empty() => return,
            PageStep::Scrolling => {
                page.parts.clear();
                page.read = None;
                page.cover.scrolled();
            }
            PageStep::Read => {
                self.stats.pages += 1;
                if since.is_some_and(|d| d < cadence.page_poll) && !page.jumped {
                    page.reads.spend();
                }
                (page.read, page.changed, page.jumped, page.glanced) = (Some(now), false, false, Some(now));
                let before = ax::tally();
                match page::read(&area.element, area.view) {
                    Ok(els) => {
                        page.cost = Cost { elements: els.len(), ..Cost::default() };
                        page.cost.add(before);
                        page.strikes = 0;
                        page.misses = if els.len() > 1 { 0 } else { page.misses.saturating_add(1) };
                        page.watched = page::to_watch(&els, &self.control.bodies());
                        let was = std::mem::replace(&mut page.parts, if els.len() > 1 { controls::parts(&els, &area.view) } else { Vec::new() });
                        let same = |(a, b): (&Part, &Part)| a.id == b.id && a.rect == b.rect;
                        let changed = was.len() != page.parts.len() || !was.iter().zip(&page.parts).all(same);
                        page.cover.read(&page.parts, changed);
                        page.photos.retain(|id| page.parts.iter().any(|p| p.id == *id));
                        page.cover.mark(&mut page.parts);
                    }
                    Err(e) if ax::timed_out(e) => return page.strike(now),
                    // Another page is there now: the window's next look finds it.
                    Err(_) => {
                        (seen.page, seen.area, seen.looked) = (None, None, None);
                    }
                }
            }
        }
        seen.places(measure, &app.program, find, &self.control.bodies());
        self.uncover(w, measure, find);
    }

    /// Asks the page what lies over the lines of its places (`covered`): a few points each pass, first where somebody is.
    fn uncover(&mut self, w: &AppWindow, measure: Measure, find: Find) {
        let (Some(app), Some(seen)) = (self.apps.get_mut(&w.pid), self.seen.get_mut(&w.id)) else { return };
        let Some(page) = seen.page.as_mut().filter(|p| !p.parts.is_empty()) else { return };
        let (started, bodies) = (Instant::now(), self.control.bodies());
        if page.rest_until.is_some_and(|t| started < t) {
            return;
        }
        let known: HashMap<u64, usize> = page.parts.iter().enumerate().map(|(i, p)| (p.id, i)).collect();
        page.cover.slower = self.control.pace().factor();
        let mut changed = false;
        while started.elapsed() < ASKING {
            let Some(point) = page.cover.next(&page.parts, &seen.controls, &bodies, measure.unit, Instant::now()) else { break };
            let answer = match page::at(&app.element, &known, &page.parts, &mut page.photos, point.x, point.y) {
                Err(e) if ax::timed_out(e) => {
                    page.strike(started);
                    break;
                }
                other => other.unwrap_or(None),
            };
            changed |= page.cover.hear(&page.parts, &bodies, answer, Instant::now());
        }
        self.asking = page.cover.asking();
        page.changed |= std::mem::take(&mut page.cover.stirred);
        if changed {
            page.cover.mark(&mut page.parts);
        }
        if changed || page.keeps {
            seen.places(measure, &app.program, find, &bodies);
        }
    }

    /// The window's elements in one walk: its fields, its free edges and its text views. A walk that
    /// takes longer than a turn goes on with the next pass; until it is done nothing changes.
    fn look(&mut self, w: &AppWindow, depth: Depth) {
        let (t0, before) = (Instant::now(), ax::tally());
        let (parts, find) = (self.parts, find(self.parts, depth));
        let Some(app) = self.apps.get_mut(&w.pid) else { return };
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        // Windows of their own that only lie like the parts of one: they are told as they are from the next look at the windows on.
        match app.apart(w) {
            Ok(own) if own.is_empty() => {}
            Ok(own) => return super::stay_apart(own),
            Err(e) => {
                self.stats.failures += 1;
                if ax::timed_out(e) {
                    app.strike();
                }
                return;
            }
        }
        let begun = seen.walk.take().filter(|k| k.depth == depth || depth == Depth::Fields);
        if begun.is_none() {
            seen.tab.looking();
        }
        let mut result = match begun {
            Some(walk) => Ok(Some(walk)),
            None => app.window(w.id as u32, &self.on_screen, t0).map(|e| e.map(|e| Walk::new(&e, w.bounds, w.own(), depth))),
        };
        let turn = match &mut result {
            Ok(Some(walk)) => walk.go_on(),
            _ => Ok(Turn::Done),
        };
        let took = t0.elapsed();
        if let Ok(Some(walk)) = &mut result {
            walk.cost.add(before);
            walk.cost.elements = walk.els.len();
        }
        let moves = match turn {
            Ok(Turn::Done) => false,
            Ok(Turn::More) if took <= SLOW || seen.looked.is_none() => {
                seen.walk = result.ok().flatten();
                return;
            }
            // Too slow to go on with now.
            Ok(Turn::More) => {
                app.strike();
                return;
            }
            // It moves: what is known of it goes with it, and it is read a moment later.
            Ok(Turn::Elsewhere { size }) => {
                result = Ok(None);
                !size
            }
            Err(e) => {
                result = Err(e);
                false
            }
        };
        self.stats.looks += 1;
        // A window's first look is often slow (the connection to its app is made, it is still
        // opening): only later ones count as slow.
        let first = seen.looked.is_none();
        (seen.looked, seen.depth) = (Some(Instant::now()), depth);
        seen.tab.looked(Instant::now());
        if moves {
            seen.looks = 1;
            return;
        }
        seen.looks = seen.looks.saturating_add(1);
        let (dx, dy) = (w.bounds.left - seen.at.left, w.bounds.top - seen.at.top);
        let resized = seen.shape != shape(w);
        (seen.at, seen.shape) = (w.bounds, shape(w));
        seen.was_read(resized);
        let nothing_new = |seen: &mut Seen| seen.refit.iter_mut().for_each(|r| r.compare = false);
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
                seen.parts.clear();
                (seen.area, seen.page) = (None, None);
                seen.tab.found(Vec::new());
                nothing_new(seen);
                return;
            }
        };
        if took > SLOW && !first {
            app.strike();
        } else {
            app.strikes = 0;
        }
        if seen.keeps(walk.els.len(), walk.cut_short, resized) {
            nothing_new(seen);
            return;
        }
        (seen.cut_short, seen.web, seen.cost) = (walk.cut_short, walk.web, walk.cost);
        seen.parts = controls::parts(&walk.els, &w.bounds);
        let area = page::area(&walk.els, &w.own());
        // The same web area where it was: what is known of its page stays.
        let same = |a: &Area, b: &Area| a.id == b.id && a.view == b.view;
        if !seen.area.as_ref().zip(area.as_ref()).is_some_and(|(a, b)| same(a, b)) {
            seen.page = None;
        }
        seen.tab.found(area.as_ref().map(|a| controls::way_to(&walk.els, a.index)).unwrap_or_default());
        seen.area = area;
        seen.places(Measure { unit: 1.0, size: self.size }, &app.program, find, &self.control.bodies());
        // Its page is laid out anew as well, so it is read as often.
        if seen.refit.as_ref().is_some_and(|r| r.reads > 1) {
            seen.page.iter_mut().for_each(|p| p.read = None);
        }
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
                    Some(d) if !resized && !d.text.lines.full_rows && d.area == area && d.shown == shown => Doc { element, ..d },
                    // Read once more (a text view that moved or changed, a terminal's rows).
                    Some(mut d) => {
                        d.text.start_over();
                        Doc { element, area, shown, ..d }
                    }
                    None => Doc { element, id: e.id, area, shown, text: text::Text::default() },
                });
            }
        }
        seen.docs = docs;
        if seen.docs.is_empty() {
            seen.lines.clear();
        } else {
            seen.ask();
            self.read(w, first);
        }
    }

    /// One turn for the text views that are due: a glance first, the lines when something changed, as many as there is time for.
    fn read(&mut self, w: &AppWindow, first: bool) {
        let t0 = Instant::now();
        let Some(app) = self.apps.get_mut(&w.pid) else { return };
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        let (deadline, program) = (t0 + BUDGET, (app.program.bundle.as_str(), app.program.name.as_str()));
        let mut went = false;
        let failed = lines::turn(&mut seen.docs, &mut seen.first_doc, deadline, |d| &mut d.text.lines, |e| ax::timed_out(*e), |k, d| {
            let read = d.text.read(&d.element, &w.bounds, &d.area, deadline);
            went |= std::mem::replace(&mut d.text.told, read.is_ok()) && read.is_err();
            if read? {
                d.text.lines.tell(&d.shown, S, k, program);
            }
            Ok(())
        });
        seen.read = Some(Instant::now());
        seen.lines = seen.docs.iter().flat_map(|d| d.text.lines.seats.iter().cloned()).collect();
        let took = t0.elapsed();
        if let Some(e) = failed {
            self.stats.failures += 1;
            if ax::timed_out(e) {
                app.strike();
            } else if went {
                // A text view that went away: the next look finds what is there now. (One that never told anything is no reason:
                // the window would be looked at with every pass.)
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
        let wanted: HashSet<u32> = self.seen.values().filter(|s| s.docs.iter().any(|d| !d.text.lines.full_rows)).map(|s| s.pid).collect();
        for (pid, app) in self.apps.iter_mut() {
            if !wanted.contains(pid) {
                (app.observer, app.observed) = (None, false);
            } else if !app.observed && app.rest_until.is_none_or(|t| Instant::now() >= t) {
                app.observer = Observer::new(*pid, &app.element, &[Heard::Changed]);
                app.observed = true;
            }
        }
    }

    /// Desktop icons, while they are in sight.
    fn desktop(&mut self, snapshot: &Snapshot, cadence: &Cadence, started: Instant) {
        let now = Instant::now();
        if self.in_sight.check(snapshot, DESKTOP_GATE * self.control.pace().factor(), now, super::display::desktop_icons) {
            self.desktop_looked = None;
        }
        if !self.in_sight.shown && !icons_always() {
            if !self.in_sight.covered {
                self.leave_desktop();
            }
            return;
        }
        // Allowed, refused or taken back: seen at once.
        let access = desktop_folder().access();
        if std::mem::replace(&mut self.access, access) != access {
            self.desktop_looked = None;
            if access != Access::Allowed {
                self.pictures.forget();
            }
        }
        if self.pictures.changed() {
            self.stand_on_icons();
        }
        if self.dock_first || started.elapsed() >= BUDGET || !due(self.desktop_looked, cadence.desktop, now) {
            return;
        }
        self.find_finder(now);
        let Some((element, _)) = &self.finder else { return };
        self.desktop_looked = Some(now);
        self.stats.desktop_looks += 1;
        match icons::icons(element) {
            Ok(icons) => {
                // Without previews Finder draws no pictures, so nothing is asked about them, nor where the icons are only kept free.
                if self.rules.icons && super::display::icon_previews() {
                    self.pictures.follow(&icons, |icon| snapshot.monitors.iter().any(|m| m.bounds.intersect(&icon.at).is_some()));
                } else {
                    self.pictures.forget();
                }
                self.icons = icons.iter().map(|i| (i.id, i.at)).collect();
                self.pictures.changed();
                self.stand_on_icons();
            }
            Err(e) => {
                self.stats.failures += 1;
                self.leave_desktop();
                if !ax::timed_out(e) {
                    self.finder = None; // Finder restarted: found again
                }
            }
        }
    }

    /// The places on the icons as they were at the last look, with what is known of their pictures by now.
    fn stand_on_icons(&mut self) {
        let Some((_, program)) = &self.finder else { return };
        self.desktop = icons::icon_spots(&self.icons, |id| self.pictures.aspect(id), S, program);
    }

    /// No places on the desktop's icons for now. (What is known of the pictures stays: they are read again only when they change.)
    fn leave_desktop(&mut self) {
        self.desktop.clear();
        self.icons.clear();
    }

    /// Finder's element, kept; looked for again at most every `FIND_AGAIN`.
    fn find_finder(&mut self, now: Instant) {
        if self.finder.is_none() && due(self.finder_sought, FIND_AGAIN, now) {
            self.finder_sought = Some(now);
            self.finder = ax::pid_of(icons::FINDER).map(|pid| (Application::new(pid), ax::program(pid, String::new)));
        }
    }

    /// The Dock: where it is, and its icons while it shows.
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
                    Heard::Changed | Heard::Title => {}
                }
            }
        }
        self.dock_first = self.dock_pace.expects(dock.state, bar.auto_hide, now);
        let every = |state| self.dock_pace.every(state, bar.auto_hide, self.control.pace(), cadence);
        if !poke && !due(dock.looked, every(dock.state), now) {
            return;
        }
        self.stats.dock_looks += 1;
        if let Err(e) = dock.look(bar, &snapshot.monitors) {
            self.stats.failures += 1;
            dock.missing();
            if !ax::timed_out(e) && ax::pid_of(dock::BUNDLE) != Some(dock.pid) {
                self.dock = None; // the Dock restarted: found again
                return;
            }
        }
        self.dock_close = every(dock.state).is_zero();
        self.dock_first = self.dock_pace.expects(dock.state, bar.auto_hide, now);
    }

    fn found(&self, snapshot: &Snapshot) -> Found {
        let (mut windows, mut web) = (HashMap::new(), Vec::new());
        for w in &snapshot.windows {
            let Some(seen) = self.seen.get(&w.id) else { continue };
            // WebKit's is there once it was met; Chromium's may only be there once it is switched on.
            if let Some((app, engine)) = self.apps.get(&seen.pid).and_then(|a| Some((a, a.web.engine()?))).filter(|(_, e)| *e == Engine::Chromium || seen.area.is_some()) {
                let (name, browser) = (app.program.name.clone(), app.web != Web::Chromium { browser: false });
                web.push(WebWindow { id: w.id, app: app.program.bundle.clone(), app_name: name, engine, browser, front: false });
            }
            if seen.controls.is_empty() && seen.lines.is_empty() {
                continue;
            }
            windows.insert(w.id, Placed { at: seen.at, shape: seen.shape, spots: seen.told(On::Window(w.id)) });
        }
        let bar = snapshot.taskbars.iter().find(|t| t.id == DOCK_ID);
        let dock = self.dock.as_ref().zip(bar);
        let slide = dock.and_then(|(d, bar)| d.slide(bar));
        let icons = self.icons.iter().filter(|(_, at)| self.rules.keep_free && !at.is_empty());
        let icons = icons.map(|(id, at)| OnDesktop::icon(&icons::spot_id(*id), *at)).collect();
        Found { windows, desktop: self.desktop.clone(), icons, dock: dock.and_then(|(d, bar)| d.found(bar, S)), slide, web }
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
                serde_json::json!({
                    "controls": s.controls.len(), "lines": s.lines.len(),
                    "docs": s.docs.len(), "cut_short": s.cut_short, "web_areas": s.web, "by_hand": s.controls.iter().filter(|c| c.by_hand).count(),
                    "read": s.cost.json(), "page": s.page.as_ref().map(|p| p.cost.json()),
                })
            })
            .collect();
        let resting = self.apps.values().filter(|a| a.rest_until.is_some_and(|t| t > now)).count();
        let ms = |d: Duration| (d.as_secs_f64() * 1e4).round() / 10.0;
        let dock = self.dock.as_ref().map(|d| match d.state {
            Shows::Hidden => "hidden",
            Shows::Sliding(_) => "sliding",
            Shows::Shown(_) => "shown",
        });
        let entry = serde_json::json!({
            "kind": "apps", "ms": span.as_millis() as u64, "pace": self.control.pace(), "trusted": (!self.paused).then_some(self.trusted),
            "calls": tally.calls, "ax_ms": ms(tally.time), "slowest_ms": ms(tally.slowest), "timeouts": tally.timeouts,
            "looks": self.stats.looks, "reads": self.stats.reads, "pages": self.stats.pages, "asks": self.stats.asks, "failures": self.stats.failures,
            "dock_looks": self.stats.dock_looks, "desktop_looks": self.stats.desktop_looks,
            "desktop": self.desktop.len(), "desktop_shown": self.in_sight.shown, "pictures": self.pictures.count(), "dock": dock, "resting": resting,
            "windows": windows,
        });
        *STATS.lock().unwrap_or_else(|e| e.into_inner()) = Some(entry);
        self.stats = Stats::default();
        self.stats_since = Instant::now();
    }
}

/// What to find in a window that was read that far.
fn find(parts: AppParts, depth: Depth) -> Find {
    Find { fields: parts.controls, edges: parts.edges && depth == Depth::All, by_hand: true }
}

fn due(last: Option<Instant>, every: Duration, now: Instant) -> bool {
    last.is_none_or(|t| now.duration_since(t) >= every)
}

/// Test switch `COMPANIONS_DEBUG_APPS_ICONS=always`: read the desktop's icons even where they
/// don't show (Stage Manager, windows over them; the engine still keeps companions off what is
/// hidden), to try them on a desktop in use.
fn icons_always() -> bool {
    static ALWAYS: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ALWAYS.get_or_init(|| std::env::var("COMPANIONS_DEBUG_APPS_ICONS").is_ok_and(|v| v.trim() == "always"))
}

#[cfg(test)]
mod answers;
#[cfg(test)]
mod drawn;
#[cfg(test)]
mod full_screen;
#[cfg(test)]
mod pictures_drawn;
#[cfg(test)]
mod stage_slide;
#[cfg(test)]
mod tab_switch;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod zoomed;
