//! Spots inside apps, the parts every system shares: where the user lets companions go
//! (`SpotRules`), which spots are kept (`choose`, the one place that decides), which windows are
//! looked into (`order`: the foreground one, then those that show the most), how often they are
//! looked for (`AppsPace`, `Cadence`, `backoff`), the geometry of where a companion fits (`free`)
//! and of lines of text (`merge_lines`, `line_seats`), and what in a window can be stood on
//! (`window_spots`: the tops of fields and every other free edge, from a window's `Part`s).
//! Pure; the system modules find the elements (`windows_apps/`) and say what each one is
//! (`Role`).

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use super::{AppWindow, On, Rect, Snapshot, Spot, SpotKind};

// ---------- what the app tells the finder ----------

/// How often spots are looked for: not at all while nobody is on screen, the session is locked
/// or asleep, the display is off or the tray's Pause is on; slower on battery and with energy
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

/// Where companions may go: the user's switches ("Where companions go" in the settings window,
/// read from the settings by `places.rs`). The one place these rules live: the finder reads
/// nothing they leave out, and `choose` keeps nothing they leave out. All on by default, but the
/// pages of apps that show web content: those are off until switched on one by one (`page_on`).
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
pub struct SpotRules {
    /// Desktop icons (`On::Desktop`).
    pub icons: bool,
    /// The taskbar's search box, the Dock's icons (`On::Taskbar`).
    pub taskbar: bool,
    /// Inside apps' windows (`On::Window`: boxes and the ends of lines), for every program but
    /// those in `off_apps`.
    pub apps: bool,
    /// Programs (`Spot::app` as `app_key` gives it) whose windows are left alone, sorted.
    off_apps: Vec<String>,
    /// Programs whose web page is read (`page_on`), sorted. Reading a page turns on the app's own
    /// accessibility until it quits, which costs it memory and processor time, so it is the
    /// user's choice for each app.
    pages: Vec<String>,
}

impl Default for SpotRules {
    fn default() -> Self {
        SpotRules { icons: true, taskbar: true, apps: true, off_apps: Vec::new(), pages: Vec::new() }
    }
}

/// How programs are compared: `Spot::app` without case (and without stray spaces).
pub fn app_key(app: &str) -> String {
    app.trim().to_lowercase()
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
        SpotRules { icons, taskbar, apps, off_apps: keys(off_apps), pages: Vec::new() }
    }

    /// The same rules with these programs' pages switched on.
    pub fn with_pages<S: AsRef<str>>(mut self, pages: impl IntoIterator<Item = S>) -> SpotRules {
        self.pages = keys(pages);
        self
    }

    /// Whether companions may go inside this program's windows.
    pub fn app_on(&self, app: &str) -> bool {
        self.apps && !self.is_off(app)
    }

    /// Whether this program is switched off on its own (whatever "inside apps" says).
    pub fn is_off(&self, app: &str) -> bool {
        !self.off_apps.is_empty() && self.off_apps.binary_search(&app_key(app)).is_ok()
    }

    /// Whether this program's web page may be read: its page switched on, and companions allowed
    /// inside it at all. Off by default; a browser's own controls (its address bar) follow
    /// `app_on` alone.
    #[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
    pub fn page_on(&self, app: &str) -> bool {
        self.app_on(app) && self.page_chosen(app)
    }

    /// Whether this program's page is switched on (whatever the other switches say).
    pub fn page_chosen(&self, app: &str) -> bool {
        !self.pages.is_empty() && self.pages.binary_search(&app_key(app)).is_ok()
    }

    /// Whether any program is switched off on its own (then each window's program is asked).
    pub fn some_apps_off(&self) -> bool {
        !self.off_apps.is_empty()
    }

    /// Whether a spot may be kept: desktop icons and the taskbar by their own switches (even
    /// though Explorer draws them), spots in windows by their program's.
    pub fn keeps(&self, spot: &Spot) -> bool {
        match spot.on {
            On::Desktop => self.icons,
            On::Taskbar(_) => self.taskbar,
            On::Window(_) => self.app_on(&spot.app),
        }
    }

    /// Everything is switched off: nothing is looked at.
    pub fn nowhere(&self) -> bool {
        !self.icons && !self.taskbar && !self.apps
    }
}

/// Shared between the app (which sets it) and the finder's thread (which reads it every wake-up,
/// and is woken when the rules change).
#[derive(Clone, Default)]
pub struct AppsControl(Arc<Control>);

#[derive(Default)]
struct Control {
    state: Mutex<(AppsPace, SpotRules)>,
    /// The finder's wake-up, while it runs.
    waker: Mutex<Option<Box<dyn Fn() + Send>>>,
}

impl std::fmt::Debug for AppsControl {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let (pace, rules) = &*self.0.state.lock().unwrap_or_else(|e| e.into_inner());
        f.debug_struct("AppsControl").field("pace", pace).field("rules", rules).finish()
    }
}

impl AppsControl {
    fn state(&self) -> std::sync::MutexGuard<'_, (AppsPace, SpotRules)> {
        self.0.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Sets the pace; true when it changed.
    pub fn set_pace(&self, pace: AppsPace) -> bool {
        let mut c = self.state();
        let changed = c.0 != pace;
        c.0 = pace;
        changed
    }

    pub fn pace(&self) -> AppsPace {
        self.state().0
    }

    /// Sets the rules and wakes the finder, so it follows at once; true when they changed.
    pub fn set_rules(&self, rules: SpotRules) -> bool {
        let changed = {
            let mut c = self.state();
            let changed = c.1 != rules;
            c.1 = rules;
            changed
        };
        if changed {
            if let Some(wake) = self.0.waker.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
                wake();
            }
        }
        changed
    }

    pub fn rules(&self) -> SpotRules {
        self.state().1.clone()
    }

    /// The finder's thread: how to wake it when the rules change (None when it stops).
    pub fn set_waker(&self, waker: Option<Box<dyn Fn() + Send>>) {
        *self.0.waker.lock().unwrap_or_else(|e| e.into_inner()) = waker;
    }
}

// ---------- which spots are kept ----------

/// At most this many of a kind on one window (or on the desktop, or one taskbar): a handful of
/// good spots, like the website's pages.
pub const MAX_EDGES: usize = 6;
pub const MAX_LINES: usize = 10;
pub const MAX_ICONS: usize = 16;
pub const MAX_BARS: usize = 2;

/// The one place that decides which spots are kept, whatever found them: none the user switched
/// off (`SpotRules::keeps`), and at most so many of a kind per window, desktop or taskbar (edges
/// and bars by weight; line seats spread over the lines, so they aren't all at the top; desktop
/// icons in order, a taskbar's icons spread along it). Keeps the given order otherwise.
pub fn choose(spots: Vec<Spot>, rules: &SpotRules) -> Vec<Spot> {
    let mut groups: HashMap<(On, u8), Vec<usize>> = HashMap::new();
    for (i, s) in spots.iter().enumerate() {
        if rules.keeps(s) {
            groups.entry((s.on, kind_key(s.kind))).or_default().push(i);
        }
    }
    let mut keep = vec![false; spots.len()];
    for ((on, _), mut members) in groups {
        let kind = spots[members[0]].kind;
        let cap = match (on, kind) {
            (On::Desktop, _) | (On::Taskbar(_), SpotKind::Edge) => MAX_ICONS,
            (_, SpotKind::Edge) => MAX_EDGES,
            (_, SpotKind::Line) => MAX_LINES,
            (_, SpotKind::Bar) => MAX_BARS,
        };
        if members.len() > cap {
            members = match kind {
                SpotKind::Line => spread(&members, cap),
                _ if on == On::Desktop => members[..cap].to_vec(),
                // A taskbar's icons (the Dock's): spread along it.
                SpotKind::Edge if matches!(on, On::Taskbar(_)) => spread(&members, cap),
                _ => {
                    let mut by_weight = members.clone();
                    by_weight.sort_by(|a, b| spots[*b].weight.total_cmp(&spots[*a].weight));
                    by_weight.truncate(cap);
                    by_weight
                }
            };
        }
        for i in members {
            keep[i] = true;
        }
    }
    spots.into_iter().zip(keep).filter_map(|(s, k)| k.then_some(s)).collect()
}

fn kind_key(kind: SpotKind) -> u8 {
    match kind {
        SpotKind::Edge => 0,
        SpotKind::Bar => 1,
        SpotKind::Line => 2,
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
pub fn order(snapshot: &Snapshot, back: usize, allowed: impl Fn(&AppWindow) -> bool) -> Vec<&AppWindow> {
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
    /// A web page switched on, in the window in front (`page_step`): read at most this often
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
        let k = match pace {
            AppsPace::Off => return None,
            AppsPace::Mains => 1,
            AppsPace::Battery => 2,
            AppsPace::Saver => 3,
        };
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
#[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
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
#[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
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

/// Scroll events this far apart in one go are a page scrolling, not one jump.
const SCROLL_AGAIN: Duration = Duration::from_millis(200);

/// How a page moves, from its scroll events: a burst of them at once is one jump (a chat showing
/// a new message at its bottom sends two, a flick of the wheel a few), events again and again are
/// scrolling (a page scrolled by hand sends one about every half a second). It holds still once
/// none came for `quiet` (`Cadence::page_quiet`).
#[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Scroll {
    first: Option<std::time::Instant>,
    last: Option<std::time::Instant>,
    again: bool,
}

#[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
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
/// companion; `legs`: how far below y it reaches, in its pixels. `web/page-world.js`'s `free`,
/// simplified.
pub fn free(x1: i32, x2: i32, y: i32, s: f64, legs: f64, cuts: &[Rect], clip: &Rect) -> Option<(i32, i32, i32)> {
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
        } else if q.bottom <= y + 1 && (q.bottom as f64) > y as f64 - ROOM_CAP * s {
            above.push(*q);
        }
    }
    let (a, b) = pieces.into_iter().max_by(|p, q| (p.1 - p.0).total_cmp(&(q.1 - q.0)))?;
    if b - a < MIN_SPAN * s {
        return None;
    }
    let mut room = ROOM_CAP * s;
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
        let Some(q) = q.intersect(doc) else { continue };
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

/// Whether (nearly) every line reaches the same right side: a terminal reports its rows whole,
/// spaces included, so where the text ends can't be told from rectangles.
pub fn full_rows(lines: &[Rect], doc: &Rect) -> bool {
    if lines.len() < 3 {
        return false;
    }
    let right = lines.iter().map(|l| l.right).max().unwrap_or(doc.right);
    let near = (doc.width() / 40).max(4);
    lines.iter().filter(|l| l.right >= right - near).count() * 5 >= lines.len() * 4
}

/// Seats right after the end of lines, where a companion's body covers no other line and its
/// head stays inside the document. `s`: desktop units per pixel of a companion at its default
/// size (the size there follows the line's height). Ids: `d<doc>g<generation>l<line>`.
pub fn line_seats(lines: &[Rect], doc: &Rect, s: f64, doc_index: usize, generation: u32, app: (&str, &str)) -> Vec<Spot> {
    let unit = s / super::DEFAULT_SIZE;
    let mut out = Vec::new();
    for (i, q) in lines.iter().enumerate() {
        let h = q.height() as f64;
        let ls = (h / LINE_PER_SCALE).round().clamp(2.0, 8.0) * unit;
        let end = q.right + (3.0 * unit).round() as i32;
        let x2 = (end as f64 + SEAT * ls).min(doc.right as f64 - 2.0) as i32;
        let y = (q.bottom as f64 - h * 0.24).round() as i32;
        if ((x2 - end) as f64) < MIN_SPAN * ls {
            continue;
        }
        let others: Vec<Rect> = lines.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, r)| *r).collect();
        let Some((a, b, room)) = free(end, x2, y, ls, LEGS, &others, doc) else { continue };
        if a > end + 1 {
            continue; // something right after the line's end
        }
        let room = room.min(y - doc.top);
        if (room as f64) < MIN_BODY * ls {
            continue;
        }
        out.push(Spot {
            id: format!("d{doc_index}g{generation}l{i}"),
            on: On::Desktop, // the finder sets what it is on
            kind: SpotKind::Line,
            x1: a,
            x2: b,
            y,
            room: Some(room),
            bar: None,
            line: Some(q.height()),
            stand_only: false,
            weight: WEIGHT_LINE,
            app: app.0.to_string(),
            app_name: app.1.to_string(),
        });
    }
    out
}

pub const WEIGHT_SEARCH: f64 = 3.0;
pub const WEIGHT_FIELD: f64 = 2.0;
pub const WEIGHT_BAR: f64 = 1.4;
pub const WEIGHT_LINE: f64 = 0.8;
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
    /// tab, a menu item, a slider, a progress bar, a column's header.
    Control,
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
    /// None of these: the window itself, its title bar, menus, scroll bars, separators.
    Other,
}

/// One element inside a window as the system's accessibility interface reports it: what it is
/// and where, never what it says. A window's parts come parents first.
#[derive(Clone, Debug, PartialEq)]
pub struct Part {
    pub role: Role,
    pub rect: Rect,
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
}

impl Part {
    fn shown(&self) -> bool {
        !self.hidden && !self.rect.is_empty()
    }
}

/// Which spots inside a window to find.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Find {
    /// The tops of search and address boxes and text fields.
    pub fields: bool,
    /// Every other free top edge (`edge_spots`).
    pub edges: bool,
}

/// The spots inside one window, best first: the tops of its fields and its other free edges
/// (an edge on the same line as a field's box is that box's). `s`: desktop units per pixel of a
/// companion at the default size; `app`: the program and its name for people.
pub fn window_spots(parts: &[Part], window: &Rect, s: f64, app: (&str, &str), find: Find) -> Vec<Spot> {
    let unit = s / super::DEFAULT_SIZE;
    let title = Rect::new(window.left, window.top, window.right, window.top + (TITLE * unit).round() as i32);
    let tree = Tree::new(parts, title);
    let mut spots = if find.fields { field_spots(&tree, window, s, app) } else { Vec::new() };
    if find.edges {
        let fields = spots.len();
        for e in edge_spots(&tree, window, s, app) {
            if !spots[..fields].iter().any(|f| same_line(f, &e)) {
                spots.push(e);
            }
        }
    }
    spots.sort_by(|p, q| q.weight.total_cmp(&p.weight));
    spots
}

/// A window's own parts and the parts of a web page inside it, as one window for `window_spots`
/// (a browser's toolbar and the page under it: neither is covered by what is found in the other).
/// The page's parts keep their order; its root hangs from the window's first part (the window
/// itself), or from nothing when no part of the window was read. Pages report what they show
/// differently from apps in a few ways, all left to the shared rules: a box drawn by the page
/// around a field (a chat's message box) is often not reported, so the field's own top is its
/// edge; what a page holds but scrolled out of sight isn't read (only what is on screen is); a
/// part whose inside wasn't read (the read is capped) is `Role::Other`: kept free, never a top;
/// and no companion reaches above the page's top (`document_top`), where nothing may have been
/// read (an app's own menu bar).
#[cfg_attr(target_os = "macos", allow(dead_code))] // the Mac reads no pages yet
pub fn join_page(window: &[Part], page: &[Part]) -> Vec<Part> {
    let base = window.len();
    let root = (base > 0).then_some(0);
    window
        .iter()
        .cloned()
        .chain(page.iter().map(|p| Part { parent: p.parent.map(|k| k + base).or(root), ..p.clone() }))
        .collect()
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
    /// The window's title bar (`TITLE`).
    title: Rect,
}

impl<'a> Tree<'a> {
    fn new(parts: &'a [Part], title: Rect) -> Tree<'a> {
        let mut holds = vec![false; parts.len()];
        for p in parts.iter().filter(|p| p.shown()) {
            if let Some(k) = p.parent.filter(|k| *k < parts.len()) {
                holds[k] = true;
            }
        }
        let n = parts.len();
        let mut tree = Tree { parts, holds, first: vec![None; n], last: vec![None; n], title };
        // Children come after their parents: going backwards, a part's own parts are done first.
        for k in (0..n).rev() {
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
            Role::Field | Role::Button | Role::Control | Role::Item | Role::Image | Role::Label | Role::Document => true,
            Role::Container | Role::Bar | Role::Other => p.text || (!self.holds[i] && p.rect.top >= self.title.bottom),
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
        match p.role {
            Role::Image => Some(Top::Media),
            Role::Button => Some(Top::Button),
            Role::Item => Some(Top::Item),
            Role::Container | Role::Bar if p.text || !self.holds[i] => Some(Top::Media),
            Role::Container | Role::Bar => Some(Top::Holder),
            _ => None,
        }
    }

    /// Whether what `parts[i]` holds starts within `near` below its top (or at it). For a box
    /// that holds others (`Top::Holder`): its own top isn't in `first`, it covers nothing itself.
    fn starts_near(&self, i: usize, near: f64) -> bool {
        let top = self.parts[i].rect.top;
        self.first[i].is_some_and(|t| ((t - top) as f64) <= near)
    }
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
fn field_spots(tree: &Tree, window: &Rect, s: f64, app: (&str, &str)) -> Vec<Spot> {
    let parts = tree.parts;
    let unit = s / super::DEFAULT_SIZE;
    let cuts: Vec<usize> = (0..parts.len()).filter(|&k| tree.covers(k) && parts[k].shown()).collect();
    let mut spots = Vec::new();
    for (i, e) in parts.iter().enumerate() {
        let (h, w) = (e.rect.height() as f64, e.rect.width() as f64);
        if e.role != Role::Field || e.hidden || e.password || !(16.0 * unit..=64.0 * unit).contains(&h) || w < 100.0 * unit {
            continue;
        }
        // A field drawn inside a box of its own (a browser's address bar): the box's top.
        let shown = visible_box(parts, i);
        if shown.top < window.top + (6.0 * unit).round() as i32 || !window.contains(&shown) {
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
        let inset = (4.0 * unit).round() as i32;
        let Some((a, b, room)) = free(shown.left + inset, shown.right - inset, shown.top, s, 0.0, &others, window) else { continue };
        let weight = if e.search { WEIGHT_SEARCH } else { WEIGHT_FIELD };
        spots.push(edge(format!("field{:x}", e.id), a, b, shown.top, room, true, weight, app));
    }
    spots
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
/// wider, as a browser's address bar holds its text field and icons), else the field itself.
fn visible_box(parts: &[Part], i: usize) -> Rect {
    let e = &parts[i];
    let Some(p) = parent(parts, i).map(|k| &parts[k]) else { return e.rect };
    let container = matches!(p.role, Role::Container | Role::Field);
    let wraps = p.rect.contains(&e.rect)
        && p.rect.height() <= e.rect.height() * 9 / 5
        && p.rect.width() <= e.rect.width() * 3 / 2
        && e.rect.top - p.rect.top <= e.rect.height() / 2;
    if container && wraps {
        p.rect
    } else {
        e.rect
    }
}

/// What an edge is the top of.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Top {
    /// A picture, a page, or what the app draws itself: its top is its first row of pixels.
    Media,
    /// A button: legs over it would cover its label.
    Button,
    /// A row or tile of a list or tree.
    Item,
    /// A box holding others, where what it holds starts right under its top (a card's title, a
    /// status bar's labels): there its top is a line people see.
    Holder,
}

/// How far below a box's top what it holds may start for that top to count (`Top::Holder`), in
/// a companion's pixels.
const NEAR: f64 = 6.0;
/// A window's title bar, in its pixels at 100 % (96 dpi): what is under it is too close to the
/// window's top (which is a place of its own).
const TITLE: f64 = 32.0;
/// A box that ends this close above an edge is stacked on it. Desktop units.
const STACKED: i32 = 2;
/// Rows of one list kept, the topmost: rows spaced apart, never a staircase of every row.
const ITEMS_PER_LIST: usize = 2;
/// An edge this long or longer counts in full (`WEIGHT_MEDIA` and the rest), in a companion's
/// pixels.
const LONG: f64 = 80.0;

/// Every other free top edge in a window: any picture, page, button, box, bar or row whose top
/// is a line long enough for a companion (`MIN_SPAN`), where a companion standing on it covers
/// nothing (`free`: no content, no other box, not the title bar) and has room above. One general
/// rule by kind, size and position, never per app. Stand only where legs over the edge would
/// cover what is right under it. A few per window: `choose` keeps the heaviest.
fn edge_spots(tree: &Tree, window: &Rect, s: f64, app: (&str, &str)) -> Vec<Spot> {
    let parts = tree.parts;
    let unit = s / super::DEFAULT_SIZE;
    let inset = (4.0 * unit).round() as i32;
    // Each with the list it is a row of.
    let mut found: Vec<(Option<usize>, Spot)> = Vec::new();
    for (i, e) in parts.iter().enumerate() {
        let Some(top) = tree.top(i) else { continue };
        let r = e.rect;
        let y = r.top;
        if !e.shown() || y <= window.top || y >= window.bottom || (r.height() as f64) < 16.0 * unit || (r.width() as f64) < MIN_SPAN * s {
            continue;
        }
        // Its own top, below its parent's: else it is its parent's top (or scrolled under it).
        let holder = parent(parts, i);
        if holder.is_some_and(|p| y <= parts[p].rect.top + 1) {
            continue;
        }
        if top == Top::Holder && !tree.starts_near(i, NEAR * s) {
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
        for (k, q) in parts.iter().enumerate() {
            let q_rect = q.rect;
            if k == i || !q.shown() || q_rect.top >= y || q_rect.right <= r.left || q_rect.left >= r.right || q_rect.contains(&r) || tree.related(i, k) {
                continue;
            }
            if tree.covers(k) && q_rect.bottom > low {
                near.push((parent(parts, k), q_rect));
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
        for (n, (pa, ra)) in near.iter().enumerate() {
            for (pb, rb) in &near[n + 1..] {
                let (left, right) = if ra.left <= rb.left { (ra, rb) } else { (rb, ra) };
                if pa == pb && left.right < right.left && ra.top < rb.bottom && rb.top < ra.bottom {
                    cuts.push(Rect::new(left.right, ra.top.max(rb.top), right.left, ra.bottom.min(rb.bottom)));
                }
            }
        }
        let Some((a, b, room)) = free(r.left + inset, r.right - inset, y, s, 0.0, &cuts, window) else { continue };
        // Legs over the edge would cover what is right under it: the label of a button or a row,
        // the text at the top of a box, a bar's controls.
        let legs = y + (LEGS * s).ceil() as i32;
        let under = parts.iter().enumerate().any(|(k, q)| {
            k != i && q.shown() && q.rect.top < legs && q.rect.bottom > y && q.rect.left < b && q.rect.right > a && !q.rect.contains(&r) && !descends(parts, i, k) && tree.covers(k)
        });
        let stand_only = under || (matches!(top, Top::Button | Top::Item) && !tree.holds[i]);
        let base = match top {
            Top::Media => WEIGHT_MEDIA,
            Top::Button => WEIGHT_BUTTON,
            Top::Holder => WEIGHT_TOP,
            Top::Item => WEIGHT_ITEM,
        };
        let weight = base * (0.75 + 0.5 * ((b - a) as f64 / s / LONG).min(1.0));
        let list = if top == Top::Item { holder } else { None };
        found.push((list, edge(format!("edge{:x}", e.id), a, b, y, room, stand_only, weight, app)));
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
        stand_only,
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
            stand_only: false,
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
        for i in 0..20 {
            spots.push(spot(&format!("i{i}"), On::Desktop, SpotKind::Edge, 0.5, "explorer.exe"));
        }
        spots.push(spot("x", On::Window(8), SpotKind::Edge, 3.0, "B.EXE"));
        for i in 0..36 {
            spots.push(spot(&format!("d{i}"), On::Taskbar(9), SpotKind::Edge, 0.2, "com.apple.dock"));
        }
        let kept = choose(spots.clone(), &SpotRules::default());
        let ids = |kind: char| kept.iter().filter(|s| s.id.starts_with(kind)).map(|s| s.id.clone()).collect::<Vec<_>>();
        // Edges: the six heaviest, in their original order.
        assert_eq!(ids('e'), ["e3", "e4", "e5", "e6", "e7", "e8"]);
        // Lines: ten spread over all 25, from the first.
        let lines = ids('l');
        assert_eq!(lines.len(), MAX_LINES);
        assert_eq!((lines[0].as_str(), lines[9].as_str()), ("l0", "l22"));
        // Icons: the first sixteen.
        assert_eq!(ids('i').len(), MAX_ICONS);
        // A taskbar's icons (the Dock's): sixteen, spread along it.
        let dock = ids('d');
        assert_eq!(dock.len(), MAX_ICONS);
        assert_eq!((dock[0].as_str(), dock[1].as_str(), dock[15].as_str()), ("d0", "d2", "d33"));
        assert!(kept.iter().any(|s| s.id == "x"));
        // A program switched off (any case): none of its spots; the taskbar's by its own switch.
        let rules = SpotRules::new(true, false, true, ["b.exe"]);
        let kept = choose(spots, &rules);
        assert!(!kept.iter().any(|s| s.id == "x" || s.id.starts_with('d')));
        assert_eq!(kept.len(), 6 + 10 + 16);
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
        let kept = |rules: &SpotRules| choose(spots.clone(), rules).into_iter().map(|s| s.id).collect::<Vec<_>>();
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
        assert!(!SpotRules::default().nowhere() && !SpotRules::default().some_apps_off());
        // The list is kept sorted and without doubles, so equal switches compare equal.
        assert_eq!(SpotRules::new(true, true, true, ["b.exe", "A.exe", "a.exe", " "]), SpotRules::new(true, true, true, ["a.exe", "b.exe"]));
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
        let (a, b, room) = free(50, 950, 200, 5.0, 0.0, &cuts, &window).unwrap();
        assert_eq!((a, b), (300, 950));
        assert_eq!(room, 140);
        // Too narrow once the button is out.
        assert!(free(50, 380, 200, 5.0, 0.0, &cuts, &window).is_none());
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
            })
            .collect()
    }

    const S: f64 = 5.0;
    const WINDOW: Rect = Rect::new(0, 0, 1000, 800);
    const ALL: Find = Find { fields: true, edges: true };

    fn spots_of(parts: &[Part]) -> Vec<Spot> {
        window_spots(parts, &WINDOW, S, ("app.exe", "App"), ALL)
    }

    fn by_id<'a>(spots: &'a [Spot], id: &str) -> Option<&'a Spot> {
        spots.iter().find(|s| s.id == id)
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
        let fields = window_spots(&parts, &WINDOW, S, ("a", "A"), Find { fields: true, edges: false });
        assert!(fields.iter().all(|s| s.id.starts_with("field")) && !fields.is_empty());
        let edges = window_spots(&parts, &WINDOW, S, ("a", "A"), Find { fields: false, edges: true });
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
        let many: Vec<Part> = std::iter::once(Part { role: Container, rect: WINDOW, parent: None, hidden: false, password: false, search: false, text: false, id: 0 })
            .chain((0..9).map(|k| Part {
                role: Image,
                rect: Rect::new(10 + 110 * k, 300, 110 + 110 * k, 400),
                parent: Some(0),
                hidden: false,
                password: false,
                search: false,
                text: false,
                id: k as u64 + 1,
            }))
            .collect();
        let found: Vec<Spot> = spots_of(&many).into_iter().map(|s| Spot { on: On::Window(1), ..s }).collect();
        assert_eq!(found.len(), 9);
        assert_eq!(choose(found, &SpotRules::default()).len(), MAX_EDGES);
    }

    fn win(id: u64, z: u32, bounds: Rect) -> AppWindow {
        AppWindow { id, pid: id as u32, owner: "a.exe".into(), class: "A".into(), bounds, z }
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

    // ---------- web pages ----------

    #[test]
    fn pages_are_off_until_switched_on_one_by_one() {
        let rules = SpotRules::default();
        assert!(rules.app_on("discord.exe") && !rules.page_on("discord.exe") && !rules.page_chosen("discord.exe"));
        let rules = SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["Discord.exe ", "chrome.exe", " ", "discord.exe"]);
        assert!(rules.page_on("DISCORD.EXE"));
        // The app's own switch wins over its page's, and "Inside apps" over both.
        assert!(rules.page_chosen("chrome.exe") && !rules.page_on("chrome.exe"));
        let inside_off = SpotRules::new(true, true, false, Vec::<String>::new()).with_pages(["discord.exe"]);
        assert!(!inside_off.page_on("discord.exe"));
        // Kept sorted without doubles, so equal switches compare equal; pages are part of them.
        assert_eq!(rules, SpotRules::new(true, true, true, ["chrome.exe"]).with_pages(["chrome.exe", "discord.exe"]));
        assert_ne!(SpotRules::default(), SpotRules::default().with_pages(["discord.exe"]));
        assert!(!SpotRules::new(false, false, false, Vec::<String>::new()).with_pages(["discord.exe"]).page_on("discord.exe"));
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
        let all = join_page(&own, &page);
        let parents: Vec<Option<usize>> = all.iter().map(|p| p.parent).collect();
        assert_eq!(parents, [None, Some(0), Some(1), Some(0), Some(3), Some(3)]);
        assert_eq!((all[3].role, all[4].rect), (Document, Rect::new(100, 110, 500, 300)));
        // Nothing of the window read (a page hosted by another app): the page alone.
        assert_eq!(join_page(&[], &page), page);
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
}
