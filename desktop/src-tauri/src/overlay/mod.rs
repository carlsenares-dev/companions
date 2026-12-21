//! One transparent, always-on-top overlay window per monitor, the click-through loop, and what
//! the overlays' pages hear from the desktop.
//!
//! Operating systems only offer click-through for a whole window, so every overlay ignores the
//! mouse except while the cursor is over one of its companions (the hit regions its page reports),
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

use crate::cast::{Cast, Rng, ShowPlace, Side, WANDER_EVERY};
use crate::geometry::Rect;
use crate::settings::Settings;
use crate::system::{AppParts, AppsControl, AppsPace, Monitor, Power, SessionEvent, Snapshot, SpotRules, World};

/// Extra room around each hit region, in logical pixels, so a companion that moved since its
/// region was reported can still be grabbed. The runtime's regions already include its own
/// 4 px grab margin; clicks inside this extra band reach the overlay but hit nothing.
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
                        eprintln!("companions: cannot open debug log {path}: {e}; logging to stdout");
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

/// A companion's hit region as the runtime reports it: page pixels, overlay-local.
#[derive(Clone, Debug, Deserialize)]
pub struct Region {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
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
    /// pointer since the last one (a key or a click somewhere), which wakes sleepers.
    Idle { ms: u64, active: bool },
    /// The cursor moved over this overlay while it ignores the mouse (or a companion dragged in
    /// from another monitor follows it); `pressed`: a mouse button is down (a drag, a click).
    Pointer { x: f64, y: f64, pressed: bool },
    /// The cursor went to another monitor: out of this page's reach until it comes back.
    PointerOut,
    /// The button was let go while a companion dragged in from another monitor was held here.
    PointerUp { x: f64, y: f64 },
    /// Wander off over that side of the screen, if free to go (answer with `wandered`).
    Wander { id: String, side: Side },
    /// Comes in over that side, `at` 0..1 along it (for the top and bottom).
    Arrive { id: String, side: Side, at: f64 },
    /// Appears the runtime's usual way: turned on in the settings, or its monitor went away.
    Appear { id: String },
    /// Dragged in from another monitor: held under the cursor.
    Hold { id: String, x: f64, y: f64 },
    /// Handed to another overlay: gone from here without a trace.
    Remove { id: String },
    /// Turned off in the settings: goes with a puff.
    Vanish { id: String },
    /// Another page changed a setting (`settings::store_set`).
    Stored { key: String, value: String },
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
    /// Hit regions in physical pixels, margin included, and the page's number for them.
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
    /// from whichever monitor it is on, even on its way to another. `then` gets who is on screen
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
        then(&cast.ids());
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
        let split = self.shared.config.split_now();
        let (split_changed, memory) = {
            let mut st = self.shared.lock();
            let active = ms < 1000 && st.moved_at.elapsed() > Duration::from_millis(1100);
            for o in st.overlays.iter().filter(|o| !o.paused) {
                o.send(HostEvent::Idle { ms, active });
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
                o.paused = paused;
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
                // The press lands on this overlay if it is (or is about to be) accepting here.
                o.held = o.area.contains_point(p.x, p.y) && (o.accepting || o.over(p));
            }
            if !p.pressed {
                o.held = false;
                o.captured = false;
            }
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

    /// Between cursor changes: moves held back by the feed's pace go out now.
    fn tick(&self) {
        let mut st = self.lock();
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
            let want = !o.paused && pointer.is_some_and(|p| o.over(p) || (p.pressed && (o.held || o.captured)));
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

fn overlay_index(st: &State, label: &str) -> Result<usize, String> {
    st.overlays.iter().position(|o| o.label == label).ok_or_else(|| format!("{label} is not an overlay"))
}

/// The page is ready: it gets its monitor's world, who is on it and every setting, and passes a
/// channel for host events. The channel is in place before the settings are read, so a change
/// made meanwhile is in the copy or comes as `Stored` (or both: applying it twice is harmless).
#[tauri::command]
pub async fn attach(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    events: Channel<HostEvent>,
) -> Result<OverlayConfig, String> {
    let shared = &overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, window.label())?;
    let snapshot = st.snapshot.clone();
    let State { overlays: list, cast, drag, hint, offer, power, shows, .. } = &mut *st;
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
    if drag.as_ref().is_some_and(|d| d.involves(&o.label)) {
        *drag = None;
    }
    // Show me's it was playing are over (they answer false: their senders go).
    shows.retain(|_, (label, _)| *label != o.label);
    let companions = cast.on(&o.monitor.id);
    for m in cast.members.iter_mut().filter(|m| m.monitor == o.monitor.id) {
        m.leaving = None;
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
        store: settings.values(),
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

/// The page's companions moved: their hit regions in its page pixels.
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
            let by_id: serde_json::Map<String, Value> =
                regions.iter().filter_map(|r| Some((r.id.clone(), json!(o.to_physical(r)?)))).collect();
            shared.log(json!({ "kind": "regions", "overlay": o.label, "physical": o.regions, "by_id": by_id }));
        }
        shared.reevaluate(&mut st)
    };
    apply(switches);
    Ok(())
}

/// The page grabbed a companion (pointer capture started) or let it go.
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
        // A capture reported after the button was already released must not keep accepting.
        o.captured = active && pressed;
        let label = o.label.clone();
        shared.log(json!({ "kind": "capture", "overlay": label, "active": active, "pressed": pressed, "companion": companion }));
        transfer::captured(shared, &mut st, &label, active && pressed, companion);
        shared.reevaluate(&mut st)
    };
    apply(switches);
    Ok(())
}

/// The answer to `wander`: `gone` when it went off over `side` (at `x`, page pixels, along the
/// top or bottom), else it stayed (it was busy, or something interrupted it on the way).
#[tauri::command]
pub async fn wandered(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    id: String,
    side: Side,
    gone: bool,
    x: f64,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, window.label())?;
    transfer::wandered(shared, &mut st, i, &id, side, gone, x);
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
            m.monitor = place.monitor.clone();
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
