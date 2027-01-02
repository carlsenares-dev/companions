//! Windows: spots inside apps, on desktop icons and on the taskbar through UI Automation
//! (`system/mod.rs` documents `Spot`; `spots.rs` decides which are kept and how often to look).
//!
//! Everything runs on a thread of its own in the multithreaded COM apartment: UI Automation calls
//! cross into other processes and can block on a busy app, so nothing else waits for them. Calls
//! give up after a second; a window that fails or is slow is left alone for a while (longer each
//! time, `spots::backoff`); each wake-up spends a bounded time, the foreground window first. A
//! window's whole control view comes in one call with what is needed cached. Nothing is looked at
//! while the app says so (`AppsControl`: nobody on screen, locked, asleep, display off, paused),
//! and less often on battery. Windows of programs running as administrator are out of reach and
//! skipped. Chrome and Edge are read through their own controls (`controls::walk_browser`); other
//! web engines' windows (Firefox, Thunderbird, old MSHTML views) not at all.
//!
//! Web pages (Chromium's: Chrome, Edge, Electron, CEF, WebView2) are told apart before any UI
//! Automation call (`controls::Web`) and read until the user switches that program's page off:
//! only while its window is the one in front, only its visible part, on change and at
//! most once a second, never while it scrolls (`page.rs`, `spots::page_step`). Its spots are kept
//! apart (`Found::pages`), so they are gone from the very next snapshot when the window goes
//! behind another or the page is switched off; no call goes into the page from then on. When the
//! window's title changes it is asked whether another tab is in front (`Looker::follow_tab`).
//!
//! The user's switches (`SpotRules`, from `AppsControl`) come first: what they switch off is not
//! read at all (a program's windows are passed over before any UI Automation call, as are the
//! desktop's icons, unless text is to be kept free, and the taskbar), and is forgotten the moment they do; what they switch on is
//! looked at on the next wake-up. With everything off nothing is called.
//!
//! - `uia.rs`: the automation object, elements as cached, visible lines, programs.
//! - `controls.rs`: what each control is for the shared rules (`spots::window_spots`: fields and
//!   every other free edge); a browser's own controls; web content.
//! - `page.rs`: a web page's visible part, while it is on.
//! - `icons.rs`: desktop icons. `taskbar.rs`: the taskbar's search box.
//! - `exe_icon.rs`: a program's own icon, for the settings window's list of apps.
//! - `start_menu.rs`: the installed apps and their icons, for the settings window. (Nothing of the finder's.)
//!
//! Spots on a window are kept relative to where the window was when they were found, so they
//! move with it at once (`Apps::place`); a window that changes size is looked at again.

mod controls;
mod exe_icon;
mod icons;
#[cfg(test)]
mod live;
mod page;
mod start_menu;
#[cfg(test)]
mod tab_switch;
mod taskbar;
mod uia;

pub use self::exe_icon::app_icon;
pub use self::start_menu::{installed_apps, installed_icon};

use std::collections::{HashMap, HashSet};
use std::rc::Rc;
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use ::windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
use ::windows::Win32::UI::Accessibility::{
    IUIAutomationElement, IUIAutomationTextPattern, UIA_DocumentControlTypeId, UIA_EditControlTypeId, UIA_TextControlTypeId,
    UIA_TextPatternId,
};

use super::covered::Cover;
use super::lines::{self, Lines};
use super::long::Cut;
use super::programs;
use super::spots::{
    backoff, choose, join_page, page_step, window_spots, Allowance, AppsControl, Cadence, Find, Measure, PageStep, Part, Scroll, SpotRules, READS,
};
use super::tab::{Tab, Why};
use super::windows::DpiScope;
use super::{AppParts, AppWindow, Engine, On, OnDesktop, Rect, Snapshot, Spot, WebWindow, DEFAULT_SIZE};
use self::controls::Web;
use self::page::Pages;
use self::uia::{app_pid, collect, hwnd, image_path, read_lines, timed_out, El, Pattern, Program, Programs, Text, Uia};

/// The file of the program a window belongs to (the app inside a frame host), for its icon.
pub fn program_file(w: &AppWindow) -> Option<String> {
    // SAFETY: read-only queries on a window handle and a process id.
    let path = unsafe { image_path(app_pid(w)) };
    (!path.is_empty()).then_some(path)
}

/// The processes of this computer, as `programs.rs` asks about them.
pub struct Processes;

impl programs::Ask for Processes {
    fn is_frame(&self, w: &AppWindow) -> bool {
        uia::is_frame(w)
    }

    fn inside(&mut self, w: &AppWindow) -> Option<u32> {
        // SAFETY: read-only queries on a window handle (they fail harmlessly if it's gone).
        unsafe { uia::inside(w) }
    }

    fn program(&mut self, pid: u32) -> Option<programs::Program> {
        // SAFETY: read-only queries on a process id and its file.
        unsafe { uia::program_of(pid) }.map(|(app, name)| programs::Program { app, name })
    }
}

/// The thread wakes at least this often to see what is due (less often while it may not look).
const TICK: Duration = Duration::from_millis(100);
const TICK_OFF: Duration = Duration::from_millis(500);
/// Wake-ups for changes are at least this far apart (events can come 60 times a second).
const MIN_PASS: Duration = Duration::from_millis(50);
/// UI Automation time one wake-up may spend (what is started is finished).
const BUDGET: Duration = Duration::from_millis(60);
/// A look slower than this counts as slow: the window is left alone for a while.
const SLOW: Duration = Duration::from_millis(250);
/// A window is looked at a second time this soon after its first look: a window that just
/// opened may still be building what it shows.
const SETTLE: Duration = Duration::from_secs(1);
/// How long it waits before it tries again to get at UI Automation.
const TRY_AGAIN: Duration = Duration::from_secs(3);
/// Without another title a window is asked so long after the last time whether it still shows its page (less often on battery).
const UNASKED: Duration = Duration::from_secs(10);
/// How long a wake-up asks a page what lies over its lines.
const ASKING: Duration = Duration::from_millis(40);
/// Windows behind the foreground one that are looked into (those showing the most; two
/// monitors often show four or five).
const BACK_WINDOWS: usize = 5;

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
    wake: Condvar,
}

#[derive(Default)]
struct State {
    stop: bool,
    /// The user's switches changed: follow them now.
    woken: bool,
    /// The latest snapshot from the watcher (its own spots left out).
    snapshot: Option<Arc<Snapshot>>,
    heard: Heard,
    found: Arc<Found>,
}

/// The windows whose events (WinEvents) said something, and what.
#[derive(Default)]
pub(super) struct Heard {
    /// Something changed inside of them (typed, a page changed).
    pub changed: HashSet<u64>,
    /// They scrolled, which is a change, too.
    pub scrolled: HashSet<u64>,
    /// They have another title, or may have got one while nobody heard it.
    pub titled: HashSet<u64>,
}

impl Heard {
    fn nothing(&self) -> bool {
        self.changed.is_empty() && self.scrolled.is_empty() && self.titled.is_empty()
    }
}

/// What was found, as the watcher places it: per window its spots and where the window was.
#[derive(Default, PartialEq)]
struct Found {
    windows: HashMap<u64, Placed>,
    /// Per window, its spots with its page read (in place of `windows`' for that window: a
    /// browser's toolbar is in them too), kept only while its page is switched on and it is in
    /// front (`placed`).
    pages: HashMap<u64, PagePlaced>,
    desktop: Vec<Spot>,
    /// Where the desktop's icons are, while text is kept free (`SpotRules::keep_free`).
    icons: Vec<OnDesktop>,
    taskbars: Vec<Spot>,
    taskbar_at: Vec<(u64, Rect)>,
    /// Windows that show web content, as told apart.
    web: Vec<WebWindow>,
}

#[derive(Clone, PartialEq)]
struct Placed {
    at: Rect,
    spots: Vec<Spot>,
}

#[derive(Clone, PartialEq)]
struct PagePlaced {
    /// The program, whose page switch they follow.
    app: String,
    placed: Placed,
}

impl Apps {
    /// Starts looking; `changed` is called on the thread whenever what was found changed.
    pub(super) fn start(parts: AppParts, control: AppsControl, changed: impl Fn() + Send + 'static) -> Apps {
        let shared = Arc::new(Shared { state: Mutex::new(State::default()), wake: Condvar::new() });
        let (inner, pace) = (Arc::clone(&shared), control.clone());
        let thread = thread::Builder::new()
            .name("companions-apps".into())
            .spawn(move || run(inner, parts, pace, Box::new(changed)))
            .ok();
        let weak = Arc::downgrade(&shared);
        control.set_waker(Some(Box::new(move || {
            if let Some(shared) = weak.upgrade() {
                shared.lock().woken = true;
                shared.wake.notify_one();
            }
        })));
        Apps { shared, control, thread }
    }

    /// The latest windows and taskbars, for the thread to look into (the window in front as
    /// `front` says).
    pub(super) fn see(&self, snapshot: &Snapshot) {
        let mut snap = snapshot.clone();
        snap.spots.clear();
        snap.foreground = front(snapshot);
        self.shared.lock().snapshot = Some(Arc::new(snap));
    }

    /// Something happened in these windows: look again soon.
    pub(super) fn nudge(&self, heard: Heard) {
        if heard.nothing() {
            return;
        }
        let mut st = self.shared.lock();
        st.heard.changed.extend(heard.changed);
        st.heard.scrolled.extend(heard.scrolled);
        st.heard.titled.extend(heard.titled);
        drop(st);
        self.shared.wake.notify_one();
    }

    /// The spots for this snapshot as `spots::choose` keeps them: those of its windows moved
    /// with them (a window that changed size has none until it was looked at again; a page's
    /// only while switched on and in front), the desktop's and the taskbars'.
    pub(super) fn place(&self, snapshot: &Snapshot) -> Vec<Spot> {
        let found = Arc::clone(&self.shared.lock().found);
        placed(&found, snapshot, front(snapshot), &self.control.rules(), &self.control.bodies())
    }

    /// Where the desktop's icons are, as far as they are to be kept free (`Snapshot::icons`).
    pub(super) fn icons(&self) -> Vec<OnDesktop> {
        if self.control.rules().keep_free { self.shared.lock().found.icons.clone() } else { Vec::new() }
    }

    /// The windows of this snapshot that show web content, the one in front marked.
    pub(super) fn web(&self, snapshot: &Snapshot) -> Vec<WebWindow> {
        let found = Arc::clone(&self.shared.lock().found);
        let front = front(snapshot);
        found
            .web
            .iter()
            .filter(|x| snapshot.windows.iter().any(|w| w.id == x.id))
            .map(|x| WebWindow { front: Some(x.id) == front, ..x.clone() })
            .collect()
    }
}

/// What `Apps::place` gives: every window's spots moved with it, a window's page spots instead
/// of its own only while `front` is that window and its page is switched on, the taskbars' and
/// the desktop's; then `choose`.
fn placed(found: &Found, snapshot: &Snapshot, front: Option<u64>, rules: &SpotRules, bodies: &[Rect]) -> Vec<Spot> {
    let mut out = Vec::new();
    for w in &snapshot.windows {
        let page = found.pages.get(&w.id).filter(|p| front == Some(w.id) && rules.page_on(&p.app, Engine::Chromium)).map(|p| &p.placed);
        let Some(p) = page.or_else(|| found.windows.get(&w.id)) else { continue };
        if p.at.width() != w.bounds.width() || p.at.height() != w.bounds.height() {
            continue;
        }
        let (dx, dy) = (w.bounds.left - p.at.left, w.bounds.top - p.at.top);
        out.extend(p.spots.iter().map(|s| moved(s, dx, dy)));
    }
    for s in &found.taskbars {
        let Some(t) = snapshot.taskbars.iter().find(|t| On::Taskbar(t.id) == s.on) else { continue };
        let Some((_, at)) = found.taskbar_at.iter().find(|(id, _)| *id == t.id) else { continue };
        if at.width() != t.bounds.width() || at.height() != t.bounds.height() {
            continue;
        }
        let here = moved(s, t.bounds.left - at.left, t.bounds.top - at.top);
        if here.bar.is_some_and(|r| snapshot.monitors.iter().any(|m| m.id == t.monitor && m.bounds.contains(&r))) {
            out.push(here);
        }
    }
    out.extend(found.desktop.iter().cloned());
    choose(out, rules, bodies)
}

/// The window in front, for pages: the foreground window; or, with the test switch
/// `COMPANIONS_DEBUG_PAGES_FRONT`, only the window it names, whatever has the focus.
fn front(snapshot: &Snapshot) -> Option<u64> {
    match debug_front() {
        None => snapshot.foreground,
        Some(name) => snapshot.windows.iter().find(|w| name.names(w)).map(|w| w.id),
    }
}

/// Which window the test switch puts in front.
#[derive(Clone, Debug, PartialEq)]
enum Named {
    /// The frontmost window of this program (`electron.exe`).
    Program(String),
    /// The frontmost window of this process (`pid:1234`): a stand-in whose program the computer's
    /// user runs too (a Chrome of the test's own).
    Process(u32),
    /// None (`none`, an empty file): no page is read.
    Nothing,
}

impl Named {
    fn parse(text: &str) -> Named {
        let t = text.trim();
        match t.strip_prefix("pid:").map(|p| p.trim().parse::<u32>()) {
            Some(Ok(pid)) => Named::Process(pid),
            Some(Err(_)) => Named::Nothing,
            None if t.is_empty() || t.eq_ignore_ascii_case("none") => Named::Nothing,
            None => Named::Program(t.to_string()),
        }
    }

    fn names(&self, w: &AppWindow) -> bool {
        match self {
            Named::Program(p) => w.owner.eq_ignore_ascii_case(p),
            Named::Process(pid) => w.pid == *pid,
            Named::Nothing => false,
        }
    }
}

/// Test switch `COMPANIONS_DEBUG_PAGES_FRONT=<program>`, `=pid:<process id>` or `=<file>` (the
/// file's text says it, read at most once a second): pages are read as if that window were the one
/// in front, and the window that really is in front never counts, so pages can be tried on a
/// computer in use without taking the focus and without reading the pages of the apps in use.
fn debug_front() -> Option<Named> {
    use std::sync::OnceLock;
    static SWITCH: OnceLock<Option<(String, bool)>> = OnceLock::new();
    static READ: Mutex<Option<(Instant, Named)>> = Mutex::new(None);
    let (value, file) = SWITCH
        .get_or_init(|| {
            let v = std::env::var("COMPANIONS_DEBUG_PAGES_FRONT").ok()?.trim().to_string();
            let file = std::path::Path::new(&v).is_file();
            (!v.is_empty()).then_some((v, file))
        })
        .as_ref()?;
    if !file {
        return Some(Named::parse(value));
    }
    let mut read = READ.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((_, named)) = read.as_ref().filter(|(at, _)| at.elapsed() < Duration::from_secs(1)) {
        return Some(named.clone());
    }
    let named = Named::parse(&std::fs::read_to_string(value).unwrap_or_default());
    *read = Some((Instant::now(), named.clone()));
    Some(named)
}

impl Drop for Apps {
    fn drop(&mut self) {
        self.control.set_waker(None);
        self.shared.lock().stop = true;
        self.shared.wake.notify_one();
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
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

/// What the thread keeps about one window between looks.
struct Seen {
    at: Rect,
    app: Program,
    controls: Vec<Spot>,
    lines: Vec<Spot>,
    /// Documents whose visible lines are read again and again.
    docs: Vec<Doc>,
    /// Which of them the next turn begins with (`lines::turn`).
    first_doc: usize,
    looked: Option<Instant>,
    /// Looks so far: a new window is looked at again soon (it may still be building itself).
    looks: u32,
    read: Option<Instant>,
    /// Left alone until then (it failed or was slow), and how often in a row.
    rest_until: Option<Instant>,
    strikes: u32,
    /// A browser window not laid out as known: not read (looked at again now and then).
    closed: bool,
    /// Web content (Chromium's or Firefox's window, a WebView2, CEF or MSHTML window inside, a
    /// process running WebView2, an element made by Chromium or Gecko). Besides a browser's own
    /// controls, never read again while the window lives, but its page when switched on.
    web: Option<Web>,
    /// A browser laid out as known (its address bar was found), and its own controls from its
    /// last look, which its page is read together with.
    browser: bool,
    own: Vec<Part>,
    /// Its page, while switched on and in front.
    page: Option<Page>,
    /// Its program is switched off: nothing kept, nothing read (`park`).
    off: bool,
    /// Looks and reads since the last log line.
    calls: u32,
}

impl Seen {
    /// A window nothing is known of yet.
    fn new(at: Rect, app: Program) -> Seen {
        Seen {
            at,
            app,
            controls: Vec::new(),
            lines: Vec::new(),
            docs: Vec::new(),
            first_doc: 0,
            looked: None,
            looks: 0,
            read: None,
            rest_until: None,
            strikes: 0,
            closed: false,
            web: None,
            browser: false,
            own: Vec::new(),
            page: None,
            off: false,
            calls: 0,
        }
    }
}

/// A window's web page while it is switched on and the window is in front.
#[derive(Default)]
struct Page {
    /// The page's document, found once and kept while it answers.
    doc: Option<IUIAutomationElement>,
    /// Whether that is still the page the window shows, by the runtime id of the document that was read, and when the window was asked
    /// for its document last.
    tab: Tab<u64>,
    asked: Option<Instant>,
    /// Which of its parts hold a great many, as its reads found out.
    sizes: page::Sizes,
    cut: Cut,
    /// Looks for the document that found none in a row, and when to look again.
    misses: u32,
    find_at: Option<Instant>,
    /// The last read (or look for the document), whether its events said something changed since,
    /// and how it moves (its scroll events).
    read: Option<Instant>,
    changed: bool,
    scroll: Scroll,
    /// What moved is read whatever it costs; other changes in it so often (`READS`).
    jumped: bool,
    reads_left: Allowance,
    /// The spots of the last read, where the window was then (a browser's own among them); None
    /// while there is none to show (not found yet, scrolling, failed): the window's own then.
    at: Rect,
    spots: Option<Vec<Spot>>,
    /// Its elements then for the rules, what lies over their lines, and whether a place stays only for whoever is on it.
    parts: Vec<Part>,
    cover: Cover,
    keeps: bool,
    /// For the log: the last read's elements and whether it was cut short; reads and calls since
    /// the last log line.
    elements: usize,
    capped: bool,
    reads: u32,
    calls: u32,
}

impl Page {
    fn go_to(&mut self, bounds: Rect) {
        if self.at == bounds || self.at.width() != bounds.width() || self.at.height() != bounds.height() {
            return;
        }
        let (dx, dy) = (bounds.left - self.at.left, bounds.top - self.at.top);
        self.cover.shift(&mut self.parts, dx, dy);
        if let Some(spots) = &mut self.spots {
            for s in spots { *s = moved(s, dx, dy); }
        }
        self.at = bounds;
    }
}

/// The places of a window's page as it was read, with the browser's own controls if it is one. `bodies`: where companions
/// are; the place one of them is on doesn't go at once (`Cover::keep`).
fn page_places(seen: &mut Seen, w: &AppWindow, size: f64, parts: AppParts, bodies: &[Rect]) {
    let find = Find { fields: parts.controls, edges: parts.edges, by_hand: true };
    let measure = Measure { unit: unit_of(&w.bounds) / DEFAULT_SIZE, size };
    // A browser's own controls from its last look, where the window is now.
    let (dx, dy) = (w.bounds.left - seen.at.left, w.bounds.top - seen.at.top);
    let own: Vec<Part> = seen.own.iter().map(|p| Part { rect: shift(&p.rect, dx, dy), ..p.clone() }).collect();
    let Some(page) = seen.page.as_mut() else { return };
    // The same ids as the window's own spots (a browser's address bar keeps its id, so a companion standing there stays
    // when the page comes and goes).
    let mut spots = window_spots(&join_page(&own, &page.parts, 0), &w.bounds, measure, (&seen.app.exe, &seen.app.name), find);
    let was = page.spots.take().unwrap_or_default();
    page.keeps = page.cover.keep(&page.parts, &was, &mut spots, bodies, Instant::now());
    page.spots = Some(spots);
}

/// The window's program was switched off: forget what it had (the text patterns and its page
/// too) and look at it afresh if it is switched on again.
fn park(seen: &mut Seen) {
    seen.off = true;
    seen.controls.clear();
    seen.lines.clear();
    seen.docs.clear();
    seen.own.clear();
    seen.page = None;
    (seen.looked, seen.read) = (None, None);
}

struct Doc {
    text: Box<dyn Text>,
    bounds: Rect,
    lines: Lines,
}

/// Numbers for the debug log.
#[derive(Default)]
struct Stats {
    calls: u32,
    reads: u32,
    failures: u32,
    uia: Duration,
    slowest: Duration,
    /// Of `calls`, those for the desktop's icons and for the taskbars.
    desktop_calls: u32,
    taskbar_calls: u32,
    /// Windows passed over because their program is switched off (per wake-up, added up).
    skipped: u32,
    /// Pages: reads (looks for the document included), the calls into the apps they took, and
    /// their time (also in `uia`).
    page_reads: u32,
    page_calls: u32,
    page_uia: Duration,
    /// The longest single call of its reads.
    page_longest: Duration,
}

/// What the thread can't do without, tried again until it is there: making it once failed on a busy computer (seen in a test), and
/// then no window would have places until the app starts again. None once the thread is to end.
fn made<T>(shared: &Shared, again: Duration, mut make: impl FnMut() -> Option<T>) -> Option<T> {
    loop {
        if let Some(made) = make() {
            return Some(made);
        }
        let (st, _) = shared.wake.wait_timeout_while(shared.lock(), again, |st| !st.stop).unwrap_or_else(|e| e.into_inner());
        if st.stop {
            return None;
        }
    }
}

fn run(shared: Arc<Shared>, parts: AppParts, control: AppsControl, changed: Box<dyn Fn() + Send>) {
    let _dpi = DpiScope::per_monitor_v2();
    // SAFETY: COM is initialized for this thread and uninitialized after everything COM is dropped.
    unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
            return;
        }
        if let Some(uia) = made(&shared, TRY_AGAIN, || Uia::new().ok()) {
            Looker::new(uia, parts, control).run(&shared, &*changed);
        }
        CoUninitialize();
    }
}

struct Looker {
    uia: Rc<Uia>,
    /// The same, for what windows are asked about their pages.
    pages: Rc<dyn Pages>,
    parts: AppParts,
    control: AppsControl,
    seen: HashMap<u64, Seen>,
    desktop: Vec<Spot>,
    /// The cells of the icons those are on.
    icons: icons::Cells,
    desktop_looked: Option<Instant>,
    background: super::spots::Background,
    taskbars: Vec<Spot>,
    taskbars_looked: Option<Instant>,
    /// The taskbars when they were looked at (moved or resized: look again).
    taskbar_at: Vec<(u64, Rect)>,
    programs: Programs,
    /// Windows out of reach in the last pass (programs running as administrator).
    out_of_reach: usize,
    /// Whether the last wake-up was told not to look.
    off: bool,
    /// The user's switches as last followed, and the smallest size on screen, which places
    /// inside windows are measured with.
    rules: SpotRules,
    size: f64,
    stats: Stats,
    stats_since: Instant,
}

/// What a window's events said since its last turn.
#[derive(Clone, Copy, Default)]
struct Nudge {
    changed: bool,
    scrolled: bool,
}

impl Looker {
    fn new(uia: Uia, parts: AppParts, control: AppsControl) -> Looker {
        let uia = Rc::new(uia);
        Looker {
            pages: Rc::clone(&uia) as Rc<dyn Pages>,
            uia,
            parts,
            control,
            rules: SpotRules::default(),
            size: DEFAULT_SIZE,
            seen: HashMap::new(),
            desktop: Vec::new(),
            icons: Vec::new(),
            desktop_looked: None,
            background: Default::default(),
            taskbars: Vec::new(),
            taskbars_looked: None,
            taskbar_at: Vec::new(),
            programs: Programs::default(),
            out_of_reach: 0,
            off: false,
            stats: Stats::default(),
            stats_since: Instant::now(),
        }
    }

    unsafe fn run(mut self, shared: &Shared, changed: &dyn Fn()) {
        let mut published = Arc::new(Found::default());
        let mut last_pass = Instant::now();
        loop {
            let since = last_pass.elapsed();
            if since < MIN_PASS {
                thread::sleep(MIN_PASS - since);
            }
            let (snapshot, heard) = {
                let mut st = shared.lock();
                if !st.stop && !st.woken && (st.heard.nothing() || self.off) {
                    st = shared.wake.wait_timeout(st, self.tick()).map(|(g, _)| g).unwrap_or_else(|e| e.into_inner().0);
                }
                if st.stop {
                    return;
                }
                st.woken = false;
                (st.snapshot.clone(), std::mem::take(&mut st.heard))
            };
            last_pass = Instant::now();
            // The user's switches first, also while nothing is looked at: what they switched off
            // is gone from the next snapshot.
            self.follow(self.control.rules());
            self.measure_with(self.control.size());
            // Nothing is looked at while nobody watches or everything is switched off; coming
            // back, everything is looked at afresh (windows may have changed meanwhile).
            match Cadence::at(self.control.pace()).filter(|_| !self.rules.nowhere()) {
                None => self.off = true,
                Some(cadence) => {
                    if std::mem::take(&mut self.off) {
                        for s in self.seen.values_mut() {
                            (s.looked, s.read) = (None, None);
                            if let Some(p) = s.page.as_mut() {
                                p.read = None;
                            }
                        }
                        (self.desktop_looked, self.taskbars_looked) = (None, None);
                    }
                    if let Some(snapshot) = &snapshot {
                        self.pass(snapshot, &heard, &cadence);
                    }
                }
            }
            if let Some(snapshot) = &snapshot {
                let found = Arc::new(self.found(snapshot));
                if found != published {
                    published = Arc::clone(&found);
                    shared.lock().found = found;
                    changed();
                }
            }
            self.log_stats();
        }
    }

    /// How long it waits for something to happen before the next wake-up. (A page that is asked what is at a point has the
    /// answer with the next one: `covered`.)
    fn tick(&self) -> Duration {
        let asking = || self.control.pace().factor() == 1 && self.seen.values().any(|s| s.page.as_ref().is_some_and(|p| p.cover.asking()));
        if self.off {
            TICK_OFF
        } else if asking() {
            Duration::ZERO
        } else {
            TICK
        }
    }

    /// The user's switches changed: what was switched off is forgotten (no spots, no text
    /// patterns or page kept), what was switched on is due at once.
    fn follow(&mut self, rules: SpotRules) {
        if rules == self.rules {
            return;
        }
        let was = std::mem::replace(&mut self.rules, rules);
        let rules = &self.rules;
        if !rules.looks_at_icons() {
            self.desktop.clear();
            self.icons.clear();
        } else if !was.looks_at_icons() {
            self.desktop_looked = None;
        }
        if !rules.taskbar {
            self.taskbars.clear();
            self.taskbar_at.clear();
        } else if !was.taskbar {
            self.taskbars_looked = None;
        }
        for s in self.seen.values_mut() {
            if !rules.app_on(&s.app.exe) {
                park(s);
            } else if !rules.page_on(&s.app.exe, Engine::Chromium) {
                // Its page switched off: no call goes into it from now on.
                s.page = None;
            }
        }
    }

    /// A smaller or larger companion is the smallest on screen now: every window is measured
    /// afresh when its turn comes, and keeps what it has until then.
    fn measure_with(&mut self, size: f64) {
        if std::mem::replace(&mut self.size, size) == size {
            return;
        }
        for s in self.seen.values_mut() {
            s.looked = None;
            if let Some(p) = s.page.as_mut() {
                p.read = None;
            }
        }
    }

    /// One wake-up: the foreground window first, then the windows behind, the desktop and the
    /// taskbar, while the budget lasts; only what the user's switches allow.
    unsafe fn pass(&mut self, snapshot: &Snapshot, heard: &Heard, cadence: &Cadence) {
        let now = Instant::now();
        let started = Instant::now();
        let alive: HashSet<u64> = snapshot.windows.iter().map(|w| w.id).collect();
        self.seen.retain(|id, _| alive.contains(id));
        self.background.retain(&alive);
        let pids: Vec<u32> = snapshot.windows.iter().map(|w| w.pid).collect();
        self.programs.keep_only(&pids);
        let in_budget = || started.elapsed() < BUDGET;
        let rules = self.rules.clone();

        if (self.parts.controls || self.parts.edges || self.parts.text) && rules.inside() {
            self.out_of_reach = 0;
            // Windows of programs switched off are passed over by their process alone (no UI
            // Automation), and leave their turn to the others. (A frame that nothing is in yet is
            // barred: its program could be one of them.)
            let mut off: HashSet<u64> = HashSet::new();
            if rules.some_apps_off() {
                for w in &snapshot.windows {
                    if snapshot.barred.contains(&w.id) || !rules.app_on(&self.programs.of_window(w).exe) {
                        off.insert(w.id);
                    }
                }
                self.stats.skipped += off.len() as u32;
            }
            let windows = self.background.select(snapshot, BACK_WINDOWS, |w| !off.contains(&w.id),
                |id| self.seen.get(&id).and_then(|s| s.looked), started, cadence.back_controls);
            // A page is read only while its window is in front: any other window's page is
            // forgotten now (no call into it).
            for (id, s) in self.seen.iter_mut() {
                if s.page.is_some() && Some(*id) != snapshot.foreground {
                    s.page = None;
                }
            }
            self.follow_tab(snapshot.foreground, &heard.titled, now);
            for (w, _) in windows {
                if !in_budget() {
                    break;
                }
                let front = Some(w.id) == snapshot.foreground;
                let scrolled = heard.scrolled.contains(&w.id);
                let nudge = Nudge { changed: scrolled || heard.changed.contains(&w.id), scrolled };
                self.window(w, front, nudge, now, cadence);
            }
        }
        for (id, s) in &mut self.seen {
            if Some(*id) != snapshot.foreground {
                super::spots::expire(&mut s.lines, s.read, started, cadence.back_text, &self.control);
                super::spots::expire(&mut s.controls, s.looked, started, cadence.back_controls, &self.control);
            }
        }
        if rules.looks_at_icons() && self.parts.desktop && in_budget() && due(self.desktop_looked, cadence.desktop, now) {
            let t0 = Instant::now();
            let mut known = (std::mem::take(&mut self.icons), std::mem::take(&mut self.desktop));
            let result = refresh_desktop(&mut known, snapshot, || icons::icon_spots(&self.uia, &mut self.programs, &snapshot.monitors));
            (self.icons, self.desktop) = known;
            if let Some(success) = result {
                self.desktop_looked = Some(now);
                self.count(t0.elapsed(), !success);
                self.stats.desktop_calls += 1;
            }
        }
        let bars: Vec<(u64, Rect)> = snapshot.taskbars.iter().map(|t| (t.id, t.bounds)).collect();
        if self.parts.taskbar && rules.taskbar && in_budget() && (due(self.taskbars_looked, cadence.taskbar, now) || bars != self.taskbar_at) {
            self.taskbars_looked = Some(now);
            self.taskbar_at = bars;
            let mut found = Vec::new();
            for t in &snapshot.taskbars {
                let t0 = Instant::now();
                let spot = taskbar::search_box(&self.uia, &mut self.programs, t.id, &t.bounds, unit_of(&t.bounds));
                self.count(t0.elapsed(), false);
                self.stats.taskbar_calls += 1;
                found.extend(spot);
            }
            self.taskbars = found;
        }
    }

    /// Whether the window in front still shows the page that was read (`tab.rs`): whether its document is still the one the window's
    /// tree leads to. (The page itself isn't asked: whether a browser goes on answering for one whose tab is behind is its own affair.)
    /// When it isn't, its places go at once, and a moment later the page that is there now is looked for (`page`).
    unsafe fn follow_tab(&mut self, front: Option<u64>, titled: &HashSet<u64>, now: Instant) {
        let Some(id) = front else { return };
        let Some(seen) = self.seen.get_mut(&id) else { return };
        let rests = seen.rest_until.is_some_and(|t| now < t);
        let Some(page) = seen.page.as_mut() else { return };
        if titled.contains(&id) {
            page.tab.retitled(now);
        }
        // The document of a page behind may go on answering as if it still showed.
        if !rests && page.asked.is_some_and(|t| now.saturating_duration_since(t) >= UNASKED * self.control.pace().factor()) {
            page.tab.unsure();
        }
        let (t0, mut calls) = (Instant::now(), 0);
        let gone = page.tab.gone(self.control.pace().factor(), now, |was, why| {
            if rests {
                return Ok(why != Why::Title); // nobody may ask now, and with another title it may be another one
            }
            calls = 2;
            match self.pages.document(hwnd(id)) {
                Ok(Some((_, is))) => Ok(is == *was),
                Err(e) if timed_out(&e) => Err(e),
                // (None for a moment, and nothing says that the page changed: it is read now and then, which tells whether it is gone.)
                Ok(None) | Err(_) => Ok(why == Why::Now),
            }
        });
        if calls > 0 {
            page.asked = Some(now);
        }
        let failed = gone.is_err();
        match gone {
            Ok(false) => page.calls = page.calls.saturating_add(calls),
            Ok(true) => *page = Page { tab: std::mem::take(&mut page.tab), ..Page::default() },
            // (Found anew once the window isn't left alone any more.)
            Err(_) => {
                seen.page = None;
                strike(seen);
            }
        }
        if calls > 0 {
            let took = t0.elapsed();
            self.stats.page_calls += calls;
            self.stats.page_uia += took;
            self.count(took, failed);
        }
    }

    /// Looks into one window when it is due: its controls now and then, its text more often,
    /// and its page (in front, switched on) as `spots::page_step` says.
    unsafe fn window(&mut self, w: &AppWindow, front: bool, nudge: Nudge, now: Instant, cadence: &Cadence) {
        let program = self.programs.of_window(w);
        if program.out_of_reach {
            // Running as administrator: UI Automation can't reach it. Skipped, quietly.
            self.seen.remove(&w.id);
            self.out_of_reach += 1;
            return;
        }
        let seen = self.seen.entry(w.id).or_insert_with(|| Seen::new(w.bounds, program.clone()));
        seen.app = program;
        seen.off = false;
        // What its events said reaches its page even while it rests: while it scrolls (not after
        // one jump), its spots go.
        if let Some(page) = seen.page.as_mut() {
            page.changed |= nudge.changed || nudge.scrolled;
            if nudge.scrolled {
                page.scroll.heard(now, cadence.page_quiet);
                page.jumped = true;
                if page.scroll.moving(now, cadence.page_quiet) == Some(true) {
                    page.spots = None;
                }
            }
        }
        if seen.web == Some(Web::Sealed) || seen.rest_until.is_some_and(|t| now < t) {
            return;
        }
        // Its own controls (and text): not for a window that shows web content, but a browser's
        // own (Chrome's and Edge's toolbar, `controls::walk_browser`).
        if seen.web.is_none() || controls::chromium(&w.class) {
            let resized = seen.at.width() != w.bounds.width() || seen.at.height() != w.bounds.height();
            let (controls_every, text_every) = if front { (cadence.front_controls, cadence.front_text) } else { (cadence.back_controls, cadence.back_text) };
            let settling = !self.background.rotating(w.id) && seen.looks == 1 && due(seen.looked, SETTLE, now);
            let look = resized || settling || due(seen.looked, controls_every, now);
            let soon = due(seen.read, cadence.nudge_text, now);
            let ask = due(seen.read, text_every, now) || (nudge.changed && soon);
            for d in &mut seen.docs {
                d.lines.again |= nudge.changed;
                if ask {
                    d.lines.ask();
                }
            }
            // (What the last turn had no time for goes on as soon as after a change.)
            let read = soon && seen.docs.iter().any(|d| d.lines.due);
            if look {
                self.look(w);
            } else if read {
                self.read(w, false);
            }
        }
        self.page(w, front, now, cadence);
    }

    /// The window's page, when its program's page is switched on and it is in front: read as
    /// `spots::page_step` says; otherwise forgotten, with no call into it.
    unsafe fn page(&mut self, w: &AppWindow, front: bool, now: Instant, cadence: &Cadence) {
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        let on = front && seen.web == Some(Web::Chromium) && self.rules.page_on(&seen.app.exe, Engine::Chromium);
        if !on {
            seen.page = None;
            return;
        }
        let page = seen.page.get_or_insert_with(Page::default);
        if page.tab.behind() && !page.tab.look_due(now) {
            return;
        }
        page.go_to(w.bounds);
        // A window that changed size has none of its spots shown (`placed`): read it again soon.
        if page.spots.is_some() && (page.at.width() != w.bounds.width() || page.at.height() != w.bounds.height()) {
            (page.changed, page.jumped) = (true, true);
        }
        // While the document isn't there yet, look for it again when due, more rarely each time.
        let retry = page.doc.is_none() && page.find_at.is_some_and(|t| now >= t);
        let since = page.read.map(|t| now.saturating_duration_since(t));
        let may = page.jumped || page.reads_left.left(READS, self.control.pace().factor(), now);
        match page_step(true, since, (page.changed && may) || retry, page.scroll.moving(now, cadence.page_quiet), cadence) {
            PageStep::Off | PageStep::Keep => {}
            PageStep::Scrolling => {
                page.spots = None;
                page.cover.scrolled();
            }
            PageStep::Read => {
                if since.is_some_and(|d| d < cadence.page_poll) && !page.jumped && !retry {
                    page.reads_left.spend();
                }
                page.jumped = false;
                self.read_page(w, now, cadence);
            }
        }
        self.uncover(w);
    }

    /// Asks what lies over the lines of the page's places (`covered`): a few points each pass, first where somebody is.
    unsafe fn uncover(&mut self, w: &AppWindow) {
        let (parts, size) = (self.parts, self.size);
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        let Some(page) = seen.page.as_mut().filter(|p| p.at == w.bounds && !p.parts.is_empty()) else { return };
        let Some(spots) = &page.spots else { return };
        let (started, bodies) = (Instant::now(), self.control.bodies());
        let known: HashMap<u64, usize> = page.parts.iter().enumerate().map(|(i, p)| (p.id, i)).collect();
        page.cover.slower = self.control.pace().factor();
        let (mut changed, mut failed) = (false, false);
        while started.elapsed() < ASKING {
            let unit = unit_of(&w.bounds) / DEFAULT_SIZE;
            let Some(point) = page.cover.next(&page.parts, spots, &bodies, unit, Instant::now()) else { break };
            let answer = self.pages.at(&known, point.x, point.y);
            failed = answer.is_err();
            changed |= page.cover.hear(&page.parts, &bodies, answer.unwrap_or(None), Instant::now());
            page.calls = page.calls.saturating_add(1);
            if failed {
                break;
            }
        }
        page.changed |= std::mem::take(&mut page.cover.stirred);
        if changed {
            page.cover.mark(&mut page.parts);
        }
        if changed || page.keeps {
            page_places(seen, w, size, parts, &bodies);
        }
        self.count(started.elapsed(), failed);
    }

    /// Reads the window's page: its document (found once), then its visible part, into spots
    /// with the browser's own controls if it is one.
    unsafe fn read_page(&mut self, w: &AppWindow, now: Instant, cadence: &Cadence) {
        let t0 = Instant::now();
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        let Some(page) = seen.page.as_mut() else { return };
        page.read = Some(now);
        page.changed = false;
        page.tab.looking();
        page.tab.found(0);
        page.reads = page.reads.saturating_add(1);
        let mut calls = 0;
        let mut failed = false;
        if page.doc.is_none() {
            calls += 2;
            match self.pages.document(hwnd(w.id)) {
                Ok(Some((doc, _))) => (page.doc, page.asked, page.misses, page.find_at) = (Some(doc), Some(now), 0, None),
                Ok(None) => {
                    // The app builds its page's tree after the first call: look again in 1, 2,
                    // 4 s... at most as rarely as the poll.
                    page.misses = page.misses.saturating_add(1);
                    let wait = (cadence.page_every * (1u32 << (page.misses - 1).min(4))).min(cadence.page_poll);
                    page.find_at = Some(now + wait);
                    page.spots = None;
                }
                Err(_) => failed = true,
            }
        }
        if let Some(doc) = page.doc.clone() {
            match self.pages.read(&doc, &w.bounds, &mut page.sizes) {
                Ok(Some(read)) => {
                    calls += read.calls;
                    page.tab.found(read.els[0].id);
                    self.stats.page_longest = self.stats.page_longest.max(read.longest);
                    if read.pointed {
                        page.cover.interrupted();
                    }
                    page.changed |= page.cut.again(read.late);
                    let was = std::mem::replace(&mut page.parts, controls::parts(&read.els, unit_of(&w.bounds) / DEFAULT_SIZE));
                    let same = |(a, b): (&Part, &Part)| a.id == b.id && a.rect == b.rect;
                    let changed = was.len() != page.parts.len() || !was.iter().zip(&page.parts).all(same);
                    page.cover.read(&page.parts, changed);
                    page.cover.mark(&mut page.parts);
                    page.at = w.bounds;
                    (page.elements, page.capped) = (read.els.len(), read.capped);
                    page_places(seen, w, self.size, self.parts, &self.control.bodies());
                }
                // Not showing (another tab in front, the page being replaced) or gone: look for
                // it again in a second.
                other => {
                    calls += 1;
                    failed = other.is_err();
                    (page.doc, page.spots) = (None, None);
                    page.find_at = Some(now + cadence.page_every);
                }
            }
        }
        if let Some(page) = seen.page.as_mut() {
            page.calls = page.calls.saturating_add(calls);
        }
        seen.calls = seen.calls.saturating_add(1);
        if failed {
            strike(seen);
        }
        let took = t0.elapsed();
        self.stats.page_reads += 1;
        self.stats.page_calls += calls;
        self.stats.page_uia += took;
        self.count(took, failed);
    }

    /// The window's control view in one call (a browser's own controls element by element):
    /// its boxes and its documents.
    unsafe fn look(&mut self, w: &AppWindow) {
        let t0 = Instant::now();
        let browser = controls::chromium(&w.class);
        // A web engine's own window (Firefox), web content in a window of its own inside, or a
        // process running WebView2: not read at all (class names and the process list only,
        // before any UI Automation call). Chromium's top-level windows show a page too.
        if browser {
            if let Some(seen) = self.seen.get_mut(&w.id) {
                seen.web = Some(Web::Chromium);
            }
        } else {
            let web = controls::web_class(&w.class).max(controls::web_inside(hwnd(w.id)));
            let web = web.or_else(|| controls::runs_webview(app_pid(w)).then_some(Web::Chromium));
            if let Some(web) = web {
                self.web_found(w.id, web);
                return;
            }
        }
        let result = if browser {
            controls::walk_browser(&self.uia, hwnd(w.id))
        } else {
            self.uia.automation.ElementFromHandleBuildCache(hwnd(w.id), &self.uia.tree).map(|root| {
                let mut els = Vec::new();
                collect(&root, &mut els);
                Some(els)
            })
        };
        let took = t0.elapsed();
        self.count(took, result.is_err());
        let (parts, s) = (self.parts, unit_of(&w.bounds));
        let measure = Measure { unit: s / DEFAULT_SIZE, size: self.size };
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        // A window's first look is often slow (it is still opening, and the connection to its
        // program is made): only later ones count as slow.
        let first = seen.looked.is_none();
        seen.looked = Some(Instant::now());
        seen.looks = seen.looks.saturating_add(1);
        seen.calls = seen.calls.saturating_add(1);
        seen.at = w.bounds;
        let els = match result {
            Ok(Some(els)) => els,
            // Failed, or a browser window that isn't laid out as known: nothing.
            other => {
                if other.is_err() {
                    strike(seen);
                }
                seen.closed = other.is_ok();
                seen.controls.clear();
                seen.lines.clear();
                seen.docs.clear();
                seen.own.clear();
                return;
            }
        };
        seen.closed = false;
        // The last fence, for other apps' windows: an element made by Chromium or Gecko (web
        // content hosted without a window of its own). This read is thrown away and the window is
        // never read again. (A browser's own controls are made by Chromium too; its walk is fenced.)
        if !browser {
            if let Some(web) = els.iter().filter_map(|e| e.web).max() {
                self.web_found(w.id, web);
                return;
            }
        }
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        if took > SLOW && !first {
            strike(seen);
        } else {
            seen.strikes = 0;
        }
        // Fields, and every other free edge, but not in a browser: its page isn't read here, so
        // what lies under its toolbar is unknown (with its page read, `read_page` finds them).
        let find = Find { fields: parts.controls, edges: parts.edges && !browser, by_hand: true };
        let own = controls::parts(&els, measure.unit);
        seen.controls = if find.fields || find.edges { window_spots(&own, &w.bounds, measure, (&seen.app.exe, &seen.app.name), find) } else { Vec::new() };
        if browser {
            seen.browser = true;
            seen.own = own;
        }
        let mut docs: Vec<Doc> = Vec::new();
        if parts.text && !browser {
            for e in &els {
                if !is_document(e, s) {
                    continue;
                }
                // The same text exposed again inside it (Word's page in its document): once.
                if docs.iter().any(|d| mostly_inside(&e.rect, &d.bounds)) {
                    continue;
                }
                let Ok(text) = e.element.GetCachedPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId) else { continue };
                let old = seen.docs.iter().position(|d| d.bounds == e.rect).map(|k| seen.docs.swap_remove(k).lines);
                docs.push(Doc { text: Box::new(Pattern::new(text)), bounds: e.rect, lines: old.unwrap_or_default() });
            }
        }
        seen.docs = docs;
        if seen.docs.is_empty() {
            seen.lines.clear();
        } else {
            for d in seen.docs.iter_mut() {
                d.lines.full_rows = false; // looked at again: read once more
                d.lines.ask();
            }
            self.read(w, first);
        }
    }

    /// One turn for the documents that are due: one call for the visible ranges, one per range, as many as there is time for.
    unsafe fn read(&mut self, w: &AppWindow, first: bool) {
        let t0 = Instant::now();
        let s = unit_of(&w.bounds);
        let Some(seen) = self.seen.get_mut(&w.id) else { return };
        // Everything of a window is kept relative to where it is now (it may have moved).
        let (dx, dy) = (w.bounds.left - seen.at.left, w.bounds.top - seen.at.top);
        if dx != 0 || dy != 0 {
            seen.controls = seen.controls.iter().map(|s| moved(s, dx, dy)).collect();
            seen.own = seen.own.iter().map(|p| Part { rect: shift(&p.rect, dx, dy), ..p.clone() }).collect();
            for d in seen.docs.iter_mut() {
                d.bounds = shift(&d.bounds, dx, dy);
                d.lines.shift(dx, dy);
            }
            seen.at = w.bounds;
        }
        let (deadline, program) = (t0 + BUDGET, (seen.app.exe.as_str(), seen.app.name.as_str()));
        let failed = lines::turn(&mut seen.docs, &mut seen.first_doc, deadline, |d| &mut d.lines, timed_out, |k, d| {
            read_lines(&mut *d.text, &mut d.lines, deadline)?;
            d.lines.tell(&d.bounds, s, k, program);
            Ok(())
        });
        seen.read = Some(Instant::now());
        seen.lines = seen.docs.iter().flat_map(|d| d.lines.seats.iter().cloned()).collect();
        seen.calls = seen.calls.saturating_add(1);
        let took = t0.elapsed();
        // (A document that failed otherwise is read again when its turn comes: the next look finds what is there now.)
        if (took > SLOW && !first) || failed.as_ref().is_some_and(timed_out) {
            strike(seen);
        }
        self.stats.reads += 1;
        self.count(took, failed.is_some());
    }

    /// A window that shows web content: forgets what it had and never reads it again (but its
    /// page, when it is Chromium's and switched on).
    fn web_found(&mut self, id: u64, web: Web) {
        if let Some(seen) = self.seen.get_mut(&id) {
            seen.web = Some(web);
            seen.looked = Some(Instant::now());
            seen.controls.clear();
            seen.lines.clear();
            seen.docs.clear();
            seen.own.clear();
        }
    }

    fn found(&self, snapshot: &Snapshot) -> Found {
        let mut windows = HashMap::new();
        let mut pages = HashMap::new();
        let mut web = Vec::new();
        for w in &snapshot.windows {
            let Some(seen) = self.seen.get(&w.id) else { continue };
            if seen.web == Some(Web::Chromium) {
                web.push(WebWindow { id: w.id, app: seen.app.exe.clone(), app_name: seen.app.name.clone(), engine: Engine::Chromium, browser: seen.browser, front: false });
            }
            let on = |s: &Spot| Spot { on: On::Window(w.id), ..s.clone() };
            if let Some((at, spots)) = seen.page.as_ref().and_then(|p| Some((p.at, p.spots.as_ref()?))) {
                let spots = spots.iter().map(on).collect();
                pages.insert(w.id, PagePlaced { app: seen.app.exe.clone(), placed: Placed { at, spots } });
            }
            if seen.controls.is_empty() && seen.lines.is_empty() {
                continue;
            }
            let spots = seen.controls.iter().chain(&seen.lines).map(on).collect();
            windows.insert(w.id, Placed { at: seen.at, spots });
        }
        let icons = if self.rules.keep_free { icons::occupied(&self.icons) } else { Vec::new() };
        Found { windows, pages, desktop: self.desktop.clone(), icons, taskbars: self.taskbars.clone(), taskbar_at: self.taskbar_at.clone(), web }
    }

    fn count(&mut self, took: Duration, failed: bool) {
        self.stats.calls += 1;
        self.stats.uia += took;
        self.stats.slowest = self.stats.slowest.max(took);
        if failed {
            self.stats.failures += 1;
        }
    }

    /// Every 10 s: what the last 10 s cost and what each window has, for the debug log.
    fn log_stats(&mut self) {
        let span = self.stats_since.elapsed();
        if span < Duration::from_secs(10) {
            return;
        }
        let now = Instant::now();
        let windows: Vec<serde_json::Value> = self
            .seen
            .values_mut()
            .map(|s| {
                let calls = std::mem::take(&mut s.calls);
                let page = s.page.as_mut().map(|p| {
                    let (reads, calls) = (std::mem::take(&mut p.reads), std::mem::take(&mut p.calls));
                    serde_json::json!({
                        "reads": reads, "calls": calls, "document": p.doc.is_some(), "misses": p.misses,
                        "elements": p.elements, "capped": p.capped, "spots": p.spots.as_ref().map(Vec::len),
                    })
                });
                serde_json::json!({
                    "controls": s.controls.len(),
                    "edges": s.controls.iter().filter(|c| c.id.starts_with("edge")).count(), "lines": s.lines.len(),
                    "docs": s.docs.len(), "resting": s.rest_until.is_some_and(|t| t > now), "strikes": s.strikes,
                    "browser_closed": s.closed, "web": s.web.map(|w| format!("{w:?}").to_lowercase()), "off": s.off, "calls": calls,
                    "page": page,
                })
            })
            .collect();
        let ms = |d: Duration| (d.as_secs_f64() * 1e4).round() / 10.0;
        let entry = serde_json::json!({
            "kind": "apps", "ms": span.as_millis() as u64, "pace": self.control.pace(),
            "calls": self.stats.calls, "desktop_calls": self.stats.desktop_calls, "taskbar_calls": self.stats.taskbar_calls,
            "reads": self.stats.reads, "failures": self.stats.failures, "uia_ms": ms(self.stats.uia),
            "slowest_ms": ms(self.stats.slowest), "desktop": self.desktop.len(), "taskbars": self.taskbars.len(),
            "out_of_reach": self.out_of_reach, "skipped": self.stats.skipped,
            "page_reads": self.stats.page_reads, "page_calls": self.stats.page_calls, "page_ms": ms(self.stats.page_uia),
            "page_longest_ms": ms(self.stats.page_longest),
            "windows": windows,
        });
        *STATS.lock().unwrap_or_else(|e| e.into_inner()) = Some(entry);
        self.stats = Stats::default();
        self.stats_since = Instant::now();
    }
}

/// Left alone for a while after a failure or a slow look, longer each time in a row.
fn strike(seen: &mut Seen) {
    seen.strikes = seen.strikes.saturating_add(1);
    seen.rest_until = Some(Instant::now() + backoff(seen.strikes));
}

fn due(last: Option<Instant>, every: Duration, now: Instant) -> bool {
    last.is_none_or(|t| now.duration_since(t) >= every)
}

/// Documents, multi-line fields and big text controls (a terminal's buffer), with text.
fn is_document(e: &El, s: f64) -> bool {
    let unit = s / DEFAULT_SIZE;
    let big = e.rect.height() as f64 > 60.0 * unit;
    let kind = e.kind == UIA_DocumentControlTypeId.0 || (big && (e.kind == UIA_EditControlTypeId.0 || e.kind == UIA_TextControlTypeId.0));
    kind && e.has_text && !e.offscreen && !e.password && e.rect.width() as f64 >= 150.0 * unit
}

fn mostly_inside(r: &Rect, outer: &Rect) -> bool {
    let area = |r: &Rect| r.width().max(0) as i64 * r.height().max(0) as i64;
    outer.intersect(r).is_some_and(|i| area(&i) * 2 > area(r))
}

/// None while covered. Keep what is known of the icons (`desktop`) and leave the scan due.
fn refresh_desktop<T: Default>(desktop: &mut T, snapshot: &Snapshot, read: impl FnOnce() -> Option<T>) -> Option<bool> {
    let shows = snapshot.monitors.iter().any(|m| !snapshot.windows.iter().any(|w| w.bounds.contains(&m.work)));
    if !shows && !icons_always() {
        return None;
    }
    let found = read();
    let success = found.is_some();
    *desktop = found.unwrap_or_default();
    Some(success)
}

/// Test switch `COMPANIONS_DEBUG_APPS_ICONS=always`: read the desktop's icons even where windows
/// cover them (the engine still keeps companions off what is hidden), to try them on a desktop
/// that is in use.
fn icons_always() -> bool {
    static ALWAYS: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ALWAYS.get_or_init(|| std::env::var("COMPANIONS_DEBUG_APPS_ICONS").is_ok_and(|v| v.trim() == "always"))
}

/// Desktop units per pixel of a companion at the default size, where a rectangle is.
fn unit_of(r: &Rect) -> f64 {
    unit_at(r.left + r.width() / 2, r.top + r.height() / 2)
}

fn unit_at(x: i32, y: i32) -> f64 {
    use ::windows::Win32::Foundation::POINT;
    use ::windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTONEAREST};
    use ::windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
    // SAFETY: plain Win32 queries on a point.
    let dpi = unsafe {
        let m = MonitorFromPoint(POINT { x, y }, MONITOR_DEFAULTTONEAREST);
        let (mut dx, mut dy) = (0u32, 0u32);
        if GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dx, &mut dy).is_err() || dx == 0 {
            96
        } else {
            dx
        }
    };
    DEFAULT_SIZE * dpi as f64 / 96.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::system::{Hold, SpotKind};

    #[test]
    fn what_can_not_be_made_at_once_is_tried_again_until_the_thread_is_to_end() {
        let shared = Shared { state: Default::default(), wake: Condvar::new() };
        let mut tries = 0;
        let made = made(&shared, Duration::from_millis(1), || {
            tries += 1;
            (tries == 3).then_some("made")
        });
        assert_eq!((made, tries), (Some("made"), 3));
        // (Its wait is long: it ends with the thread and not with its time.)
        shared.lock().stop = true;
        assert_eq!(super::made(&shared, Duration::from_secs(600), || None::<()>), None);
    }

    #[test]
    fn covering_checks_can_continue_before_the_next_page_poll() {
        let mut page = Page { at: Rect::new(0, 0, 800, 600), spots: Some(vec![spot("a", 200, "a")]), ..Page::default() };
        let moved = Rect::new(300, 20, 1100, 620);
        page.go_to(moved);
        assert_eq!(page.at, moved);
        let s = &page.spots.as_ref().unwrap()[0];
        assert_eq!((s.x1, s.y), (310, 220));
    }

    fn spot(id: &str, y: i32, app: &str) -> Spot {
        Spot {
            id: id.into(),
            on: On::Window(1),
            kind: SpotKind::Edge,
            x1: 10,
            x2: 50,
            y,
            room: None,
            bar: None,
            line: None,
            at_left: false,
            stand_only: false,
            by_hand: false,
            hold: Hold::No,
            weight: 1.0,
            app: app.into(),
            app_name: "A".into(),
        }
    }

    #[test]
    fn spots_move_with_their_window_and_nested_text_counts_once() {
        let s = Spot { kind: SpotKind::Bar, x2: 50, bar: Some(Rect::new(0, 20, 60, 40)), ..spot("a", 40, "a.exe") };
        let m = moved(&s, 100, -10);
        assert_eq!((m.x1, m.x2, m.y, m.bar), (110, 150, 30, Some(Rect::new(100, 10, 160, 30))));
        assert!(mostly_inside(&Rect::new(10, 10, 90, 90), &Rect::new(0, 0, 100, 100)));
        assert!(!mostly_inside(&Rect::new(60, 60, 200, 200), &Rect::new(0, 0, 100, 100)));
    }

    // ---------- documents that aren't there: what a program answers is made up, all else is as in the app ----------

    use ::windows::core::{Error, Result, HRESULT};
    use ::windows::Win32::UI::Accessibility::UIA_E_TIMEOUT;
    use std::cell::RefCell;
    use std::rc::Rc;

    /// A document with a range for each line, of which every second one is short, so there is a place at the end of each of the others.
    #[derive(Clone, Copy)]
    struct Made {
        left: i32,
        /// So many lines show, from this one on.
        lines: usize,
        top: usize,
        /// How long it takes to tell of a line, the line it can't tell of, and whether it can't tell of any.
        slow: Duration,
        fails: Option<(usize, u32)>,
        gone: bool,
        /// How many lines it was asked for.
        asked: usize,
    }

    const QUICK: Made = Made { left: 100, lines: 10, top: 0, slow: Duration::ZERO, fails: None, gone: false, asked: 0 };
    const FAILS: u32 = 0x8000_4005; // (E_FAIL)

    fn error(code: u32) -> Error {
        Error::from_hresult(HRESULT(code as i32))
    }

    impl Text for Rc<RefCell<Made>> {
        unsafe fn visible(&mut self) -> Result<usize> {
            let made = self.borrow();
            if made.gone { Err(error(FAILS)) } else { Ok(made.lines) }
        }

        unsafe fn rects(&mut self, k: usize, _: usize) -> Result<Vec<Rect>> {
            let mut made = self.borrow_mut();
            thread::sleep(made.slow);
            made.asked += 1;
            let line = made.top + k;
            match made.fails {
                Some((l, code)) if l == line => Err(error(code)),
                _ => {
                    let (top, width) = (300 + 20 * k as i32, if line % 2 == 0 { 200 } else { 50 });
                    Ok(vec![Rect::new(made.left, top, made.left + width, top + 18)])
                }
            }
        }
    }

    /// A window with these documents, looked at already.
    fn window_with(docs: &[Made]) -> (Vec<Rc<RefCell<Made>>>, Looker, AppWindow) {
        let uia = unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            Uia::new().expect("UI Automation")
        };
        let docs: Vec<_> = docs.iter().map(|d| Rc::new(RefCell::new(*d))).collect();
        let bounds = Rect::new(50, 50, 1500, 1800);
        let w = AppWindow { id: 1, pid: std::process::id(), owner: "app.exe".into(), class: "App".into(), bounds, z: 1, in_parts: None };
        let mut seen = Seen::new(bounds, Program::default());
        (seen.looked, seen.looks) = (Some(Instant::now()), 2);
        seen.docs = docs.iter().map(|d| {
            let left = d.borrow().left;
            Doc { text: Box::new(Rc::clone(d)), bounds: Rect::new(left, 100, left + 380, 1700), lines: Lines::default() }
        }).collect();
        let mut looker = Looker::new(uia, AppParts::ALL, AppsControl::default());
        looker.seen.insert(w.id, seen);
        (docs, looker, w)
    }

    const SOON: Duration = Duration::from_millis(100);
    /// When a window behind the one in front is read again anyway.
    const LATER: Duration = Duration::from_secs(3);

    /// The next pass, so long after the last. The places in each document then, and whether one of them is to be read on.
    fn next(looker: &mut Looker, w: &AppWindow, after: Duration, changed: bool) -> (Vec<usize>, bool) {
        let seen = looker.seen.get_mut(&w.id).unwrap();
        seen.read = seen.read.map(|t| t - after);
        unsafe { looker.window(w, false, Nudge { changed, scrolled: false }, Instant::now(), &Cadence::at(super::super::AppsPace::Mains).unwrap()) };
        let seen = &looker.seen[&w.id];
        let places = (0..seen.docs.len()).map(|k| seen.lines.iter().filter(|s| s.id.starts_with(&format!("d{k}"))).count()).collect();
        (places, seen.docs.iter().any(|d| d.lines.due))
    }

    /// How often in a row the window's program didn't answer in time.
    fn strikes(looker: &Looker) -> u32 {
        looker.seen[&1].strikes
    }

    #[test]
    fn a_slow_document_is_read_whole_over_a_few_turns() {
        let (docs, mut looker, w) = window_with(&[Made { lines: 60, slow: Duration::from_millis(2), ..QUICK }]);
        let mut turns = vec![next(&mut looker, &w, SOON, false)];
        while turns.last().unwrap().1 {
            assert!(turns.len() < 60, "{turns:?}");
            turns.push(next(&mut looker, &w, SOON, false));
        }
        assert!(turns.len() > 1, "sixty times two milliseconds in one turn");
        assert!(turns[0].0[0] > 0 && turns.windows(2).all(|t| t[0].0 <= t[1].0), "{turns:?}");
        assert_eq!((&turns.last().unwrap().0, strikes(&looker)), (&vec![30], 0));
        // Each line once, and the first one again with every turn that goes on: whether it is where it was.
        assert_eq!(docs[0].borrow().asked, 60 + turns.len() - 1);
        // It is read once more, and the places stay meanwhile.
        for _ in 0..12 {
            assert_eq!(next(&mut looker, &w, SOON, true).0, [30]);
        }
        // It scrolls in the middle of a round: what was known of it is gone, and only what was read since counts.
        while !looker.seen[&w.id].docs[0].lines.pending() {
            next(&mut looker, &w, SOON, true);
        }
        docs[0].borrow_mut().top = 7;
        let mut turn = next(&mut looker, &w, SOON, false);
        assert!((1..30).contains(&turn.0[0]), "{turn:?}");
        assert!(looker.seen[&w.id].lines.iter().all(|s| s.id.starts_with("d0g1")));
        while turn.1 {
            turn = next(&mut looker, &w, SOON, false);
        }
        assert_eq!((turn.0, strikes(&looker)), (vec![30], 0));
    }

    #[test]
    fn a_range_a_program_cannot_tell_of_is_passed_over() {
        // In the middle, and the first one.
        for line in [4, 0] {
            let (docs, mut looker, w) = window_with(&[Made { fails: Some((line, FAILS)), ..QUICK }]);
            assert_eq!(next(&mut looker, &w, SOON, false), (vec![4], false));
            assert_eq!((strikes(&looker), docs[0].borrow().asked), (0, 10));
        }
    }

    #[test]
    fn a_slow_document_leaves_the_other_its_turn() {
        let (_, mut looker, w) = window_with(&[Made { lines: 60, slow: Duration::from_millis(10), ..QUICK }, Made { left: 500, ..QUICK }]);
        let mut turn = next(&mut looker, &w, SOON, false);
        assert!(turn.0[0] > 0 && turn.0[1] == 0 && turn.1, "{turn:?}");
        let mut before = turn.0;
        for turns in 1.. {
            turn = next(&mut looker, &w, SOON, false);
            assert!(turn.0[0] >= before[0] && turn.0[1] == 5, "{before:?} {turn:?}");
            before = turn.0;
            if !turn.1 {
                break;
            }
            assert!(turns < 60);
        }
        assert_eq!((before, strikes(&looker)), (vec![30, 5], 0));
    }

    #[test]
    fn only_a_program_that_does_not_answer_in_time_is_left_alone() {
        let (docs, mut looker, w) = window_with(&[QUICK, Made { left: 500, ..QUICK }]);
        let asked = || (docs[0].borrow().asked, docs[1].borrow().asked);
        assert_eq!(next(&mut looker, &w, SOON, false), (vec![5, 5], false));
        // A document that is gone has no places. It is asked again with the others.
        docs[0].borrow_mut().gone = true;
        assert_eq!((next(&mut looker, &w, LATER, false), strikes(&looker), asked()), ((vec![0, 5], false), 0, (10, 20)));
        docs[0].borrow_mut().gone = false;
        assert_eq!((next(&mut looker, &w, LATER, false), strikes(&looker), asked()), ((vec![5, 5], false), 0, (20, 30)));
        // No answer for its fourth line: the other isn't even asked.
        docs[0].borrow_mut().fails = Some((3, UIA_E_TIMEOUT));
        assert_eq!((next(&mut looker, &w, LATER, false), strikes(&looker), asked()), ((vec![0, 0], false), 1, (24, 30)));
        next(&mut looker, &w, LATER, true);
        assert_eq!(asked(), (24, 30));
    }

    /// One screen with this window on it, and a taskbar here.
    fn screen_with(w: &AppWindow, bar: Rect) -> Snapshot {
        use crate::system::{Edge, Monitor, Taskbar};
        let bounds = Rect::new(0, 0, 1920, 1080);
        Snapshot {
            monitors: vec![Monitor { id: "one".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: vec![] }],
            taskbars: vec![Taskbar { id: 9, monitor: "one".into(), bounds: bar, edge: Edge::Bottom, auto_hide: true, z: 1, slide: None }],
            windows: vec![w.clone()],
            ..Snapshot::default()
        }
    }

    #[test]
    fn a_page_goes_with_its_window_before_it_is_read_again() {
        let (_, mut looker, w) = window_with(&[]);
        let seen = looker.seen.get_mut(&w.id).unwrap();
        seen.web = Some(Web::Chromium);
        seen.page = Some(Page { at: w.bounds, read: Some(Instant::now()), spots: Some(vec![spot("a", 200, "a")]), ..Page::default() });
        let w = AppWindow { bounds: shift(&w.bounds, 300, 20), ..w };
        unsafe { looker.window(&w, true, Nudge::default(), Instant::now(), &Cadence::at(super::super::AppsPace::Mains).unwrap()) };
        let page = looker.seen[&w.id].page.as_ref().unwrap();
        let s = &page.spots.as_ref().unwrap()[0];
        assert_eq!((page.at, s.x1, s.y), (w.bounds, 310, 220));
    }

    #[test]
    fn a_pass_leaves_a_covered_desktop_and_a_search_box_that_is_not_due_as_they_were() {
        let (_, mut looker, w) = window_with(&[]);
        let w = AppWindow { bounds: Rect::new(0, 0, 1920, 1080), ..w };
        // (No look into the window, so nothing of this computer is asked.)
        looker.parts = AppParts { desktop: true, taskbar: true, controls: false, edges: false, text: false };
        let at = Rect::new(0, 1030, 1920, 1080);
        let icon = Spot { on: On::Desktop, ..spot("icon1", 300, "explorer.exe") };
        let search = Spot { on: On::Taskbar(9), kind: SpotKind::Bar, bar: Some(Rect::new(10, 1040, 250, 1070)), ..spot("search", 1070, "shell") };
        (looker.desktop, looker.taskbars) = (vec![icon.clone()], vec![search.clone()]);
        (looker.taskbars_looked, looker.taskbar_at) = (Some(Instant::now()), vec![(9, at)]);
        let snap = screen_with(&w, at);
        unsafe { looker.pass(&snap, &Heard::default(), &Cadence::at(super::super::AppsPace::Mains).unwrap()) };
        assert_eq!((&looker.desktop, looker.desktop_looked), (&vec![icon], None));
        assert_eq!(looker.taskbars, [search]);
        // What it hands on moves with the bar.
        let here = placed(&looker.found(&snap), &screen_with(&w, shift(&at, 0, -10)), None, &SpotRules::default(), &[]);
        let search = here.iter().find(|s| s.id == "search").unwrap();
        assert_eq!((search.y, search.bar), (1060, Some(Rect::new(10, 1030, 250, 1060))));
    }

    #[test]
    fn the_icons_are_told_while_text_is_kept_free_also_when_nobody_goes_there() {
        let (_, mut looker, w) = window_with(&[]);
        let snap = screen_with(&w, Rect::new(0, 1030, 1920, 1080));
        let (cell, off) = (Rect::new(0, 100, 120, 170), || SpotRules::new(false, true, true, Vec::<String>::new()));
        (looker.icons, looker.desktop) = (vec![(1, cell)], vec![Spot { on: On::Desktop, ..spot("icon1", 104, "explorer.exe") }]);
        let told = |looker: &Looker| looker.found(&snap).icons.iter().map(|i| (i.key.clone(), i.bounds)).collect::<Vec<_>>();
        let places = |looker: &Looker, rules: &SpotRules| placed(&looker.found(&snap), &snap, None, rules, &[]).iter().filter(|s| s.on == On::Desktop).count();
        assert_eq!((told(&looker), places(&looker, &SpotRules::default())), (vec![], 1), "off: nothing more is told than their places");
        let free = off().with_keep_free(true);
        looker.follow(free.clone());
        assert_eq!((told(&looker), places(&looker, &free)), (vec![("desktop:icon1".to_string(), cell)], 0));
        looker.follow(off());
        assert!(looker.icons.is_empty() && looker.desktop.is_empty() && told(&looker).is_empty());
    }

    #[test]
    fn a_covered_desktop_keeps_its_icons_until_a_scan_sees_the_deletion() {
        use crate::system::Monitor;
        let bounds = Rect::new(0, 0, 1000, 800);
        let monitor = Monitor { id: "one".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: vec![] };
        let window = AppWindow { id: 1, pid: 0, owner: "app.exe".into(), class: String::new(), bounds, z: 1, in_parts: None };
        let mut snap = Snapshot { monitors: vec![monitor], windows: vec![window], ..Snapshot::default() };
        let icon = Spot { on: On::Desktop, ..spot("icon1", 300, "explorer.exe") };
        let mut desktop = vec![icon.clone()];
        assert_eq!(refresh_desktop(&mut desktop, &snap, || unreachable!()), None);
        assert_eq!(desktop, [icon.clone()]);
        snap.windows.clear();
        assert_eq!(refresh_desktop(&mut desktop, &snap, || Some(vec![icon.clone()])), Some(true));
        assert_eq!(desktop, [icon]);
        assert_eq!(refresh_desktop(&mut desktop, &snap, || Some(Vec::new())), Some(true));
        assert!(desktop.is_empty());
    }

    #[test]
    fn cached_search_moves_with_the_bar_and_goes_when_resized_or_hidden() {
        use crate::system::{Edge, Monitor, Taskbar};
        let bounds = Rect::new(0, 0, 1000, 800);
        let screen = Monitor { id: "one".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: vec![] };
        let at = Rect::new(0, 750, 1000, 800);
        let search = Spot { on: On::Taskbar(9), kind: SpotKind::Bar, bar: Some(Rect::new(10, 760, 250, 790)), ..spot("search", 790, "shell") };
        let found = Found { taskbars: vec![search], taskbar_at: vec![(9, at)], ..Found::default() };
        let now = |bounds| {
            let t = Taskbar { id: 9, monitor: screen.id.clone(), bounds, edge: Edge::Bottom, auto_hide: true, z: 1, slide: None };
            let snap = Snapshot { monitors: vec![screen.clone()], taskbars: vec![t], ..Snapshot::default() };
            placed(&found, &snap, None, &SpotRules::default(), &[])
        };
        let here = now(Rect::new(20, 740, 1020, 790));
        assert_eq!((here[0].x1, here[0].y, here[0].bar), (30, 780, Some(Rect::new(30, 750, 270, 780))));
        assert!(now(Rect::new(0, 798, 1000, 848)).is_empty());
        assert!(now(Rect::new(0, 750, 900, 800)).is_empty());
    }

    #[test]
    fn a_page_shows_only_while_it_is_on_and_its_window_is_in_front() {
        let win = |id: u64, z: u32, left: i32| AppWindow { id, pid: id as u32, owner: "x.exe".into(), class: String::new(), bounds: Rect::new(left, 0, left + 800, 600), z, in_parts: None };
        // Chrome (window 1): its address bar alone, or with its page read the address bar and a
        // picture on the page. Discord (window 2): only its page.
        let found = Found {
            windows: HashMap::from([(1, Placed { at: Rect::new(0, 0, 800, 600), spots: vec![spot("field1", 50, "chrome.exe")] })]),
            pages: HashMap::from([
                (1, PagePlaced { app: "chrome.exe".into(), placed: Placed { at: Rect::new(0, 0, 800, 600), spots: vec![spot("field1", 50, "chrome.exe"), spot("edge9", 300, "chrome.exe")] } }),
                (2, PagePlaced { app: "Discord.exe".into(), placed: Placed { at: Rect::new(0, 0, 800, 600), spots: vec![Spot { on: On::Window(2), ..spot("fieldc", 500, "Discord.exe") }] } }),
            ]),
            ..Found::default()
        };
        // Discord moved since it was read: its spots move with it.
        let snapshot = Snapshot { windows: vec![win(2, 2, 100), win(1, 1, 0)], ..Snapshot::default() };
        let ids = |front: Option<u64>, rules: &SpotRules| placed(&found, &snapshot, front, rules, &[]).into_iter().map(|s| (s.id, s.x1)).collect::<Vec<_>>();
        let (on, off) = (SpotRules::default(), SpotRules::default().with_pages_off(["discord.exe", "chrome.exe"]));
        // Pages off: Chrome's address bar only, whatever is in front.
        assert_eq!(ids(Some(2), &off), [("field1".to_string(), 10)]);
        // Discord in front, its page on: its page's spots (moved with it), Chrome's own.
        assert_eq!(ids(Some(2), &on), [("fieldc".to_string(), 110), ("field1".to_string(), 10)]);
        // Chrome in front: its spots with its page, in place of its own (its address bar's the
        // same); Discord's page is gone.
        assert_eq!(ids(Some(1), &on).iter().map(|(id, _)| id.as_str()).collect::<Vec<_>>(), ["field1", "edge9"]);
        // Nothing of ours in front (another app's window): no page at all.
        assert_eq!(ids(Some(7), &on), [("field1".to_string(), 10)]);
        // Chrome switched off as an app: its page goes with it (and its own spots).
        let chrome_off = SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["chrome.exe"]);
        assert!(ids(Some(1), &chrome_off).is_empty());
    }

    #[test]
    fn the_test_switch_names_one_window_and_nothing_else_counts() {
        let w = AppWindow { id: 1, pid: 42, owner: "Electron.exe".into(), class: String::new(), bounds: Rect::new(0, 0, 10, 10), z: 1, in_parts: None };
        assert_eq!(Named::parse(" electron.exe "), Named::Program("electron.exe".into()));
        assert_eq!(Named::parse("pid:42"), Named::Process(42));
        for nothing in ["", "none", "NONE", "pid:x"] {
            assert_eq!(Named::parse(nothing), Named::Nothing, "{nothing:?}");
        }
        assert!(Named::Program("electron.exe".into()).names(&w) && Named::Process(42).names(&w));
        assert!(!Named::Process(7).names(&w) && !Named::Program("chrome.exe".into()).names(&w) && !Named::Nothing.names(&w));
    }
}
