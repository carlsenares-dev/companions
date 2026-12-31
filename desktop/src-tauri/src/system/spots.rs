//! Spots inside apps, the parts every system shares: where the user lets companions go
//! (`SpotRules`), which spots are kept (`choose`, the one place that decides), which windows are
//! looked into (`order`: the foreground one, then those that show the most), how often they are
//! looked for (`AppsPace`, `Cadence`, `backoff`), the geometry of where a companion fits (`free`)
//! and of lines of text (`merge_lines`, `line_seats`), and what in a window can be stood on
//! (`window_spots`: the tops of fields and every other free edge, and the clear lines a person may
//! put a companion on although it covers something there, from a window's `Part`s).
//! Pure; the system modules find the elements (`windows_apps/`) and say what each one is
//! (`Role`).

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::{AppWindow, Hold, On, Rect, Snapshot, Spot, SpotKind};

// ---------- what the app tells the finder ----------

/// How often spots are looked for: not at all while nobody is on screen, the session is locked
/// or asleep, the display is off or everyone is hidden (Hide everyone); slower on battery and with energy
/// saver (as the pages pace their frames, `app/pacing.js`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AppsPace {
    Off,
    #[default]
    Mains,
    Battery,
    Saver,
}

impl AppsPace {
    /// How many times slower than on the mains: 2 on battery, 3 with energy saver.
    pub fn factor(self) -> u32 {
        match self {
            AppsPace::Battery => 2,
            AppsPace::Saver => 3,
            AppsPace::Off | AppsPace::Mains => 1,
        }
    }
}

/// What draws the web content of a program.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    /// Chrome's and Edge's, and that of apps made with Electron, CEF or WebView2.
    #[default]
    Chromium,
    /// Safari's, and what other Mac apps show of the web in a window of their own (a mail).
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    WebKit,
}

impl Engine {
    /// Whether a program's pages are read until its person says otherwise (what they chose is kept
    /// either way, `SpotRules`). Reading a page turns on the app's own accessibility until it quits,
    /// which costs Chromium's memory and processor time for every page it has open.
    pub const fn pages_on(self) -> bool {
        match self {
            Engine::Chromium | Engine::WebKit => true,
        }
    }
}

/// Where companions may go: the user's switches ("Where companions go" in the settings window,
/// read from the settings by `places.rs`). The one place these rules live: the finder reads
/// nothing they leave out, and `choose` keeps nothing they leave out. All on by default, also the
/// web pages of every program (`Engine::pages_on`), but `keep_free`.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
pub struct SpotRules {
    /// Desktop icons (`On::Desktop`).
    pub icons: bool,
    /// The taskbar's search box, the Dock's icons (`On::Taskbar`).
    pub taskbar: bool,
    /// Inside apps' windows (`On::Window`: boxes and the ends of lines), for every program but
    /// those in `off_apps`.
    pub apps: bool,
    /// Nobody stays over text and controls ("Keep text free"; `keepFree` in engine/occupied.js). Then no place is one by hand
    /// (`by_hand`), and the snapshots say where the desktop's icons and widgets are (`Snapshot::icons`), also with `icons` off.
    pub keep_free: bool,
    /// Apps' windows at all, from the outside as well: for every program but those in `off_windows`. Nobody goes inside one
    /// whose outside is switched off. (`window_on`; what follows it is `Snapshot::barred`.)
    pub windows: bool,
    /// Programs (as `off_apps`) whose windows nobody may use, sorted.
    off_windows: Vec<String>,
    /// Programs (`Spot::app` as `app_key` gives it) whose windows are left alone inside, sorted.
    off_apps: Vec<String>,
    /// Programs whose web pages the user switched on, and off (`page_on`), sorted. For any other
    /// its engine decides (`Engine::pages_on`).
    pages: Vec<String>,
    pages_off: Vec<String>,
}

impl Default for SpotRules {
    fn default() -> Self {
        SpotRules {
            icons: true, taskbar: true, apps: true, keep_free: false, windows: true,
            off_windows: Vec::new(), off_apps: Vec::new(), pages: Vec::new(), pages_off: Vec::new(),
        }
    }
}

/// How programs are compared: `Spot::app` without case (and without stray spaces).
pub fn app_key(app: &str) -> String {
    app.trim().to_lowercase()
}

/// The most letters of a program's name for people. It is the program that says it, and it goes with each of its places and into
/// the saved list of apps, so it can't be of any length.
const NAME_LETTERS: usize = 120;

/// A program's name for people as it is kept: cut short when it is longer than any real one. For where a program is read.
pub fn short_name(name: &str) -> String {
    name.chars().take(NAME_LETTERS).collect()
}

/// Program keys, sorted and without doubles or empty ones.
fn keys<S: AsRef<str>>(apps: impl IntoIterator<Item = S>) -> Vec<String> {
    let mut out: Vec<String> = apps.into_iter().map(|a| app_key(a.as_ref())).filter(|a| !a.is_empty()).collect();
    out.sort();
    out.dedup();
    out
}

impl SpotRules {
    pub fn new<S: AsRef<str>>(icons: bool, taskbar: bool, apps: bool, off_apps: impl IntoIterator<Item = S>) -> SpotRules {
        SpotRules { icons, taskbar, apps, off_apps: keys(off_apps), ..SpotRules::default() }
    }

    /// The same rules with "Keep text free" switched on or off.
    pub fn with_keep_free(mut self, on: bool) -> SpotRules {
        self.keep_free = on;
        self
    }

    /// Whether a person may put a companion where it covers something: the clear lines inside apps where it does (`Spot::by_hand`)
    /// are places then. Nobody goes there on its own.
    pub fn by_hand(&self) -> bool {
        !self.keep_free
    }

    /// Whether anybody has to know where the desktop's icons are: they are places, or are to be kept free.
    pub fn looks_at_icons(&self) -> bool {
        self.icons || self.keep_free
    }

    /// The same rules with apps' windows switched on or off, all of them.
    pub fn with_windows(mut self, on: bool) -> SpotRules {
        self.windows = on;
        self
    }

    /// The same rules with these programs' windows switched off.
    pub fn with_windows_off<S: AsRef<str>>(mut self, apps: impl IntoIterator<Item = S>) -> SpotRules {
        self.off_windows = keys(apps);
        self
    }

    /// The same rules with these programs' pages switched on.
    pub fn with_pages<S: AsRef<str>>(mut self, pages: impl IntoIterator<Item = S>) -> SpotRules {
        self.pages = keys(pages);
        self
    }

    /// The same rules with these programs' pages switched off (whatever `with_pages` says of them).
    pub fn with_pages_off<S: AsRef<str>>(mut self, pages: impl IntoIterator<Item = S>) -> SpotRules {
        self.pages_off = keys(pages);
        self
    }

    /// Whether companions may use this program's windows at all: stand on them, hang from them, climb them. A program that
    /// isn't known (`None`, or without a name) may be one that is switched off, so while any is, it counts as one.
    pub fn window_on(&self, app: Option<&str>) -> bool {
        self.windows && (self.off_windows.is_empty() || app.is_some_and(|a| !a.trim().is_empty() && !self.is_window_off(a)))
    }

    /// Whether this program's windows are switched off on their own (whatever "Windows" says).
    pub fn is_window_off(&self, app: &str) -> bool {
        !self.off_windows.is_empty() && self.off_windows.binary_search(&app_key(app)).is_ok()
    }

    /// Whether companions may go inside any window.
    pub fn inside(&self) -> bool {
        self.windows && self.apps
    }

    /// Whether companions may go inside this program's windows.
    pub fn app_on(&self, app: &str) -> bool {
        self.apps && self.window_on(Some(app)) && !self.is_off(app)
    }

    /// Whether the inside of this program's windows is switched off on its own (whatever "inside apps" says).
    pub fn is_off(&self, app: &str) -> bool {
        !self.off_apps.is_empty() && self.off_apps.binary_search(&app_key(app)).is_ok()
    }

    /// Whether this program's web pages may be read: they are switched on, or nobody chose and its
    /// engine's are read then, and companions are allowed inside it at all. A browser's own
    /// controls (its address bar) follow `app_on` alone.
    pub fn page_on(&self, app: &str, engine: Engine) -> bool {
        self.app_on(app) && self.page_chosen(app).unwrap_or(engine.pages_on())
    }

    /// What the user chose for this program's pages, if anything (whatever the other switches say).
    pub fn page_chosen(&self, app: &str) -> Option<bool> {
        if self.pages.is_empty() && self.pages_off.is_empty() {
            return None;
        }
        let key = app_key(app);
        let listed = |list: &Vec<String>| list.binary_search(&key).is_ok();
        if listed(&self.pages_off) {
            Some(false)
        } else {
            listed(&self.pages).then_some(true)
        }
    }

    /// Whether any program is switched off on its own, its windows or only their inside (then the finder asks for each window's
    /// program before it looks into it).
    pub fn some_apps_off(&self) -> bool {
        !self.off_apps.is_empty() || !self.off_windows.is_empty()
    }

    /// Whether a spot may be kept: desktop icons and the taskbar by their own switches (even
    /// though Explorer draws them), spots in windows by their program's.
    pub fn keeps(&self, spot: &Spot) -> bool {
        match spot.on {
            On::Desktop => self.icons,
            On::Taskbar(_) => self.taskbar,
            On::Window(_) => self.app_on(&spot.app) && (self.by_hand() || !spot.by_hand),
        }
    }

    /// Everything the finder looks for is switched off: nothing is looked at.
    pub fn nowhere(&self) -> bool {
        !self.looks_at_icons() && !self.taskbar && !self.inside()
    }
}

/// Shared between the app (which sets it) and the finder's thread (which reads it every wake-up,
/// and is woken when the rules change).
#[derive(Clone, Default)]
pub struct AppsControl(Arc<Control>);

#[derive(Default)]
struct Control {
    state: Mutex<Wanted>,
    refresh: std::sync::atomic::AtomicBool,
    /// The finder's wake-up, while it runs.
    waker: Mutex<Option<Box<dyn Fn() + Send>>>,
    /// The window watcher's, while it runs: for changed rules alone.
    watcher: Mutex<Option<Box<dyn Fn() + Send>>>,
}

/// While it lives, changed rules wake whoever asked for that (`AppsControl::on_rules`).
pub struct Follower(AppsControl);

impl Drop for Follower {
    fn drop(&mut self) {
        *self.0 .0.watcher.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

#[derive(Debug)]
struct Wanted {
    pace: AppsPace,
    rules: SpotRules,
    /// The smallest size a companion on screen has (`Measure::size`).
    size: f64,
    /// Where the companions are, in desktop coordinates.
    bodies: Vec<Rect>,
}

impl Default for Wanted {
    fn default() -> Self {
        Wanted { pace: AppsPace::default(), rules: SpotRules::default(), size: super::DEFAULT_SIZE, bodies: Vec::new() }
    }
}

impl std::fmt::Debug for AppsControl {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_tuple("AppsControl").field(&*self.state()).finish()
    }
}

impl AppsControl {
    /// Ask the window watcher to publish its next complete look even on an unchanged desktop.
    pub fn refresh(&self) {
        self.0.refresh.store(true, std::sync::atomic::Ordering::SeqCst);
    }

    pub fn pending(&self) -> bool {
        self.0.refresh.load(std::sync::atomic::Ordering::SeqCst)
    }

    /// Taken before reading the desktop. A request during that read belongs to the next pass.
    pub fn take_refresh(&self) -> bool {
        self.0.refresh.swap(false, std::sync::atomic::Ordering::SeqCst)
    }

    fn state(&self) -> std::sync::MutexGuard<'_, Wanted> {
        self.0.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn wake(&self) {
        if let Some(wake) = self.0.waker.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
            wake();
        }
    }

    /// Wake on a change, including when the finder is waiting out a pause.
    pub fn set_pace(&self, pace: AppsPace) -> bool {
        let changed = std::mem::replace(&mut self.state().pace, pace) != pace;
        if changed {
            self.wake();
        }
        changed
    }

    pub fn pace(&self) -> AppsPace {
        self.state().pace
    }

    /// Sets the smallest size a companion on screen has (never below `SMALLEST`) and wakes the
    /// finder, so the places are measured with it; true when it changed.
    pub fn set_size(&self, size: f64) -> bool {
        let size = if size.is_finite() { size.max(SMALLEST) } else { super::DEFAULT_SIZE };
        let changed = std::mem::replace(&mut self.state().size, size) != size;
        if changed {
            self.wake();
        }
        changed
    }

    pub fn size(&self) -> f64 {
        self.state().size
    }

    /// Where the companions are now (what of them takes clicks).
    pub fn set_bodies(&self, bodies: Vec<Rect>) {
        self.state().bodies = bodies;
    }

    pub fn bodies(&self) -> Vec<Rect> {
        self.state().bodies.clone()
    }

    /// Whether one of them is there.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub fn anyone_in(&self, place: &Rect) -> bool {
        self.state().bodies.iter().any(|b| b.intersect(place).is_some())
    }

    /// Sets the rules and wakes the finder and the window watcher, so both follow at once; true when they changed.
    pub fn set_rules(&self, rules: SpotRules) -> bool {
        let changed = {
            let mut c = self.state();
            let changed = c.rules != rules;
            c.rules = rules;
            changed
        };
        if changed {
            self.wake();
            if let Some(wake) = self.0.watcher.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
                wake();
            }
        }
        changed
    }

    /// The window watcher's thread: how to wake it when the rules change, for what no finder has a part in (a window's own
    /// edges), also where nothing on the desktop moves.
    #[must_use]
    pub fn on_rules(&self, wake: impl Fn() + Send + 'static) -> Follower {
        *self.0.watcher.lock().unwrap_or_else(|e| e.into_inner()) = Some(Box::new(wake));
        Follower(self.clone())
    }

    pub fn rules(&self) -> SpotRules {
        self.state().rules.clone()
    }

    /// `SpotRules::is_window_off` by the rules of now, without a copy of them.
    pub fn is_window_off(&self, app: &str) -> bool {
        self.state().rules.is_window_off(app)
    }

    /// The finder's thread: how to wake it when the rules change (None when it stops).
    pub fn set_waker(&self, waker: Option<Box<dyn Fn() + Send>>) {
        *self.0.waker.lock().unwrap_or_else(|e| e.into_inner()) = waker;
    }
}

// ---------- which spots are kept ----------

/// At most this many of a kind on one window (or one taskbar): a handful of good spots, like the
/// website's pages.
pub const MAX_EDGES: usize = 6;
pub const MAX_LINES: usize = 10;
pub const MAX_ICONS: usize = 16;
pub const MAX_BARS: usize = 2;
/// Lines by hand (`Spot::by_hand`) on one window: a person looks for the line, not the app, so
/// there are many more of them.
pub const MAX_BY_HAND: usize = 40;
/// Lines that are only a guess (`SpotKind::Guess`) on one window.
pub const MAX_GUESSES: usize = 80;
/// Who is let go this close to such a line sits on it (in the engine's pixels). Closer, people who aim at a line miss it;
/// from further away more of those who don't aim at one end up on a line nobody sees.
pub const NEAR_BY: f64 = 8.0;
/// In a page, a line of words alone is lower than this, without the room that a box leaves around it. (A chat's is 20 to 24
/// high, one in a box for code 31.)
pub const ONE_LINE: i32 = 32;
/// The desktop's icons are all kept: somebody who lets go of a companion above one expects it to
/// land there. The limit is for a desktop that is full of them several times over.
pub const MAX_DESKTOP_ICONS: usize = 200;

/// The one place that decides which spots are kept, whatever found them: none the user switched
/// off (`SpotRules::keeps`), and at most so many of a kind per window, desktop or taskbar (edges
/// and bars by weight; line seats spread over the lines, so they aren't all at the top; desktop
/// icons in order, a taskbar's icons spread along it). An edge in a window that is one too many
/// stays as a place by hand, and of those the first so many are kept. What nobody is sure of is
/// counted as what it is otherwise, and one that is gone but for whoever is on it isn't counted
/// (`Hold`). `bodies`: where companions are. Which lines are kept is another choice whenever there are more of them, as while a long
/// text is read bit by bit: one that isn't any more stays for whoever is on it. Keeps the given order otherwise.
pub fn choose(mut spots: Vec<Spot>, rules: &SpotRules, bodies: &[Rect]) -> Vec<Spot> {
    let mut groups: HashMap<(On, u8), Vec<usize>> = HashMap::new();
    for (i, s) in spots.iter().enumerate() {
        if rules.keeps(s) && !s.by_hand && s.hold != Hold::Leaving {
            groups.entry((s.on, kind_key(s.kind))).or_default().push(i);
        }
    }
    let mut keep = vec![false; spots.len()];
    for ((on, _), mut members) in groups {
        let kind = spots[members[0]].kind;
        let cap = match (on, kind) {
            (On::Desktop, _) => MAX_DESKTOP_ICONS,
            (On::Taskbar(_), SpotKind::Edge) => MAX_ICONS,
            (_, SpotKind::Edge) => MAX_EDGES,
            (_, SpotKind::Line) => MAX_LINES,
            (_, SpotKind::Guess) => 0, // (always by hand)
            (_, SpotKind::Bar) => MAX_BARS,
        };
        if members.len() > cap {
            members = match kind {
                SpotKind::Line => {
                    let lines = spread(&members, cap);
                    for i in members.into_iter().filter(|i| !lines.contains(i)) {
                        if bodies.iter().any(|b| is_near(&spots[i], b)) {
                            spots[i].hold = Hold::Leaving;
                        }
                    }
                    lines
                }
                _ if on == On::Desktop => members[..cap].to_vec(),
                // A taskbar's icons (the Dock's): spread along it.
                SpotKind::Edge if matches!(on, On::Taskbar(_)) => spread(&members, cap),
                _ => {
                    let mut by_weight = members.clone();
                    by_weight.sort_by(|a, b| spots[*b].weight.total_cmp(&spots[*a].weight));
                    let more = by_weight.split_off(cap);
                    if kind == SpotKind::Edge && matches!(on, On::Window(_)) {
                        for i in more {
                            (spots[i].by_hand, spots[i].weight) = (true, 0.0);
                        }
                    }
                    by_weight
                }
            };
        }
        for i in members {
            keep[i] = true;
        }
    }
    let mut by_hand: HashMap<(On, bool), usize> = HashMap::new();
    for (i, s) in spots.iter().enumerate() {
        if s.hold == Hold::Leaving {
            keep[i] = rules.keeps(s);
        } else if s.by_hand && rules.keeps(s) {
            let guess = s.kind == SpotKind::Guess;
            let n = by_hand.entry((s.on, guess)).or_default();
            *n += 1;
            keep[i] = *n <= if guess { MAX_GUESSES } else { MAX_BY_HAND };
        }
    }
    let mut kept: Vec<Spot> = spots.into_iter().zip(keep).filter_map(|(s, k)| k.then_some(s)).collect();
    share_inside(&mut kept);
    kept
}

/// The places inside one window share `WEIGHT_INSIDE`: a window full of text has many of them, and if each counted in full,
/// nearly everybody would be in that one window. What they weigh next to each other stays as it is. (Leaning on the side of a
/// window in front of them is the engine's, and counts by itself.)
fn share_inside(spots: &mut [Spot]) {
    let mut sums: HashMap<On, f64> = HashMap::new();
    for s in spots.iter().filter(|s| matches!(s.on, On::Window(_)) && s.free()) {
        *sums.entry(s.on).or_default() += s.weight;
    }
    for s in spots.iter_mut().filter(|s| s.free()) {
        if let Some(sum) = sums.get(&s.on) {
            s.weight *= (WEIGHT_INSIDE / sum).min(1.0);
        }
    }
}

/// Whether somebody there may be on this line. While its window is dragged the line is a few pictures ahead of them, so that is more
/// than touching it.
fn is_near(line: &Spot, body: &Rect) -> bool {
    let by = 2 * body.height();
    body.left - by < line.x2 && body.right + by > line.x1 && body.top - by < line.y && body.bottom + by >= line.y
}

fn kind_key(kind: SpotKind) -> u8 {
    match kind {
        SpotKind::Edge => 0,
        SpotKind::Bar => 1,
        SpotKind::Line => 2,
        SpotKind::Guess => 3,
    }
}

/// `n` of `items`, evenly spread (the first is always among them).
fn spread<T: Copy>(items: &[T], n: usize) -> Vec<T> {
    let step = items.len() as f64 / n as f64;
    (0..n).map(|i| items[(i as f64 * step) as usize]).collect()
}

// ---------- which windows are looked into ----------

/// Of the windows `allowed` lets through: the foreground window, then up to `back` windows behind
/// it that show the most (windows left out still cover the ones behind them).
/// Our own settings window is among a snapshot's windows but is never looked into: its top is its
/// only place, and it isn't an app in the list of where companions go.
#[cfg(test)]
pub fn order(snapshot: &Snapshot, back: usize, allowed: impl Fn(&AppWindow) -> bool) -> Vec<&AppWindow> {
    let (front, windows) = ranked(snapshot, allowed);
    windows.into_iter().take(front.saturating_add(back)).map(|(w, _)| w).collect()
}

/// Count of foreground windows followed by the list with each background window's visible area.
fn ranked(snapshot: &Snapshot, allowed: impl Fn(&AppWindow) -> bool) -> (usize, Vec<(&AppWindow, i64)>) {
    let own = std::process::id();
    let mut windows = Vec::new();
    let mut front = 0;
    for w in snapshot.windows.iter().filter(|w| w.pid != own && allowed(w)) {
        if Some(w.id) == snapshot.foreground {
            windows.insert(front, (w, 0));
            front += 1;
        } else {
            let area = on_screens(w, snapshot);
            if area > 0 {
                windows.push((w, area));
            }
        }
    }
    windows[front..].sort_by(|a, b| b.1.cmp(&a.1));
    (front, windows)
}

fn on_screens(w: &AppWindow, snapshot: &Snapshot) -> i64 {
    if snapshot.monitors.is_empty() {
        return shown_area(w, &snapshot.windows);
    }
    snapshot.monitors.iter().filter_map(|m| w.bounds.intersect(&m.bounds))
        .map(|bounds| sample(bounds, w, &snapshot.windows)).sum()
}

/// Keep one background slot for the least recently read visible window.
/// Hold it for a controls interval so rotation doesn't start a walk every pass.
#[derive(Default)]
pub struct Background {
    held: Option<(u64, Instant)>,
    // An unreachable window gets its turn too, even if it never records a read.
    turns: HashMap<u64, Instant>,
}

impl Background {
    pub fn retain(&mut self, alive: &std::collections::HashSet<u64>) {
        self.turns.retain(|id, _| alive.contains(id));
    }

    pub fn rotating(&self, id: u64) -> bool {
        self.held.is_some_and(|(w, _)| w == id)
    }

    pub fn select<'a>(&mut self, snapshot: &'a Snapshot, back: usize, allowed: impl Fn(&AppWindow) -> bool,
        looked: impl Fn(u64) -> Option<Instant>, now: Instant, every: Duration) -> Vec<(&'a AppWindow, i64)> {
        let (front, mut all) = ranked(snapshot, allowed);
        let n = front.saturating_add(back);
        if back > 0 && all.len() > n {
            let tail = &mut all[n - 1..];
            let held = self.held.filter(|(_, t)| now.duration_since(*t) < every)
                .and_then(|(id, _)| tail.iter().position(|(w, _)| w.id == id));
            let k = held.unwrap_or_else(|| {
                let k = (0..tail.len()).min_by_key(|&i| {
                    let id = tail[i].0.id;
                    looked(id).max(self.turns.get(&id).copied())
                }).unwrap();
                self.held = Some((tail[k].0.id, now));
                self.turns.insert(tail[k].0.id, now);
                k
            });
            tail.swap(0, k);
            all.truncate(n);
        } else {
            self.held = None;
            self.turns.clear();
        }
        all
    }
}

/// An old read cannot invite new landings. Rotating away from a window
/// alone does not dislodge someone still standing on its line. (`checked` None: it is to be looked at anew,
/// and what it has stays until then.)
pub fn expire(places: &mut Vec<Spot>, checked: Option<Instant>, now: Instant, every: Duration, control: &AppsControl) {
    if !places.is_empty() && checked.is_some_and(|t| now.duration_since(t) > every * 2) {
        let state = control.state();
        places.retain_mut(|s| {
            s.hold = Hold::Leaving;
            super::covered::sat_on(s, &state.bodies).next().is_some()
        });
    }
}

/// Whether about a third of a window shows, or more: on the Mac the edges in windows behind the one in
/// front are looked for only then.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn shows_a_third(w: &AppWindow, area: i64) -> bool {
    area * 3 >= w.bounds.width() as i64 * w.bounds.height() as i64
}

/// Roughly how much of a window shows (a grid of points not under a window in front).
fn shown_area(w: &AppWindow, windows: &[AppWindow]) -> i64 {
    sample(w.bounds, w, windows)
}

fn sample(bounds: Rect, w: &AppWindow, windows: &[AppWindow]) -> i64 {
    let front: Vec<&Rect> = windows.iter().filter(|o| o.z > w.z && o.bounds.intersect(&bounds).is_some()).map(|o| &o.bounds).collect();
    let area = bounds.width() as i64 * bounds.height() as i64;
    if front.is_empty() {
        return area;
    }
    let mut shown = 0;
    for i in 0..8 {
        for j in 0..8 {
            let x = bounds.left + (bounds.width() * (2 * i + 1)) / 16;
            let y = bounds.top + (bounds.height() * (2 * j + 1)) / 16;
            if !front.iter().any(|r| x >= r.left && x < r.right && y >= r.top && y < r.bottom) {
                shown += 1;
            }
        }
    }
    shown * area / 64
}

// ---------- how often ----------

/// How often each thing is looked at, at a pace (the foreground window most often).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cadence {
    /// A window's controls (one call for its whole control view), and its text's visible lines.
    pub front_controls: Duration,
    pub front_text: Duration,
    pub back_controls: Duration,
    pub back_text: Duration,
    /// After something changed inside a window (its events: typing, scrolling): its text at
    /// most this often. Its controls wait for their turn (typing doesn't move them).
    pub nudge_text: Duration,
    pub desktop: Duration,
    pub taskbar: Duration,
    /// A web page that is on, in the window in front (`page_step`): read at most this often
    /// when its events say something changed, and at least this often otherwise.
    pub page_every: Duration,
    pub page_poll: Duration,
    /// A page that scrolled is read again only once it held still this long (its events come
    /// about every half a second while it scrolls). The same at every pace.
    pub page_quiet: Duration,
}

const MAINS: Cadence = Cadence {
    front_controls: Duration::from_secs(6),
    front_text: Duration::from_millis(250),
    back_controls: Duration::from_secs(20),
    back_text: Duration::from_secs(3),
    nudge_text: Duration::from_millis(100),
    desktop: Duration::from_secs(10),
    taskbar: Duration::from_secs(30),
    page_every: Duration::from_secs(1),
    page_poll: Duration::from_secs(10),
    page_quiet: Duration::from_millis(1200),
};

impl Cadence {
    /// None: nothing is looked at.
    pub fn at(pace: AppsPace) -> Option<Cadence> {
        if pace == AppsPace::Off {
            return None;
        }
        let k = pace.factor();
        let m = MAINS;
        Some(Cadence {
            front_controls: m.front_controls * k,
            front_text: m.front_text * k,
            back_controls: m.back_controls * k,
            back_text: m.back_text * k,
            nudge_text: m.nudge_text * k,
            desktop: m.desktop * k,
            taskbar: m.taskbar * k,
            page_every: m.page_every * k,
            page_poll: m.page_poll * k,
            page_quiet: m.page_quiet,
        })
    }
}

/// What to do with a window's web page at a wake-up (`page_step`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PageStep {
    /// Its page isn't switched on, or its window isn't the one in front: no calls into the page,
    /// and its spots are dropped.
    Off,
    /// It scrolls (or did a moment ago): its spots are dropped (they moved), and it isn't read
    /// until it holds still.
    Scrolling,
    /// Nothing is due, or it jumped a moment ago (it is read once it holds still): its spots stay
    /// as last read.
    Keep,
    /// Read its visible part now.
    Read,
}

/// When a page is read: only while it is switched on and its window is in front; first at once,
/// then when its events say something changed (`changed`) at most every `page_every`, and every
/// `page_poll` anyway; never while it moves (`moving`, from `Scroll`): while it scrolls its spots
/// go, after one jump they stay, and either way it is read once it held still.
/// `since_read` is how long ago it was last read.
pub fn page_step(on_and_front: bool, since_read: Option<Duration>, changed: bool, moving: Option<bool>, cadence: &Cadence) -> PageStep {
    if !on_and_front {
        return PageStep::Off;
    }
    match moving {
        Some(true) => return PageStep::Scrolling,
        Some(false) => return PageStep::Keep,
        None => {}
    }
    match since_read {
        None => PageStep::Read,
        Some(d) if d >= cadence.page_poll || (changed && d >= cadence.page_every) => PageStep::Read,
        Some(_) => PageStep::Keep,
    }
}

/// Reads of a page because something in it changed: so many soon after each other, then one every few seconds. A page that
/// keeps changing by itself costs about twice what one does that is still. (One that jumped is read all the same: its lines
/// are somewhere else now.)
pub const READS: (f64, f64) = (6.0, 0.2);

/// What may be done so many times at once, and so many times a second in the long run.
#[derive(Clone, Copy, Debug, Default)]
pub struct Allowance {
    spent: f64,
    at: Option<std::time::Instant>,
}

impl Allowance {
    /// Whether there is some left of this many at once and this many a second, on a pace so many times slower.
    pub fn left(&mut self, (most, a_second): (f64, f64), slower: u32, now: std::time::Instant) -> bool {
        let since = self.at.map_or(0.0, |t| now.saturating_duration_since(t).as_secs_f64());
        (self.spent, self.at) = ((self.spent - since * a_second / slower.max(1) as f64).max(0.0), Some(now));
        self.spent + 1.0 <= most
    }

    pub fn spend(&mut self) {
        self.spent += 1.0;
    }
}

/// Scroll events this far apart in one go are a page scrolling, not one jump.
const SCROLL_AGAIN: Duration = Duration::from_millis(200);

/// How a page moves, from its scroll events: a burst of them at once is one jump (a chat showing
/// a new message at its bottom sends two, a flick of the wheel a few), events again and again are
/// scrolling (a page scrolled by hand sends one about every half a second). It holds still once
/// none came for `quiet` (`Cadence::page_quiet`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Scroll {
    first: Option<std::time::Instant>,
    last: Option<std::time::Instant>,
    again: bool,
}

impl Scroll {
    /// A scroll event (or a batch of them) at `at`.
    pub fn heard(&mut self, at: std::time::Instant, quiet: Duration) {
        match (self.first, self.last) {
            (Some(first), Some(last)) if at.saturating_duration_since(last) < quiet => {
                self.again |= at.saturating_duration_since(first) >= SCROLL_AGAIN;
            }
            _ => (self.first, self.again) = (Some(at), false),
        }
        self.last = Some(at);
    }

    /// While it moves: `Some(true)` scrolling, `Some(false)` after one jump; None once it held
    /// still for `quiet`.
    pub fn moving(&self, now: std::time::Instant, quiet: Duration) -> Option<bool> {
        self.last.filter(|l| now.saturating_duration_since(*l) < quiet).map(|_| self.again)
    }
}

/// How long a window is left alone after `strikes` failed or slow looks in a row: 5 s, then
/// twice as long each time, at most 2 minutes.
pub fn backoff(strikes: u32) -> Duration {
    if strikes == 0 {
        return Duration::ZERO;
    }
    (Duration::from_secs(5) * (1u32 << (strikes - 1).min(5))).min(Duration::from_secs(120))
}

// ---------- where a companion fits ----------

/// The smallest size places are measured with: what a smaller companion fits on isn't looked for.
pub const SMALLEST: f64 = 3.0;

/// What the places in a window are measured with.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Measure {
    /// Desktop units per pixel of the screen at 100 %.
    pub unit: f64,
    /// The smallest size a companion on screen has (pixels of the screen at 100 % per pixel of
    /// its drawing). Each place says how much room it has (`Spot::room`), so a larger companion
    /// stands only where it has that much (`fits` in engine/companion.js).
    pub size: f64,
}

impl Measure {
    /// Desktop units per pixel of that companion.
    fn s(&self) -> f64 {
        self.unit * self.size
    }

    /// `px` pixels of the screen at 100 %, in desktop units.
    fn px(&self, px: f64) -> i32 {
        (px * self.unit).round() as i32
    }

    /// How far legs hang over an edge: at least those of a companion at the default size.
    fn legs(&self) -> i32 {
        (LEGS * self.unit * self.size.max(super::DEFAULT_SIZE)).ceil() as i32
    }

    /// How far up the room above a place is measured.
    fn cap(&self) -> f64 {
        ROOM_CAP * self.unit * super::DEFAULT_SIZE
    }
}

// Sizes in a companion's pixels (as the website's page world, web/page-world.js).
pub const MIN_BODY: f64 = 7.0;
pub const ROOM_CAP: f64 = 40.0;
pub const LEGS: f64 = 3.0;
pub const SEAT: f64 = 48.0;
pub const MIN_SPAN: f64 = 18.0;
/// A line of text is this tall in a companion's pixels for each pixel of its size there (the
/// website's font size / 4.6 with a line about 1.3 font sizes high).
pub const LINE_PER_SCALE: f64 = 6.0;

/// The part of [x1, x2] where a companion standing at y covers none of `cuts` (the widest
/// piece), within `clip`, and the free height above it. `s`: desktop units per pixel of a
/// companion; `legs`: how far below y it reaches, in its pixels; `cap`: how far up the height is
/// measured, in desktop units. `web/page-world.js`'s `free`, simplified.
#[allow(clippy::too_many_arguments)]
pub fn free(x1: i32, x2: i32, y: i32, s: f64, legs: f64, cap: f64, cuts: &[Rect], clip: &Rect) -> Option<(i32, i32, i32)> {
    let (x1, x2) = (x1.max(clip.left), x2.min(clip.right));
    let low = y as f64 - MIN_BODY * s;
    let bottom = y as f64 + legs * s;
    let mut pieces = vec![(x1 as f64, x2 as f64)];
    let mut above = Vec::new();
    for q in cuts {
        if (q.right as f64) <= x1 as f64 || (q.left as f64) >= x2 as f64 {
            continue;
        }
        if (q.bottom as f64) > low && (q.top as f64) < bottom {
            pieces = without(&pieces, q.left as f64, q.right as f64);
        } else if q.bottom <= y + 1 && (q.bottom as f64) > y as f64 - cap {
            above.push(*q);
        }
    }
    let (a, b) = pieces.into_iter().max_by(|p, q| (p.1 - p.0).total_cmp(&(q.1 - q.0)))?;
    if b - a < MIN_SPAN * s {
        return None;
    }
    let mut room = cap;
    for q in &above {
        if (q.right as f64) > a && (q.left as f64) < b {
            room = room.min((y - q.bottom) as f64);
        }
    }
    Some((a.round() as i32, b.round() as i32, room.floor() as i32))
}

/// The intervals left when [l, r] is taken out of each.
fn without(pieces: &[(f64, f64)], l: f64, r: f64) -> Vec<(f64, f64)> {
    let mut out = Vec::new();
    for &(a, b) in pieces {
        if r <= a || l >= b {
            out.push((a, b));
            continue;
        }
        if l > a {
            out.push((a, l));
        }
        if r < b {
            out.push((r, b));
        }
    }
    out
}

// ---------- lines of text ----------

/// Rectangles merged into lines (by vertical overlap), top to bottom, inside the document.
pub fn merge_lines(rects: &[Rect], doc: &Rect) -> Vec<Rect> {
    let mut lines: Vec<Rect> = Vec::new();
    for q in rects {
        let Some(visible) = q.intersect(doc) else { continue };
        // Keep the full line height, even for an obstruction at the
        // document boundary. Clipping cannot create a new baseline.
        let q = Rect { top: q.top, bottom: q.bottom, ..visible };
        let mid = (q.top + q.bottom) / 2;
        let overlaps = |l: &Rect| (mid >= l.top && mid <= l.bottom) || ((l.top + l.bottom) / 2 >= q.top && (l.top + l.bottom) / 2 <= q.bottom);
        match lines.iter_mut().find(|l| overlaps(l)) {
            Some(l) => *l = Rect::new(l.left.min(q.left), l.top.min(q.top), l.right.max(q.right), l.bottom.max(q.bottom)),
            None => lines.push(q),
        }
    }
    lines.sort_by_key(|l| l.top);
    lines
}

/// Whether the document scrolled (most lines moved or changed), rather than one line growing.
pub fn scrolled(old: &[Rect], new: &[Rect]) -> bool {
    if old.is_empty() || new.is_empty() {
        return false;
    }
    let same = new.iter().filter(|n| old.contains(n)).count();
    same * 2 < new.len().min(old.len())
}

/// Whether (nearly) every line reaches the same two sides: a terminal reports its rows whole,
/// spaces included, so where the text ends can't be told from rectangles.
pub fn full_rows(lines: &[Rect], doc: &Rect) -> bool {
    if lines.len() < 3 {
        return false;
    }
    let left = lines.iter().map(|l| l.left).min().unwrap_or(doc.left);
    let right = lines.iter().map(|l| l.right).max().unwrap_or(doc.right);
    let near = (doc.width() / 40).max(4);
    if left > doc.left + near || right < doc.right - near {
        return false;
    }
    lines.iter().filter(|l| l.left <= left + near && l.right >= right - near).count() * 5 >= lines.len() * 4
}

/// Seats beside the ends of lines, where a companion's body covers no other line and its
/// head stays inside the document. `s`: desktop units per pixel of a companion at its default
/// size (the size there follows the line's height). Ids: `d<doc>g<generation>l<line>`.
pub fn line_seats(lines: &[Rect], doc: &Rect, s: f64, doc_index: usize, generation: u32, app: (&str, &str)) -> Vec<Spot> {
    let unit = s / super::DEFAULT_SIZE;
    let mut out = Vec::new();
    for (i, &q) in lines.iter().enumerate() {
        if q.top < doc.top || q.bottom > doc.bottom {
            continue;
        }
        let h = q.height() as f64;
        let ls = (h / LINE_PER_SCALE).round().clamp(2.0, 8.0) * unit;
        // The aligned end is nearer the document margin. Leave the seat at the other end.
        let at_left = q.left - doc.left > doc.right - q.right;
        let along = |r: Rect| {
            if at_left { Rect::new(-r.right, r.top, -r.left, r.bottom) } else { r }
        };
        let clip = along(*doc);
        let end = along(q).right + (3.0 * unit).round() as i32;
        let x2 = (end + (SEAT * ls).floor() as i32).min(clip.right - 2);
        let y = (q.bottom as f64 - h * 0.24).round() as i32;
        if ((x2 - end) as f64) < MIN_SPAN * ls {
            continue;
        }
        let others: Vec<Rect> = lines.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, r)| along(*r)).collect();
        let Some((a, b, room)) = free(end, x2, y, ls, LEGS, ROOM_CAP * ls, &others, &clip) else { continue };
        if a > end + 1 {
            continue; // something beside the line's end
        }
        let room = room.min(y - doc.top);
        if (room as f64) < MIN_BODY * ls {
            continue;
        }
        let (x1, x2) = if at_left { (-b, -a) } else { (a, b) };
        out.push(Spot {
            id: format!("d{doc_index}g{generation}l{i}"),
            on: On::Desktop, // the finder sets what it is on
            kind: SpotKind::Line,
            x1,
            x2,
            y,
            room: Some(room),
            bar: None,
            line: Some(q.height()),
            at_left,
            stand_only: false,
            by_hand: false,
            hold: Hold::No,
            weight: WEIGHT_LINE,
            app: app.0.to_string(),
            app_name: app.1.to_string(),
        });
    }
    out
}

pub const WEIGHT_SEARCH: f64 = 3.0;
pub const WEIGHT_FIELD: f64 = 2.0;
#[cfg_attr(target_os = "macos", allow(dead_code))] // only Windows has a search box in its taskbar
pub const WEIGHT_BAR: f64 = 1.4;
pub const WEIGHT_LINE: f64 = 0.8;
/// Shared by all the places inside one window (`share_inside`); its own top has 2.
pub const WEIGHT_INSIDE: f64 = 4.0;
/// Shared by the desktop's icons that show, at most 1.2 each.
pub const WEIGHT_ICONS: f64 = 8.0;
/// Shared by a taskbar's icons (the Dock's), at most 1.0 each.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const WEIGHT_TASKBAR_ICONS: f64 = 6.0;
/// Edges inside a window (`edge_spots`), for an edge as long as `LONG` (a short one gets 0.75
/// of it, the longest 1.25): the top of a picture, a page or what an app draws itself; of a
/// button; of a box whose content starts right under it (a card, a status bar); of a list's row.
pub const WEIGHT_MEDIA: f64 = 1.6;
pub const WEIGHT_BUTTON: f64 = 1.2;
pub const WEIGHT_TOP: f64 = 1.0;
pub const WEIGHT_ITEM: f64 = 0.6;

// ---------- boxes and edges inside a window ----------

/// What an element inside a window is, as far as companions go: where they may stand and what
/// they must not cover. Each system's reader maps its own kinds of controls to these (Windows:
/// `windows_apps/controls.rs`), so the rules below are the same on every system.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Role {
    /// A box to type into or pick from: a text field, a combo box.
    Field,
    Button,
    /// Something else people click or read at a glance: a check box, a radio button, a link, a
    /// tab, a menu item, a column's header.
    Control,
    /// A slider or a progress bar: a thin line drawn in the middle of its element
    /// (`Part::line`), however tall that is.
    Track,
    /// A row or tile of a list, tree or grid.
    Item,
    Image,
    /// Static text.
    Label,
    /// A document (its lines of text are read on their own: `line_seats`).
    Document,
    /// Holds others: a group, a pane, a list, a tree, a table, a tab's panel. With nothing
    /// inside that the system reports: something the app draws itself (a canvas, a grid).
    Container,
    /// A row of controls or labels along a window or a list: a toolbar, a status bar, a list's
    /// column headers.
    Bar,
    /// A line drawn between things (a page's separator).
    Line,
    /// None of these: the window itself, its title bar, menus, scroll bars.
    Other,
}

/// One element inside a window as the system's accessibility interface reports it: what it is
/// and where, never what it says. A window's parts come parents first.
#[derive(Clone, Debug, PartialEq)]
pub struct Part {
    pub role: Role,
    pub rect: Rect,
    /// The visible top and bottom respectively are cuts through the element.
    pub clipped: [bool; 2],
    /// Its parent's index.
    pub parent: Option<usize>,
    /// Not on screen (scrolled or folded away).
    pub hidden: bool,
    pub password: bool,
    /// A search or address box, by the names its program gives the control (not what it shows).
    pub search: bool,
    /// It holds text that can be read as lines (a document, a page of one, a field).
    pub text: bool,
    /// Stable while the element lives: the spot's id.
    pub id: u64,
    /// A part of a web page (`join_page`): most of its boxes are drawn nowhere, so only what surely
    /// is has places (`Tree::drawn`).
    pub page: bool,
    /// What of it something lies over, as far as the page was asked (`covered`).
    pub covered: Covered,
}

/// The stretches of a part's top and of its bottom that are covered, from left to right, and whether all of the part is.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Covered {
    pub top: Vec<(i32, i32)>,
    pub bottom: Vec<(i32, i32)>,
    pub whole: bool,
}

impl Part {
    pub fn shown(&self) -> bool {
        !self.hidden && !self.rect.is_empty()
    }

    /// Whether anything of it can be seen: what lies behind a panel is no reason not to stand on the panel's lines.
    fn seen(&self) -> bool {
        self.shown() && !self.covered.whole
    }

    /// The line it is stood on: its top; of a track the top of the bar drawn in its middle, as
    /// far as its frame tells (a bar 6 px high; a thinner element is drawn whole).
    fn line(&self, m: Measure) -> i32 {
        match self.role {
            Role::Track => self.rect.top.max(self.rect.top + self.rect.height() / 2 - m.px(TRACK / 2.0)),
            _ => self.rect.top,
        }
    }
}

/// Which spots inside a window to find.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Find {
    /// The tops of search and address boxes and text fields.
    pub fields: bool,
    /// Every other free top edge (`edge_spots`).
    pub edges: bool,
    /// Of either kind also the lines where a companion covers something (`by_hand`).
    pub by_hand: bool,
}

/// The spots inside one window, best first: the tops of its fields and its other free edges
/// (an edge on the same line as a field's box is that box's), then the lines by hand. `app`: the
/// program and its name for people.
pub fn window_spots(parts: &[Part], window: &Rect, m: Measure, app: (&str, &str), find: Find) -> Vec<Spot> {
    let title = Rect::new(window.left, window.top, window.right, window.top + m.px(TITLE));
    let tree = Tree::new(parts, title, m);
    let mut spots = if find.fields { field_spots(&tree, window, m, app) } else { Vec::new() };
    if find.edges {
        let fields = spots.len();
        let (edges, _) = edge_spots(&tree, window, m, app);
        for e in edges {
            if !spots[..fields].iter().any(|f| same_line(f, &e)) {
                spots.push(e);
            }
        }
    }
    spots.sort_by(|p, q| q.weight.total_cmp(&p.weight));
    if find.by_hand {
        let lines = by_hand(&tree, window, m, app, find, &spots);
        spots.extend(lines);
    }
    spots
}

/// A window's own parts and the parts of a web page inside it, as one window for `window_spots`
/// (a browser's toolbar and the page under it: neither is covered by what is found in the other).
/// The page's parts keep their order; its root hangs from the window's part `holder` (0: the window
/// itself), or from nothing when no part of the window was read. Pages report what they show
/// differently from apps in a few ways, all left to the shared rules: a box drawn by the page
/// around a field (a chat's message box) is often not reported, so the field's own top is its
/// edge; what a page holds but scrolled out of sight isn't read (only what is on screen is); a
/// part whose inside wasn't read (the read is capped) is `Role::Other`: kept free, never a top;
/// and no companion reaches above the page's top (`document_top`), where nothing may have been
/// read (an app's own menu bar).
pub fn join_page(window: &[Part], page: &[Part], holder: usize) -> Vec<Part> {
    let base = window.len();
    let root = (base > 0).then_some(holder);
    let mut holds = vec![false; page.len()];
    for k in page.iter().filter_map(|p| p.parent) {
        holds[k] = true;
    }
    let part = |(i, p): (usize, &Part)| {
        // A box with nothing in it and no height (or width) is a line drawn as one.
        let thin = p.rect.height().min(p.rect.width()) <= THIN;
        let role = if p.role == Role::Container && !holds[i] && thin { Role::Line } else { p.role };
        // A separator with room around its line, or a word in the middle of it (a chat's day), has the line in its middle.
        let middle = (p.rect.top + p.rect.bottom) / 2;
        let rect = if role == Role::Line && !thin && p.rect.width() > p.rect.height() { Rect { top: middle, bottom: middle + 1, ..p.rect } } else { p.rect };
        Part { parent: p.parent.map(|k| k + base).or(root), role, rect, page: true, ..p.clone() }
    };
    window.iter().cloned().chain(page.iter().enumerate().map(part)).collect()
}

/// A window's parts with what the rules ask of them again and again.
struct Tree<'a> {
    parts: &'a [Part],
    /// Whether a part has a part on screen inside it.
    holds: Vec<bool>,
    /// Where the first thing to keep free inside a part starts (its top), and where the last
    /// one ends (its bottom), if any.
    first: Vec<Option<i32>>,
    last: Vec<Option<i32>>,
    /// The frame around everything that is read or drawn inside a part, and the parts on screen right in it.
    inner: Vec<Option<Rect>>,
    kids: Vec<Vec<usize>>,
    /// The window's title bar (`TITLE`).
    title: Rect,
    /// What a web page shows of itself, if there is one: its outermost document.
    view: Option<Rect>,
    /// What is drawn of each of a page's parts (`Tree::draws`).
    drawn: Vec<Option<Top>>,
}

impl<'a> Tree<'a> {
    fn new(parts: &'a [Part], title: Rect, m: Measure) -> Tree<'a> {
        let n = parts.len();
        let mut kids = vec![Vec::new(); n];
        for i in (0..n).filter(|&i| parts[i].shown()) {
            if let Some(k) = parent(parts, i) {
                kids[k].push(i);
            }
        }
        let holds = kids.iter().map(|k| !k.is_empty()).collect();
        let view = parts.iter().enumerate().find(|(i, p)| p.page && p.role == Role::Document && parent(parts, *i).is_none_or(|k| !parts[k].page)).map(|(_, p)| p.rect);
        let mut tree = Tree { parts, holds, first: vec![None; n], last: vec![None; n], inner: vec![None; n], kids, title, view, drawn: vec![None; n] };
        // Children come after their parents: going backwards, a part's own parts are done first.
        for k in (0..n).rev() {
            if parts[k].page && parts[k].shown() {
                tree.drawn[k] = tree.draws(k, m);
            }
            if parts[k].shown() && tree.covers(k) {
                let r = parts[k].rect;
                tree.first[k] = Some(tree.first[k].map_or(r.top, |t| t.min(r.top)));
                tree.last[k] = Some(tree.last[k].map_or(r.bottom, |b| b.max(r.bottom)));
            }
            if let Some(p) = parent(parts, k) {
                if let Some(top) = tree.first[k] {
                    tree.first[p] = Some(tree.first[p].map_or(top, |t| t.min(top)));
                }
                if let Some(bottom) = tree.last[k] {
                    tree.last[p] = Some(tree.last[p].map_or(bottom, |b| b.max(bottom)));
                }
                let whole = (parts[k].shown() && (tree.reads(k) || tree.drawn[k].is_some())).then_some(parts[k].rect).or(tree.inner[k]);
                if let Some(r) = whole {
                    tree.inner[p] = Some(tree.inner[p].map_or(r, |b| around(&b, &r)));
                }
            }
        }
        tree
    }

    /// Whether a companion must not cover it: anything people read or click, text, and what an
    /// app draws itself (a box with nothing reported inside may show anything; not the empty
    /// boxes an app lays over its title bar to catch the mouse there).
    fn covers(&self, i: usize) -> bool {
        let p = &self.parts[i];
        match p.role {
            Role::Field | Role::Button | Role::Control | Role::Track | Role::Item | Role::Image | Role::Label | Role::Document => true,
            Role::Line if p.page => false,
            Role::Container | Role::Bar | Role::Line | Role::Other => p.text || (!self.holds[i] && p.rect.top >= self.title.bottom),
        }
    }

    /// Whether it is something people read or look at itself: not a box or a row, which may only hold others or nothing.
    fn reads(&self, i: usize) -> bool {
        let p = &self.parts[i];
        match p.role {
            Role::Field | Role::Button | Role::Track | Role::Image | Role::Document => true,
            Role::Control | Role::Item | Role::Label => !self.holds[i],
            Role::Container | Role::Bar | Role::Line | Role::Other => p.text,
        }
    }

    /// One inside the other: what holds a thing isn't covered by standing on it, nor are its
    /// own parts.
    fn related(&self, i: usize, k: usize) -> bool {
        descends(self.parts, i, k) || descends(self.parts, k, i)
    }

    /// What kind of top `parts[i]` has, if it can be stood on.
    fn top(&self, i: usize) -> Option<Top> {
        let p = &self.parts[i];
        if p.page {
            return self.drawn[i];
        }
        match p.role {
            Role::Image => Some(Top::Media),
            Role::Button => Some(Top::Button),
            Role::Track if p.rect.width() > p.rect.height() => Some(Top::Track),
            Role::Item => Some(Top::Item),
            Role::Container | Role::Bar if p.text || !self.holds[i] => Some(Top::Media),
            Role::Container | Role::Bar => Some(Top::Holder),
            _ => None,
        }
    }

    /// What is drawn of a web page's part, as far as its kind and its frame tell. A page tells what
    /// its parts are and where, never whether anything is drawn around them: most boxes and rows
    /// only hold others. Pictures, sliders and separators are drawn; of all others only a box that
    /// keeps a distance both to what it holds and to its neighbours (`boxed`), and a bar along the
    /// bottom of what the page shows (`bar`).
    fn draws(&self, i: usize, m: Measure) -> Option<Top> {
        let p = &self.parts[i];
        match p.role {
            Role::Image if p.rect.height() >= m.px(PICTURE) => Some(Top::Media),
            Role::Track if p.rect.width() > p.rect.height() => Some(Top::Track),
            // (Not what is left of something cut off at the edge of what shows.)
            Role::Line if p.rect.width() > p.rect.height() && self.view.is_none_or(|v| p.rect.top > v.top && p.rect.bottom < v.bottom) => Some(Top::Holder),
            Role::Button if self.inner[i].is_none() && self.button(i, m) => Some(Top::Button),
            Role::Button | Role::Control if self.framed(i, m) || self.boxed(i, m) => Some(Top::Button),
            Role::Item if self.row(i, m) => Some(Top::Item),
            Role::Container | Role::Bar | Role::Item if self.framed(i, m) || self.boxed(i, m) || self.bar(i, m) == Some(Side::Top) => Some(Top::Holder),
            _ => None,
        }
    }

    /// Whether a line is drawn around it: what it holds fills it but for as much as such a line takes, at both sides
    /// and at its top or bottom.
    fn framed(&self, i: usize, m: Measure) -> bool {
        let r = self.parts[i].rect;
        let all = self.kids[i].iter().map(|&k| self.parts[k].rect).reduce(|a, b| around(&a, &b));
        let thin = |d: i32| d >= 1 && d <= m.px(FRAME);
        all.is_some_and(|c| thin(c.left - r.left) && thin(r.right - c.right) && (thin(c.top - r.top) || thin(r.bottom - c.bottom)))
    }

    /// Whether it is a row of a page's table: cells side by side that keep a distance to its top and bottom. Nearly
    /// every table that has one draws a line between its rows; one without only puts things in their places.
    fn row(&self, i: usize, m: Measure) -> bool {
        let (r, kids) = (self.parts[i].rect, &self.kids[i]);
        let cells = kids.iter().filter(|&&k| self.parts[k].role == Role::Item).count();
        let far = |c: Rect| (c.top - r.top).min(r.bottom - c.bottom) >= m.px(4.0);
        let rows = parent(self.parts, i).map_or(0, |p| self.kids[p].iter().filter(|&&k| self.parts[k].role == Role::Item).count());
        cells >= 2 && rows >= 3 && r.height() >= m.px(24.0) && self.inner[i].is_some_and(far)
    }

    /// The line a page's bar draws that stays where it is while the page scrolls under it: its
    /// bottom when it lies along the top of what the page shows, its top along the bottom (a
    /// player's). As wide as the page; at the top words or buttons of the page lie behind it, at the
    /// bottom what it holds keeps the same distance above and below (what is only cut off there goes
    /// on to the very edge).
    fn bar(&self, i: usize, m: Measure) -> Option<Side> {
        let (r, view) = (self.parts[i].rect, self.view?);
        let bar = matches!(self.parts[i].role, Role::Container | Role::Bar);
        if !bar || r.width() * 20 < view.width() * 19 || r.height() > view.height() / 3 || r.height() < m.px(PICTURE) {
            return None;
        }
        let behind = || {
            self.parts.iter().enumerate().any(|(k, q)| {
                q.page && q.shown() && !matches!(q.role, Role::Image | Role::Document) && self.reads(k) && q.rect.top < r.bottom - 2 && q.rect.bottom > r.top + 2 && !self.related(i, k)
            })
        };
        let c = self.inner[i].filter(|c| c.left >= r.left + m.px(4.0) && c.right <= r.right - m.px(4.0))?;
        if r.top <= view.top + 2 {
            return behind().then_some(Side::Bottom);
        }
        let (above, below) = (c.top - r.top, r.bottom - c.bottom);
        let even = (above - below).abs() <= m.px(4.0).max((above + below) / 3);
        (r.bottom >= view.bottom - 2 && even && (m.px(4.0)..=m.px(40.0)).contains(&above.min(below))).then_some(Side::Top)
    }

    /// Whether the frame of a page's part tells that it is drawn as a box (a card, a button, a
    /// panel): what it holds keeps a distance to it on all sides, and it keeps one to its likes
    /// beside it, above and below. A box that isn't drawn has no use for both. One without likes
    /// needs more of it around what it holds, but isn't much wider (then it is the row of that).
    fn boxed(&self, i: usize, m: Measure) -> bool {
        let (r, role, Some(c)) = (self.parts[i].rect, self.parts[i].role, self.inner[i]) else { return false };
        let (left, right, above, below) = (c.left - r.left, r.right - c.right, c.top - r.top, r.bottom - c.bottom);
        let keeps = |x: f64, y: f64| left.min(right) >= m.px(x) && above.min(below) >= m.px(y);
        // As much above as below, and not more than twice of that at the sides: else it only fills the row it is in.
        let even = (above - below).abs() <= m.px(4.0).max((above + below) / 3) && above <= 2 * left.min(right).max(m.px(8.0));
        // What reaches a side of the page is a part of its layout: a column, a band across it.
        let side = self.view.is_some_and(|v| r.left <= v.left + 2 || r.right >= v.right - 2);
        if side || !even || !keeps(8.0, 4.0) {
            return false;
        }
        // A low one is as long as what it holds (a chip); a link that looks like a button has its words in its middle.
        let low = r.height() < m.px(64.0);
        if low && (right - left > m.px(100.0) || (role == Role::Control && (right - left).abs() > m.px(16.0))) {
            return false;
        }
        let (beside, stacked) = self.likes(i);
        // (A picture the page doesn't tell of leaves a gap at the left: a tab with an icon.)
        if left > right + m.px(16.0) {
            return false;
        }
        let gap = |g: i32, least: f64| (m.px(least)..=m.px(FAR)).contains(&g);
        match (beside.filter(|&g| g <= m.px(FAR)), stacked.filter(|&g| g <= m.px(FAR))) {
            (None, None) => keeps(16.0, 10.0) && left.min(right) <= m.px(120.0),
            (Some(beside), _) if beside >= 0 => gap(beside, 6.0) && !stacked.is_some_and(|g| g.abs() < m.px(4.0)),
            (_, Some(stacked)) => keeps(8.0, 8.0) && gap(stacked, 8.0),
            _ => false,
        }
    }

    /// Whether a page's button is drawn as one, as far as its frame tells (most pages say nothing of what is in one):
    /// as high as buttons are, and with others like it at a distance. Those that touch are a menu's, or tabs; one alone
    /// is as often only words, or a row to click.
    fn button(&self, i: usize, m: Measure) -> bool {
        let (beside, stacked) = self.likes(i);
        let apart = |g: Option<i32>| g.is_none_or(|g| g >= m.px(5.0));
        (m.px(28.0)..=m.px(60.0)).contains(&self.parts[i].rect.height()) && beside.or(stacked).is_some() && apart(beside) && apart(stacked)
    }

    /// How far it is from a part to the nearest of its likes beside it, and above or below it: the
    /// parts of the same kind and width or height, one in each neighbour of what holds nothing but it.
    fn likes(&self, i: usize) -> (Option<i32>, Option<i32>) {
        let (parts, e) = (self.parts, &self.parts[i]);
        let (mut at, mut deep) = (i, 1);
        let list = loop {
            let Some(p) = parent(parts, at) else { return (None, None) };
            if self.kids[p].len() > 1 {
                break &self.kids[p];
            }
            (at, deep) = (p, deep + 1);
        };
        let like = |q: &Part| q.role == e.role && ((q.rect.height() - e.rect.height()).abs() <= 2 || (q.rect.width() - e.rect.width()).abs() <= 2);
        let (mut beside, mut stacked) = (None::<i32>, None::<i32>);
        for &k in list.iter().filter(|&&k| k != at) {
            let mut one = Some(k);
            for _ in 0..deep {
                if one.is_none_or(|k| like(&parts[k])) {
                    break;
                }
                one = one.and_then(|k| self.kids[k].iter().copied().find(|&j| parts[j].role == e.role).or(self.kids[k].first().copied()));
            }
            let Some(q) = one.map(|k| &parts[k]).filter(|q| like(q)) else { continue };
            let (r, q) = (e.rect, q.rect);
            if q.top < r.bottom && q.bottom > r.top {
                let gap = (q.left - r.right).max(r.left - q.right);
                beside = Some(beside.map_or(gap, |g| g.min(gap)));
            } else if q.left < r.right && q.right > r.left {
                let gap = (q.top - r.bottom).max(r.top - q.bottom);
                stacked = Some(stacked.map_or(gap, |g| g.min(gap)));
            }
        }
        (beside, stacked)
    }

    /// Whether what `parts[i]` holds starts within `near` below its top (or at it). For a box
    /// that holds others (`Top::Holder`): its own top isn't in `first`, it covers nothing itself.
    fn starts_near(&self, i: usize, near: i32) -> bool {
        let top = self.parts[i].rect.top;
        self.first[i].is_some_and(|t| t - top <= near)
    }
}

/// The frame around both.
fn around(a: &Rect, b: &Rect) -> Rect {
    Rect::new(a.left.min(b.left), a.top.min(b.top), a.right.max(b.right), a.bottom.max(b.bottom))
}

/// The index of `parts[i]`'s parent, when there is one in the list.
fn parent(parts: &[Part], i: usize) -> Option<usize> {
    parts[i].parent.filter(|k| *k < parts.len() && *k != i)
}

/// Whether `parts[i]` lies inside `parts[ancestor]`.
fn descends(parts: &[Part], i: usize, ancestor: usize) -> bool {
    let mut p = parent(parts, i);
    let mut steps = 0;
    while let Some(k) = p {
        if k == ancestor {
            return true;
        }
        steps += 1;
        if steps > parts.len() {
            return false; // a loop: never from a real tree
        }
        p = parent(parts, k);
    }
    false
}

/// The tops of search and address boxes and text fields: the free part of the box's top
/// (nothing a companion would cover above it) and how much room there is. Stand only: legs over
/// the edge would cover the field's text.
fn field_spots(tree: &Tree, window: &Rect, m: Measure, app: (&str, &str)) -> Vec<Spot> {
    let parts = tree.parts;
    let cuts: Vec<usize> = (0..parts.len()).filter(|&k| tree.covers(k) && parts[k].seen()).collect();
    let mut spots = Vec::new();
    for (i, e) in parts.iter().enumerate() {
        if !is_field(e, m) || e.hidden || e.clipped[0] || e.password || e.rect.width() < m.px(100.0) {
            continue;
        }
        // A field drawn inside a box of its own (a browser's address bar): the box's top.
        let shown = visible_box(parts, i, m);
        if shown.top < window.top + m.px(APART) || !window.contains(&shown) {
            continue;
        }
        // What it may cover: not itself, its own parts, what holds it, or what lies behind it
        // all (an empty box an app lays over its whole window to catch input).
        let mut others: Vec<Rect> =
            cuts.iter().filter(|&&k| k != i && !tree.related(i, k) && !parts[k].rect.contains(&shown)).map(|&k| parts[k].rect).collect();
        // A field in a document (a web page): its room ends at the document's top.
        if let Some(top) = document_top(parts, i) {
            others.push(Rect::new(shown.left, top - 1, shown.right, top));
        }
        let inset = m.px(INSET);
        others.extend(over(&e.covered.top, shown.top));
        let Some((a, b, room)) = free(shown.left + inset, shown.right - inset, shown.top, m.s(), 0.0, m.cap(), &others, window) else { continue };
        let weight = if e.search { WEIGHT_SEARCH } else { WEIGHT_FIELD };
        spots.push(edge(stretch_id(field_id(e), shown.left + inset, a, window), a, b, shown.top, room, true, weight, app));
    }
    spots
}

/// The covered stretches of a line at `y`, as frames that nobody may stand in.
fn over(covered: &[(i32, i32)], y: i32) -> impl Iterator<Item = Rect> + '_ {
    covered.iter().map(move |&(a, b)| Rect::new(a, y - 1, b, y + 1))
}

/// A box to type into as tall as one, not a whole page of text.
fn is_field(e: &Part, m: Measure) -> bool {
    e.role == Role::Field && (m.px(16.0)..=m.px(64.0)).contains(&e.rect.height())
}

/// A field's place, free or by hand.
fn field_id(e: &Part) -> String {
    format!("field{:x}", e.id)
}

/// Any other part's place, free or by hand.
fn edge_id(e: &Part) -> String {
    format!("edge{:x}", e.id)
}

/// The bottom of a page's part.
fn foot_id(e: &Part) -> String {
    format!("foot{:x}", e.id)
}

/// A line of a page's part that is only a guess.
fn near_id(e: &Part, side: Side) -> String {
    format!("near{}{:x}", if side == Side::Top { "" } else { "foot" }, e.id)
}

/// Which line of a part a place is on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Side {
    Top,
    Bottom,
}

/// A part's id and which of its lines.
pub type Line = (u64, Side);

/// The line a place's id tells of; None: not one of an element's lines.
pub fn line_of(id: &str) -> Option<Line> {
    let id = id.strip_prefix("near").map_or_else(|| id.to_string(), |rest| if rest.starts_with("foot") { rest.to_string() } else { format!("edge{rest}") });
    let (hex, side) = match (id.strip_prefix("edge").or(id.strip_prefix("field")), id.strip_prefix("foot")) {
        (Some(hex), _) => (hex, Side::Top),
        (_, Some(hex)) => (hex, Side::Bottom),
        _ => return None,
    };
    let hex = hex.split('+').next().unwrap_or(hex);
    u64::from_str_radix(hex, 16).ok().map(|id| (id, side))
}

/// The id of the free stretch of a line that begins at `x1` (the line itself at `from`): the line's
/// own, or with how far along it begins. When a text that covers a part of the line gets longer or
/// shorter (another song's title in a player's bar), the free stretch is another one then, and
/// whoever stands on the line stays where they are instead of being moved along with the id
/// (`sameLine` in engine/world.js finds the new one).
fn stretch_id(id: String, from: i32, x1: i32, window: &Rect) -> String {
    let along = x1 - from.max(window.left);
    if along == 0 { id } else { format!("{id}+{along}") }
}

/// The top of the document `parts[i]` is in, if any (a web page, a page of a document): what it
/// holds stays inside it, and what lies above it may not have been read (a page hosted by an app
/// whose own controls aren't read), so a companion's room ends there.
fn document_top(parts: &[Part], i: usize) -> Option<i32> {
    let mut p = parent(parts, i);
    let mut steps = 0;
    while let Some(k) = p {
        if parts[k].role == Role::Document {
            return Some(parts[k].rect.top);
        }
        steps += 1;
        if steps > parts.len() {
            return None; // a loop: never from a real tree
        }
        p = parent(parts, k);
    }
    None
}

/// The box a field is drawn in: its parent when that wraps it closely (a little taller and
/// wider, as a browser's address bar holds its text field and icons), else the row of buttons and
/// icons drawn in one box with it (Safari's address field: its group is as tall as the toolbar,
/// and only the buttons inside its rounded box show where that is), else the field itself.
fn visible_box(parts: &[Part], i: usize, m: Measure) -> Rect {
    let e = &parts[i];
    let Some(holder) = parent(parts, i) else { return e.rect };
    let p = &parts[holder];
    let container = matches!(p.role, Role::Container | Role::Field);
    let wraps = p.rect.contains(&e.rect)
        && p.rect.height() <= e.rect.height() * 9 / 5
        && p.rect.width() <= e.rect.width() * 3 / 2
        && e.rect.top - p.rect.top <= e.rect.height() / 2;
    // (Of a page's only one with a distance on all sides, or that is a thin frame above and below it: else it is the row
    // the field is in.)
    let (above, below) = (e.rect.top - p.rect.top, p.rect.bottom - e.rect.bottom);
    let beside = (e.rect.left - p.rect.left).min(p.rect.right - e.rect.right);
    let around = above.min(below) > 0 && (beside > 0 || above.max(below) <= m.px(4.0));
    if container && wraps && (around || !e.page) && !p.clipped[0] {
        return p.rect;
    }
    // Buttons and icons beside it in its row, no taller than it: a box around them all only
    // when one of them lies over the field (an icon drawn inside it), not a field with a button.
    let r = e.rect;
    let row: Vec<Rect> = parts
        .iter()
        .enumerate()
        .filter(|(k, q)| *k != i && q.shown() && !q.clipped[0] && q.parent == Some(holder) && matches!(q.role, Role::Button | Role::Image))
        .map(|(_, q)| q.rect)
        .filter(|q| (r.top..=r.bottom).contains(&((q.top + q.bottom) / 2)) && q.height() <= r.height() * 3 / 2)
        .collect();
    if !row.iter().any(|q| q.intersect(&r).is_some()) {
        return r;
    }
    let mut b = r;
    while let Some(q) = row.iter().find(|q| !b.contains(q) && q.left <= b.right + r.height() && q.right >= b.left - r.height()) {
        b = Rect::new(b.left.min(q.left), b.top.min(q.top), b.right.max(q.right), b.bottom.max(q.bottom));
    }
    b
}

/// What an edge is the top of.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Top {
    /// A picture, a page, or what the app draws itself: its top is its first row of pixels.
    Media,
    /// A button: legs over it would cover its label.
    Button,
    /// A slider's or progress bar's drawn line: legs over it would cover it.
    Track,
    /// A row or tile of a list or tree.
    Item,
    /// A box holding others, where what it holds starts right under its top (a card's title, a
    /// status bar's labels): there its top is a line people see.
    Holder,
}

impl Top {
    /// What it weighs as a place.
    fn weight(self) -> f64 {
        match self {
            Top::Media => WEIGHT_MEDIA,
            Top::Button => WEIGHT_BUTTON,
            Top::Holder | Top::Track => WEIGHT_TOP,
            Top::Item => WEIGHT_ITEM,
        }
    }
}

// Sizes in pixels of the screen at 100 % (96 dpi).
/// How far below a box's top what it holds may start for that top to count (`Top::Holder`).
const NEAR: f64 = 30.0;
/// A window's title bar: what is under it is too close to the window's top (which is a place of
/// its own).
const TITLE: f64 = 32.0;
/// How tall the bar of a slider or progress bar is taken to be drawn (`Part::line`).
const TRACK: f64 = 6.0;
/// A page's picture is at least this tall; a smaller one is often a name drawn on nothing.
const PICTURE: f64 = 40.0;
/// An empty box of a page no higher (or wider) than this is a line. Desktop units.
const THIN: i32 = 3;
/// A page's box farther than this from the next of its kind is alone.
const FAR: f64 = 40.0;
/// The line drawn around a page's box is this thick at most.
const FRAME: f64 = 2.0;
/// What the bottom of a page's box weighs against its top.
const BOTTOM: f64 = 0.5;
/// Lines closer than this to each other are one line for a person who puts a companion there; a
/// line this close to the window's top is that top.
const APART: f64 = 6.0;
/// A page's box lower than this is mostly a line of words: not even a guess.
const LOW: f64 = 24.0;
/// Left out at both ends of an edge (rounded corners).
pub const INSET: f64 = 4.0;

/// How much of a part's line is left out at each end. A page's picture that is only just long enough for a companion is
/// taken to its ends (a small cover in a list).
fn inset(e: &Part, m: Measure) -> i32 {
    let spare = if e.page && e.role == Role::Image { (e.rect.width() - (MIN_SPAN * m.s()).ceil() as i32) / 2 } else { i32::MAX };
    m.px(INSET).min(spare.max(0))
}
/// A box that ends this close above an edge is stacked on it. Desktop units.
const STACKED: i32 = 2;
/// Rows of one list kept, the topmost: rows spaced apart, never a staircase of every row.
const ITEMS_PER_LIST: usize = 2;
/// An edge this long or longer counts in full (`WEIGHT_MEDIA` and the rest), in a companion's
/// pixels.
const LONG: f64 = 80.0;

// All these rectangles already cross the same strip above the edge. For
// each parent, overlapping vertical intervals bridge every gap between
// their horizontal projections. One cut per connected row suffices.
fn rows(near: &mut [(Option<usize>, Rect)], cuts: &mut Vec<Rect>) {
    near.sort_unstable_by_key(|(p, r)| (*p, r.top));
    let mut previous = None;
    for &(p, r) in near.iter() {
        if previous == Some(p) {
            let last = cuts.last_mut().unwrap();
            if r.top < last.bottom {
                *last = around(last, &r);
                continue;
            }
        }
        previous = Some(p);
        cuts.push(r);
    }
}

const EDGE_VISITS: usize = 1_000_000;

/// Every other free top edge in a window: any picture, page, button, box, bar or row whose top
/// is a line long enough for a companion (`MIN_SPAN`), where a companion standing on it covers
/// nothing (`free`: no content, no other box, not the title bar) and has room above. One general
/// rule by kind, size and position, never per app. Stand only where legs over the edge would
/// cover what is right under it. A few per window: `choose` keeps the heaviest.
/// Returns the spots and the number of parts scanned for obstructions.
fn edge_spots(tree: &Tree, window: &Rect, m: Measure, app: (&str, &str)) -> (Vec<Spot>, usize) {
    let parts = tree.parts;
    let s = m.s();
    // Each with the list it is a row of.
    let mut found: Vec<(Option<usize>, Spot)> = Vec::new();
    let mut visits = 0;
    for (i, e) in parts.iter().enumerate() {
        let Some(top) = tree.top(i) else { continue };
        if e.clipped[0] || (e.clipped[1] && matches!(e.role, Role::Track | Role::Line)) {
            continue;
        }
        let y = e.line(m);
        let r = Rect { top: y, ..e.rect };
        if !e.shown() || y <= window.top || y >= window.bottom || (top != Top::Track && e.role != Role::Line && r.height() < m.px(16.0)) || (r.width() as f64) < MIN_SPAN * s {
            continue;
        }
        // Its own top, below its parent's: else it is its parent's top (or scrolled under it).
        // A track's boxes are often drawn no taller than it: what holds it starts further up.
        let mut holder = parent(parts, i);
        // (What holds a page's part and isn't drawn has no top.)
        while let Some(p) = holder.filter(|&p| parts[p].page && parts[p].role != Role::Document && tree.drawn[p].is_none()) {
            holder = parent(parts, p);
        }
        if top == Top::Track {
            while let Some(p) = holder.filter(|p| parts[*p].rect.top > y - m.px(APART)) {
                holder = parent(parts, p);
            }
        } else if holder.is_some_and(|p| y <= parts[p].rect.top + 1) {
            continue;
        }
        if top == Top::Holder && !e.page && !tree.starts_near(i, m.px(NEAR)) {
            continue;
        }
        // What a companion standing there would cover: anything to keep free, and any other box
        // above or beside it (it may hold what isn't reported), but not what holds it, its own
        // parts, what lies behind it all, or a box it is stacked on whose lower part is empty
        // (a list's area on its status bar; not a card or a toolbar right above it).
        let mut cuts = vec![tree.title];
        // Its room ends at the top of what holds it (that may be a line people see too), and at
        // the top of the document it is in.
        for top in holder.map(|p| parts[p].rect.top).into_iter().chain(document_top(parts, i)) {
            cuts.push(Rect::new(r.left, top - 1, r.right, top));
        }
        // Things to keep free right above it (where its body would be), with what holds them.
        let low = y - (MIN_BODY * s).ceil() as i32;
        let mut near: Vec<(Option<usize>, Rect)> = Vec::new();
        if visits + parts.len() > EDGE_VISITS {
            break;
        }
        visits += parts.len();
        for (k, q) in parts.iter().enumerate() {
            let q_rect = q.rect;
            if k == i || !q.seen() || q_rect.top >= y || q_rect.right <= r.left || q_rect.left >= r.right || q_rect.contains(&r) || tree.related(i, k) {
                continue;
            }
            if tree.covers(k) && q_rect.bottom > low {
                near.push((parent(parts, k), q_rect));
                if !tree.holds[k] || !matches!(q.role, Role::Container | Role::Bar) {
                    continue;
                }
            }
            // (A page's box that isn't drawn is none.)
            if q.page && !tree.covers(k) && tree.drawn[k].is_none() {
                continue;
            }
            let empty_below = tree.last[k].is_none_or(|b| ((y - b) as f64) >= MIN_BODY * s);
            if tree.covers(k) || (q_rect.bottom - y).abs() > STACKED || !empty_below {
                cuts.push(q_rect);
            }
            // A box beside it in the same holder that ends above it is a row of the layout: what
            // lies next to that box in its row may be drawn without being reported (a preview),
            // so the room ends at that row across the whole edge.
            if holder.is_some() && parent(parts, k) == holder && tree.holds[k] && matches!(q.role, Role::Container | Role::Bar) && q_rect.bottom < y - STACKED {
                cuts.push(Rect::new(r.left, q_rect.bottom - 1, r.right, q_rect.bottom));
            }
        }
        // Two of them side by side in one holder (a label and its control) are a row of the layout:
        // what lies between them belongs to that row (often a box the app draws without reporting
        // it), so it is kept free too.
        rows(&mut near, &mut cuts);
        let inset = inset(e, m);
        cuts.extend(over(&e.covered.top, y));
        let Some((a, b, room)) = free(r.left + inset, r.right - inset, y, s, 0.0, m.cap(), &cuts, window) else { continue };
        // Legs over the edge would cover what is right under it: the label of a button or a row,
        // the text at the top of a box, a bar's controls.
        let legs = y + m.legs();
        let under = parts.iter().enumerate().any(|(k, q)| {
            k != i && q.seen() && q.rect.top < legs && q.rect.bottom > y && q.rect.left < b && q.rect.right > a && !q.rect.contains(&r) && !descends(parts, i, k) && tree.covers(k)
        });
        let stand_only = under || top == Top::Track || (matches!(top, Top::Button | Top::Item) && !tree.holds[i]);
        let list = if top == Top::Item { holder } else { None };
        let id = stretch_id(edge_id(e), r.left + inset, a, window);
        found.push((list, edge(id, a, b, y, room, stand_only, top.weight() * by_length(b - a, s), app)));
    }
    // Rows: the topmost few of each list.
    found.sort_by_key(|(_, s)| (s.y, s.x1));
    let mut rows: HashMap<usize, usize> = HashMap::new();
    found.retain(|(list, _)| match list {
        Some(l) => {
            let n = rows.entry(*l).or_default();
            *n += 1;
            *n <= ITEMS_PER_LIST
        }
        None => true,
    });
    // One line found twice (boxes inside boxes): the heavier.
    let mut out: Vec<Spot> = Vec::new();
    let mut by_weight: Vec<Spot> = found.into_iter().map(|(_, s)| s).collect();
    by_weight.sort_by(|p, q| q.weight.total_cmp(&p.weight));
    for e in by_weight {
        if !out.iter().any(|o| same_line(o, &e)) {
            out.push(e);
        }
    }
    (out, visits)
}

/// What a place's length does to its weight: 0.75 for a short one up to 1.25 from `LONG` on.
fn by_length(width: i32, s: f64) -> f64 {
    0.75 + 0.5 * (width as f64 / s / LONG).min(1.0)
}

/// The clear lines in a window where a companion would cover something (behind it, or above the
/// line), what a person sees as a line all the same: the top of a bar, a field, a picture, a
/// button or a box whose content starts right under it (a card, a list), the track of a slider or
/// progress bar. Nobody goes there on its own (weight 0, no room: `chooseSpot` and `fits` in the
/// engine), but whoever is put there stands there. What is `free` already is left out of them,
/// and lines closer than `APART` count once: first what surely draws its line (a picture, a
/// track, a field, a bar), then the longer one. The most telling ones, `MAX_BY_HAND` at most.
/// Stand only: legs would cover more.
fn by_hand(tree: &Tree, window: &Rect, m: Measure, app: (&str, &str), find: Find, free: &[Spot]) -> Vec<Spot> {
    struct Line {
        id: String,
        /// The stretch of it that shows, and where the line itself begins.
        from: i32,
        x1: i32,
        x2: i32,
        y: i32,
        drawn: bool,
        weight: f64,
    }
    let parts = tree.parts;
    let apart = m.px(APART);
    let long = |width: i32| width as f64 >= MIN_SPAN * m.s();
    let mut lines: Vec<Line> = Vec::new();
    let mut rows: HashMap<usize, Vec<i32>> = HashMap::new();
    for (i, e) in parts.iter().enumerate() {
        if !e.shown() || e.password {
            continue;
        }
        let mut only_bottom = false;
        let (rect, drawn, weight) = if find.fields && is_field(e, m) {
            (visible_box(parts, i, m), true, if e.search { WEIGHT_SEARCH } else { WEIGHT_FIELD })
        } else if find.edges {
            let top = match (tree.top(i), e.role) {
                (Some(top), _) => top,
                // A bar along the top of a page: its bottom only.
                (None, Role::Container | Role::Bar) if e.page && tree.bar(i, m) == Some(Side::Bottom) => {
                    only_bottom = true;
                    Top::Holder
                }
                // Where a page begins under a window's own bar.
                (None, Role::Document) if !e.page || parent(parts, i).is_none_or(|p| !parts[p].page) => Top::Holder,
                _ => continue,
            };
            let bar = e.page || matches!(e.role, Role::Bar | Role::Document);
            if (top != Top::Track && e.role != Role::Line && e.rect.height() < m.px(16.0)) || (top == Top::Holder && !bar && !tree.starts_near(i, m.px(NEAR))) {
                continue;
            }
            // The rows of a list: its topmost lines.
            if let (Top::Item, Some(list)) = (top, parent(parts, i)) {
                let seen = rows.entry(list).or_default();
                if !seen.contains(&e.rect.top) {
                    seen.push(e.rect.top);
                }
                if seen.len() > ITEMS_PER_LIST && !e.page {
                    continue;
                }
            }
            (Rect { top: e.line(m), ..e.rect }, bar || matches!(top, Top::Media | Top::Track), top.weight())
        } else {
            continue;
        };
        let inset = inset(e, m);
        let (from, to) = ((rect.left + inset).max(window.left), (rect.right - inset).min(window.right));
        let id = if e.role == Role::Field { field_id(e) } else { edge_id(e) };
        let mut line = |id: String, y: i32, covered: &[(i32, i32)], weight: f64| {
            let shows = covered.iter().fold(vec![(from as f64, to as f64)], |left, &(a, b)| without(&left, a as f64, b as f64));
            for (x1, x2) in shows.into_iter().map(|(a, b)| (a as i32, b as i32)) {
                if long(x2 - x1) && y >= window.top + apart && y <= window.bottom - apart {
                    lines.push(Line { id: id.clone(), from, x1, x2, y, drawn, weight: weight * by_length(x2 - x1, m.s()) });
                }
            }
        };
        // What a page draws has a bottom too: a person sees that line as well as the top one.
        if e.page && !e.clipped[1] && !matches!(e.role, Role::Track | Role::Line | Role::Document) {
            line(foot_id(e), rect.bottom, &e.covered.bottom, if only_bottom { weight } else { weight * BOTTOM });
        }
        if !only_bottom && !e.clipped[0] && !(e.clipped[1] && matches!(e.role, Role::Track | Role::Line)) {
            line(id, rect.top, &e.covered.top, weight);
        }
    }
    lines.sort_by_key(|l| (!l.drawn, l.x1 - l.x2));
    // What is taken already on each line.
    let mut taken: Vec<(i32, i32, i32)> = free.iter().map(|s| (s.y, s.x1, s.x2)).collect();
    let mut out: Vec<(f64, Spot)> = Vec::new();
    for l in lines {
        let mut pieces = vec![(l.x1 as f64, l.x2 as f64)];
        for &(_, a, b) in taken.iter().filter(|(y, ..)| (y - l.y).abs() < apart) {
            pieces = without(&pieces, a as f64, b as f64);
        }
        for (a, b) in pieces {
            let (a, b) = (a as i32, b as i32);
            if !long(b - a) {
                continue;
            }
            // Told by where it begins, like a free stretch (`stretch_id`).
            let id = format!("{}+{}", l.id, a - l.from);
            taken.push((l.y, a, b));
            out.push((l.weight, Spot { by_hand: true, ..edge(id, a, b, l.y, 0, true, 0.0, app) }));
        }
    }
    out.sort_by(|p, q| q.0.total_cmp(&p.0));
    out.truncate(MAX_BY_HAND);
    let mut out: Vec<Spot> = out.into_iter().map(|(_, s)| s).collect();
    if find.edges {
        let taken = free.iter().chain(&out).map(|s| (s.y, s.x1, s.x2)).collect();
        out.extend(guesses(tree, window, m, app, taken));
    }
    out
}

/// A page's edges that may be drawn or not, for all its frame tells: the tops and bottoms of its other boxes, rows, buttons
/// and pictures, with none closer than `APART` to a line that is `taken` or to each other. One in five to one in two is a line
/// people see. Only for who is let go right at one (`SpotKind::Guess`): somebody who aims at a line lands on it, and
/// somebody who doesn't falls past.
fn guesses(tree: &Tree, window: &Rect, m: Measure, app: (&str, &str), mut taken: Vec<(i32, i32, i32)>) -> Vec<Spot> {
    let (parts, apart, inset) = (tree.parts, m.px(APART), m.px(INSET));
    let mut lines: Vec<(f64, String, i32, i32, i32, &[(i32, i32)])> = Vec::new();
    for (i, e) in parts.iter().enumerate() {
        let kind = match e.role {
            Role::Item | Role::Button | Role::Image | Role::Field => 2.0,
            Role::Document if e.parent.is_some() => 2.0, // (a box to write in, higher than a field)
            Role::Container | Role::Bar | Role::Control => 1.0,
            _ => continue,
        };
        if !e.page || !e.seen() || e.password || tree.drawn[i].is_some() || e.rect.height() < m.px(LOW) {
            continue;
        }
        let (from, to) = ((e.rect.left + inset).max(window.left), (e.rect.right - inset).min(window.right));
        let weight = kind * by_length(to - from, m.s());
        if !e.clipped[0] {
            lines.push((weight, near_id(e, Side::Top), from, to, e.rect.top, &e.covered.top));
        }
        if !e.clipped[1] {
            lines.push((weight, near_id(e, Side::Bottom), from, to, e.rect.bottom, &e.covered.bottom));
        }
    }
    lines.sort_by(|p, q| q.0.total_cmp(&p.0));
    let mut out = Vec::new();
    for (_, id, from, to, y, covered) in lines {
        if y < window.top + apart || y > window.bottom - apart {
            continue;
        }
        let near = taken.iter().filter(|(at, ..)| (at - y).abs() < apart).map(|&(_, a, b)| (a, b));
        let pieces = near.chain(covered.iter().copied()).fold(vec![(from as f64, to as f64)], |left, (a, b)| without(&left, a as f64, b as f64));
        for (a, b) in pieces {
            let (a, b) = (a as i32, b as i32);
            if (b - a) as f64 >= MIN_SPAN * m.s() && out.len() < MAX_GUESSES {
                taken.push((y, a, b));
                out.push(Spot { kind: SpotKind::Guess, by_hand: true, ..edge(format!("{id}+{}", a - from), a, b, y, 0, true, 0.0, app) });
            }
        }
    }
    out
}

/// Two edges on one line (a box and a box inside it, a field and its box).
fn same_line(p: &Spot, q: &Spot) -> bool {
    (p.y - q.y).abs() <= STACKED && p.x1 < q.x2 && q.x1 < p.x2
}

#[allow(clippy::too_many_arguments)]
fn edge(id: String, x1: i32, x2: i32, y: i32, room: i32, stand_only: bool, weight: f64, app: (&str, &str)) -> Spot {
    Spot {
        id,
        on: On::Desktop, // the finder sets what it is on
        kind: SpotKind::Edge,
        x1,
        x2,
        y,
        room: Some(room),
        bar: None,
        line: None,
        at_left: false,
        stand_only,
        by_hand: false,
        hold: Hold::No,
        weight,
        app: app.0.to_string(),
        app_name: app.1.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spot(id: &str, on: On, kind: SpotKind, weight: f64, app: &str) -> Spot {
        Spot {
            id: id.into(),
            on,
            kind,
            x1: 0,
            x2: 100,
            y: 50,
            room: None,
            bar: None,
            line: None,
            at_left: false,
            stand_only: false,
            by_hand: false,
            hold: Hold::No,
            weight,
            app: app.into(),
            app_name: app.into(),
        }
    }

    #[test]
    fn choose_caps_each_kind_per_window_and_leaves_out_switched_off_apps() {
        let w = On::Window(7);
        let mut spots = Vec::new();
        for i in 0..9 {
            spots.push(spot(&format!("e{i}"), w, SpotKind::Edge, i as f64, "a.exe"));
        }
        for i in 0..25 {
            spots.push(spot(&format!("l{i}"), w, SpotKind::Line, 0.8, "a.exe"));
        }
        for i in 0..230 {
            spots.push(spot(&format!("i{i}"), On::Desktop, SpotKind::Edge, 0.5, "explorer.exe"));
        }
        spots.push(spot("x", On::Window(8), SpotKind::Edge, 3.0, "B.EXE"));
        for i in 0..36 {
            spots.push(spot(&format!("d{i}"), On::Taskbar(9), SpotKind::Edge, 0.2, "com.apple.dock"));
        }
        let kept = choose(spots.clone(), &SpotRules::default(), &[]);
        let ids = |kind: char| kept.iter().filter(|s| s.id.starts_with(kind)).map(|s| s.id.clone()).collect::<Vec<_>>();
        // Edges: the six heaviest, in their original order; the others are left to a person's hand.
        let edges = |by_hand: bool| kept.iter().filter(|s| s.id.starts_with('e') && s.by_hand == by_hand).map(|s| s.id.as_str()).collect::<Vec<_>>();
        assert_eq!((edges(false), edges(true)), (vec!["e3", "e4", "e5", "e6", "e7", "e8"], vec!["e0", "e1", "e2"]));
        assert!(kept.iter().all(|s| !s.by_hand || s.weight == 0.0));
        // Lines: ten spread over all 25, from the first.
        let lines = ids('l');
        assert_eq!(lines.len(), MAX_LINES);
        assert_eq!((lines[0].as_str(), lines[9].as_str()), ("l0", "l22"));
        // One that isn't among them stays for whoever sits at it, also while its window is dragged away from under them, and nobody else
        // goes there. The others are the same.
        let mut with = spots.clone();
        for (k, line) in with.iter_mut().filter(|s| s.kind == SpotKind::Line).enumerate() {
            line.y = 1000 + 100 * k as i32;
        }
        let at = with.iter().find(|s| s.id == "l1").unwrap();
        for behind in [0, 40, -40] {
            let body = Rect::new(at.x1, at.y - 40 - behind, at.x1 + 40, at.y - behind);
            let kept: Vec<_> = choose(with.clone(), &SpotRules::default(), &[body]).into_iter().filter(|s| s.kind == SpotKind::Line).collect();
            assert!(kept.iter().any(|s| s.id == "l1" && s.hold == Hold::Leaving && !s.free()), "{behind} behind");
            assert_eq!(kept.into_iter().filter(Spot::free).map(|s| s.id).collect::<Vec<_>>(), lines);
        }
        // The desktop's icons: all of them, up to two hundred.
        let icons = ids('i');
        assert_eq!((icons.len(), icons[0].as_str(), icons[199].as_str()), (MAX_DESKTOP_ICONS, "i0", "i199"));
        // A taskbar's icons (the Dock's): sixteen, spread along it.
        let dock = ids('d');
        assert_eq!(dock.len(), MAX_ICONS);
        assert_eq!((dock[0].as_str(), dock[1].as_str(), dock[15].as_str()), ("d0", "d2", "d33"));
        assert!(kept.iter().any(|s| s.id == "x"));
        // A program switched off (any case): none of its spots; the taskbar's by its own switch.
        let rules = SpotRules::new(true, false, true, ["b.exe"]);
        let kept = choose(spots, &rules, &[]);
        assert!(!kept.iter().any(|s| s.id == "x" || s.id.starts_with('d')));
        assert_eq!(kept.len(), 6 + 3 + 10 + 200);
        // Without those by hand they are gone.
        assert_eq!(choose(kept, &rules.with_keep_free(true), &[]).len(), 6 + 10 + 200);
    }

    #[test]
    fn the_places_inside_one_window_share_a_weight() {
        let weights = |kept: &[Spot], on: On| kept.iter().filter(|s| s.on == on).map(|s| s.weight).collect::<Vec<_>>();
        let (full, small) = (On::Window(7), On::Window(8));
        let mut spots: Vec<_> = (0..10).map(|i| spot(&format!("l{i}"), full, SpotKind::Line, WEIGHT_LINE, "a.exe")).collect();
        spots.push(spot("search", full, SpotKind::Edge, WEIGHT_SEARCH, "a.exe"));
        spots.push(Spot { by_hand: true, ..spot("hand", full, SpotKind::Edge, 0.0, "a.exe") });
        spots.extend((0..3).map(|i| spot(&format!("s{i}"), small, SpotKind::Line, WEIGHT_LINE, "b.exe")));
        spots.extend((0..20).map(|i| spot(&format!("i{i}"), On::Desktop, SpotKind::Edge, 0.4, "explorer.exe")));
        let kept = choose(spots, &SpotRules::default(), &[]);
        let inside = weights(&kept, full);
        assert!((inside.iter().sum::<f64>() - WEIGHT_INSIDE).abs() < 1e-9, "{inside:?}");
        // A search box is still liked as much more than a line, and what is by hand only stays that.
        assert!((inside[10] / inside[0] - WEIGHT_SEARCH / WEIGHT_LINE).abs() < 1e-9);
        assert_eq!(inside[11], 0.0);
        // A window with little in it, and the desktop's icons, which share theirs already: as they were.
        assert_eq!(weights(&kept, small), [WEIGHT_LINE; 3]);
        assert_eq!(weights(&kept, On::Desktop), [0.4; 20]);
    }

    #[test]
    fn the_switches_keep_icons_the_taskbar_and_each_app_apart() {
        let spots = vec![
            spot("icon0", On::Desktop, SpotKind::Edge, 1.0, "explorer.exe"),
            spot("search", On::Taskbar(3), SpotKind::Bar, 1.4, "explorer.exe"),
            spot("address", On::Window(5), SpotKind::Edge, 3.0, "explorer.exe"),
            spot("omnibox", On::Window(6), SpotKind::Edge, 3.0, "chrome.exe"),
            spot("line", On::Window(7), SpotKind::Line, 0.8, "Notepad.exe"),
        ];
        let kept = |rules: &SpotRules| choose(spots.clone(), rules, &[]).into_iter().map(|s| s.id).collect::<Vec<_>>();
        assert_eq!(kept(&SpotRules::default()), ["icon0", "search", "address", "omnibox", "line"]);
        // File Explorer switched off: its windows only, not the desktop's icons or the taskbar,
        // which Explorer draws too. Names compare without case.
        assert_eq!(kept(&SpotRules::new(true, true, true, ["EXPLORER.EXE ", "notepad.exe"])), ["icon0", "search", "omnibox"]);
        assert_eq!(kept(&SpotRules::new(false, true, true, Vec::<String>::new())), ["search", "address", "omnibox", "line"]);
        assert_eq!(kept(&SpotRules::new(true, false, true, Vec::<String>::new())), ["icon0", "address", "omnibox", "line"]);
        // Inside apps off: no app's windows, whatever each one's own switch says.
        assert_eq!(kept(&SpotRules::new(true, true, false, Vec::<String>::new())), ["icon0", "search"]);
        let none = SpotRules::new(false, false, false, ["chrome.exe"]);
        assert!(kept(&none).is_empty() && none.nowhere());
        // To keep them free somebody has to know where the icons are, and still none of them is a place.
        let free = none.with_keep_free(true);
        assert!(kept(&free).is_empty() && !free.nowhere() && free.looks_at_icons() && !free.by_hand());
        assert!(!SpotRules::default().nowhere() && !SpotRules::default().some_apps_off());
        // The list is kept sorted and without doubles, so equal switches compare equal.
        assert_eq!(SpotRules::new(true, true, true, ["b.exe", "A.exe", "a.exe", " "]), SpotRules::new(true, true, true, ["a.exe", "b.exe"]));
    }

    #[test]
    fn a_window_that_is_switched_off_has_no_inside_either() {
        let on = SpotRules::default();
        assert!(on.window_on(Some("notepad.exe")) && on.window_on(None) && on.window_on(Some("")) && on.inside());
        // One program's: whoever nobody can name may be that one.
        let one = SpotRules::default().with_windows_off(["Notepad.exe ", "", "notepad.exe"]);
        assert_eq!(one, SpotRules::default().with_windows_off(["notepad.exe"]));
        assert!(!one.window_on(Some("NOTEPAD.EXE")) && one.window_on(Some("chrome.exe")));
        assert!(!one.window_on(None) && !one.window_on(Some(" ")));
        assert!(!one.app_on("notepad.exe") && !one.page_on("notepad.exe", Engine::Chromium) && one.app_on("chrome.exe"));
        assert!(one.is_window_off("notepad.exe") && !one.is_off("notepad.exe"), "its inside keeps a choice of its own");
        assert!(one.some_apps_off() && one.inside() && !one.nowhere());
        // Its inside alone, as before there was a switch for the windows.
        let inside = SpotRules::new(true, true, true, ["notepad.exe"]);
        assert!(inside.window_on(Some("notepad.exe")) && inside.window_on(None) && !inside.app_on("notepad.exe"));
        let no_insides = SpotRules::new(true, true, false, ["notepad.exe"]);
        assert!(no_insides.window_on(Some("notepad.exe")) && !no_insides.inside());
        // All of them: whatever else is chosen, and the finder has only the desktop and the taskbar left.
        let none = SpotRules::default().with_windows(false).with_pages(["chrome.exe"]);
        assert!(!none.window_on(Some("chrome.exe")) && !none.window_on(None));
        assert!(!none.app_on("chrome.exe") && !none.page_on("chrome.exe", Engine::WebKit));
        assert!(!none.inside() && !none.nowhere());
        assert!(SpotRules::new(false, false, true, Vec::<String>::new()).with_windows(false).nowhere());

        // Places found before the switch changed go with it, those by hand and what is only held for somebody too.
        let spots = vec![
            spot("icon0", On::Desktop, SpotKind::Edge, 1.0, "explorer.exe"),
            spot("search", On::Taskbar(3), SpotKind::Bar, 1.4, "explorer.exe"),
            spot("address", On::Window(5), SpotKind::Edge, 3.0, "explorer.exe"),
            Spot { by_hand: true, ..spot("line", On::Window(5), SpotKind::Edge, 0.0, "explorer.exe") },
            Spot { hold: Hold::Leaving, ..spot("gone", On::Window(5), SpotKind::Edge, 1.0, "explorer.exe") },
            spot("omnibox", On::Window(6), SpotKind::Edge, 3.0, "chrome.exe"),
        ];
        let kept = |rules: &SpotRules| choose(spots.clone(), rules, &[]).into_iter().map(|s| s.id).collect::<Vec<_>>();
        assert_eq!(kept(&on).len(), spots.len());
        let no_explorer = SpotRules::default().with_windows_off(["explorer.exe"]);
        assert_eq!(kept(&no_explorer), ["icon0", "search", "omnibox"], "the desktop's icons and the taskbar have their own switches");
        assert_eq!(kept(&none), ["icon0", "search"]);
    }

    #[test]
    fn the_watcher_is_woken_by_changed_rules_and_by_nothing_else() {
        let control = AppsControl::default();
        let woken = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let count = Arc::clone(&woken);
        let follower = control.on_rules(move || {
            count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        });
        let times = || woken.load(std::sync::atomic::Ordering::SeqCst);
        // There is no finder here, as without the permission for places inside apps or with all of them off.
        let off = SpotRules::default().with_windows_off(["notepad.exe"]);
        for _ in 0..3 {
            control.set_rules(off.clone());
        }
        assert_eq!(times(), 1);
        control.set_pace(AppsPace::Battery);
        control.set_size(4.0);
        control.set_bodies(vec![Rect::new(0, 0, 10, 10)]);
        assert_eq!(times(), 1);
        control.set_rules(off.with_windows(false));
        assert_eq!(times(), 2);
        drop(follower);
        assert!(control.set_rules(SpotRules::default()));
        assert_eq!(times(), 2, "it has stopped");
    }

    #[test]
    fn setting_the_rules_wakes_the_finder_only_when_they_change() {
        let control = AppsControl::default();
        assert_eq!(control.rules(), SpotRules::default());
        let woken = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let count = Arc::clone(&woken);
        control.set_waker(Some(Box::new(move || {
            count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        })));
        let off = SpotRules::new(true, true, true, ["notepad.exe"]);
        assert!(control.set_rules(off.clone()));
        assert!(!control.set_rules(off.clone()), "unchanged");
        assert_eq!(control.rules(), off);
        control.set_waker(None);
        assert!(control.set_rules(SpotRules::default()));
        assert_eq!(woken.load(std::sync::atomic::Ordering::SeqCst), 1);
    }

    #[test]
    fn the_pace_slows_down_on_battery_and_stops_when_nobody_watches() {
        assert_eq!(Cadence::at(AppsPace::Off), None);
        let mains = Cadence::at(AppsPace::Mains).unwrap();
        let battery = Cadence::at(AppsPace::Battery).unwrap();
        let saver = Cadence::at(AppsPace::Saver).unwrap();
        assert_eq!(mains.front_text, Duration::from_millis(250));
        assert_eq!(battery.front_text, Duration::from_millis(500));
        assert_eq!(saver.back_controls, Duration::from_secs(60));
        assert!(mains.front_text < mains.back_text && mains.front_controls < mains.back_controls);
        let control = AppsControl::default();
        assert_eq!(control.pace(), AppsPace::Mains);
        assert!(control.set_pace(AppsPace::Off) && !control.set_pace(AppsPace::Off));
    }

    #[test]
    fn back_off_doubles_up_to_two_minutes() {
        let secs: Vec<u64> = (0..9).map(|k| backoff(k).as_secs()).collect();
        assert_eq!(secs, [0, 5, 10, 20, 40, 80, 120, 120, 120]);
    }

    #[test]
    fn free_takes_the_widest_piece_and_the_room_above() {
        let window = Rect::new(0, 0, 1000, 800);
        // A button right above the left part, a label far above the right part.
        let cuts = [Rect::new(100, 170, 300, 200), Rect::new(600, 20, 700, 60)];
        let (a, b, room) = free(50, 950, 200, 5.0, 0.0, 200.0, &cuts, &window).unwrap();
        assert_eq!((a, b), (300, 950));
        assert_eq!(room, 140);
        // Too narrow once the button is out.
        assert!(free(50, 380, 200, 5.0, 0.0, 200.0, &cuts, &window).is_none());
    }

    #[test]
    fn cropped_lines_are_obstructions_without_new_baselines() {
        let doc = Rect::new(0, 100, 800, 600);
        for h in [20, 50] {
            let rects = [Rect::new(20, 110-h, 200, 110), Rect::new(20, 590, 200, 590+h)];
            let lines = merge_lines(&rects, &doc);
            assert_eq!(lines, rects);
            assert!(line_seats(&lines, &doc, S, 0, 0, ("a", "A")).is_empty());
        }
    }

    #[test]
    fn lines_merge_by_overlap_and_a_scroll_is_told_from_typing() {
        let doc = Rect::new(0, 0, 800, 600);
        let rects = [Rect::new(10, 10, 100, 30), Rect::new(110, 12, 300, 30), Rect::new(10, 40, 200, 60)];
        let lines = merge_lines(&rects, &doc);
        assert_eq!(lines, vec![Rect::new(10, 10, 300, 30), Rect::new(10, 40, 200, 60)]);
        // Typing makes one line longer; the others stay.
        let before = [lines[0], lines[1], Rect::new(10, 70, 80, 90)];
        let typed = vec![Rect::new(10, 10, 320, 30), Rect::new(10, 40, 200, 60), Rect::new(10, 70, 80, 90)];
        assert!(!scrolled(&before, &typed));
        let moved: Vec<Rect> = typed.iter().map(|r| Rect::new(r.left, r.top + 7, r.right + 13, r.bottom + 7)).collect();
        assert!(scrolled(&typed, &moved));
        // A terminal's rows are all as wide as the window.
        let rows: Vec<Rect> = (0..10).map(|k| Rect::new(10, k * 19, 790, k * 19 + 19)).collect();
        assert!(full_rows(&rows, &doc) && !full_rows(&typed, &doc));
        let short_right: Vec<Rect> = rows.iter().map(|r| Rect::new(600, r.top, r.right, r.bottom)).collect();
        let short_left: Vec<Rect> = short_right.iter().map(|r| Rect::new(800 - r.right, r.top, 800 - r.left, r.bottom)).collect();
        assert!(!full_rows(&short_right, &doc) && !full_rows(&short_left, &doc));
    }

    #[test]
    fn seats_after_a_line_only_where_the_neighbours_are_shorter() {
        let doc = Rect::new(0, 0, 800, 600);
        // Line heights of 19 px at 100 % (size 3 there): a long line between two short ones,
        // and a short line above a long one.
        let lines = [Rect::new(10, 100, 200, 119), Rect::new(10, 119, 500, 138), Rect::new(10, 138, 150, 157), Rect::new(10, 157, 600, 176)];
        let seats = line_seats(&lines, &doc, 5.0, 0, 3, ("n.exe", "N"));
        let at: Vec<(String, i32)> = seats.iter().map(|s| (s.id.clone(), s.x1)).collect();
        // The long line has a seat right after its end; the short one above the long last line
        // doesn't (its legs would hang over that line).
        assert!(at.contains(&("d0g3l1".to_string(), 503)), "{at:?}");
        assert!(!at.iter().any(|(id, _)| id == "d0g3l2"), "{at:?}");
        let s = seats.iter().find(|s| s.id == "d0g3l1").unwrap();
        assert_eq!((s.kind, s.line, s.app.as_str()), (SpotKind::Line, Some(19), "n.exe"));
        assert!(s.room.unwrap() >= (MIN_BODY * 3.0) as i32);

        let mirrored = lines.map(|r| Rect::new(800 - r.right, r.top, 800 - r.left, r.bottom));
        assert!(!full_rows(&lines, &doc));
        assert!(!full_rows(&mirrored, &doc));
        let left = line_seats(&mirrored, &doc, 5.0, 0, 3, ("n.exe", "N"));
        assert_eq!(left.len(), seats.len());
        for (rtl, ltr) in left.iter().zip(&seats) {
            assert_eq!((&rtl.id, rtl.x1, rtl.x2, rtl.y, rtl.room, rtl.at_left),
                (&ltr.id, 800 - ltr.x2, 800 - ltr.x1, ltr.y, ltr.room, true));
        }
    }

    #[test]
    fn lines_with_different_alignment_can_have_seats_in_the_same_document() {
        let doc = Rect::new(100, 100, 900, 600);
        let lines = [Rect::new(120, 200, 400, 220), Rect::new(700, 260, 880, 280)];
        let seats = line_seats(&lines, &doc, 5.0, 0, 0, ("app", "App"));
        let places: Vec<_> = seats.iter().map(|s| (s.x1, s.x2, s.at_left)).collect();
        assert_eq!(places, [(403, 547, false), (553, 697, true)]);
    }

    // ---------- boxes and edges inside a window ----------
    // At 100 % (s = 5): a companion needs 35 px of room (MIN_BODY), a 90 px stretch (MIN_SPAN);
    // its legs reach 15 px below an edge (LEGS); the title bar is the top 32 px.

    /// A window's parts from (role, parent, rectangle); ids are the indices.
    fn window(parts: &[(Role, Option<usize>, [i32; 4])]) -> Vec<Part> {
        parts
            .iter()
            .enumerate()
            .map(|(i, (role, parent, [l, t, r, b]))| Part {
                role: *role,
                rect: Rect::new(*l, *t, *r, *b),
                parent: *parent,
                hidden: false,
                password: false,
                search: false,
                text: false,
                id: i as u64,
                page: false,
                clipped: [false; 2],
                covered: Covered::default(),
            })
            .collect()
    }

    const S: f64 = 5.0;
    const AT_5: Measure = Measure { unit: 1.0, size: 5.0 };
    const WINDOW: Rect = Rect::new(0, 0, 1000, 800);
    const ALL: Find = Find { fields: true, edges: true, by_hand: false };

    fn spots_of(parts: &[Part]) -> Vec<Spot> {
        window_spots(parts, &WINDOW, AT_5, ("app.exe", "App"), ALL)
    }

    #[test]
    fn a_thousand_labels_across_a_thousand_edges_take_one_cut_per_row() {
        let mut labels: Vec<_> = (0..1000).map(|x| (Some(0), Rect::new(x, 280, x+1, 295))).collect();
        let mut cuts = Vec::new();
        rows(&mut labels, &mut cuts);
        assert_eq!(cuts, [Rect::new(0, 280, 1000, 295)]);
        let mut parts = vec![(Role::Image, None, [0, 300, 1000, 500]); 1000];
        parts.extend((0..1000).map(|x| (Role::Label, None, [x, 280, x+1, 295])));
        let scan = |items: &[Part]| {
            let tree = Tree::new(items, Rect::new(0, 0, 1000, 32), AT_5);
            edge_spots(&tree, &WINDOW, AT_5, ("a", "A"))
        };
        let (spots, visits) = scan(&window(&parts));
        assert!(spots.is_empty());
        assert_eq!(visits, EDGE_VISITS);
        // A separate window gets its own allowance.
        let (spots, visits) = scan(&window(&parts[..1]));
        assert_eq!((spots.len(), visits), (1, 1));
    }

    /// The free place on the line of this element, else its first one by hand.
    fn by_id<'a>(spots: &'a [Spot], id: &str) -> Option<&'a Spot> {
        spots.iter().find(|s| s.id == id).or_else(|| spots.iter().find(|s| s.id.starts_with(&format!("{id}+"))))
    }

    #[test]
    fn a_status_bar_under_an_empty_list_is_an_edge_but_rows_and_crowded_tops_are_not() {
        use Role::*;
        // Like Explorer: a toolbar, a navigation tree, a short list of files, a status bar.
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),        // 0 the window
            (Bar, Some(0), [0, 32, 1000, 80]),           // 1 toolbar
            (Button, Some(1), [10, 40, 60, 75]),         // 2
            (Container, Some(0), [200, 80, 1000, 700]),  // 3 the list's area, on the status bar
            (Item, Some(3), [210, 90, 900, 120]),        // 4 rows
            (Item, Some(3), [210, 125, 900, 155]),       // 5
            (Container, Some(0), [0, 80, 200, 700]),     // 6 the navigation tree
            (Item, Some(6), [0, 660, 200, 700]),         // 7 its last row, down to the status bar
            (Bar, Some(0), [0, 700, 1000, 730]),         // 8 status bar
            (Label, Some(8), [10, 700, 80, 730]),        // 9 "9 items"
            (Control, Some(8), [930, 700, 1000, 730]),   // 10 view buttons
        ]);
        let spots = spots_of(&parts);
        // The status bar's top beside the tree (whose last row reaches it), over the empty list:
        // room up to the cap, stand only (its labels are right under its top).
        let bar = by_id(&spots, "edge8").expect("the status bar");
        assert_eq!((bar.kind, bar.x1, bar.x2, bar.y, bar.room), (SpotKind::Edge, 200, 996, 700, Some((ROOM_CAP * S) as i32)));
        assert!(bar.stand_only);
        // Not the list's top: the toolbar right above it holds buttons down to near its bottom
        // (a companion there would stand inside the toolbar).
        assert!(by_id(&spots, "edge3").is_none());
        // Rows: the first is 10 px under its list's top, the second right under the first.
        assert!(by_id(&spots, "edge4").is_none() && by_id(&spots, "edge5").is_none());
        // Nothing on the toolbar (in the title bar) or the tree (stacked under the toolbar, its
        // content far below its top).
        assert!(by_id(&spots, "edge1").is_none() && by_id(&spots, "edge6").is_none());
    }

    #[test]
    fn cards_pictures_and_spaced_rows_but_never_a_staircase() {
        use Role::*;
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Container, Some(0), [0, 40, 1000, 800]),   // 1 a page that scrolls
            (Label, Some(1), [20, 50, 400, 80]),        // 2 its heading
            (Container, Some(1), [20, 140, 980, 300]),  // 3 a card
            (Label, Some(3), [60, 162, 300, 186]),      // 4 its title, 22 px down
            (Image, Some(1), [100, 400, 500, 560]),     // 5 a picture under the card
            (Image, Some(1), [600, 400, 660, 460]),     // 6 an icon: too narrow
            (Container, Some(1), [20, 600, 980, 800]),  // 7 a list of spaced rows
            (Item, Some(7), [40, 650, 960, 670]),       // 8
            (Item, Some(7), [40, 710, 960, 730]),       // 9
            (Item, Some(7), [40, 770, 960, 790]),       // 10
        ]);
        let spots = spots_of(&parts);
        let card = by_id(&spots, "edge3").expect("the card");
        // Room up to the heading; legs may hang over: the title is further down than they reach.
        assert_eq!((card.x1, card.x2, card.y, card.room, card.stand_only), (24, 976, 140, Some(60), false));
        let picture = by_id(&spots, "edge5").expect("the picture");
        // The card above is a row of the page: the room ends at its bottom across the picture.
        assert_eq!((picture.x1, picture.x2, picture.room, picture.stand_only), (104, 496, Some(100), false));
        assert!(by_id(&spots, "edge6").is_none());
        // Rows spaced apart: the topmost two of the list, not every one.
        assert!(by_id(&spots, "edge8").is_some() && by_id(&spots, "edge9").is_some());
        assert!(by_id(&spots, "edge10").is_none());
        let row = by_id(&spots, "edge8").unwrap();
        assert!(row.stand_only, "a row with nothing reported inside: its label may be right under the top");
        // Pictures weigh more than boxes, boxes more than rows; the long card more than a short one.
        assert!(picture.weight > card.weight && card.weight > row.weight);
        assert!((card.weight - WEIGHT_TOP * 1.25).abs() < 1e-9);
        // Best first.
        assert!(spots.windows(2).all(|w| w[0].weight >= w[1].weight));
    }

    #[test]
    fn nothing_is_covered_not_the_title_bar_a_box_above_or_what_an_app_draws() {
        use Role::*;
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Image, Some(0), [100, 60, 500, 200]),      // 1 under the title bar: 28 px of room
            (Container, Some(0), [0, 300, 1000, 600]),  // 2 a box
            (Label, Some(2), [20, 305, 300, 330]),      // 3
            (Container, Some(2), [20, 309, 980, 500]),  // 4 a box 9 px inside it
            (Label, Some(4), [40, 312, 300, 330]),      // 5
            (Container, Some(0), [0, 680, 1000, 700]),  // 6 an app's own drawing (nothing inside)
            (Button, Some(0), [100, 705, 400, 740]),    // 7 a button 5 px under it
            (Container, Some(0), [0, 0, 1000, 800]),    // 8 an empty box over everything (input)
        ]);
        let spots = spots_of(&parts);
        assert!(by_id(&spots, "edge1").is_none(), "head in the title bar");
        assert!(by_id(&spots, "edge4").is_none(), "room ends at its holder's top");
        assert!(by_id(&spots, "edge7").is_none(), "it would cover the drawing");
        // The drawing's own top is free (the box above ends 80 px higher): a picture's top, sit.
        let drawing = by_id(&spots, "edge6").expect("the drawing's top");
        assert_eq!((drawing.y, drawing.room, drawing.stand_only), (680, Some(80), false));
        assert!((drawing.weight - WEIGHT_MEDIA * 1.25).abs() < 1e-9);
        // The box over everything lies behind it all: it neither covers nor is a place.
        assert!(by_id(&spots, "edge8").is_none() && by_id(&spots, "edge2").is_some());
    }

    #[test]
    fn a_box_stacked_on_an_edge_counts_unless_its_lower_part_is_empty() {
        use Role::*;
        // A pane right above a status bar: rows at its top (`row_bottom`), or ending `gap` px above.
        let scene = |gap: i32, row_bottom: i32| {
            window(&[
                (Container, None, [0, 0, 1000, 800]),
                (Container, Some(0), [0, 300, 1000, 700 - gap]), // 1 the pane above
                (Item, Some(1), [10, row_bottom - 30, 990, row_bottom]),
                (Bar, Some(0), [0, 700, 1000, 730]),             // 3 a status bar
                (Label, Some(3), [10, 702, 200, 728]),
            ])
        };
        // Its rows end far above: standing on the status bar covers only the pane's empty part.
        let stacked = spots_of(&scene(0, 340));
        let bar = by_id(&stacked, "edge3").expect("stacked on an empty part: free");
        assert_eq!((bar.x1, bar.x2, bar.room, bar.stand_only), (4, 996, Some((ROOM_CAP * S) as i32), true));
        // Like cards 4 px apart: what the pane holds reaches down near its bottom, so a companion
        // would stand inside it.
        assert!(by_id(&spots_of(&scene(0, 690)), "edge3").is_none());
        // Not stacked: 20 px of the pane's bottom (it may draw something there) would be covered.
        assert!(by_id(&spots_of(&scene(20, 340)), "edge3").is_none());
    }

    #[test]
    fn the_space_between_a_label_and_its_control_belongs_to_their_row() {
        use Role::*;
        // Like Settings: a section whose rows are only their labels and controls (the row's box is
        // drawn but not reported), and a card right under the last row.
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Container, Some(0), [0, 100, 1000, 700]),  // 1 the section
            (Label, Some(1), [60, 450, 200, 470]),      // 2 a row's label...
            (Field, Some(1), [780, 440, 920, 480]),     // 3 ...and its control, the same row
            (Container, Some(1), [0, 500, 1000, 570]),  // 4 the card under it
            (Label, Some(4), [60, 520, 300, 540]),
        ]);
        // Without the row, the card's top between the label and the control would be free.
        assert!(by_id(&spots_of(&parts), "edge4").is_none());
        // Two labels in different holders aren't a row: a picture under them stays free between.
        let scene = |same: bool| {
            window(&[
                (Container, None, [0, 0, 1000, 800]),
                (Container, Some(0), [0, 100, 1000, 800]),               // 1 holds the picture
                (Label, Some(if same { 1 } else { 0 }), [60, 570, 200, 590]),
                (Label, Some(1), [780, 570, 920, 590]),
                (Image, Some(1), [100, 620, 900, 700]),                  // 4
            ])
        };
        let apart = spots_of(&scene(false));
        let picture = by_id(&apart, "edge4").expect("labels in different holders");
        assert_eq!((picture.x1, picture.x2), (200, 780));
        assert!(by_id(&spots_of(&scene(true)), "edge4").is_none());
    }

    #[test]
    fn fields_keep_their_rules_and_their_line() {
        use Role::*;
        let mut parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Container, Some(0), [100, 100, 900, 500]), // 1 an app's own drawing (a grid)
            (Field, Some(0), [100, 505, 400, 535]),     // 2 right under it
            (Field, Some(0), [500, 560, 900, 590]),     // 3 further down
            (Container, Some(0), [96, 700, 604, 744]),  // 4 a box around a search field
            (Field, Some(4), [100, 704, 600, 740]),     // 5
            (Field, Some(0), [700, 700, 990, 730]),     // 6 a password
        ]);
        parts[5].search = true;
        parts[6].password = true;
        let spots = spots_of(&parts);
        assert!(by_id(&spots, "field2").is_none(), "its body would cover the grid");
        let field = by_id(&spots, "field3").expect("a field with room above");
        assert_eq!((field.x1, field.x2, field.y, field.room, field.stand_only, field.weight), (504, 896, 560, Some(60), true, WEIGHT_FIELD));
        // A field in a box of its own: the box's top, a search box weighs most; the box's own
        // top is the field's spot, not an edge of its own.
        let search = by_id(&spots, "field5").expect("the search box");
        assert_eq!((search.y, search.weight), (700, WEIGHT_SEARCH));
        assert!(by_id(&spots, "edge4").is_none() && by_id(&spots, "field6").is_none());
        assert_eq!(spots[0].id, "field5");
        // Fields only, or edges only.
        let fields = window_spots(&parts, &WINDOW, AT_5, ("a", "A"), Find { edges: false, ..ALL });
        assert!(fields.iter().all(|s| s.id.starts_with("field")) && !fields.is_empty());
        let edges = window_spots(&parts, &WINDOW, AT_5, ("a", "A"), Find { fields: false, ..ALL });
        assert!(edges.iter().all(|s| s.id.starts_with("edge")) && by_id(&edges, "edge1").is_some());
    }

    #[test]
    fn hidden_parts_and_a_box_without_a_top_of_its_own_are_left_out() {
        use Role::*;
        let mut parts = window(&[
            (Container, None, [0, 0, 1000, 800]),
            (Container, Some(0), [0, 300, 1000, 700]),   // 1 a list
            (Item, Some(1), [0, 300, 1000, 340]),        // 2 its first row, at its top
            (Image, Some(0), [100, 500, 400, 650]),      // 3 scrolled away
            (Container, Some(0), [0, 720, 1000, 790]),   // 4 content far below its top
            (Label, Some(4), [10, 760, 300, 780]),
        ]);
        parts[3].hidden = true;
        let spots = spots_of(&parts);
        // The row's top is the list's: one edge, the list's.
        assert!(by_id(&spots, "edge1").is_some() && by_id(&spots, "edge2").is_none());
        assert!(by_id(&spots, "edge3").is_none());
        // A box whose top is 40 px above anything it holds: no line there.
        assert!(by_id(&spots, "edge4").is_none());
        // Kept within MAX_EDGES per window by `choose`, like every other edge.
        let many: Vec<Part> = std::iter::once(Part { role: Container, rect: WINDOW, parent: None, hidden: false, password: false, search: false, text: false, id: 0, page: false, clipped: [false, false], covered: Covered::default() })
            .chain((0..9).map(|k| Part {
                role: Image,
                rect: Rect::new(10 + 110 * k, 300, 110 + 110 * k, 400),
                parent: Some(0),
                hidden: false,
                password: false,
                search: false,
                text: false,
                id: k as u64 + 1,
                page: false,
                clipped: [false; 2],
                covered: Covered::default(),
            }))
            .collect();
        let found: Vec<Spot> = spots_of(&many).into_iter().map(|s| Spot { on: On::Window(1), ..s }).collect();
        assert_eq!(found.len(), 9);
        assert_eq!(choose(found, &SpotRules::default(), &[]).iter().filter(|s| !s.by_hand).count(), MAX_EDGES);
    }

    fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
        AppWindow { id, pid: id as u32, owner: "a.exe".into(), class: "A".into(), bounds, z, in_parts: None }
    }

    #[test]
    fn a_small_window_gets_a_turn_without_increasing_the_number_of_walks() {
        let bounds = Rect::new(0, 0, 1000, 800);
        let monitor = super::super::Monitor { id: "one".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: vec![] };
        let mut windows: Vec<_> = (0..5).map(|i| win(10000 + i as u64, 1, Rect::new(0, i*100, 800, i*100+80))).collect();
        windows.push(win(10005, 1, Rect::new(980, 500, 3000, 700)));
        for w in &mut windows { w.pid = 0; }
        let snap = Snapshot { windows, monitors: vec![monitor], ..Snapshot::default() };
        let mut back = Background::default();
        let start = Instant::now();
        let every = MAINS.back_controls;
        let mut reads = HashMap::new();
        let control = AppsControl::default();
        let mut seats = line_seats(&[Rect::new(100, 300, 180, 318)], &bounds, super::super::DEFAULT_SIZE, 0, 0, ("a", "A"));
        assert!(!seats.is_empty());
        expire(&mut seats, None, start + every, MAINS.back_text, &control);
        assert!(!seats.is_empty(), "to be looked at anew");
        let mut occupied = seats.clone();
        let body = Rect::new(200, 260, 240, seats[0].y);
        for i in 0..=4 {
            let now = start + every * i / 2;
            let selected = back.select(&snap, 4, |_| true, |id| reads.get(&id).copied(), now, every);
            assert_eq!(selected.len(), 4);
            let (last, area) = *selected.last().unwrap();
            assert_eq!(last.id, 10003 + (i / 2) as u64);
            assert_eq!(shows_a_third(last, area), last.id != 10005);
            // The first window in rotation never answers.
            for (w, _) in selected.into_iter().filter(|(w, _)| w.id != 10003) { reads.insert(w.id, now); }
            expire(&mut seats, Some(start), now, MAINS.back_text, &control);
            assert_eq!(seats.is_empty(), i > 0);
        }
        control.set_bodies(vec![body]);
        expire(&mut occupied, Some(start), start + every, MAINS.back_text, &control);
        assert_eq!(occupied[0].hold, Hold::Leaving);
        // A fresh read after a scroll replaces the occupied line as well.
        let moved = line_seats(&[Rect::new(100, 200, 180, 218)], &bounds, super::super::DEFAULT_SIZE, 0, 1, ("a", "A"));
        assert_ne!(occupied[0].id, moved[0].id);
        assert_eq!(occupied[0].y - moved[0].y, 100);
    }

    #[test]
    fn the_foreground_window_first_then_those_that_show_the_most() {
        let windows = vec![
            win(1, 5, Rect::new(0, 0, 400, 300)),         // small, in front
            win(2, 4, Rect::new(0, 0, 1920, 1000)),       // big, mostly behind 1 and 3
            win(3, 3, Rect::new(500, 0, 1500, 900)),      // in front of 4 and 5 only
            win(4, 2, Rect::new(600, 100, 1400, 800)),    // entirely behind 3
            win(5, 1, Rect::new(1600, 1010, 1900, 1070)), // below 2: shows
        ];
        let snapshot = Snapshot { windows, foreground: Some(3), ..Snapshot::default() };
        let ids = |back: usize, allowed: &dyn Fn(&AppWindow) -> bool| order(&snapshot, back, allowed).iter().map(|w| w.id).collect::<Vec<u64>>();
        // The foreground (3), then the most shown: 2 (big, partly covered), 1, 5; 4 is hidden.
        assert_eq!(ids(3, &|_| true), [3, 2, 1, 5]);
        assert_eq!(ids(1, &|_| true).len(), 2);
        assert_eq!(shown_area(&snapshot.windows[3], &snapshot.windows), 0);
        // Windows switched off (the foreground among them) are left out and give their turn to
        // the next; they still cover what is behind them (4 stays hidden behind 3).
        assert_eq!(ids(2, &|w| w.id != 3 && w.id != 2), [1, 5]);

        // Behind another one that leaves three eighths of it, and a quarter.
        let behind = |right: i32| {
            let windows = [win(1, 2, Rect::new(0, 0, right, 800)), win(2, 1, Rect::new(0, 0, 1000, 800))];
            let enough = |w| shows_a_third(w, shown_area(w, &windows));
            (enough(&windows[0]), enough(&windows[1]))
        };
        assert_eq!((behind(600), behind(700)), ((true, true), (true, false)));

        // A Mac screen (points): the foreground window first, then 2 (big) before 1 (small).
        let windows = vec![
            win(1, 5, Rect::new(0, 0, 400, 300)),
            win(2, 4, Rect::new(0, 0, 1512, 900)),
            win(3, 3, Rect::new(500, 0, 1500, 900)),
            win(4, 2, Rect::new(600, 100, 1400, 800)), // entirely behind 3
        ];
        let snap = Snapshot { windows, foreground: Some(3), ..Snapshot::default() };
        let ids: Vec<u64> = order(&snap, 4, |_| true).iter().map(|w| w.id).collect();
        assert_eq!(ids, [3, 2, 1]);
        // A window of an app switched off (here the front one) isn't looked into; it still covers
        // what is behind it.
        let ids: Vec<u64> = order(&snap, 4, |w| w.id != 3).iter().map(|w| w.id).collect();
        assert_eq!(ids, [2, 1]);
        // Nor is our own settings window, in front or not.
        let mut ours = snap.clone();
        ours.windows[2].pid = std::process::id();
        assert_eq!(order(&ours, 4, |_| true).iter().map(|w| w.id).collect::<Vec<_>>(), [2, 1]);
    }

    // ---------- lines by hand, tracks and sizes, on pages like people have open ----------

    const EVERY: Find = Find { fields: true, edges: true, by_hand: true };
    const SMALL: Measure = Measure { unit: 1.0, size: 3.0 };

    fn small_spots(parts: &[Part]) -> Vec<Spot> {
        window_spots(parts, &WINDOW, SMALL, ("app.exe", "App"), EVERY)
    }

    /// The places on the line of an element, free ones first: from, to, height, by hand.
    fn on_line(spots: &[Spot], id: &str) -> Vec<(i32, i32, i32, bool)> {
        let mut on: Vec<&Spot> = spots.iter().filter(|s| s.id == id || s.id.starts_with(&format!("{id}+"))).collect();
        on.sort_by_key(|s| (s.by_hand, s.x1));
        on.iter().map(|s| (s.x1, s.x2, s.y, s.by_hand)).collect()
    }

    #[test]
    fn a_music_page_has_its_picture_its_list_its_bar_its_track_and_its_search_field() {
        use Role::*;
        let mut parts = window(&[
            (Container, None, [0, 0, 1000, 800]),         // 0 the window
            (Bar, Some(0), [0, 40, 1000, 90]),            // 1 the browser's toolbar
            (Field, Some(1), [200, 50, 800, 80]),         // 2 its address field
            (Document, Some(0), [0, 90, 1000, 800]),      // 3 the page
            (Field, Some(3), [60, 104, 440, 136]),        // 4 the page's search field
            (Container, Some(3), [0, 150, 1000, 700]),    // 5 what is under it
            (Image, Some(5), [30, 180, 270, 420]),        // 6 the big picture
            (Label, Some(5), [300, 190, 500, 220]),       // 7
            (Button, Some(5), [300, 380, 400, 420]),      // 8 "Play"
            (Label, Some(5), [30, 452, 90, 472]),         // 9 the list's column headers
            (Label, Some(5), [500, 452, 560, 472]),       // 10
            (Container, Some(5), [30, 480, 970, 700]),    // 11 the list
            (Item, Some(11), [30, 480, 970, 540]),        // 12 its songs
            (Item, Some(11), [30, 540, 970, 600]),        // 13
            (Item, Some(11), [30, 640, 970, 700]),        // 14
            (Bar, Some(3), [0, 700, 1000, 800]),          // 15 the bar at the bottom
            (Button, Some(15), [480, 712, 520, 752]),     // 16 play and pause
            (Label, Some(15), [230, 766, 290, 782]),      // 17 the times beside...
            (Track, Some(15), [300, 764, 700, 784]),      // 18 ...the song's progress
            (Label, Some(15), [710, 766, 770, 782]),      // 19
        ]);
        parts[4].search = true;
        let spots = small_spots(&parts);
        // The picture: free, with room up to the top of what holds it.
        assert_eq!(on_line(&spots, "edge6"), [(34, 266, 180, false)]);
        assert_eq!(by_id(&spots, "edge6").unwrap().room, Some(30));
        // The search field is 14 px under the browser's toolbar: by hand.
        assert_eq!(on_line(&spots, "field4"), [(64, 436, 104, true)]);
        // The line above the first song: free but where a column's header stands right above it.
        assert_eq!(on_line(&spots, "edgeb"), [(560, 966, 480, false), (34, 560, 480, true)]);
        // The bar at the bottom: the songs reach down to it, so by hand, from side to side.
        assert_eq!(on_line(&spots, "edgef"), [(4, 996, 700, true)]);
        // The progress: on the drawn line in its element's middle, free on one side of the button
        // over it, by hand under it and on the other.
        assert_eq!(on_line(&spots, "edge12"), [(520, 696, 771, false), (304, 520, 771, true)]);
        // By hand means: nobody is drawn there (no weight), nobody fits there on its own (no room).
        let bar = by_id(&spots, "edgef").unwrap();
        assert_eq!((bar.weight, bar.room, bar.stand_only, bar.kind), (0.0, Some(0), true, SpotKind::Edge));
        assert!(spots.iter().all(|s| s.by_hand == (s.weight == 0.0)));
        // The free ones come first, whatever else there is.
        assert!(spots.windows(2).all(|w| w[0].by_hand <= w[1].by_hand));
        // Without the switch there is nothing by hand, and the free ones are the same.
        let free: Vec<Spot> = window_spots(&parts, &WINDOW, SMALL, ("app.exe", "App"), Find { by_hand: false, ..EVERY });
        assert_eq!(free, spots.iter().filter(|s| !s.by_hand).cloned().collect::<Vec<_>>());
    }

    #[test]
    fn a_chat_has_its_message_box_and_the_line_under_its_header() {
        use Role::*;
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Container, Some(0), [240, 0, 1000, 800]),  // 1 the chat beside the channels
            (Bar, Some(1), [240, 40, 1000, 90]),        // 2 its header
            (Label, Some(2), [260, 55, 400, 75]),       // 3
            (Container, Some(1), [240, 90, 1000, 720]), // 4 the messages
            (Item, Some(4), [240, 90, 1000, 200]),      // 5
            (Label, Some(5), [300, 100, 900, 190]),     // 6
            (Item, Some(4), [240, 600, 1000, 715]),     // 7
            (Label, Some(7), [300, 610, 900, 700]),     // 8
            (Field, Some(1), [260, 735, 980, 775]),     // 9 the message box
        ]);
        let spots = small_spots(&parts);
        // The last message ends 20 px above the box: too tight to go there, not to be put there.
        assert_eq!(on_line(&spots, "field9"), [(264, 976, 735, true)]);
        // The line under the header, where the messages begin.
        assert_eq!(on_line(&spots, "edge4"), [(244, 996, 90, true)]);
    }

    #[test]
    fn a_mail_list_is_no_staircase_by_hand_either() {
        use Role::*;
        let mut rows = vec![
            (Container, None, [0, 0, 1000, 800]),
            (Bar, Some(0), [0, 40, 1000, 90]),
            (Container, Some(0), [0, 90, 1000, 790]),
        ];
        rows.extend((0..10).map(|k| (Item, Some(2), [0, 100 + 60 * k, 1000, 160 + 60 * k])));
        let spots = small_spots(&window(&rows));
        // The line above the first mail, and the topmost two rows.
        let lines: Vec<i32> = spots.iter().filter(|s| s.by_hand).map(|s| s.y).collect();
        assert_eq!((lines.contains(&90), lines.contains(&100), lines.contains(&160), lines.contains(&220)), (true, true, true, false), "{lines:?}");
    }

    #[test]
    fn a_shop_has_every_card_in_a_row() {
        use Role::*;
        // Four cards side by side with their pictures right at the top, a second row under them.
        let mut parts = vec![(Container, None, [0, 0, 1000, 800]), (Container, Some(0), [20, 200, 980, 780])];
        for (k, y) in [(0, 200), (1, 200), (2, 200), (3, 200), (0, 500), (1, 500)] {
            let (card, x) = (parts.len(), 20 + 245 * k);
            parts.push((Item, Some(1), [x, y, x + 225, y + 280]));
            parts.push((Image, Some(card), [x, y + 10, x + 225, y + 200]));
            parts.push((Label, Some(card), [x + 10, y + 220, x + 200, y + 240]));
        }
        let spots = small_spots(&window(&parts));
        let at = |x: i32, y: i32| spots.iter().any(|s| (s.y - y).abs() <= 10 && s.x1 <= x && x <= s.x2);
        for (x, y) in [(130, 200), (375, 200), (620, 200), (865, 200), (130, 500), (375, 500)] {
            assert!(at(x, y), "the card at {x}, {y}");
        }
    }

    #[test]
    fn an_article_has_its_pictures_but_no_lines_through_its_text() {
        use Role::*;
        let parts = window(&[
            (Document, None, [0, 40, 1000, 800]),     // 0 the page
            (Container, Some(0), [200, 60, 800, 800]), // 1 the column
            (Label, Some(1), [200, 80, 800, 200]),     // 2 a paragraph
            (Image, Some(1), [200, 260, 800, 500]),    // 3 a picture with room above
            (Label, Some(1), [200, 510, 800, 640]),    // 4 its caption and text
            (Image, Some(1), [200, 645, 800, 790]),    // 5 a picture right under text
        ]);
        let spots = small_spots(&parts);
        assert_eq!(on_line(&spots, "edge3"), [(204, 796, 260, false)]);
        assert_eq!(by_id(&spots, "edge3").unwrap().room, Some(60));
        assert_eq!(on_line(&spots, "edge5"), [(204, 796, 645, true)]);
        // Text is no line to stand on.
        assert!(!spots.iter().any(|s| s.id == "edge2" || s.id == "edge4"), "{spots:?}");
    }

    #[test]
    fn a_track_is_stood_on_where_its_bar_is_drawn_however_tall_its_element_is() {
        use Role::*;
        let line = |rect: [i32; 4]| window(&[(Track, None, rect)])[0].line(AT_5);
        assert_eq!(line([100, 400, 500, 420]), 407);
        assert_eq!(line([100, 400, 500, 418]), 406);
        // One no thicker than its bar: its own top.
        assert_eq!((line([100, 400, 500, 406]), line([100, 400, 500, 403])), (400, 400));
        // At 200 % the bar is twice as thick.
        assert_eq!(window(&[(Track, None, [100, 400, 500, 440])])[0].line(Measure { unit: 2.0, size: 3.0 }), 414);
        // A thin one in a box of its own no taller than it: free all the same, with room up to
        // what holds that box. Not one that stands upright.
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),
            (Container, Some(0), [100, 300, 900, 600]),
            (Container, Some(1), [200, 400, 800, 404]),
            (Track, Some(2), [200, 400, 800, 404]),
            (Track, Some(1), [850, 400, 870, 590]),
        ]);
        let spots = small_spots(&parts);
        let bar = by_id(&spots, "edge3").expect("the bar");
        assert_eq!((bar.x1, bar.x2, bar.y, bar.room, bar.stand_only, bar.by_hand), (204, 796, 400, Some(100), true, false));
        assert!(by_id(&spots, "edge4").is_none());
    }

    #[test]
    fn places_are_measured_with_the_smallest_on_screen_and_say_how_much_room_they_have() {
        use Role::*;
        // 25 px between a text and the picture under it; the page's column is 100 px wide.
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),
            (Label, Some(0), [100, 200, 200, 275]),
            (Image, Some(0), [100, 300, 200, 400]),
        ]);
        let at = |size: f64| window_spots(&parts, &WINDOW, Measure { unit: 1.0, size }, ("a", "A"), EVERY);
        // Size 3 fits (21 px tall, 54 px wide): a place, with the room it really has.
        let small = at(3.0);
        assert_eq!(on_line(&small, "edge2"), [(104, 196, 300, false)]);
        assert_eq!(by_id(&small, "edge2").unwrap().room, Some(25));
        // Size 5 is too tall for it (35 px): by hand only. Size 6 is too wide, too (108 px).
        assert_eq!(on_line(&at(5.0), "edge2"), [(104, 196, 300, true)]);
        assert!(at(6.0).is_empty());
        // On a screen at 200 % everything is twice as big: the same answer.
        let twice: Vec<Part> = parts.iter().map(|p| Part { rect: Rect::new(p.rect.left * 2, p.rect.top * 2, p.rect.right * 2, p.rect.bottom * 2), ..p.clone() }).collect();
        let big = window_spots(&twice, &Rect::new(0, 0, 2000, 1600), Measure { unit: 2.0, size: 3.0 }, ("a", "A"), EVERY);
        assert_eq!(on_line(&big, "edge2"), [(208, 392, 600, false)]);
        // What is a line to people doesn't depend on who is on screen: a card whose title starts
        // 25 px under its top.
        let card = window(&[(Container, None, [0, 0, 1000, 800]), (Container, Some(0), [100, 300, 900, 500]), (Label, Some(1), [120, 325, 400, 345])]);
        assert!(by_id(&small_spots(&card), "edge1").is_some());
        // Nor does how far legs may hang: at size 3 a taller one may still come and sit there.
        let close = window(&[(Container, None, [0, 0, 1000, 800]), (Container, Some(0), [100, 300, 900, 500]), (Label, Some(1), [120, 312, 400, 332])]);
        assert!(by_id(&small_spots(&close), "edge1").unwrap().stand_only);
    }

    #[test]
    fn lines_close_together_count_once_and_the_window_keeps_its_own_top() {
        use Role::*;
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),       // 0
            (Label, Some(0), [0, 270, 1000, 295]),      // 1 right above all of it
            (Container, Some(0), [0, 300, 1000, 500]),  // 2 a box
            (Container, Some(2), [10, 303, 990, 490]),  // 3 a box in it, 3 px down
            (Image, Some(3), [20, 305, 420, 480]),      // 4 a picture 5 px down
            (Button, Some(3), [500, 306, 700, 330]),    // 5 a button 6 px down
            (Container, Some(0), [0, 4, 1000, 30]),     // 6 the window's top is 4 px above it
            (Label, Some(6), [10, 8, 200, 24]),         // 7
        ]);
        let mut lines: Vec<(String, i32, i32, i32)> = small_spots(&parts).into_iter().filter(|s| s.by_hand).map(|s| (s.id, s.x1, s.x2, s.y)).collect();
        lines.sort_by_key(|l| (l.3, l.1));
        // The picture surely draws its line, so it stands for the stretch it covers; the longer
        // box has the rest. The box in it and the button lie less than 6 px from one of them,
        // the button's top exactly 6 px from the box's: a line of its own.
        let ids: Vec<(&str, i32, i32, i32)> = lines.iter().map(|(id, a, b, y)| (id.as_str(), *a, *b, *y)).collect();
        assert_eq!(ids, [("edge2+412", 416, 996, 300), ("edge4+0", 24, 416, 305), ("edge5+0", 504, 696, 306)]);
    }

    #[test]
    fn a_stretch_by_hand_is_told_by_where_it_begins() {
        use Role::*;
        // A bar at the bottom, and a text right above it that covers all of it, its right half, its middle, nothing.
        let lines = |text: Option<[i32; 4]>| {
            let text = text.unwrap_or([0, 0, 0, 0]);
            let parts = window(&[(Container, None, [0, 0, 1000, 800]), (Bar, Some(0), [0, 700, 1000, 800]), (Button, Some(1), [480, 720, 520, 760]), (Label, Some(0), text)]);
            small_spots(&parts).into_iter().filter(|s| s.y == 700).map(|s| (s.id, s.x1, s.x2, s.by_hand)).collect::<Vec<_>>()
        };
        let line = |id: &str, x1, x2, by_hand| (id.to_string(), x1, x2, by_hand);
        assert_eq!(lines(Some([10, 675, 990, 698])), [line("edge1+0", 4, 996, true)]);
        assert_eq!(lines(Some([500, 675, 990, 698])), [line("edge1", 4, 500, false), line("edge1+496", 500, 996, true)]);
        assert_eq!(lines(Some([400, 675, 700, 698])), [line("edge1", 4, 400, false), line("edge1+396", 400, 996, true)]);
        assert_eq!(lines(None), [line("edge1", 4, 996, false)]);
    }

    #[test]
    fn a_free_stretch_that_begins_elsewhere_is_another_one() {
        use Role::*;
        // A player's bar at the bottom with a song's title reaching over its top from the left, or a list's search field with it.
        let free = |role: Role, title: i32| {
            let parts = window(&[(Container, None, [0, 0, 1000, 800]), (role, Some(0), [100, 700, 900, 730]), (Button, Some(0), [480, 760, 520, 790]), (Label, Some(0), [100, 670, title, 698])]);
            small_spots(&parts).into_iter().find(|s| s.y == 700 && !s.by_hand).map(|s| (s.id, s.x1, s.x2))
        };
        for (role, id) in [(Bar, "edge1"), (Field, "field1")] {
            assert_eq!(free(role, 300), Some((format!("{id}+196"), 300, 896)));
            assert_eq!(free(role, 420), Some((format!("{id}+316"), 420, 896)));
            // No title there: its own whole line.
            assert_eq!(free(role, 100), Some((id.to_string(), 104, 896)));
        }
    }

    #[test]
    fn a_password_field_is_no_place_by_hand_either() {
        use Role::*;
        let mut parts = window(&[(Container, None, [0, 0, 1000, 800]), (Field, Some(0), [200, 300, 600, 330]), (Label, Some(0), [200, 270, 600, 295])]);
        assert_eq!(on_line(&small_spots(&parts), "field1"), [(204, 596, 300, true)]);
        parts[1].password = true;
        assert!(small_spots(&parts).iter().all(|s| s.y != 300));
    }

    #[test]
    fn forty_lines_by_hand_are_kept_on_a_window_and_what_is_one_place_too_many() {
        use Role::*;
        // A wall of pictures: ten rows of ten, each row right under the one above.
        let mut parts = vec![(Container, None, [0, 0, 1000, 800])];
        for k in 0..100 {
            let (x, y) = (100 * (k % 10), 60 + 72 * (k / 10));
            parts.push((Image, Some(0), [x, y, x + 100, y + 70]));
        }
        let found = small_spots(&window(&parts));
        assert_eq!(found.iter().filter(|s| s.by_hand).count(), MAX_BY_HAND);
        // The first row has room above: ten free places of which a window keeps six; the other
        // four stay as places by hand, with the room they have.
        let on: Vec<Spot> = found.into_iter().map(|s| Spot { on: On::Window(1), ..s }).collect();
        assert_eq!(on.iter().filter(|s| !s.by_hand).count(), 10);
        let kept = choose(on.clone(), &SpotRules::default(), &[]);
        let (hand, free): (Vec<&Spot>, Vec<&Spot>) = kept.iter().partition(|s| s.by_hand);
        assert_eq!((free.len(), hand.len()), (MAX_EDGES, MAX_BY_HAND));
        let over: Vec<&&Spot> = hand.iter().filter(|s| s.y == 60).collect();
        assert_eq!(over.len(), 4);
        assert!(over.iter().all(|s| s.weight == 0.0 && s.room != Some(0)));
        // Switched off: the six, and nothing by hand.
        let kept = choose(on, &SpotRules::default().with_keep_free(true), &[]);
        assert!(kept.len() == MAX_EDGES && kept.iter().all(|s| !s.by_hand));
    }

    #[test]
    fn the_smallest_size_wakes_the_finder_only_when_it_changes_and_never_goes_below_three() {
        let control = AppsControl::default();
        let woken = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let count = Arc::clone(&woken);
        control.set_waker(Some(Box::new(move || {
            count.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        })));
        assert_eq!(control.size(), 5.0);
        assert!(control.set_size(4.0) && !control.set_size(4.0));
        assert!(control.set_size(1.0));
        assert_eq!(control.size(), SMALLEST);
        assert!(!control.set_size(2.0), "still three");
        assert!(control.set_size(f64::NAN), "nobody on screen: the default");
        assert_eq!((control.size(), woken.load(std::sync::atomic::Ordering::SeqCst)), (5.0, 3));
    }

    // ---------- web pages ----------

    #[test]
    fn pages_are_on_until_switched_off_one_by_one() {
        let rules = SpotRules::default();
        assert!([Engine::Chromium, Engine::WebKit].iter().all(|e| rules.page_on("discord.exe", *e)) && rules.page_chosen("discord.exe").is_none());
        let rules = SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["Discord.exe ", "chrome.exe", " ", "discord.exe"]);
        assert!(rules.page_on("DISCORD.EXE", Engine::Chromium));
        // The app's own switch wins over its page's, and "Inside apps" over both.
        assert!(rules.page_chosen("chrome.exe") == Some(true) && !rules.page_on("chrome.exe", Engine::Chromium));
        let inside_off = SpotRules::new(true, true, false, Vec::<String>::new()).with_pages(["discord.exe"]);
        assert!(!inside_off.page_on("discord.exe", Engine::Chromium) && !inside_off.page_on("com.example.mail", Engine::WebKit));
        // Kept sorted without doubles, so equal switches compare equal; pages are part of them.
        assert_eq!(rules, SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["chrome.exe", "discord.exe"]));
        assert_ne!(SpotRules::default(), SpotRules::default().with_pages(["discord.exe"]));
        assert!(!SpotRules::new(false, false, false, Vec::<String>::new()).with_pages(["discord.exe"]).page_on("discord.exe", Engine::Chromium));
        // Where nobody chose they are on, whatever draws them; a choice wins over that, off over on.
        let rules = SpotRules::default().with_pages(["both", "on"]).with_pages_off(["Com.Example.Mail", "both"]);
        let on = |app: &str| (rules.page_on(app, Engine::Chromium), rules.page_on(app, Engine::WebKit));
        assert_eq!((on("nobody"), on("on"), on("com.example.mail"), on("both")), ((true, true), (true, true), (false, false), (false, false)));
        assert_ne!(rules, rules.clone().with_pages_off(["both"]));
    }

    #[test]
    fn a_page_is_read_only_in_front_on_change_or_poll_and_never_while_it_scrolls() {
        let (s, ms) = (Duration::from_secs, Duration::from_millis);
        let c = Cadence::at(AppsPace::Mains).unwrap();
        // Switched off or behind another window: nothing, whatever happened in it.
        assert_eq!(page_step(false, None, true, None, &c), PageStep::Off);
        assert_eq!(page_step(false, Some(s(60)), true, Some(true), &c), PageStep::Off);
        // In front: at once the first time, then on change at most once a second, else every 10 s.
        assert_eq!(page_step(true, None, false, None, &c), PageStep::Read);
        assert_eq!(page_step(true, Some(ms(400)), true, None, &c), PageStep::Keep);
        assert_eq!(page_step(true, Some(s(1)), true, None, &c), PageStep::Read);
        assert_eq!(page_step(true, Some(s(9)), false, None, &c), PageStep::Keep);
        assert_eq!(page_step(true, Some(s(10)), false, None, &c), PageStep::Read);
        // Scrolling: its spots go, no read; after one jump they stay, no read; once it holds
        // still, a read at once.
        assert_eq!(page_step(true, Some(s(30)), true, Some(true), &c), PageStep::Scrolling);
        assert_eq!(page_step(true, None, true, Some(true), &c), PageStep::Scrolling);
        assert_eq!(page_step(true, Some(s(30)), true, Some(false), &c), PageStep::Keep);
        assert_eq!(page_step(true, Some(s(2)), true, None, &c), PageStep::Read);
        // On battery and with saver: half and a third as often; the same quiet after scrolling.
        let b = Cadence::at(AppsPace::Battery).unwrap();
        assert_eq!(page_step(true, Some(ms(1500)), true, None, &b), PageStep::Keep);
        assert_eq!(page_step(true, Some(s(2)), true, None, &b), PageStep::Read);
        assert_eq!(page_step(true, Some(s(15)), false, None, &b), PageStep::Keep);
        let saver = Cadence::at(AppsPace::Saver).unwrap();
        assert_eq!((saver.page_every, saver.page_poll), (s(3), s(30)));
        assert_eq!((b.page_quiet, saver.page_quiet), (c.page_quiet, c.page_quiet));
    }

    #[test]
    fn one_jump_is_not_scrolling_but_events_again_and_again_are() {
        let (t0, ms) = (std::time::Instant::now(), Duration::from_millis);
        let quiet = Cadence::at(AppsPace::Mains).unwrap().page_quiet;
        let at = |m: u64| t0 + ms(m);
        // A chat showing a new message at its bottom: two events at once, then nothing.
        let mut jump = Scroll::default();
        assert_eq!(jump.moving(at(0), quiet), None);
        jump.heard(at(0), quiet);
        jump.heard(at(30), quiet);
        assert_eq!(jump.moving(at(500), quiet), Some(false), "a jump: its spots stay");
        assert_eq!(jump.moving(at(30 + 1200), quiet), None, "held still: read it");
        // Scrolled by hand: an event about every half a second.
        let mut hand = Scroll::default();
        for k in 0..6 {
            hand.heard(at(k * 490), quiet);
            assert_eq!(hand.moving(at(k * 490 + 10), quiet), Some(k > 0), "event {k}");
        }
        assert_eq!(hand.moving(at(5 * 490 + 1199), quiet), Some(true));
        assert_eq!(hand.moving(at(5 * 490 + 1200), quiet), None);
        // The next jump after it held still starts afresh.
        hand.heard(at(10_000), quiet);
        assert_eq!(hand.moving(at(10_100), quiet), Some(false));
    }

    #[test]
    fn a_page_joins_its_window_under_the_window_itself() {
        use Role::*;
        // A browser: its toolbar with the address bar, and the page under it with two pictures.
        let own = window(&[(Container, None, [0, 0, 1000, 800]), (Bar, Some(0), [0, 40, 1000, 90]), (Field, Some(1), [200, 50, 800, 80])]);
        let mut page = window(&[(Document, None, [0, 90, 1000, 800]), (Image, Some(0), [100, 110, 500, 300]), (Image, Some(0), [100, 500, 500, 700])]);
        for p in page.iter_mut() {
            p.id += 100;
        }
        let all = join_page(&own, &page, 0);
        let parents: Vec<Option<usize>> = all.iter().map(|p| p.parent).collect();
        assert_eq!(parents, [None, Some(0), Some(1), Some(0), Some(3), Some(3)]);
        assert_eq!((all[3].role, all[4].rect), (Document, Rect::new(100, 110, 500, 300)));
        // Nothing of the window read (a page hosted by another app): the page alone.
        assert_eq!(join_page(&[], &page, 0), page.iter().map(|p| Part { page: true, ..p.clone() }).collect::<Vec<_>>());
        // In a part of the window that isn't the window itself.
        assert_eq!(join_page(&own, &page, 1)[own.len()].parent, Some(1));
        // The address bar stays a field with the page under it. Not the picture right under the
        // toolbar (a companion there would cover the toolbar); the one further down, with room
        // up to the first picture.
        let spots = spots_of(&all);
        assert!(by_id(&spots, "field2").is_some());
        assert!(by_id(&spots, "edge65").is_none());
        assert_eq!(by_id(&spots, "edge66").map(|s| s.room), Some(Some(200)));
    }

    #[test]
    fn a_chat_page_has_its_message_box_and_nothing_half_hidden() {
        use Role::*;
        // Like the chat stand-in (Discord's layout) at 100 %: the page under the window's title
        // bar; a header with its title and a search box that draws its own box; a call strip
        // with avatars; the messages (the list reports its whole length); and the message box,
        // drawn by the page around its field and its buttons but not reported itself (the field's
        // parent is the whole chat, its top is 11 px inside the drawn box).
        let parts = window(&[
            (Container, None, [0, 0, 1000, 800]),        // 0 the window
            (Document, Some(0), [0, 32, 1000, 800]),     // 1 the page
            (Container, Some(1), [0, 32, 1000, 800]),    // 2 the chat
            (Container, Some(2), [0, 32, 1000, 80]),     // 3 its header
            (Label, Some(3), [16, 44, 100, 68]),         // 4
            (Field, Some(3), [800, 46, 960, 70]),        // 5 search
            (Container, Some(2), [0, 80, 1000, 270]),    // 6 the call strip
            (Image, Some(6), [300, 101, 380, 181]),      // 7 an avatar, 80 px
            (Container, Some(2), [0, -5000, 1000, 730]), // 8 the messages
            (Item, Some(8), [0, 250, 1000, 300]),        // 9 half under the call strip
            (Label, Some(9), [72, 252, 900, 272]),
            (Item, Some(8), [0, 600, 1000, 650]),        // 11
            (Label, Some(11), [72, 602, 900, 622]),
            (Button, Some(2), [28, 741, 51, 765]),       // 13 the box's buttons
            (Field, Some(2), [58, 742, 900, 764]),       // 14 the message field
            (Button, Some(2), [907, 741, 930, 765]),
        ]);
        let spots = spots_of(&parts);
        // The message box: the field's own top, between its buttons, room up to the last message.
        let field = by_id(&spots, "fielde").expect("the message box");
        assert_eq!((field.x1, field.x2, field.y, field.room, field.stand_only), (62, 896, 742, Some(92), true));
        // Not the header's search box 14 px under the page's top: a companion there would reach
        // above the page, where nothing was read (an app's own menu bar).
        assert!(by_id(&spots, "field5").is_none());
        let lower: Vec<Part> = parts.iter().map(|p| if p.id == 5 { Part { rect: Rect::new(800, 76, 960, 100), ..p.clone() } } else { p.clone() }).collect();
        assert_eq!(by_id(&spots_of(&lower), "field5").map(|s| s.room), Some(Some(44)), "44 px under it: room up to the page's top");
        // Not the message half hidden under the call strip, not an avatar narrower than a
        // companion, not the call strip's top (the header's title and box are right above it).
        assert!(by_id(&spots, "edge9").is_none() && by_id(&spots, "edge7").is_none() && by_id(&spots, "edge6").is_none());
    }

    // ---------- what is drawn in a page ----------

    /// The places in a page 1000 by 800, its document first in `parts`: the lines somebody can be put on, as
    /// (y, from, to), free and by hand alike, for a companion 60 wide. Without those that are only a guess.
    fn page_lines(parts: &[(Role, Option<usize>, [i32; 4])]) -> Vec<(i32, i32, i32)> {
        lines_in(&join_page(&[], &window(parts), 0))
    }

    fn lines_in(parts: &[Part]) -> Vec<(i32, i32, i32)> {
        lines_of(parts, |s| s.kind != SpotKind::Guess)
    }

    /// Those of a page that are only a guess.
    fn guesses_in(parts: &[(Role, Option<usize>, [i32; 4])]) -> Vec<(i32, i32, i32)> {
        lines_of(&join_page(&[], &window(parts), 0), |s| s.kind == SpotKind::Guess)
    }

    fn lines_of(parts: &[Part], which: fn(&Spot) -> bool) -> Vec<(i32, i32, i32)> {
        let mut lines: Vec<_> = spots_in(parts).into_iter().filter(which).map(|s| (s.y, s.x1, s.x2)).collect();
        lines.sort();
        lines.dedup();
        lines
    }

    fn spots_in(parts: &[Part]) -> Vec<Spot> {
        let find = Find { fields: true, edges: true, by_hand: true };
        window_spots(parts, &Rect::new(0, 0, 1000, 800), Measure { unit: 1.0, size: 3.0 }, ("app", "App"), find)
    }

    const PAGE: (Role, Option<usize>, [i32; 4]) = (Role::Document, None, [0, 0, 1000, 800]);

    #[test]
    fn a_pages_edges_nobody_can_say_are_drawn_are_there_for_who_is_let_go_at_them() {
        use Role::*;
        let page = [
            PAGE,
            (Container, Some(0), [100, 100, 900, 500]), // a column as large as what it holds
            (Label, Some(1), [100, 100, 700, 300]),
            (Image, Some(1), [100, 304, 500, 500]), // a picture, which is drawn: its bottom is the column's
            (Container, Some(0), [100, 520, 900, 540]), // a line of words
            (Label, Some(4), [100, 520, 700, 540]),
            (Button, Some(0), [600, 600, 900, 640]), // a button alone, its bottom 4 above the next box's
            (Container, Some(0), [560, 644, 960, 700]),
            (Label, Some(7), [560, 644, 700, 700]),
        ];
        assert_eq!(page_lines(&page), [(304, 104, 496), (500, 104, 496)]);
        // The column's top, and of its bottom what the picture leaves; not the words' box; of two lines that close
        // together each its own stretch.
        assert_eq!(guesses_in(&page), [(100, 104, 896), (500, 496, 896), (600, 604, 896), (640, 604, 896), (644, 896, 956), (700, 564, 956)]);
        let parts = join_page(&[], &window(&page), 0);
        let guesses: Vec<Spot> = spots_in(&parts).into_iter().filter(|s| s.kind == SpotKind::Guess).collect();
        assert!(guesses.iter().all(|s| s.by_hand && s.weight == 0.0), "nobody goes there on their own");
        assert!(guesses.iter().all(|s| s.id.starts_with("near") && line_of(&s.id).is_some_and(|l| parts.iter().any(|p| p.id == l.0))));
        // Nothing of a password field, nor of an app's own window, whose boxes tell what is drawn.
        let mut hidden = parts.clone();
        hidden[6].password = true;
        assert!(spots_in(&hidden).iter().all(|s| s.y != 600));
        assert!(spots_in(&window(&page)).iter().all(|s| s.kind != SpotKind::Guess));
    }

    #[test]
    fn what_covers_a_guessed_line_takes_it_there_too() {
        let mut parts = join_page(&[], &window(&[PAGE, (Role::Button, Some(0), [100, 300, 700, 400])]), 0);
        parts[1].covered = Covered { top: vec![(340, 460)], bottom: vec![(100, 700)], whole: false };
        assert_eq!(lines_of(&parts, |s| s.kind == SpotKind::Guess), [(300, 104, 340), (300, 460, 696)]);
    }

    #[test]
    fn a_window_keeps_eighty_guessed_lines_beside_the_forty_by_hand() {
        let mut page = vec![PAGE];
        // Rows of words down the page, eight side by side.
        for k in 0..160 {
            let (x, y) = (10 + 120 * (k % 8), 20 + 38 * (k / 8));
            page.push((Role::Container, Some(0), [x, y, x + 120, y + 30]));
            page.push((Role::Label, Some(page.len() - 1), [x, y, x + 100, y + 30]));
        }
        let guesses: Vec<Spot> = spots_in(&join_page(&[], &window(&page), 0)).into_iter().filter(|s| s.kind == SpotKind::Guess).map(|s| Spot { on: On::Window(1), ..s }).collect();
        assert_eq!(guesses.len(), MAX_GUESSES);
        let lines = (0..60).map(|k| Spot { by_hand: true, on: On::Window(1), ..edge(format!("edge{k:x}+0"), 0, 100, 10 * k, 0, true, 0.0, ("app", "App")) });
        let all: Vec<Spot> = lines.chain(guesses.clone()).collect();
        let kept = choose(all.clone(), &SpotRules::default(), &[]);
        assert_eq!(kept.iter().filter(|s| s.kind == SpotKind::Guess).count(), MAX_GUESSES);
        assert_eq!(kept.len(), MAX_BY_HAND + MAX_GUESSES);
        assert!(choose(all, &SpotRules::default().with_keep_free(true), &[]).is_empty());
    }

    #[test]
    fn a_page_gives_its_pictures_with_their_bottoms_but_no_box_that_only_holds_others() {
        use Role::*;
        let lines = page_lines(&[
            PAGE,
            (Container, Some(0), [40, 100, 960, 700]), // the column
            (Container, Some(1), [40, 100, 960, 400]), // a part of it, as large as what it holds
            (Image, Some(2), [40, 100, 440, 400]),
            (Label, Some(2), [460, 120, 900, 160]),
            (Container, Some(1), [40, 450, 960, 480]), // a name drawn as a picture
            (Image, Some(5), [40, 450, 240, 480]),
            (Line, Some(1), [40, 520, 960, 521]),
            (Container, Some(1), [40, 600, 960, 602]), // an empty box as thin as a line
            (Container, Some(0), [40, 798, 960, 800]), // the start of one that goes on below
        ]);
        assert_eq!(lines, [(100, 44, 436), (400, 44, 436), (520, 44, 956), (600, 44, 956)]);
    }

    #[test]
    fn a_pages_separator_with_room_around_it_has_its_line_in_the_middle() {
        assert_eq!(page_lines(&[PAGE, (Role::Line, Some(0), [40, 300, 960, 320])]), [(310, 44, 956)]);
        assert_eq!(page_lines(&[PAGE, (Role::Line, Some(0), [500, 100, 520, 700])]), []);
    }

    #[test]
    fn a_box_in_a_page_counts_when_it_keeps_a_distance_to_what_it_holds_and_to_the_next_one() {
        use Role::*;
        // Three boxes in a row with words in them: `gap` between them, `pad` around the words.
        let row = |gap: i32, pad: i32| {
            let mut parts = vec![PAGE, (Container, Some(0), [100, 300, 900, 420])];
            for k in 0..3 {
                let x = 100 + k * (200 + gap);
                let me = parts.len();
                parts.push((Container, Some(1), [x, 300, x + 200, 420]));
                parts.push((Label, Some(me), [x + pad, 300 + pad, x + 200 - pad, 420 - pad]));
            }
            page_lines(&parts)
        };
        let cards = [(300, 104, 296), (300, 324, 516), (300, 544, 736), (420, 104, 296), (420, 324, 516), (420, 544, 736)];
        assert_eq!(row(20, 10), cards);
        assert_eq!(row(0, 10), [], "one right at the next: columns");
        assert_eq!(row(80, 10), [], "far from each other: nothing tells");
        assert_eq!(row(20, 0), [], "as large as its words");
        // Alone, only with much around what it holds; not when it reaches a side of the page (a column, a band).
        let alone = |r: [i32; 4], pad: i32| page_lines(&[PAGE, (Container, Some(0), r), (Label, Some(1), [r[0] + pad, r[1] + pad, r[2] - pad, r[3] - pad])]);
        assert_eq!(alone([100, 300, 500, 500], 20), [(300, 104, 496), (500, 104, 496)]);
        let two = page_lines(&[PAGE, (Container, Some(0), [100, 100, 500, 200]), (Label, Some(1), [120, 115, 480, 185]), (Container, Some(0), [100, 260, 500, 360]), (Label, Some(3), [120, 275, 480, 345])]);
        assert_eq!(two.iter().map(|l| l.0).collect::<Vec<_>>(), [100, 200, 260, 360], "far from its like it counts as alone");
        assert_eq!(alone([100, 300, 500, 500], 10), []);
        assert_eq!(alone([0, 300, 1000, 500], 20), []);
    }

    #[test]
    fn a_pages_button_that_tells_nothing_counts_with_others_at_a_distance() {
        use Role::*;
        // Buttons side by side, or one above the other, each `size` and with `gap` to the next.
        let row = |n: i32, size: [i32; 2], gap: i32, down: bool| {
            let mut parts = vec![PAGE, (Container, Some(0), [100, 200, 900, 700])];
            for k in 0..n {
                let (x, y) = if down { (100, 200 + k * (size[1] + gap)) } else { (100 + k * (size[0] + gap), 200) };
                parts.push((Button, Some(1), [x, y, x + size[0], y + size[1]]));
            }
            page_lines(&parts).len()
        };
        assert_eq!(row(3, [120, 36], 12, false), 6, "the top and the bottom of each");
        assert_eq!(row(3, [300, 44], 16, true), 6);
        assert_eq!(row(3, [120, 36], 0, false), 0, "tabs");
        assert_eq!(row(3, [300, 44], 0, true), 0, "a menu's");
        assert_eq!(row(3, [120, 20], 12, false), 0, "as high as a word");
        assert_eq!(row(3, [200, 180], 12, false), 0, "larger than a button");
        assert_eq!(row(1, [120, 36], 0, false), 0, "one alone");
    }

    #[test]
    fn a_pages_low_box_is_as_long_as_what_it_holds_and_a_link_has_its_words_in_its_middle() {
        use Role::*;
        // Two of them side by side, each with words that begin `left` inside and end `right` before its end.
        let two = |role: Role, left: i32, right: i32| {
            let mut parts = vec![PAGE, (Container, Some(0), [100, 200, 900, 240])];
            for x in [100, 320] {
                let me = parts.len();
                parts.push((role, Some(1), [x, 200, x + 200, 240]));
                parts.push((Label, Some(me), [x + left, 210, x + 200 - right, 230]));
            }
            page_lines(&parts).len()
        };
        assert_eq!((two(Control, 20, 20), two(Container, 20, 20)), (4, 4));
        assert_eq!((two(Control, 20, 60), two(Container, 20, 60)), (0, 4));
        assert_eq!(two(Container, 20, 130), 0);
    }

    #[test]
    fn a_line_around_a_pages_box_shows_in_what_the_box_holds() {
        use Role::*;
        // A box with one thing in it that leaves so much of it at each side.
        let around = |l: i32, t: i32, r: i32, b: i32| page_lines(&[PAGE, (Container, Some(0), [100, 300, 500, 400]), (Label, Some(1), [100 + l, 300 + t, 500 - r, 400 - b])]);
        let both = [(300, 104, 496), (400, 104, 496)];
        assert_eq!((around(1, 1, 1, 1), around(1, 1, 1, 30)), (both.to_vec(), both.to_vec()));
        assert_eq!((around(0, 0, 0, 0), around(0, 1, 0, 1)), (vec![], vec![]));
    }

    #[test]
    fn the_rows_of_a_pages_list_have_no_lines_but_their_pictures_do() {
        use Role::*;
        let list = |cover: i32| {
            let mut parts = vec![PAGE, (Container, Some(0), [100, 100, 900, 380])];
            for k in 0..4 {
                let (y, me) = (100 + 70 * k, parts.len());
                parts.push((Item, Some(1), [100, y, 900, y + 70]));
                parts.push((Image, Some(me), [108, y + 8, 108 + cover, y + 62]));
                parts.push((Label, Some(me), [190, y + 20, 500, y + 40]));
            }
            page_lines(&parts)
        };
        let lines = list(62);
        assert_eq!(lines.first(), Some(&(108, 112, 166)));
        assert!(lines.iter().all(|&(_, a, b)| (a, b) == (112, 166)), "{lines:?}");
        // One just as long as a companion needs is a place to its ends, a shorter one none.
        assert!(!list(54).is_empty() && list(54).iter().all(|&(_, a, b)| (a, b) == (108, 162)));
        assert_eq!(list(52), []);
    }

    #[test]
    fn a_pages_table_has_a_line_above_each_row_but_not_one_that_only_puts_things_in_their_places() {
        use Role::*;
        let table = |pad: i32| {
            let mut parts = vec![PAGE, (Container, Some(0), [100, 200, 700, 360])];
            for k in 0..4 {
                let (y, row) = (200 + 40 * k, parts.len());
                parts.push((Item, Some(1), [100, y, 700, y + 40]));
                for (a, b) in [(100, 400), (400, 700)] {
                    let cell = parts.len();
                    parts.push((Item, Some(row), [a, y, b, y + 40]));
                    parts.push((Label, Some(cell), [a + 10, y + pad, a + 100, y + 40 - pad]));
                }
            }
            page_lines(&parts)
        };
        let ys = |lines: Vec<(i32, i32, i32)>| lines.iter().map(|l| l.0).collect::<Vec<_>>();
        assert_eq!(ys(table(10)), [200, 240, 280, 320, 360]);
        assert!(ys(table(0)).is_empty());
    }

    #[test]
    fn a_pages_bars_draw_the_line_to_what_scrolls_under_them() {
        use Role::*;
        let page = |header_over: bool, foot: [i32; 2]| {
            let words = if header_over { [100, 30, 900, 50] } else { [100, 90, 900, 110] };
            page_lines(&[
                PAGE,
                (Container, Some(0), [0, 0, 1000, 60]), // along the top
                (Button, Some(1), [20, 20, 50, 40]),
                (Container, Some(0), [0, 0, 1000, 800]),
                (Label, Some(3), words),
                (Container, Some(0), [0, 700, 1000, 800]), // along the bottom
                (Button, Some(5), [480, foot[0], 520, foot[1]]),
            ])
        };
        let ys = |lines: Vec<(i32, i32, i32)>| lines.iter().map(|l| (l.0, l.2 - l.1)).collect::<Vec<_>>();
        assert_eq!(ys(page(true, [730, 770])), [(60, 992), (700, 992)]);
        assert_eq!(ys(page(false, [730, 770])), [(700, 992)], "nothing under it: it may be drawn like the page");
        assert!(ys(page(false, [730, 800])).is_empty(), "a part of the page that goes on below");
        assert!(ys(page(false, [736, 794])).is_empty(), "nor is it one with much more room above than below");
    }

    #[test]
    fn what_covers_a_pages_line_takes_its_places_there() {
        use Role::*;
        let mut parts = join_page(&[], &window(&[PAGE, (Image, Some(0), [100, 300, 700, 600])]), 0);
        parts[1].covered = Covered { top: vec![(100, 400)], bottom: vec![(100, 700)], whole: false };
        assert_eq!(lines_in(&parts), [(300, 400, 696)]);
        // Something over its middle: a place on each side of it.
        parts[1].covered.top = vec![(340, 460)];
        assert_eq!(lines_in(&parts), [(300, 104, 340), (300, 460, 696)]);
    }

    #[test]
    fn a_fields_box_in_a_page_is_the_one_around_it_not_the_row_it_is_in() {
        use Role::*;
        let field = |holder: [i32; 4]| page_lines(&[PAGE, (Container, Some(0), holder), (Field, Some(1), [300, 210, 600, 240])]).iter().map(|l| l.0).collect::<Vec<_>>();
        assert_eq!(field([290, 205, 610, 245]), [205, 245]);
        assert_eq!(field([300, 204, 600, 246]), [210, 240]);
    }

    #[test]
    fn an_allowance_is_used_up_at_once_and_comes_back_slowly() {
        let (t, mut a) = (std::time::Instant::now(), Allowance::default());
        let at = |s: u64| t + Duration::from_secs(s);
        let mut take = |s: u64, slower: u32| {
            let left = a.left((3.0, 0.5), slower, at(s));
            left.then(|| a.spend()).is_some()
        };
        assert_eq!([take(0, 1), take(0, 1), take(0, 1), take(0, 1)], [true, true, true, false]);
        assert_eq!([take(1, 1), take(2, 1), take(2, 1)], [false, true, false]);
        // Slower on battery, and never more than all of it.
        assert_eq!([take(4, 2), take(6, 2), take(6, 2)], [false, true, false]);
        assert_eq!((0..5).filter(|_| take(1000, 1)).count(), 3);
    }

    #[test]
    fn a_places_id_tells_its_line() {
        assert_eq!(line_of("edge1f+40"), Some((31, Side::Top)));
        assert_eq!(line_of("fielda"), Some((10, Side::Top)));
        assert_eq!(line_of("footb+0"), Some((11, Side::Bottom)));
        assert_eq!((line_of("near1f+40"), line_of("nearfootb+0")), (Some((31, Side::Top)), Some((11, Side::Bottom))));
        assert_eq!((line_of("win7:top"), line_of("line3")), (None, None));
    }
}
