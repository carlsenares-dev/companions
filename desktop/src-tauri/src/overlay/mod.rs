//! One transparent, always-on-top overlay window per monitor, the click-through loop, and what
//! the overlays' pages hear from the desktop.
//!
//! Operating systems only offer click-through for a whole window, so every overlay ignores the
//! mouse except while the cursor is over one of its companions (the parts of them its page reports),
//! and while a press that it accepted is held (a drag). A tracker follows the global cursor and
//! switches each overlay only on transitions. While an overlay ignores the mouse, the cursor's
//! moves over it are sent to its page (so eyes follow the pointer over other apps, and companions
//! can play with it), with whether a button is down, and once when it goes to another monitor.
//!
//! - `desktop.rs`: system snapshots become each overlay's world; full screen; staying on top;
//!   overlays rebuilt when monitors come and go.
//! - `transfer.rs`: companions moving between overlays (wandering, dragging across monitors).
//! - `windows.rs` / `macos.rs`: the per-system window code.
//!
//! Locking rule: anything that waits for the main (UI) thread never happens while the state lock
//! is held. Decisions are recorded under the lock and windows are synced after it is released
//! (`Switch`, `Show`). Sending to a page (`Channel::send`) only queues a script, so it may happen
//! under the lock. Commands are async, so they never block the UI thread.

mod desktop;
mod transfer;
mod work;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "macos")]
use self::macos as platform;
#[cfg(windows)]
use self::windows as platform;

pub use desktop::{open, Running};

use std::collections::BTreeMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::cast::{Cast, Failure, Rng, ShowPlace, Side, WANDER_EVERY};
use crate::geometry::Rect;
use crate::made;
use crate::system::{AppParts, AppsControl, AppsPace, Monitor, Power, SessionEvent, Snapshot, SpotRules, World};
use crate::Parts;

/// Extra room around each part of a companion that takes clicks, in logical pixels, so one that moved
/// since its parts were reported can still be grabbed. They already include the runtime's own 4 px
/// grab margin; clicks inside this extra band reach the overlay but hit nothing.
const MARGIN: f64 = 2.0;

/// Pixels left uncovered at the bottom of every monitor. A topmost window covering a monitor
/// exactly makes Windows report a full-screen app (`SHQueryUserNotificationState` says busy,
/// so notifications are held back); one pixel less avoids that. That row is taskbar, which the
/// companions only stand on.
const INSET: i32 = 1;

/// The cursor's moves over an overlay that ignores the mouse reach its page at most this often.
const FEED_EVERY: Duration = Duration::from_millis(33);
/// While a companion dragged from another monitor hangs under the cursor: once a frame.
const DRAG_FEED_EVERY: Duration = Duration::from_millis(16);
/// The idle time `COMPANIONS_DEBUG=away` reports: an hour.
const AWAY_MS: u64 = 3_600_000;

/// The setting "Show over full-screen apps" (`true` or `false`; the settings window's switch).
/// On, a monitor with something in full screen keeps its companions: its overlay is neither
/// hidden nor paused (on macOS it also joins full-screen Spaces). Off, full screen hides and
/// pauses them.
pub const OVER_FULL_SCREEN: &str = "desktop.overFullScreen";
/// Each system's default for it, or `None` where there is no switch (full screen always hides
/// and pauses). macOS: on, since people work in full-screen apps there; Windows: no switch yet
/// (full screen there is mostly games and videos).
#[cfg(target_os = "macos")]
pub const OVER_FULL_SCREEN_DEFAULT: Option<bool> = Some(true);
#[cfg(not(target_os = "macos"))]
pub const OVER_FULL_SCREEN_DEFAULT: Option<bool> = None;

/// Whether the overlays stay over full-screen apps, from the saved value (if any).
pub fn over_full_screen(saved: Option<&str>) -> bool {
    over_full_screen_with(OVER_FULL_SCREEN_DEFAULT, saved)
}

fn over_full_screen_with(default: Option<bool>, saved: Option<&str>) -> bool {
    match (default, saved) {
        (None, _) => false,
        (Some(_), Some("true")) => true,
        (Some(_), Some("false")) => false,
        (Some(on), _) => on,
    }
}

// ---------- configuration ----------

/// What the overlays' worlds call one of the app's own windows (`win:1f`), for the debug log. On
/// the main thread.
pub fn world_name(window: &WebviewWindow) -> Option<String> {
    platform::window_id(window).map(crate::system::window_key)
}

/// Shows a window behind all others; the app and window in use stay so. Main thread only.
pub fn show_behind(window: &WebviewWindow) {
    platform::show_behind(window);
}

/// Brings a window in front of every app's, also while this app isn't the active one. Main thread only.
#[cfg(target_os = "macos")]
pub fn show_in_front(window: &WebviewWindow) {
    platform::show_in_front(window);
}

/// The debug split: each monitor is shown as two overlays, its left and right halves, so moving
/// between monitors can be tried with one screen.
#[derive(Clone, Debug)]
pub enum Split {
    Always,
    /// While this file exists (create or delete it to plug or unplug the halves). Its text says
    /// which halves are there: `left` or `right` for one of them (the other "unplugged"), else both.
    WhileExists(PathBuf),
}

/// Which halves of each monitor the debug split shows.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Halves {
    Both,
    Left,
    Right,
}

/// Debug and test switches, all read from environment variables and off by default:
///
/// - `COMPANIONS_DEBUG`: comma-separated flags. `log` (or `1`) logs pointer events reaching the
///   overlays, hit regions, acceptance switches, worlds and moves between monitors as JSON lines;
///   `freeze` keeps the companions in place (`alive: false`) so tests can find and hit them;
///   `awake` reports no idle time, so they never nap (tests without input); `away` reports an
///   hour of idle time and no input, so they nap as if nobody were there (measurements);
///   `behind` keeps the app out of the way of whoever uses the computer (`stays_behind`).
/// - `COMPANIONS_DEBUG_LOG`: write the log to this file instead of stdout.
/// - `COMPANIONS_DEBUG_COMPANIONS`: who is on screen per monitor, primary first, monitors
///   separated by `;` (for example `clawd,chrome,terminal,explorer;chrome`).
/// - `COMPANIONS_POLL_MS`: how often the tracker samples the cursor (default 8 ms).
/// - `COMPANIONS_INSET`: pixels left uncovered at each monitor's bottom edge (default 1).
/// - `COMPANIONS_DEBUG_FPS`: another frame-rate cap than the page's 60 (for measurements).
/// - `COMPANIONS_DEBUG_SPLIT`: `1` shows every monitor as two overlays (left and right half), or a
///   file path: split while that file exists (`left` or `right` in it: only that half).
/// - `COMPANIONS_DEBUG_WANDER`: seconds between wanders to another monitor (default 15 minutes).
/// - `COMPANIONS_DEBUG_POWER`: pretend `battery`, `saver`, `mains` or `display-off`, or a file
///   path: its text (one of those words) is read every second, so a test can switch; without the
///   file (or with other text) the real state counts.
/// - `COMPANIONS_DEBUG_APPS`: spots inside apps (`system::Spot`) are on; `0` turns them off, a
///   list of `desktop`, `taskbar`, `controls`, `edges`, `text` keeps only those (measurements).
pub struct Config {
    /// Log lines go to a writer thread, so the tracker never waits on a file.
    log: Option<mpsc::Sender<Logged>>,
    freeze: bool,
    awake: bool,
    away: bool,
    behind: bool,
    companions: Option<Vec<Vec<String>>>,
    /// How often the tracker samples the cursor.
    poll: Duration,
    inset: i32,
    fps: Option<u32>,
    split: Option<Split>,
    wander_every: Duration,
    power: Option<PowerDebug>,
    apps: Option<AppParts>,
}

/// What the debug log's writer thread gets.
enum Logged {
    Line(String),
    /// Answered once every line before it is written.
    Finish(mpsc::Sender<()>),
}

/// Starts the thread that writes the debug log to `sink`.
fn write_log(mut sink: Box<dyn Write + Send>) -> mpsc::Sender<Logged> {
    let (log, received) = mpsc::channel();
    let _ = std::thread::Builder::new().name("companions-debug-log".into()).spawn(move || {
        for entry in received {
            match entry {
                Logged::Line(line) => {
                    let _ = writeln!(sink, "{line}");
                    let _ = sink.flush();
                }
                Logged::Finish(done) => {
                    let _ = done.send(());
                }
            }
        }
    });
    log
}

/// Waits until everything logged so far is written, two seconds at most.
fn finish_log(log: &mpsc::Sender<Logged>) {
    let (done, written) = mpsc::channel();
    if log.send(Logged::Finish(done)).is_ok() {
        let _ = written.recv_timeout(Duration::from_secs(2));
    }
}

/// What `COMPANIONS_DEBUG_POWER` pretends.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Pretend {
    Mains,
    Battery,
    Saver,
    DisplayOff,
}

impl Pretend {
    fn parse(text: &str) -> Option<Pretend> {
        match text.trim().to_ascii_lowercase().as_str() {
            "mains" => Some(Pretend::Mains),
            "battery" => Some(Pretend::Battery),
            "saver" => Some(Pretend::Saver),
            "display-off" => Some(Pretend::DisplayOff),
            _ => None,
        }
    }
}

#[derive(Clone, Debug)]
enum PowerDebug {
    Always(Pretend),
    /// While this file exists, what its text says.
    File(PathBuf),
}

/// How the pages pace their frames (app/pacing.js): plugged in, on battery, or saving energy
/// (battery saver or energy saver, plugged in or not).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PowerMode {
    #[default]
    Mains,
    Battery,
    Saver,
}

/// What is going on at the moment, for the updater: it installs only while nobody is there.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Moment {
    /// Time since the last keyboard or mouse input anywhere (the test switches apply).
    pub idle_ms: u64,
    /// Something fills a monitor (a video, a game, a presentation).
    pub full_screen: bool,
    /// The companions stay over full-screen apps ("Show over full-screen apps"), so full screen
    /// doesn't hide them.
    pub over_full_screen: bool,
    /// The tray's Pause is on.
    pub paused: bool,
    /// The session is locked (an app started now wouldn't know).
    pub locked: bool,
    /// The computer is going to sleep or waking up.
    pub asleep: bool,
}

/// How often spots inside apps are looked for: never while nobody is on screen or everything
/// is paused (the tray, a locked screen, sleep, the display off), less often on battery.
fn apps_pace(nobody: bool, paused: bool, mode: PowerMode) -> AppsPace {
    if nobody || paused {
        return AppsPace::Off;
    }
    match mode {
        PowerMode::Mains => AppsPace::Mains,
        PowerMode::Battery => AppsPace::Battery,
        PowerMode::Saver => AppsPace::Saver,
    }
}

/// `COMPANIONS_DEBUG_APPS`: `0`, `false` or `off` for none, a list of parts for those, else all.
fn app_parts(value: &str) -> Option<AppParts> {
    let words: Vec<String> = value.split(',').map(|w| w.trim().to_ascii_lowercase()).filter(|w| !w.is_empty()).collect();
    if words.iter().any(|w| w == "0" || w == "false" || w == "off") {
        return None;
    }
    let has = |name: &str| words.iter().any(|w| w == name);
    if !["desktop", "taskbar", "controls", "edges", "text"].iter().any(|p| has(p)) {
        return Some(AppParts::ALL);
    }
    Some(AppParts { desktop: has("desktop"), taskbar: has("taskbar"), controls: has("controls"), edges: has("edges"), text: has("text") })
}

impl PowerMode {
    fn of(power: Power, pretend: Option<Pretend>) -> PowerMode {
        match pretend {
            Some(Pretend::Mains) => PowerMode::Mains,
            Some(Pretend::Battery) => PowerMode::Battery,
            Some(Pretend::Saver) => PowerMode::Saver,
            _ if power.battery_saver => PowerMode::Saver,
            _ if power.on_battery => PowerMode::Battery,
            _ => PowerMode::Mains,
        }
    }
}

impl Config {
    pub fn from_env() -> Self {
        let var = |name: &str| std::env::var(name).ok().filter(|v| !v.trim().is_empty());
        let flags: Vec<String> = var("COMPANIONS_DEBUG")
            .map(|v| v.split(',').map(|f| f.trim().to_ascii_lowercase()).collect())
            .unwrap_or_default();
        let logging = flags.iter().any(|f| f == "log" || f == "1" || f == "true");
        let log = logging.then(|| {
            let sink: Box<dyn Write + Send> = match var("COMPANIONS_DEBUG_LOG") {
                Some(path) => match std::fs::OpenOptions::new().create(true).append(true).open(&path) {
                    Ok(file) => Box::new(file),
                    Err(e) => {
                        crate::complain(std::io::stderr(), format_args!("cannot open debug log {path}: {e}; logging to stdout"));
                        Box::new(std::io::stdout())
                    }
                },
                None => Box::new(std::io::stdout()),
            };
            write_log(sink)
        });
        let companions = var("COMPANIONS_DEBUG_COMPANIONS").map(|v| {
            v.split(';')
                .map(|monitor| {
                    monitor.split(',').map(|id| id.trim().to_string()).filter(|id| !id.is_empty()).collect()
                })
                .collect()
        });
        let poll = Duration::from_millis(var("COMPANIONS_POLL_MS").and_then(|v| v.parse::<u64>().ok()).unwrap_or(8).clamp(1, 100));
        let inset = var("COMPANIONS_INSET").and_then(|v| v.parse::<i32>().ok()).unwrap_or(INSET).clamp(0, 8);
        let fps = var("COMPANIONS_DEBUG_FPS").and_then(|v| v.parse().ok()).filter(|f| (1..=240).contains(f));
        let split = var("COMPANIONS_DEBUG_SPLIT").map(|v| match v.trim() {
            "1" | "true" => Split::Always,
            path => Split::WhileExists(PathBuf::from(path)),
        });
        let wander_every = var("COMPANIONS_DEBUG_WANDER")
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|s| s.is_finite() && *s >= 1.0)
            .map_or(WANDER_EVERY, Duration::from_secs_f64);
        let power = var("COMPANIONS_DEBUG_POWER").map(|v| match Pretend::parse(&v) {
            Some(pretend) => PowerDebug::Always(pretend),
            None => PowerDebug::File(PathBuf::from(v.trim())),
        });
        let apps = match var("COMPANIONS_DEBUG_APPS") {
            None => Some(AppParts::ALL),
            Some(v) => app_parts(&v),
        };
        let flag = |name: &str| flags.iter().any(|f| f == name);
        Config {
            log,
            freeze: flag("freeze"),
            awake: flag("awake"),
            away: flag("away"),
            behind: flag("behind"),
            companions,
            poll,
            inset,
            fps,
            split,
            wander_every,
            power,
            apps,
        }
    }

    /// The debug switch's parts: all of them, none (`0`, `false`, `off`) or those listed.
    fn apps_parts(&self) -> Option<AppParts> {
        self.apps
    }

    fn pretend_now(&self) -> Option<Pretend> {
        match &self.power {
            None => None,
            Some(PowerDebug::Always(pretend)) => Some(*pretend),
            Some(PowerDebug::File(path)) => std::fs::read_to_string(path).ok().and_then(|text| Pretend::parse(&text)),
        }
    }

    fn split_now(&self) -> Option<Halves> {
        match &self.split {
            None => None,
            Some(Split::Always) => Some(Halves::Both),
            Some(Split::WhileExists(path)) => match std::fs::read_to_string(path) {
                Ok(text) => Some(match text.trim() {
                    "left" => Halves::Left,
                    "right" => Halves::Right,
                    _ => Halves::Both,
                }),
                Err(_) => None,
            },
        }
    }
}

// ---------- what pages send and get ----------

/// The global cursor in physical virtual-desktop pixels, and whether any mouse button is down.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Pointer {
    pub x: i32,
    pub y: i32,
    pub pressed: bool,
}

/// A part of a companion that takes clicks, as the page reports it: page pixels, overlay-local.
/// Or, `exact`, a part of a thing a person can grab (runtime/things.js).
#[derive(Clone, Debug, Deserialize)]
pub struct Region {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub exact: bool,
}

/// Sent to an overlay's page over the channel it passed to `attach`. Points are in the
/// overlay's page pixels.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum HostEvent {
    Pause,
    Resume,
    /// What is on this monitor now (only sent when it changed).
    World { world: World },
    /// Time since the last input anywhere; `active`: there was input other than moving the
    /// pointer since the last one (a key or a click somewhere), which wakes sleepers. `worked`: time since the
    /// person last worked anywhere (`work::Work`).
    Idle { ms: u64, active: bool, worked: u64 },
    /// The cursor moved over this overlay while it ignores the mouse (or a companion dragged in
    /// from another monitor follows it); `pressed`: a mouse button is down (a drag, a click).
    Pointer { x: f64, y: f64, pressed: bool },
    /// The cursor went to another monitor: out of this page's reach until it comes back.
    PointerOut,
    /// The button was let go while a companion dragged in from another monitor was held here.
    PointerUp { x: f64, y: f64 },
    /// Wander off over that side of the screen, if free to go (answer with `wandered` and the same
    /// `stay`: `cast::Member::stay`).
    Wander { id: String, side: Side, stay: u64 },
    /// Comes in over that side, `at` 0..1 along it (for the top and bottom).
    Arrive { id: String, side: Side, at: f64 },
    /// Appears the runtime's usual way: turned on in the settings, tried again after an error, or its
    /// monitor went away.
    Appear { id: String },
    /// Dragged in from another monitor: held under the cursor.
    Hold { id: String, x: f64, y: f64 },
    /// Handed to another overlay: gone from here without a trace.
    Remove { id: String },
    /// Turned off in the settings: goes with a puff.
    Vanish { id: String },
    /// Another page changed a setting (`settings::store_set`).
    Stored { key: String, value: String },
    /// There is a new made companion, or one has another design now (`made.rs`): `text` is
    /// `{ "format", "version", "design" }`, `rev` the number of the change. It comes before the companion
    /// is told to appear.
    MadeSaved { id: String, rev: u64, text: String },
    /// A made companion was deleted. It comes after the companion was told to vanish.
    MadeRemoved { id: String, rev: u64 },
    /// Plugged in, on battery or saving energy: the page paces its frames for it.
    Power { mode: PowerMode },
    /// Show me (`panel::show_me`): `id` does `key` now, with the partner `with` if any; one off
    /// screen comes as a visitor, but never one of `elsewhere` (on screen on another monitor). The
    /// page answers with `shown` and the same `ticket`.
    ShowMe { ticket: u64, id: String, key: String, with: Option<String>, elsewhere: Vec<String> },
    /// Tests only (`test_commands.rs`): `id` goes to a place of its choosing on `to` now.
    Go { id: String, to: String },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayConfig {
    label: String,
    primary: bool,
    /// The overlay's size in its page pixels: the runtime's viewport.
    width: f64,
    height: f64,
    /// Desktop units per page pixel.
    unit: f64,
    /// Page pixels per logical pixel: the runtime's `pixelScale` (sizes stay logical).
    pixel_scale: f64,
    /// What is on this monitor (none before the first system snapshot, and on systems whose
    /// layer reports nothing yet).
    world: Option<World>,
    /// Who is on this monitor.
    companions: Vec<String>,
    /// Every setting (the page's store starts from these; changes come as `Stored`).
    store: BTreeMap<String, String>,
    /// Every made companion's design (changes come as `MadeSaved` and `MadeRemoved`).
    made: made::Listing,
    /// Said once by a companion on the primary monitor at the app's first start.
    hint: Option<Hint>,
    /// Offered once by a companion on the primary monitor, a while after it appears.
    offer: Option<Offer>,
    /// Whose click opens the settings until it is switched (`desktop.clickOpens.<id>`): the
    /// companions of the first start.
    click_opens_by_default: &'static [&'static str],
    paused: bool,
    power: PowerMode,
    debug: DebugFlags,
}

/// What a companion on the primary monitor says once at the app's first start, so the settings
/// can be found: one whose click opens them says `click`; if no one's does, one says `tray`
/// (where the tray icon is). The page picks who, when the moment comes.
#[derive(Clone, Copy, Serialize)]
pub struct Hint {
    pub click: &'static str,
    pub tray: &'static str,
}

/// What a companion on the primary monitor offers once, `after_ms` after the companions appear
/// (macOS: the Accessibility permission, `macos/accessibility.rs`; none elsewhere). A click on it
/// while it says so opens the settings window at `part`. The page asks the app again when the
/// moment comes (`offer_accessibility`), so it is never said once it's no longer wanted.
#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Offer {
    pub text: &'static str,
    pub after_ms: u64,
    pub part: &'static str,
}

#[derive(Serialize)]
pub struct DebugFlags {
    log: bool,
    freeze: bool,
    fps: Option<u32>,
}

// ---------- state ----------

struct Overlay {
    label: String,
    /// The monitor it covers.
    monitor: Monitor,
    /// The window: the monitor without its uncovered bottom rows.
    area: Rect,
    native: Option<platform::Native>,
    /// Its webview was asked to use little memory (paused, hidden or nobody on it).
    memory_low: bool,
    events: Option<Channel<HostEvent>>,
    /// Its companions' parts that take clicks, in physical pixels, margin included, and the page's number for them.
    regions: Vec<Rect>,
    regions_seq: u64,
    /// The page grabbed a companion and holds pointer capture.
    captured: bool,
    /// The current press started while this overlay accepted it.
    held: bool,
    accepting: bool,
    /// Something fills this monitor (a video, a game): hidden and paused.
    fullscreen: bool,
    /// Its page's CSS pixels are device pixels (its webview draws at scale 1, see `unit`).
    device_pixels: bool,
    /// Paused for any reason, as the page was last told.
    paused: bool,
    /// The last world sent.
    world: Option<World>,
    /// The cursor feed: when it last sent, where the page last saw the cursor (and whether a
    /// button was down), and whether it was told the cursor is on another monitor.
    feed_at: Option<Instant>,
    feed_seen: Option<(i32, i32, bool)>,
    feed_out: bool,
}

impl Overlay {
    fn new(label: String, monitor: Monitor, inset: i32) -> Overlay {
        let b = monitor.bounds;
        let area = Rect::new(b.left, b.top, b.right, (b.bottom - inset).max(b.top + 1));
        Overlay {
            label,
            monitor,
            area,
            native: None,
            memory_low: false,
            events: None,
            regions: Vec::new(),
            regions_seq: 0,
            captured: false,
            held: false,
            accepting: false,
            fullscreen: false,
            device_pixels: false,
            paused: false,
            world: None,
            feed_at: None,
            feed_seen: None,
            feed_out: false,
        }
    }

    /// Desktop units per logical pixel of its monitor.
    fn scale(&self) -> f64 {
        if self.monitor.scale.is_finite() && self.monitor.scale > 0.0 { self.monitor.scale } else { 1.0 }
    }

    /// Desktop units per pixel of its page: a device pixel when the webview draws at scale 1
    /// (every art pixel then covers whole device pixels, also at 125 %), else a logical pixel.
    fn unit(&self) -> f64 {
        let dpr = if self.monitor.dpr.is_finite() && self.monitor.dpr > 0.0 { self.monitor.dpr } else { 1.0 };
        if self.device_pixels { self.scale() / dpr } else { self.scale() }
    }

    /// Device pixels per logical pixel as its page draws them: the runtime's sizes are logical
    /// and become this many page pixels (whole pixels, rounded).
    fn pixel_scale(&self) -> f64 {
        self.scale() / self.unit()
    }

    /// A desktop point in this overlay's page pixels.
    fn to_page(&self, x: i32, y: i32) -> (f64, f64) {
        let s = self.unit();
        (f64::from(x - self.area.left) / s, f64::from(y - self.area.top) / s)
    }

    fn over(&self, p: Pointer) -> bool {
        self.area.contains_point(p.x, p.y) && self.regions.iter().any(|r| r.contains_point(p.x, p.y))
    }

    /// The button went down at `p`: whether the press lands on this overlay. It does if it is (or is
    /// about to be) accepting here, and then the overlay takes the mouse until the release, whatever
    /// becomes of what was pressed: the app underneath would else get a release without a press.
    fn press(&mut self, p: Pointer) {
        self.held = !self.paused && self.area.contains_point(p.x, p.y) && (self.accepting || self.over(p));
    }

    /// The page keeps what it grabbed, or let it go. Reported after the button was released, or
    /// paused meanwhile, it must not keep accepting.
    fn capture(&mut self, active: bool, pressed: bool) {
        self.captured = active && pressed && !self.paused;
    }

    /// Paused, it forgets the button: the release goes to whatever is there then.
    fn set_paused(&mut self, paused: bool) {
        self.paused = paused;
        if paused {
            self.held = false;
            self.captured = false;
        }
    }

    /// Whether the mouse is this overlay's now, else it goes to what is underneath.
    fn takes(&self, pointer: Option<Pointer>) -> bool {
        !self.paused && pointer.is_some_and(|p| self.over(p) || (p.pressed && (self.held || self.captured)))
    }

    /// Full screen on its monitor hides and pauses it, unless the overlays stay over full-screen
    /// apps (`over`, the setting `OVER_FULL_SCREEN`).
    fn hidden(&self, over: bool) -> bool {
        self.fullscreen && !over
    }

    fn send(&self, event: HostEvent) {
        if let Some(events) = &self.events {
            let _ = events.send(event);
        }
    }

    fn to_physical(&self, r: &Region) -> Option<Rect> {
        let values = [r.x, r.y, r.width, r.height];
        if values.iter().any(|v| !v.is_finite()) || r.width <= 0.0 || r.height <= 0.0 {
            return None;
        }
        let s = self.unit();
        if r.exact {
            // Never larger than the page has it: what is taken here and not there is a click lost to
            // the app underneath. (Empty when no whole pixel is in it.)
            let inner = Rect::new(
                self.area.left + (r.x * s).ceil() as i32,
                self.area.top + (r.y * s).ceil() as i32,
                self.area.left + ((r.x + r.width) * s).floor() as i32,
                self.area.top + ((r.y + r.height) * s).floor() as i32,
            );
            return inner.intersect(&self.area);
        }
        let margin = MARGIN * self.pixel_scale();
        let rect = Rect::new(
            self.area.left + ((r.x - margin) * s).floor() as i32,
            self.area.top + ((r.y - margin) * s).floor() as i32,
            self.area.left + ((r.x + r.width + margin) * s).ceil() as i32,
            self.area.top + ((r.y + r.height + margin) * s).ceil() as i32,
        );
        // Clipped to the overlay: the cursor beyond it belongs to the next one.
        rect.intersect(&self.area)
    }
}

/// Why everything is paused. The tray's Pause is the user's choice and wins: unlocking or
/// waking never undoes it.
#[derive(Clone, Copy, Debug, Default, Serialize)]
struct Pause {
    tray: bool,
    locked: bool,
    asleep: bool,
    /// The display is off (or `COMPANIONS_DEBUG_POWER` pretends so).
    display: bool,
}

impl Pause {
    fn any(&self) -> bool {
        self.tray || self.locked || self.asleep || self.display
    }
}

/// The power as the system reports it, what the debug switch pretends, and the mode the pages
/// were told.
#[derive(Debug, Default)]
struct PowerState {
    real: Power,
    display_off: bool,
    pretend: Option<Pretend>,
    mode: PowerMode,
}

struct State {
    overlays: Vec<Overlay>,
    pause: Pause,
    pointer: Option<Pointer>,
    /// When the cursor last moved (for telling other input from pointer moves).
    moved_at: Instant,
    work: work::Work,
    cast: Cast,
    rng: Rng,
    /// The latest system snapshot as the overlays see it (the debug split applied).
    snapshot: Option<Arc<Snapshot>>,
    /// The monitors the overlays are built for, in overlay order.
    monitors: Vec<Monitor>,
    /// The debug split, when on.
    split: Option<Halves>,
    /// A rebuild of the overlays waits for the main thread.
    rebuild: bool,
    next_label: u32,
    drag: Option<transfer::Drag>,
    on_top: desktop::OnTop,
    /// The first-start hint, until the primary overlay's page takes it.
    hint: Option<Hint>,
    /// The offer, until the primary overlay's page takes it.
    offer: Option<Offer>,
    power: PowerState,
    /// The setting "Show over full-screen apps" (`OVER_FULL_SCREEN`).
    over_full_screen: bool,
    /// Show me's waiting for their page's answer: the ticket, the overlay playing it and where the
    /// answer goes; and the last ticket given.
    shows: BTreeMap<u64, (String, mpsc::Sender<Shown>)>,
    show_tickets: u64,
}

pub struct Overlays {
    shared: Arc<Shared>,
}

struct Shared {
    config: Config,
    started: Instant,
    state: Mutex<State>,
    /// How often spots inside apps are looked for (`apps_pace`) and where companions may go (the
    /// user's switches, `set_places`), shared with the finder.
    apps: AppsControl,
    /// Quitting: the cursor tracker and the tick stop.
    stopping: AtomicBool,
}

/// An overlay whose window must catch up with a new decision. The decision is recorded under
/// the state lock (`platform::want_click_through`); syncing the window may wait on the UI thread,
/// so it happens after the lock is released, and a late sync still applies the latest decision.
type Switch = platform::Native;

impl Overlays {
    pub fn new(config: Config) -> Self {
        let mut rng = Rng::from_clock();
        let cast = Cast::new(&[], &[], config.wander_every, Instant::now(), &mut rng);
        // Until the session watcher reports it (it does right away on Windows).
        let real = crate::system::power();
        let pretend = config.pretend_now();
        let power = PowerState { real, display_off: false, pretend, mode: PowerMode::of(real, pretend) };
        let state = State {
            overlays: Vec::new(),
            pause: Pause { display: pretend == Some(Pretend::DisplayOff), ..Pause::default() },
            pointer: None,
            moved_at: Instant::now(),
            work: work::Work::new(Instant::now()),
            cast,
            rng,
            snapshot: None,
            monitors: Vec::new(),
            split: config.split_now(),
            rebuild: false,
            next_label: 0,
            drag: None,
            on_top: desktop::OnTop::default(),
            hint: None,
            offer: None,
            power,
            over_full_screen: over_full_screen(None),
            shows: BTreeMap::new(),
            show_tickets: 0,
        };
        let shared = Shared {
            config,
            started: Instant::now(),
            state: Mutex::new(state),
            apps: AppsControl::default(),
            stopping: AtomicBool::new(false),
        };
        Overlays { shared: Arc::new(shared) }
    }

    /// A line for a companion on the primary monitor to say once, when its page starts.
    pub fn offer_hint(&self, hint: Hint) {
        self.shared.lock().hint = Some(hint);
    }

    /// Something for a companion on the primary monitor to offer once, a while after its page
    /// starts (`Offer`).
    #[cfg(target_os = "macos")]
    pub fn offer_once(&self, offer: Offer) {
        self.shared.lock().offer = Some(offer);
    }

    /// Whether `label` is one of the overlays' windows.
    pub fn is_overlay(&self, label: &str) -> bool {
        self.shared.lock().overlays.iter().any(|o| o.label == label)
    }

    /// Who is on screen, on any monitor.
    pub fn cast(&self) -> Vec<String> {
        self.shared.lock().cast.ids()
    }

    /// A setting changed on the page `from`: every other overlay's page applies it, and the
    /// overlays follow "Show over full-screen apps" themselves.
    pub fn stored(&self, from: &str, key: &str, value: &str) {
        {
            let st = self.shared.lock();
            for o in st.overlays.iter().filter(|o| o.label != from) {
                o.send(HostEvent::Stored { key: key.to_string(), value: value.to_string() });
            }
        }
        if key == OVER_FULL_SCREEN {
            self.set_over_full_screen(over_full_screen(Some(value)));
        }
    }

    /// A made companion is there or has a new design: every overlay's page gets it (`text` as in
    /// `HostEvent::MadeSaved`). The caller holds `Made::hold`, so nobody asks for it to appear before.
    /// One that had stopped with an error gets another try with its new design.
    pub fn made_saved(&self, id: &str, rev: u64, text: &str) {
        let mut st = self.shared.lock();
        for o in &st.overlays {
            o.send(HostEvent::MadeSaved { id: id.to_string(), rev, text: text.to_string() });
        }
        try_again(&self.shared, &mut st, id);
    }

    /// Who stopped with an error and wasn't tried again since, for the settings window.
    pub fn failures(&self) -> Vec<Failed> {
        let st = self.shared.lock();
        st.cast.members.iter().filter_map(|m| Some(Failed { id: m.id.clone(), failure: m.failed.clone()? })).collect()
    }

    /// A made companion is gone for every overlay's page. It has left the screen before.
    pub fn made_removed(&self, id: &str, rev: u64) {
        for o in &self.shared.lock().overlays {
            o.send(HostEvent::MadeRemoved { id: id.to_string(), rev });
        }
    }

    /// "Show over full-screen apps" switched: every overlay at once, hidden and paused or shown
    /// again where something is full screen (on macOS also joining full-screen Spaces or not).
    pub fn set_over_full_screen(&self, on: bool) {
        let (switches, shows) = {
            let mut st = self.shared.lock();
            if st.over_full_screen == on {
                return;
            }
            st.over_full_screen = on;
            // macOS: the Spaces. Under the lock, so the latest decision is the one applied (it
            // never waits for the main thread).
            #[cfg(target_os = "macos")]
            for native in st.overlays.iter().filter_map(|o| o.native.as_ref()) {
                platform::over_full_screen(native, on);
            }
            let shows = self.shared.sync_pause(&mut st);
            (self.shared.reevaluate(&mut st), shows)
        };
        self.shared.log(json!({ "kind": "over_full_screen", "on": on }));
        apply(switches);
        desktop::show(shows);
    }

    /// Turned on or off in the settings. On: it appears on the primary monitor the runtime's usual
    /// way (an overlay that isn't up yet gets it when its page starts). Off: it goes with a puff
    /// from whichever monitor it is on, even on its way to another. On for one that is in the cast but
    /// stopped with an error: it appears again where it was. `then` gets who is on screen
    /// now, still under the lock, so changes made at the same time are saved and announced in the
    /// order they happened.
    pub fn set_on_screen(&self, id: &str, on: bool, then: impl FnOnce(&[String])) {
        let mut st = self.shared.lock();
        let State { cast, overlays, monitors, rng, drag, .. } = &mut *st;
        if on {
            let primary = monitors.first().map(|m| m.id.clone()).unwrap_or_default();
            if cast.add(id, &primary, Instant::now(), rng) {
                if let Some(o) = overlays.iter().find(|o| o.monitor.id == primary) {
                    o.send(HostEvent::Appear { id: id.to_string() });
                }
                self.shared.log(json!({ "kind": "membership", "id": id, "on": true, "monitor": primary }));
            } else {
                try_again(&self.shared, &mut st, id);
            }
        } else if let Some(m) = cast.remove(id) {
            if drag.as_ref().is_some_and(|d| d.id == id) {
                *drag = None;
            }
            if let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) {
                o.send(HostEvent::Vanish { id: id.to_string() });
            }
            self.shared.log(json!({ "kind": "membership", "id": id, "on": false, "monitor": m.monitor }));
        }
        then(&st.cast.ids());
    }

    /// Show me from the settings window: `id` does `key` now on the overlay that has it (or its
    /// partner `with`), else on the primary, where it visits (`Cast::show_place`); a partner on
    /// screen on another monitor comes over first (a puff there, a puff here: who is on screen
    /// stays the same, only where). The receiver gets the page's answer once it's over, at once
    /// when that overlay is paused. Err when it isn't ready or the partner is busy moving. A
    /// request that doesn't play moves nobody (`stage`).
    pub fn show_me(&self, id: &str, key: &str, with: Option<&str>) -> Result<mpsc::Receiver<Shown>, String> {
        let mut st = self.shared.lock();
        let State { cast, overlays, monitors, drag, shows, show_tickets, .. } = &mut *st;
        let primary = monitors.first().map(|m| m.id.clone()).unwrap_or_default();
        let place = cast.show_place(id, with, &primary);
        let dragged = drag.as_ref().map(|d| d.id.as_str());
        let (answer, receiver) = mpsc::channel();
        let Some(o) = stage(cast, overlays, dragged, &place, with)? else {
            let _ = answer.send(Shown { played: false, reason: Some("paused".into()) });
            self.shared.log(json!({ "kind": "show_me", "id": id, "key": key, "with": with, "refused": "paused" }));
            return Ok(receiver);
        };
        let elsewhere: Vec<String> = cast.members.iter().filter(|m| m.monitor != place.monitor).map(|m| m.id.clone()).collect();
        *show_tickets += 1;
        let ticket = *show_tickets;
        shows.insert(ticket, (o.label.clone(), answer));
        o.send(HostEvent::ShowMe { ticket, id: id.to_string(), key: key.to_string(), with: with.map(String::from), elsewhere });
        self.shared.log(json!({ "kind": "show_me", "id": id, "key": key, "with": with, "overlay": o.label, "ticket": ticket,
            "partner_from": place.partner_from }));
        Ok(receiver)
    }

    /// Tests only (`test_commands.rs`): `id` goes to a place of its choosing on `to` now, on the
    /// overlay that has it.
    pub fn go(&self, id: &str, to: &str) -> Result<(), String> {
        let st = self.shared.lock();
        let monitor = &st.cast.get(id).ok_or_else(|| format!("{id} is not on screen"))?.monitor;
        let overlay = st.overlays.iter().find(|o| &o.monitor.id == monitor && o.events.is_some()).ok_or("no overlay is ready for it")?;
        overlay.send(HostEvent::Go { id: id.to_string(), to: to.to_string() });
        Ok(())
    }

    /// The user's switches for where companions go (`places::rules`): the finder follows them at
    /// once, and every snapshot from then on (so every overlay's world) keeps only what they
    /// allow. Set at start, before the watcher, and whenever one of them changes.
    pub fn set_places(&self, rules: SpotRules) {
        let logged = json!({ "kind": "places", "rules": rules });
        if self.shared.apps.set_rules(rules) {
            self.shared.log(logged);
        }
    }

    pub fn logging(&self) -> bool {
        self.shared.logging()
    }

    /// `COMPANIONS_DEBUG=behind`: nothing of the app comes to the front or takes the keyboard. The
    /// settings window opens behind all others, and no question of ours or the system's is asked.
    pub fn stays_behind(&self) -> bool {
        self.shared.config.behind
    }

    /// Brings an ordinary window of ours in front of the other apps', minimized or not, without the keyboard:
    /// whoever types goes on where they are, also in that window. Someone in a full-screen app isn't pulled out
    /// of it: the window is right behind that then (macOS: in front on its own Space). Main thread only.
    pub fn raise_quietly(&self, window: &WebviewWindow) {
        let behind = self.shared.lock().snapshot.as_ref().and_then(|s| s.full_screen_in_use());
        platform::raise_quietly(window, behind);
    }

    /// Quitting: the cursor tracker and the once-a-second tick stop.
    pub fn stop(&self) {
        self.shared.stopping.store(true, Ordering::SeqCst);
    }

    /// The debug log (when `COMPANIONS_DEBUG=log`), for the rest of the app.
    pub fn logger(&self) -> Arc<dyn Fn(Value) + Send + Sync> {
        let shared = Arc::clone(&self.shared);
        Arc::new(move |entry| shared.log(entry))
    }

    /// Quitting: the debug log's last lines are written before the app is gone.
    pub fn finish_log(&self) {
        if let Some(log) = &self.shared.config.log {
            finish_log(log);
        }
    }

    /// The tray's Pause: hides the companions and makes every overlay click-through until Resume.
    pub fn set_paused(&self, paused: bool) {
        let (switches, shows) = {
            let mut st = self.shared.lock();
            st.pause.tray = paused;
            let shows = self.shared.sync_pause(&mut st);
            (self.shared.reevaluate(&mut st), shows)
        };
        self.shared.log(json!({ "kind": "paused", "paused": paused }));
        apply(switches);
        desktop::show(shows);
    }

    pub fn is_paused(&self) -> bool {
        self.shared.lock().pause.tray
    }

    /// What is going on now, for the updater's quiet moment (`updater::is_quiet`).
    pub fn moment(&self) -> Moment {
        let idle_ms = self.shared.idle_ms();
        let st = self.shared.lock();
        Moment {
            idle_ms,
            full_screen: st.overlays.iter().any(|o| o.fullscreen),
            over_full_screen: st.over_full_screen,
            paused: st.pause.tray,
            locked: st.pause.locked,
            asleep: st.pause.asleep,
        }
    }

    /// The session was locked or unlocked, or the computer sleeps or woke. Coming back, the
    /// overlays first get a fresh look at the desktop, then resume (unless the tray paused them).
    pub fn session(&self, app: &AppHandle, event: SessionEvent) {
        self.shared.log(json!({ "kind": "session", "event": event }));
        let resuming = matches!(event, SessionEvent::Unlocked | SessionEvent::Resumed | SessionEvent::DisplayOn);
        if resuming {
            self.snapshot(app, crate::system::snapshot());
        }
        let (switches, shows) = {
            let mut st = self.shared.lock();
            match event {
                SessionEvent::Locked => st.pause.locked = true,
                SessionEvent::Unlocked => st.pause.locked = false,
                SessionEvent::Suspended => st.pause.asleep = true,
                SessionEvent::Resumed => st.pause.asleep = false,
                SessionEvent::Power(power) => st.power.real = power,
                SessionEvent::DisplayOff => st.power.display_off = true,
                SessionEvent::DisplayOn => st.power.display_off = false,
            }
            self.shared.sync_power(&mut st);
            let shows = self.shared.sync_pause(&mut st);
            (self.shared.reevaluate(&mut st), shows)
        };
        apply(switches);
        desktop::show(shows);
    }

    /// A new look at the desktop (from the system watcher, or fresh after waking).
    pub fn snapshot(&self, app: &AppHandle, snapshot: Snapshot) {
        desktop::on_snapshot(&self.shared, app, snapshot);
    }

    /// About once a second: the idle time for every page, wandering, and the debug split and
    /// power switches.
    pub fn every_second(&self, app: &AppHandle) {
        if let Some(stats) = crate::system::take_apps_stats() {
            self.shared.log(stats);
        }
        let ms = self.shared.idle_ms();
        let (typed, presses) = (crate::system::typed_ms(), crate::system::presses());
        let split = self.shared.config.split_now();
        let (split_changed, memory) = {
            let mut st = self.shared.lock();
            let active = ms < 1000 && st.moved_at.elapsed() > Duration::from_millis(1100);
            let now = Instant::now();
            if let Some(age) = typed {
                st.work.typed(Duration::from_millis(age), now);
            }
            if let Some((count, age)) = presses {
                st.work.presses(count, Duration::from_millis(age), now);
            }
            let worked = if self.shared.config.away { AWAY_MS } else { st.work.since(now).as_millis() as u64 };
            for o in st.overlays.iter().filter(|o| !o.paused) {
                o.send(HostEvent::Idle { ms, active, worked });
            }
            transfer::wander(&self.shared, &mut st);
            self.shared.sync_apps(&st);
            let memory = self.shared.sync_memory(&mut st);
            (std::mem::replace(&mut st.split, split) != split, memory)
        };
        for (label, low) in memory {
            if let Some(window) = app.get_webview_window(&label) {
                platform::memory_low(&window, low);
            }
        }
        if self.shared.config.power.is_some() {
            let pretend = self.shared.config.pretend_now();
            let (switches, shows) = {
                let mut st = self.shared.lock();
                if st.power.pretend == pretend {
                    (Vec::new(), Vec::new())
                } else {
                    st.power.pretend = pretend;
                    self.shared.sync_power(&mut st);
                    let shows = self.shared.sync_pause(&mut st);
                    (self.shared.reevaluate(&mut st), shows)
                }
            };
            apply(switches);
            desktop::show(shows);
        }
        if split_changed {
            self.shared.log(json!({ "kind": "split", "halves": split }));
            self.snapshot(app, crate::system::snapshot());
        }
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, State> {
        // A panic elsewhere must not leave the overlays stuck: keep using the state.
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn logging(&self) -> bool {
        self.config.log.is_some()
    }

    /// Time since the last input anywhere, as the pages hear it (`awake` and `away` apply).
    fn idle_ms(&self) -> u64 {
        match (self.config.awake, self.config.away) {
            (true, _) => 0,
            (false, true) => AWAY_MS,
            (false, false) => crate::system::idle_ms(),
        }
    }

    fn log(&self, mut entry: Value) {
        let Some(log) = &self.config.log else { return };
        if let Value::Object(map) = &mut entry {
            map.insert("t".into(), json!(self.started.elapsed().as_secs_f64() * 1000.0));
            map.insert("qpc".into(), json!(platform::timestamp()));
        }
        let _ = log.send(Logged::Line(entry.to_string()));
    }

    /// Webviews with nothing to show (paused, hidden by full screen, nobody on the monitor) are
    /// asked to use little memory, the others to use what they need; returns the ones to tell
    /// (by label, once their window is up).
    fn sync_memory(&self, st: &mut State) -> Vec<(String, bool)> {
        let mut changes = Vec::new();
        for o in st.overlays.iter_mut() {
            let low = o.paused || st.cast.on(&o.monitor.id).is_empty();
            if low == o.memory_low || o.native.is_none() {
                continue;
            }
            o.memory_low = low;
            changes.push((o.label.clone(), low));
            self.log(json!({ "kind": "memory", "overlay": o.label, "low": low }));
        }
        changes
    }

    /// The power mode every page paces its frames by, and the display pause, from the system's
    /// state and the debug switch. Tells the pages when the mode changed; call `sync_pause` next.
    fn sync_power(&self, st: &mut State) {
        let p = &mut st.power;
        st.pause.display = p.display_off || p.pretend == Some(Pretend::DisplayOff);
        let mode = PowerMode::of(p.real, p.pretend);
        if mode == p.mode {
            return;
        }
        p.mode = mode;
        for o in &st.overlays {
            o.send(HostEvent::Power { mode });
        }
        self.log(json!({ "kind": "power", "mode": mode, "real": p.real, "pretend": p.pretend, "display_off": p.display_off }));
    }

    /// Spots inside apps are looked for only while someone is on screen and nothing pauses
    /// them, less often on battery: the finder hears it at once.
    fn sync_apps(&self, st: &State) {
        let pace = apps_pace(st.cast.ids().is_empty(), st.pause.any(), st.power.mode);
        if self.apps.set_pace(pace) {
            self.log(json!({ "kind": "apps", "pace": pace }));
        }
    }

    /// Tells every page whether it is paused now (the tray, the session, the display, full
    /// screen on its monitor unless the overlays stay over it); returns the windows to hide or
    /// show (full screen hides the window itself).
    fn sync_pause(&self, st: &mut State) -> Vec<desktop::Show> {
        self.sync_apps(st);
        let any = st.pause.any();
        let over = st.over_full_screen;
        let mut shows = Vec::new();
        for o in st.overlays.iter_mut() {
            let hidden = o.hidden(over);
            let paused = any || hidden;
            if paused != o.paused {
                o.set_paused(paused);
                o.send(if paused { HostEvent::Pause } else { HostEvent::Resume });
                o.feed_at = None;
                o.feed_seen = None;
                o.feed_out = false;
            }
            if let Some(native) = &o.native {
                if platform::want_shown(native, !hidden) {
                    shows.push(desktop::Show { native: native.clone(), shown: !hidden });
                }
            }
        }
        shows
    }

    /// The tracker saw the cursor or a button change.
    fn track(&self, p: Pointer) -> Vec<Switch> {
        let mut st = self.lock();
        let old = st.pointer;
        let press = p.pressed && !old.is_some_and(|o| o.pressed);
        let release = !p.pressed && old.is_some_and(|o| o.pressed);
        if old.is_none_or(|o| (o.x, o.y) != (p.x, p.y)) {
            st.moved_at = Instant::now();
        }
        st.pointer = Some(p);
        for o in st.overlays.iter_mut() {
            if press {
                o.press(p);
            }
            if !p.pressed {
                o.held = false;
                o.captured = false;
            }
        }
        if press {
            let ours = st.overlays.iter().any(|o| o.held);
            st.work.pressed(ours, Instant::now());
        }
        if release {
            st.work.released(Instant::now());
        }
        let switches = self.reevaluate(&mut st);
        if press && self.logging() {
            let on: Vec<&str> = st.overlays.iter().filter(|o| o.held).map(|o| o.label.as_str()).collect();
            self.log(json!({ "kind": "press", "x": p.x, "y": p.y, "accepted_by": on }));
        }
        transfer::follow(self, &mut st, p, release);
        self.feed(&mut st);
        switches
    }

    /// Between cursor changes: moves held back by the feed's pace go out now. And where the system knows
    /// only of input as a whole (`system::typed_ms`), it is asked every time: soon it can't be told any more
    /// from a move.
    fn tick(&self) {
        let mut st = self.lock();
        if cfg!(windows) {
            let (now, moved_at) = (Instant::now(), st.moved_at);
            st.work.any(Duration::from_millis(crate::system::idle_ms()), moved_at, now);
        }
        self.feed(&mut st);
    }

    /// The cursor as `pointer` events for the page under it, while that page can't see the
    /// mouse itself (its overlay ignores it), at most every FEED_EVERY and only when it moved or a
    /// button went down or up; the pages of the other monitors hear once that it's gone
    /// (`pointerOut`). A companion dragged in from another monitor follows it once a frame instead.
    fn feed(&self, st: &mut State) {
        let Some(p) = st.pointer else { return };
        let host = transfer::drag_host(st);
        let now = Instant::now();
        for o in st.overlays.iter_mut() {
            if o.paused || o.events.is_none() {
                continue;
            }
            let hosting = host.as_deref() == Some(o.label.as_str());
            if !hosting && o.accepting {
                continue; // the page sees the mouse itself
            }
            if !hosting && !o.monitor.bounds.contains_point(p.x, p.y) {
                if !o.feed_out {
                    o.feed_out = true;
                    o.feed_seen = None;
                    o.send(HostEvent::PointerOut);
                }
                continue;
            }
            if o.feed_seen == Some((p.x, p.y, p.pressed)) {
                continue;
            }
            let every = if hosting { DRAG_FEED_EVERY } else { FEED_EVERY };
            if o.feed_at.is_some_and(|t| now < t + every) {
                continue; // a later tick sends where it is then
            }
            o.feed_at = Some(now);
            o.feed_seen = Some((p.x, p.y, p.pressed));
            o.feed_out = false;
            let (x, y) = o.to_page(p.x, p.y);
            o.send(HostEvent::Pointer { x, y, pressed: p.pressed });
        }
    }

    /// Decide every overlay's acceptance from the last known pointer; returns the switches.
    fn reevaluate(&self, st: &mut State) -> Vec<Switch> {
        let mut switches = Vec::new();
        let pointer = st.pointer;
        for o in st.overlays.iter_mut() {
            let Some(native) = &o.native else { continue };
            let want = o.takes(pointer);
            if want != o.accepting {
                o.accepting = want;
                platform::want_click_through(native, !want);
                switches.push(native.clone());
                if !want {
                    // The page saw the cursor up to here itself.
                    o.feed_seen = pointer.map(|p| (p.x, p.y, p.pressed));
                }
                if self.logging() {
                    let (x, y) = pointer.map_or((0, 0), |p| (p.x, p.y));
                    self.log(json!({ "kind": "accept", "overlay": o.label, "accepting": want, "x": x, "y": y }));
                }
            }
        }
        switches
    }
}

fn apply(switches: Vec<Switch>) {
    for native in switches {
        platform::sync_click_through(&native);
    }
}

// ---------- the cursor tracker ----------

/// Samples the cursor every `poll` (8 ms), switches overlays on transitions and paces the
/// cursor feed. Polling rather than a low-level mouse hook: a hook makes every mouse event on
/// the system wait for this app, gets no events while an elevated window has the mouse, and the
/// feed needs a steady tick anyway.
fn start_tracker(shared: Arc<Shared>) {
    let interval = shared.config.poll;
    let polling = Arc::clone(&shared);
    let spawned = std::thread::Builder::new().name("companions-cursor".into()).spawn(move || {
        let shared = polling;
        shared.log(json!({ "kind": "tracker", "mode": "poll", "interval_ms": interval.as_millis() as u64, "thread": platform::thread_id() }));
        let (mut last, mut ticks, mut report_at) = (None, 0u64, Instant::now() + Duration::from_secs(10));
        while !shared.stopping.load(Ordering::SeqCst) {
            if let Some(p) = platform::pointer() {
                if last != Some(p) {
                    last = Some(p);
                    apply(shared.track(p));
                }
            }
            shared.tick();
            ticks += 1;
            if shared.logging() && Instant::now() >= report_at {
                report_at += Duration::from_secs(10);
                shared.log(json!({ "kind": "tracker_cpu", "ticks": ticks, "cpu_ms": platform::thread_cpu_ms() }));
            }
            std::thread::sleep(interval);
        }
    });
    if let Err(e) = spawned {
        shared.log(json!({ "kind": "error", "message": format!("cursor tracker did not start: {e}") }));
    }
}

// ---------- commands (the overlay page calls these) ----------

/// One that stopped with an error appears again on the overlay that has it, and that is forgotten.
/// Nothing for one that didn't stop.
fn try_again(shared: &Shared, st: &mut State, id: &str) {
    let State { cast, overlays, .. } = &mut *st;
    let Some(m) = cast.get_mut(id) else { return };
    if m.failed.take().is_none() {
        return;
    }
    if let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) {
        o.send(HostEvent::Appear { id: id.to_string() });
    }
    shared.log(json!({ "kind": "membership", "id": id, "again": true, "monitor": m.monitor }));
}

fn overlay_index(st: &State, label: &str) -> Result<usize, String> {
    st.overlays.iter().position(|o| o.label == label).ok_or_else(|| format!("{label} is not an overlay"))
}

/// The page is ready: it gets its monitor's world, who is on it and every setting, and passes a
/// channel for host events. The channel is in place before the settings are read, so a change
/// made meanwhile is in the copy or comes as `Stored` (or both: applying it twice is harmless).
/// No made companion comes or goes meanwhile, so the page knows everyone who is on its monitor.
#[tauri::command]
pub async fn attach(window: WebviewWindow, events: Channel<HostEvent>) -> Result<OverlayConfig, String> {
    attach_page(&Parts::of(window.app_handle()), window.label(), events)
}

/// `attach` for the page of the overlay `label`.
fn attach_page(parts: &Parts<'_>, label: &str, events: Channel<HostEvent>) -> Result<OverlayConfig, String> {
    let _still = parts.made.hold(); // before the overlays' lock (`made.rs`)
    let shared = &parts.overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    transfer::let_go(shared, &mut st, &[label.to_string()]);
    let snapshot = st.snapshot.clone();
    let State { overlays: list, cast, hint, offer, power, shows, .. } = &mut *st;
    let o = &mut list[i];
    // A (re)loaded page starts over: its first regions and their numbering are new, and anyone
    // it was asked to send away is still here.
    o.events = Some(events);
    o.regions.clear();
    o.regions_seq = 0;
    o.feed_at = None;
    o.feed_seen = None;
    o.feed_out = false;
    o.world = snapshot.as_deref().and_then(|s| desktop::world_for(o, s));
    // Show me's it was playing are over (they answer false: their senders go).
    shows.retain(|_, (label, _)| *label != o.label);
    let companions = cast.on(&o.monitor.id);
    for m in cast.members.iter_mut().filter(|m| m.monitor == o.monitor.id) {
        m.leaving = None;
        m.failed = None; // the page tries it anew, and says so if it stops again
    }
    let s = o.unit();
    let config = OverlayConfig {
        label: o.label.clone(),
        primary: o.monitor.primary,
        width: f64::from(o.area.width()) / s,
        height: f64::from(o.area.height()) / s,
        unit: s,
        pixel_scale: o.pixel_scale(),
        world: o.world.clone(),
        companions,
        store: parts.settings.values(),
        made: parts.made.shown(),
        hint: if o.monitor.primary { hint.take() } else { None },
        offer: if o.monitor.primary { offer.take() } else { None },
        click_opens_by_default: crate::cast::DEFAULT_CAST,
        paused: o.paused,
        power: power.mode,
        debug: DebugFlags { log: shared.logging(), freeze: shared.config.freeze, fps: shared.config.fps },
    };
    shared.log(json!({
        "kind": "attach", "overlay": config.label, "companions": config.companions, "paused": config.paused,
        "settings": config.store.len(), "hint": config.hint.is_some(), "offer": config.offer,
    }));
    // The world the page starts with (later ones are logged as they are sent).
    if let Some(world) = &config.world {
        shared.log(json!({ "kind": "world", "overlay": config.label, "world": world }));
    }
    Ok(config)
}

/// The page's companions moved, or look different: the parts of them that take clicks, in its page
/// pixels, several for each companion; and those of the things a person can grab.
#[tauri::command]
pub async fn set_hit_regions(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    regions: Vec<Region>,
    seq: u64,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let switches = {
        let mut st = shared.lock();
        let i = overlay_index(&st, window.label())?;
        let o = &mut st.overlays[i];
        if seq <= o.regions_seq {
            return Ok(()); // overtaken by a newer update
        }
        o.regions_seq = seq;
        o.regions = regions.iter().filter_map(|r| o.to_physical(r)).collect();
        if shared.logging() {
            // Of each companion (or thing) all its parts.
            let mut by_id: BTreeMap<&str, Vec<Rect>> = BTreeMap::new();
            for r in &regions {
                if let Some(part) = o.to_physical(r) {
                    by_id.entry(&r.id).or_default().push(part);
                }
            }
            shared.log(json!({ "kind": "regions", "overlay": o.label, "physical": o.regions, "by_id": by_id }));
        }
        shared.reevaluate(&mut st)
    };
    apply(switches);
    Ok(())
}

/// The page grabbed a companion (pointer capture started) or let it go; let go with a `companion`: that one
/// isn't held any more, whatever the button does (`transfer::captured`). Grabbed without a `companion`: a
/// thing, which stays on its monitor.
#[tauri::command]
pub async fn set_capture(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    active: bool,
    companion: Option<String>,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let switches = {
        let mut st = shared.lock();
        let pressed = st.pointer.is_some_and(|p| p.pressed);
        let i = overlay_index(&st, window.label())?;
        let o = &mut st.overlays[i];
        o.capture(active, pressed);
        if active {
            st.work.grabbed(companion.is_none());
        }
        let o = &st.overlays[i];
        let label = o.label.clone();
        shared.log(json!({ "kind": "capture", "overlay": label, "active": active, "pressed": pressed, "companion": companion }));
        let companion = companion.filter(|_| pressed || !active); // (late: only that nothing is held any more)
        transfer::captured(shared, &mut st, &label, active && pressed, companion);
        shared.reevaluate(&mut st)
    };
    apply(switches);
    Ok(())
}

/// The answer to `wander`, with its `stay`: `gone` when it went off over `side` (at `x`, page pixels,
/// along the top or bottom), else it stayed (it was busy, or something interrupted it on the way).
#[tauri::command]
pub async fn wandered(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    id: String,
    side: Side,
    gone: bool,
    x: f64,
    stay: u64,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, window.label())?;
    transfer::wandered(shared, &mut st, i, &id, transfer::Wandered { side, gone, x, stay });
    Ok(())
}

/// A companion that stopped with an error, for the settings window.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Failed {
    pub id: String,
    #[serde(flatten)]
    pub failure: Failure,
}

/// The longest error text that is kept (characters).
const MOST_TEXT: usize = 300;

/// One of the page's companions stopped with an error and is off the screen (`runtime/index.js`: the
/// guard). It stays in the cast and in the saved list, since nobody took it off, and the settings
/// window says so. `last`: the page doesn't put it on screen again before the next start.
#[tauri::command]
pub async fn failed(window: WebviewWindow, id: String, text: String, last: bool) -> Result<(), String> {
    page_failed(&Parts::of(window.app_handle()), window.label(), &id, &text, last)
}

/// `failed` from the page of the overlay `label`. News of a companion that isn't on its monitor (any
/// more), or that only visited for a Show me, counts for nothing.
fn page_failed(parts: &Parts<'_>, label: &str, id: &str, text: &str, last: bool) -> Result<(), String> {
    let shared = &parts.overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let State { overlays, cast, drag, .. } = &mut *st;
    let member = cast.get_mut(id).filter(|m| m.monitor == overlays[i].monitor.id);
    shared.log(json!({ "kind": "failed", "overlay": label, "id": id, "text": text, "last": last, "counts": member.is_some() }));
    let Some(m) = member else { return Ok(()) };
    let failure = Failure { text: text.chars().take(MOST_TEXT).collect(), last };
    m.failed = Some(failure.clone());
    if drag.as_ref().is_some_and(|d| d.id == id) {
        *drag = None;
    }
    // Under the lock, so a window that attaches now hears it or finds it in its list, or both.
    parts.panel.failed(Failed { id: id.to_string(), failure });
    Ok(())
}

/// The overlay a Show me plays on (`place`), with its partner `with` brought over to it. Only once
/// it is sure to be asked: with that overlay paused (None) or not ready, or the partner busy
/// moving or in the hand (`dragged`), everyone stays where they are.
fn stage<'a>(
    cast: &mut Cast,
    overlays: &'a [Overlay],
    dragged: Option<&str>,
    place: &ShowPlace,
    with: Option<&str>,
) -> Result<Option<&'a Overlay>, String> {
    let Some(o) = overlays.iter().find(|o| o.monitor.id == place.monitor && o.events.is_some()) else {
        return Err("no overlay is ready for it".into());
    };
    if o.paused {
        return Ok(None);
    }
    if let (Some(w), Some(from)) = (with, &place.partner_from) {
        if cast.get(w).is_some_and(|m| m.leaving.is_some()) || dragged == Some(w) {
            return Err(format!("{w} is on its way to another monitor"));
        }
        if let Some(m) = cast.get_mut(w) {
            m.moves_to(place.monitor.clone());
        }
        if let Some(left) = overlays.iter().find(|o| &o.monitor.id == from) {
            left.send(HostEvent::Vanish { id: w.to_string() });
        }
        o.send(HostEvent::Appear { id: w.to_string() });
    }
    Ok(Some(o))
}

/// What became of a Show me: whether it played, and if it didn't the page's word for why (`room`:
/// no free spot on screen for it, `paused` and others; `runtime/showme.js`), which the settings
/// window's menu says in a sentence.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Shown {
    pub played: bool,
    pub reason: Option<String>,
}

/// The page's answer to `ShowMe`. Only the overlay that was asked answers.
#[tauri::command]
pub async fn shown(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    ticket: u64,
    played: bool,
    reason: Option<String>,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let mut st = shared.lock();
    let Some((label, _)) = st.shows.get(&ticket) else { return Ok(()) };
    if *label != window.label() {
        return Err(format!("{} did not play Show me {ticket}", window.label()));
    }
    if let Some((_, answer)) = st.shows.remove(&ticket) {
        let _ = answer.send(Shown { played, reason: reason.clone() });
    }
    shared.log(json!({ "kind": "shown", "ticket": ticket, "played": played, "reason": reason, "overlay": window.label() }));
    Ok(())
}

/// Debug log entries from the page (pointer events, errors); ignored unless logging is on.
#[tauri::command]
pub async fn debug_log(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, entry: Value) -> Result<(), String> {
    let shared = &overlays.shared;
    if !shared.logging() {
        return Ok(());
    }
    let mut entry = match entry {
        Value::Object(map) => Value::Object(map),
        other => json!({ "value": other }),
    };
    entry["overlay"] = json!(window.label());
    entry.as_object_mut().map(|m| m.entry("kind").or_insert(json!("page")));
    shared.log(entry);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_quitting_app_writes_its_log_to_the_end() {
        /// Slow, like a busy disk.
        struct Slow(Arc<Mutex<String>>);
        impl Write for Slow {
            fn write(&mut self, text: &[u8]) -> std::io::Result<usize> {
                std::thread::sleep(Duration::from_millis(2));
                self.0.lock().unwrap().push_str(&String::from_utf8_lossy(text));
                Ok(text.len())
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }
        let written = Arc::new(Mutex::new(String::new()));
        let log = write_log(Box::new(Slow(Arc::clone(&written))));
        for n in 0..20 {
            log.send(Logged::Line(format!("line {n}"))).unwrap();
        }
        finish_log(&log);
        assert_eq!(written.lock().unwrap().lines().last(), Some("line 19"));
    }

    #[test]
    fn over_full_screen_follows_the_saved_value_where_the_system_has_the_switch() {
        // macOS: on until switched.
        assert!(over_full_screen_with(Some(true), None));
        assert!(!over_full_screen_with(Some(true), Some("false")));
        assert!(over_full_screen_with(Some(false), Some("true")));
        assert!(over_full_screen_with(Some(true), Some("yes")), "anything else is the default");
        // No switch (Windows for now): full screen always hides, whatever was saved.
        assert!(!over_full_screen_with(None, Some("true")));
        assert_eq!(over_full_screen(None), OVER_FULL_SCREEN_DEFAULT.unwrap_or(false));
    }

    /// A page that attaches to the overlay `label`: what it starts with, and what it hears from then on.
    fn attached(parts: &Parts<'_>, label: &str) -> (OverlayConfig, Arc<Mutex<Vec<Value>>>) {
        let heard: Arc<Mutex<Vec<Value>>> = Arc::default();
        let into = Arc::clone(&heard);
        let events = Channel::new(move |body| {
            if let tauri::ipc::InvokeResponseBody::Json(text) = body {
                into.lock().unwrap().push(serde_json::from_str(&text).unwrap());
            }
            Ok(())
        });
        (attach_page(parts, label, events).unwrap(), heard)
    }

    /// The app's parts with two monitors side by side, their overlays without pages yet, and a folder of
    /// their own.
    fn with_two_overlays(name: &str, test: impl FnOnce(&Parts<'_>)) {
        let dir = std::env::temp_dir().join(format!("companions-overlay-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let settings = crate::settings::Settings::open(&dir, crate::settings::Timing::default(), Arc::new(|_| {})).settings;
        let made = made::Made::open(&dir, Arc::new(|_| {}));
        let (overlays, panel) = (Overlays::new(Config::from_env()), crate::panel::Panel::default());
        let companions = crate::Companions(Some(vec!["bit".into()]));
        let parts = Parts { settings: &settings, overlays: &overlays, panel: &panel, made: &made, companions: &companions };
        for (n, left) in [0, 1920].into_iter().enumerate() {
            let bounds = Rect::new(left, 0, left + 1920, 1080);
            let monitor = Monitor { id: format!("display:{n}"), primary: n == 0, bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: Vec::new() };
            let mut st = overlays.shared.lock();
            st.overlays.push(Overlay::new(format!("overlay-{n}"), monitor.clone(), 1));
            st.monitors.push(monitor);
        }
        test(&parts);
        settings.close();
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A made companion's id, its whole file, and what the overlays get of it.
    const MADE: &str = "my-aaaaaaaaaaaa";
    fn whole(design: &str, notes: &str) -> String {
        format!(r#"{{"format":"companion","version":1,"design":{design},"source":"{notes}"}}"#)
    }
    fn design(design: &str) -> String {
        format!(r#"{{"format":"companion","version":1,"design":{design}}}"#)
    }
    /// Saves it on top of what is there.
    fn save(parts: &Parts<'_>, text: &str) {
        made::save(parts, MADE, text, parts.made.now(MADE).rev).unwrap();
    }
    fn remove(parts: &Parts<'_>) {
        made::delete(parts, MADE, parts.made.now(MADE).rev).unwrap();
    }
    fn bring_back(parts: &Parts<'_>) {
        made::restore(parts, MADE, parts.made.now(MADE).rev).unwrap();
    }
    const BLUE: &str = r#"{"color":"blue"}"#;
    const GREEN: &str = r#"{"color":"green"}"#;

    /// The events of these types among what a page heard.
    fn only(heard: &Mutex<Vec<Value>>, types: &[&str]) -> Vec<Value> {
        heard.lock().unwrap().iter().filter(|e| types.iter().any(|t| e["type"] == *t)).cloned().collect()
    }

    #[test]
    fn every_page_knows_a_made_companion_before_it_shows_it_and_until_it_is_gone() {
        with_two_overlays("made", knows_a_made_companion);
    }

    fn knows_a_made_companion(parts: &Parts<'_>) {
        let (id, blue, green) = (MADE, BLUE, GREEN);
        let Parts { settings, overlays, panel, .. } = parts;
        let menu = panel.listen();
        let (start, first) = attached(parts, "overlay-0");
        assert!(start.made.files.is_empty() && start.companions.is_empty());
        save(parts, &whole(blue, "1"));
        crate::panel::put_on_screen(parts, id, true, None).unwrap();

        // The second monitor's page comes later: it starts with what the first one heard.
        let (start, second) = attached(parts, "overlay-1");
        let listed = |rev: u64, its: u64, text: String| made::Listing { rev, files: vec![made::Entry { id: id.into(), rev: its, text }] };
        assert_eq!(start.made, listed(2, 1, design(blue)), "its own number, and that of putting it on screen");
        assert!(start.companions.is_empty(), "it is on the other monitor");

        save(parts, &whole(blue, "2")); // another note, the same design
        save(parts, &whole(green, "2"));
        made::delete(parts, id, 4).unwrap();
        assert!(overlays.cast().is_empty());
        made::restore(parts, id, 5).unwrap();

        // 1 saved, 2 on screen, 3 and 4 saved again, 5 deleted, 6 off the screen, 7 back, 8 on screen again.
        let saved = |rev: u64, text: String| json!({ "type": "madeSaved", "id": id, "rev": rev, "text": text });
        let removed = json!({ "type": "madeRemoved", "id": id, "rev": 5 });
        let (appear, vanish) = (json!({ "type": "appear", "id": id }), json!({ "type": "vanish", "id": id }));
        assert_eq!(*first.lock().unwrap(), [
            saved(1, design(blue)), appear.clone(),
            saved(4, design(green)),
            vanish, removed.clone(),
            saved(7, design(green)), appear,
        ]);
        assert_eq!(*second.lock().unwrap(), [saved(4, design(green)), removed.clone(), saved(7, design(green))]);
        let on_screen = |rev: u64, ids: &[&str]| json!({ "type": "cast", "rev": rev, "companions": ids });
        assert_eq!(*menu.lock().unwrap(), [
            saved(1, whole(blue, "1")), on_screen(2, &[id]),
            saved(3, whole(blue, "2")), saved(4, whole(green, "2")),
            on_screen(6, &[]), removed,
            saved(7, whole(green, "2")), on_screen(8, &[id]),
        ]);
        // A page that starts over finds it all.
        let (again, _) = attached(parts, "overlay-0");
        assert_eq!(again.made, listed(8, 7, design(green)));
        assert_eq!(again.companions, [id]);
        assert_eq!(settings.get(crate::cast::SAVED_KEY), Some(format!(r#"["{id}"]"#)));
    }

    #[test]
    fn one_that_stopped_is_reported_and_tried_again_when_asked_or_with_a_new_design() {
        with_two_overlays("failed", |parts| {
            let Parts { settings, overlays, panel, .. } = parts;
            let menu = panel.listen();
            let (_, first) = attached(parts, "overlay-0");
            let (_, second) = attached(parts, "overlay-1");
            save(parts, &whole(BLUE, ""));
            let on = |on: bool| {
                crate::panel::put_on_screen(parts, MADE, on, None).unwrap();
            };
            on(true);
            let report = |last: bool| Failed { id: MADE.into(), failure: Failure { text: "oops".into(), last } };
            let appear = json!({ "type": "appear", "id": MADE });

            // Not from a page that doesn't have it, nor about one who only visits.
            page_failed(parts, "overlay-1", MADE, "oops", false).unwrap();
            page_failed(parts, "overlay-0", "bit", "oops", false).unwrap();
            assert!(page_failed(parts, "settings", MADE, "oops", false).is_err());
            assert!(overlays.failures().is_empty() && only(&menu, &["failed"]).is_empty());

            // A window opened later finds it in its list. It is in the cast and saved all the same.
            page_failed(parts, "overlay-0", MADE, "oops", false).unwrap();
            assert_eq!(only(&menu, &["failed"]), [json!({ "type": "failed", "id": MADE, "text": "oops", "last": false })]);
            assert_eq!(overlays.failures(), [report(false)]);
            assert_eq!(overlays.cast(), [MADE]);
            assert_eq!(settings.get(crate::cast::SAVED_KEY), Some(format!(r#"["{MADE}"]"#)));

            // Asked for again: it appears where it is, once.
            assert_eq!(only(&first, &["appear"]).len(), 1);
            on(true);
            on(true);
            assert_eq!(only(&first, &["appear"]), [appear.clone(), appear.clone()]);
            assert!(overlays.failures().is_empty());

            // Another design: its page has that before it tries it.
            page_failed(parts, "overlay-0", MADE, "oops", true).unwrap();
            assert_eq!(overlays.failures(), [report(true)]);
            save(parts, &whole(BLUE, "2"));
            assert_eq!(overlays.failures(), [report(true)], "the same design would only stop again");
            save(parts, &whole(GREEN, "2"));
            let last_two: Vec<Value> = first.lock().unwrap().iter().rev().take(2).rev().cloned().collect();
            assert_eq!(last_two, [json!({ "type": "madeSaved", "id": MADE, "rev": parts.made.now(MADE).rev, "text": design(GREEN) }), appear]);
            assert!(overlays.failures().is_empty());

            // Taken off, or its page starts over: nothing is left of it.
            page_failed(parts, "overlay-0", MADE, "oops", false).unwrap();
            on(false);
            assert!(overlays.failures().is_empty());
            on(true);
            page_failed(parts, "overlay-0", MADE, "oops", false).unwrap();
            attached(parts, "overlay-0");
            assert!(overlays.failures().is_empty());
            assert!(only(&second, &["appear", "vanish"]).is_empty());
        });
    }

    #[test]
    fn an_answer_about_an_earlier_stay_on_screen_moves_nobody() {
        with_two_overlays("stays", |parts| {
            let overlays = parts.overlays;
            let (_, first) = attached(parts, "overlay-0");
            let (_, second) = attached(parts, "overlay-1");
            save(parts, &whole(BLUE, ""));
            crate::panel::put_on_screen(parts, MADE, true, None).unwrap();
            // It is asked to wander to the other monitor: the number that came with it.
            let asked = || {
                let mut st = overlays.shared.lock();
                st.cast.get_mut(MADE).unwrap().next_wander = Instant::now();
                transfer::wander(&overlays.shared, &mut st);
                assert!(st.cast.get(MADE).unwrap().leaving.is_some());
                only(&first, &["wander"]).last().unwrap()["stay"].as_u64().unwrap()
            };
            let answer = |stay: u64| {
                let gone = transfer::Wandered { side: Side::Right, gone: true, x: 1920.0, stay };
                transfer::wandered(&overlays.shared, &mut overlays.shared.lock(), 0, MADE, gone);
                overlays.shared.lock().cast.get(MADE).map(|m| m.monitor.clone())
            };
            let old = asked();
            remove(parts);
            assert_eq!(answer(old), None);
            // Back before the answer came: it is where it appeared, and only there.
            let old = {
                bring_back(parts);
                let old = asked();
                remove(parts);
                bring_back(parts);
                old
            };
            let new = asked();
            assert_ne!(old, new);
            assert_eq!(answer(old).as_deref(), Some("display:0"));
            assert!(overlays.shared.lock().cast.get(MADE).unwrap().leaving.is_some(), "it is still asked");
            assert!(only(&second, &["arrive"]).is_empty());
            assert_eq!(answer(new).as_deref(), Some("display:1"));
            assert_eq!(answer(new).as_deref(), Some("display:1"), "and an answer counts once");
            assert_eq!(only(&second, &["arrive"]).len(), 1);
        });
    }

    #[test]
    fn a_companion_its_page_let_go_is_not_carried_on() {
        with_two_overlays("dragged", |parts| {
            let shared = &parts.overlays.shared;
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            let mut st = shared.lock();
            // Pressed on the first monitor, now over the second.
            st.drag = Some(transfer::Drag { id: "bit".into(), press: "overlay-0".into(), host: "overlay-1".into() });
            transfer::captured(shared, &mut st, "overlay-0", false, Some("bit".into()));
            transfer::captured(shared, &mut st, "overlay-1", false, Some("robot".into()));
            assert!(st.drag.is_some(), "only the overlay that shows it knows, and only of that one");
            transfer::captured(shared, &mut st, "overlay-1", false, Some("bit".into()));
            assert!(st.drag.is_none());
        });
    }

    #[test]
    fn a_companion_held_over_another_monitor_is_let_go_there_when_the_page_it_was_grabbed_on_is_gone() {
        with_two_overlays("stranded", |parts| {
            let shared = &parts.overlays.shared;
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            let (_, first) = attached(parts, "overlay-0");
            let (_, second) = attached(parts, "overlay-1");
            let hold = |press: &str, host: &str| {
                let mut st = shared.lock();
                st.pointer = Some(Pointer { x: 2000, y: 300, pressed: true });
                st.drag = Some(transfer::Drag { id: "bit".into(), press: press.into(), host: host.into() });
            };
            let let_go = [json!({ "type": "pointerUp", "x": 80.0, "y": 300.0 })];
            // Grabbed on the first monitor, carried to the second: then the first one's page starts anew.
            hold("overlay-0", "overlay-1");
            let (_, first_anew) = attached(parts, "overlay-0");
            assert!(shared.lock().drag.is_none());
            assert_eq!(only(&second, &["pointerUp"]), let_go);
            // Or its monitor is gone; one of another monitor changes nothing.
            hold("overlay-0", "overlay-1");
            transfer::let_go(shared, &mut shared.lock(), &["overlay-7".into()]);
            assert!(shared.lock().drag.is_some());
            transfer::let_go(shared, &mut shared.lock(), &["overlay-0".into()]);
            assert!(shared.lock().drag.is_none());
            assert_eq!(only(&second, &["pointerUp"]).len(), 2);
            // Held where it was grabbed: that page is gone, and there is nobody else to tell.
            hold("overlay-1", "overlay-1");
            let _ = attached(parts, "overlay-1");
            assert!(shared.lock().drag.is_none());
            for page in [&first, &first_anew] {
                assert!(only(page, &["pointerUp"]).is_empty());
            }
        });
    }

    /// The first overlay's button latch: whether it takes the mouse now.
    fn takes(shared: &Shared) -> bool {
        let st = shared.lock();
        st.overlays[0].takes(st.pointer)
    }

    #[test]
    fn a_press_on_a_thing_is_this_overlays_until_the_release_and_the_next_one_is_judged_anew() {
        with_two_overlays("latch", |parts| {
            let shared = &parts.overlays.shared;
            let ball = Region { id: "ball".into(), x: 100.0, y: 100.0, width: 20.0, height: 20.0, exact: true };
            let put = |there: bool| {
                let mut st = shared.lock();
                let o = &mut st.overlays[0];
                o.regions = if there { vec![o.to_physical(&ball).unwrap()] } else { Vec::new() };
            };
            let mouse = |x: i32, y: i32, pressed: bool| {
                shared.track(Pointer { x, y, pressed });
                takes(shared)
            };
            // Beside it, at its corners, and on it.
            put(true);
            for (x, y) in [(99, 110), (120, 110), (110, 99), (110, 120), (99, 99), (120, 120)] {
                assert!(!mouse(x, y, false) && !mouse(x, y, true) && !mouse(x, y, false), "{x}, {y}");
            }
            for (x, y) in [(100, 100), (119, 119), (110, 110)] {
                assert!(mouse(x, y, false) && mouse(x, y, true) && mouse(x, y, false), "{x}, {y}");
            }
            // It is taken out of the hand, and gone: the release still comes here, the next press doesn't.
            assert!(mouse(110, 110, true));
            shared.lock().overlays[0].capture(true, true);
            put(false);
            shared.lock().overlays[0].capture(false, true);
            assert!(mouse(110, 110, true) && mouse(400, 300, true));
            assert!(!mouse(400, 300, false) && !mouse(110, 110, true));
            // A press beside it that is dragged onto it stays the app's underneath.
            put(true);
            assert!(!mouse(90, 110, false) && !mouse(90, 110, true));
            assert!(!shared.lock().overlays[0].held);
        });
    }

    #[test]
    fn a_pause_and_full_screen_forget_the_pressed_button() {
        with_two_overlays("forget", |parts| {
            let shared = &parts.overlays.shared;
            let on = Pointer { x: 110, y: 110, pressed: true };
            let up = Pointer { pressed: false, ..on };
            let ends: [(&str, fn(&mut State, bool)); 4] = [
                ("the tray", |st, on| st.pause.tray = on),
                ("locked", |st, on| st.pause.locked = on),
                ("the display", |st, on| st.pause.display = on),
                ("full screen", |st, on| st.overlays[0].fullscreen = on),
            ];
            for (how, switch) in ends {
                let mut st = shared.lock();
                st.over_full_screen = false;
                st.overlays[0].regions = vec![Rect::new(100, 100, 120, 120)];
                drop(st);
                let pause = |on: bool| {
                    let mut st = shared.lock();
                    switch(&mut st, on);
                    let _ = shared.sync_pause(&mut st);
                };
                shared.track(up);
                shared.track(on);
                shared.lock().overlays[0].capture(true, true);
                pause(true);
                assert!(!takes(shared), "{how}");
                shared.lock().overlays[0].regions.clear(); // (its page takes the thing out of the hand)
                shared.lock().overlays[0].capture(true, true); // (what was still on its way)
                pause(false);
                assert!(!takes(shared), "{how}: still down, and no longer ours");
                // Pressed while paused, where something is: the app underneath has that press, and its release.
                shared.track(up);
                pause(true);
                shared.lock().overlays[0].regions = vec![Rect::new(100, 100, 120, 120)];
                shared.track(on);
                shared.lock().overlays[0].regions.clear();
                pause(false);
                assert!(!takes(shared), "{how}: pressed meanwhile");
            }
        });
    }

    #[test]
    fn a_thing_in_the_hand_is_never_carried_to_another_monitor() {
        with_two_overlays("a-thing", |parts| {
            let shared = &parts.overlays.shared;
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            let (_, _first) = attached(parts, "overlay-0");
            let (_, second) = attached(parts, "overlay-1");
            shared.track(Pointer { x: 110, y: 110, pressed: true });
            transfer::captured(shared, &mut shared.lock(), "overlay-0", true, None);
            shared.track(Pointer { x: 2000, y: 300, pressed: true });
            shared.track(Pointer { x: 2000, y: 300, pressed: false });
            assert!(shared.lock().drag.is_none());
            assert!(only(&second, &["hold", "pointerUp"]).is_empty());
        });
    }

    #[test]
    fn full_screen_hides_an_overlay_unless_it_stays_over_it() {
        let bounds = Rect::new(0, 0, 1512, 982);
        let monitor = Monitor { id: "display:1".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 2.0, cutouts: Vec::new() };
        let mut o = Overlay::new("overlay-0".into(), monitor, 1);
        assert!(!o.hidden(false) && !o.hidden(true));
        o.fullscreen = true;
        assert!(o.hidden(false));
        assert!(!o.hidden(true));
    }

    #[test]
    fn a_show_me_that_cannot_play_moves_nobody() {
        let bounds = Rect::new(0, 0, 1000, 800);
        let monitor = |id: &str| Monitor { id: id.into(), primary: id == "a", bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: Vec::new() };
        let monitors = [monitor("a"), monitor("b")];
        let lists = [vec!["bit".to_string()], vec!["robot".to_string()]];
        let mut cast = Cast::new(&lists, &monitors, WANDER_EVERY, Instant::now(), &mut Rng::new(7));
        // Which overlays were told something, in order.
        let told = Arc::new(Mutex::new(Vec::new()));
        let mut overlays: Vec<Overlay> = (0..2)
            .map(|i| {
                let mut o = Overlay::new(format!("overlay-{i}"), monitors[i].clone(), 1);
                let told = Arc::clone(&told);
                o.events = Some(Channel::new(move |_| {
                    told.lock().unwrap().push(i);
                    Ok(())
                }));
                o
            })
            .collect();
        let place = cast.show_place("robot", Some("bit"), "a");
        assert_eq!(place, ShowPlace { monitor: "b".into(), partner_from: Some("a".into()) });
        let on = |cast: &Cast| cast.get("bit").unwrap().monitor.clone();

        overlays[1].paused = true;
        assert!(matches!(stage(&mut cast, &overlays, None, &place, Some("bit")), Ok(None)), "paused there");
        assert_eq!((on(&cast).as_str(), told.lock().unwrap().len()), ("a", 0));

        overlays[1].paused = false;
        assert!(stage(&mut cast, &overlays, Some("bit"), &place, Some("bit")).is_err(), "in the hand");
        assert_eq!((on(&cast).as_str(), told.lock().unwrap().len()), ("a", 0));

        let events = overlays[1].events.take();
        assert!(stage(&mut cast, &overlays, None, &place, Some("bit")).is_err(), "not ready there");
        assert_eq!((on(&cast).as_str(), told.lock().unwrap().len()), ("a", 0));

        overlays[1].events = events;
        let o = stage(&mut cast, &overlays, None, &place, Some("bit")).unwrap().unwrap();
        assert_eq!(o.label, "overlay-1");
        assert_eq!((on(&cast).as_str(), told.lock().unwrap().clone()), ("b", vec![0, 1]), "gone there, here now");
    }

    #[test]
    fn apps_are_looked_into_only_while_someone_watches() {
        assert_eq!(apps_pace(false, false, PowerMode::Mains), AppsPace::Mains);
        assert_eq!(apps_pace(false, false, PowerMode::Battery), AppsPace::Battery);
        assert_eq!(apps_pace(false, false, PowerMode::Saver), AppsPace::Saver);
        // Nobody on screen, or paused (the tray, locked, asleep, the display off).
        assert_eq!(apps_pace(true, false, PowerMode::Mains), AppsPace::Off);
        assert_eq!(apps_pace(false, true, PowerMode::Mains), AppsPace::Off);
    }

    #[test]
    fn the_debug_switch_turns_parts_off_or_keeps_some() {
        assert_eq!(app_parts("0"), None);
        assert_eq!(app_parts("off"), None);
        assert_eq!(app_parts("1"), Some(AppParts::ALL));
        let some = app_parts("desktop, text").unwrap();
        assert!(some.desktop && some.text && !some.taskbar && !some.controls && !some.edges);
        let inside = app_parts("controls,edges").unwrap();
        assert!(inside.controls && inside.edges && !inside.text && !inside.desktop);
    }
}
