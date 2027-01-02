//! One transparent, always-on-top overlay window per monitor, the click-through loop, and what
//! the overlays' pages hear from the desktop.
//!
//! Operating systems only offer click-through for a whole window, so every overlay ignores the
//! mouse except while the cursor is over one of its companions (the parts of them its page reports, for
//! as long as that page lives: `lease.rs`), and while a press that began there is held (a drag:
//! `press.rs`); a press from elsewhere that comes over one stays the app's underneath. A tracker follows
//! the global cursor and switches each overlay only on transitions. While an overlay ignores the mouse, the cursor's
//! moves over it are sent to its page (so eyes follow the pointer over other apps, and companions
//! can play with it), with whether a button is down, and once when it goes to another monitor.
//!
//! - `desktop.rs`: system snapshots become each overlay's world; full screen; staying on top;
//!   overlays rebuilt when monitors come and go.
//! - `press.rs`: whose the pressed button is, and what is in the person's hand.
//! - `transfer.rs`: companions moving between overlays (wandering, dragging across monitors).
//! - `lease.rs`: where a page takes clicks, and for how long that counts.
//! - `watch.rs`: releases the mouse if the main thread stops answering.
//! - `reloads.rs`: how often a page whose process ended loads again.
//! - `work.rs`: when the person last worked.
//! - `missed.rs`: a pause is over although the system never told its end.
//! - `windows.rs` / `macos.rs`: the per-system window code.
//! - `space.rs`, `own_space.rs`: the Space of their own in which they stay where they are on macOS while a window goes to full screen.
//!
//! Locking rule: anything that waits for the main (UI) thread never happens while the state lock
//! is held. Decisions are recorded under the lock and windows are synced after it is released
//! (`Switch`, `Show`). Sending to a page (`Channel::send`) only queues a script, so it may happen
//! under the lock. Commands are async, so they never block the UI thread.

mod desktop;
pub(crate) mod cover;
mod lease;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod missed;
#[cfg(target_os = "macos")]
mod own_space;
mod press;
mod reloads;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod space;
mod transfer;
mod watch;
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
use transfer::Truth;
pub(crate) use watch::start as watch_input_windows;
#[cfg(windows)]
pub(crate) use self::windows::watch_page;

use std::collections::{BTreeMap, BTreeSet};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::cast::{Answer, Cast, Failure, Rng, ShowPlace, Side, WANDER_EVERY};
use crate::geometry::Rect;
use crate::made;
use crate::modes::{Changed, Modes, Told};
use crate::settings::SavedModes;
use crate::system::{AppParts, AppsControl, AppsPace, Monitor, Power, Program, SessionEvent, Snapshot, SpotRules, World};
#[cfg(any(target_os = "macos", test))]
use crate::system::SessionNow;
use crate::Parts;

/// Pixels left uncovered at the bottom of every monitor. A topmost window covering a monitor
/// exactly makes Windows report a full-screen app (`SHQueryUserNotificationState` says busy,
/// so notifications are held back); one pixel less avoids that. That row is taskbar, which the
/// companions only stand on. macOS has nothing of the kind, and without a Dock at the bottom they stand on the very
/// edge of the screen, so there none is.
const INSET: i32 = if cfg!(windows) { 1 } else { 0 };

/// The cursor's moves over an overlay that ignores the mouse reach its page at most this often.
const FEED_EVERY: Duration = Duration::from_millis(33);
/// While a companion dragged from another monitor hangs under the cursor: once a frame.
const DRAG_FEED_EVERY: Duration = Duration::from_millis(16);
/// The idle time `COMPANIONS_DEBUG=away` reports: an hour.
const AWAY_MS: u64 = 3_600_000;

/// The setting "Also in full screen" (`true` or `false`; the settings window's switch).
/// On, a monitor with something in full screen keeps its companions: its overlay is neither
/// hidden nor paused (on macOS it also joins full-screen Spaces), unless what fills it is an app
/// they never go to (`Overlay::kept_out`). Off, full screen hides and pauses them.
pub const OVER_FULL_SCREEN: &str = "desktop.overFullScreen";
/// A primary page has drawn the first-start hint.
pub(crate) const HINTED: &str = "desktop.hinted";
/// A primary page has drawn the notice about flashing light (`panel::FLASHING_NOTICE`).
pub(crate) const FLASHING_TOLD: &str = "desktop.flashingTold";
/// The size of everybody on screen, and the app's own until one is chosen (desktop/app/store.js).
const SIZE: &str = "desktop.size";
const APP_SIZE: f64 = 3.0;
/// The sizes there are, and how much more or less than that a companion can have (engine/setting-values.js, `SIZES` in engine/companion.js).
const SIZES: std::ops::RangeInclusive<f64> = 2.0..=8.0;
const OWN_SIZES: [f64; 5] = [-2.0, -1.0, 0.0, 1.0, 2.0];
/// Each system's default for it, or `None` where there is no switch (full screen always hides
/// and pauses). macOS: on, since people work in full-screen apps there; Windows: no switch yet
/// (full screen there is mostly games and videos).
#[cfg(target_os = "macos")]
pub const OVER_FULL_SCREEN_DEFAULT: Option<bool> = Some(true);
#[cfg(not(target_os = "macos"))]
pub const OVER_FULL_SCREEN_DEFAULT: Option<bool> = None;

/// Whether an overlay's canvas has one pixel for a point where its screen has two or more, until "Extra sharp" is
/// switched on (`app/sharp.js`). macOS: its pages are in points. On Windows they are in the monitor's own pixels
/// (`windows::device_pixels`), and places in them can be odd ones, which half as many couldn't show evenly.
const HALVES_CANVAS: bool = cfg!(target_os = "macos");

/// Whether "Extra sharp" changes anything on one of these monitors: only then the settings window has the switch.
fn any_fine(halves: bool, monitors: &[Monitor]) -> bool {
    halves && monitors.iter().any(|m| m.dpr >= 2.0)
}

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

/// Takes a window of ours off the screen, an overlay or another one. From any thread.
pub fn hide(window: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    platform::hide(window);
    #[cfg(not(target_os = "macos"))]
    let _ = window.hide();
}

/// Keeps an ordinary window of ours out of full screen. Main thread only.
#[cfg(target_os = "macos")]
pub fn no_full_screen(window: &WebviewWindow) {
    platform::no_full_screen(window);
}

/// Makes a window light or dark, or as the computer is, and no other window with it. Main thread only.
#[cfg(target_os = "macos")]
pub fn set_theme(window: &WebviewWindow, theme: Option<tauri::Theme>) {
    platform::set_theme(window, theme);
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
///   `behind` keeps the app out of the way of whoever uses the computer (`stays_behind`);
///   `ordinary-spaces` leaves the overlays in the Spaces macOS has for everybody, as a build without one of their own does (`space.rs`);
///   `often` has the pages say ten times a second where everyone is, also of those that stay where they are;
///   `measure` has the pages time every frame (`app/timing.js`), and leaves out of the log what is
///   said as often as a frame comes: with everyone on screen that would cost more than it tells.
/// - `COMPANIONS_DEBUG_LOG`: write the log to this file instead of stdout.
/// - `COMPANIONS_DEBUG_COMPANIONS`: who is on screen per monitor, primary first, monitors
///   separated by `;` (for example `clawd,chrome,terminal,explorer;chrome`).
/// - `COMPANIONS_POLL_MS`: how often the tracker samples the cursor (default 8 ms).
/// - `COMPANIONS_INSET`: pixels left uncovered at each monitor's bottom edge (default 1 on Windows, 0 on macOS).
/// - `COMPANIONS_DEBUG_FPS`: another frame-rate cap than the page's 60 (for measurements).
/// - `COMPANIONS_DEBUG_SPLIT`: `1` shows every monitor as two overlays (left and right half), or a
///   file path: split while that file exists (`left` or `right` in it: only that half).
/// - `COMPANIONS_DEBUG_WANDER`: seconds between wanders to another monitor (default 15 minutes). The other waits there keep their
///   proportion to it.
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
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    ordinary_spaces: bool,
    often: bool,
    measure: bool,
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
    /// The companions stay over whatever fills a monitor now ("Also in full screen" is on, and it is no app they never go to),
    /// so full screen doesn't hide them.
    pub over_full_screen: bool,
    /// Everyone is hidden (`tray::set_hidden`).
    pub paused: bool,
    /// The session is locked or disconnected.
    pub locked: bool,
    /// The computer is going to sleep or waking up.
    pub asleep: bool,
}

/// Whether somebody pressed a key or a button in the last second, as far as `idle` (the computer's own time since any
/// input) and the cursor's rest (`still`) tell. Not by what `awake` tells the pages: that would be somebody typing all day.
fn pressed_somewhere(idle: u64, still: Duration) -> bool {
    idle < 1000 && still > Duration::from_millis(1100)
}

/// How often spots inside apps are looked for while somebody can use them.
fn apps_pace(watching: bool, mode: PowerMode) -> AppsPace {
    if !watching {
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
                        crate::complain(std::io::stderr(), format_args!("cannot open debug log: {e}; logging to stdout"));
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
            ordinary_spaces: flag("ordinary-spaces"),
            often: flag("often"),
            measure: flag("measure"),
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

/// The global cursor in physical virtual-desktop pixels, and which mouse buttons are down (a bit each).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Pointer {
    pub x: i32,
    pub y: i32,
    pub buttons: u8,
}

impl Pointer {
    pub fn pressed(&self) -> bool {
        self.buttons != 0
    }
}

/// `Pointer::buttons` of those that are down.
fn buttons<const N: usize>(down: [bool; N]) -> u8 {
    down.iter().enumerate().fold(0, |bits, (n, down)| bits | (u8::from(*down) << n))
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

/// Where the window that a person drags really is, in an overlay's page pixels, also beside its monitor (`look` in
/// runtime/README.md): `id` as in `World::occluders`, `at` when it was seen there (ms, by a clock that never jumps).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Look {
    id: String,
    at: f64,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// Sent to an overlay's page over the channel it passed to `attach`. Points are in the
/// overlay's page pixels.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum HostEvent {
    Pause,
    /// An attached page became primary: it takes over pending messages and design validation. Or it is the one to say the notice
    /// now (`sync_notice`).
    FirstStart { hint: Option<Hint>, notice: Option<&'static str>, offer: Option<Offer>, revisions: Option<BTreeMap<String, u64>> },
    /// With the number of this stretch, for the lists of where clicks are taken (`lease.rs`).
    Resume { stretch: u64 },
    /// What is on this monitor now (only sent when it changed), and the window a person drags just now.
    World {
        serial: u64,
        world: World,
        #[serde(skip_serializing_if = "Option::is_none")]
        look: Option<Look>,
    },
    /// Time since the last input anywhere; `active`: there was input other than moving the
    /// pointer since the last one (a key or a click somewhere), which wakes sleepers. `worked`: time since the
    /// person last worked anywhere (`work::Work`).
    Idle { ms: u64, active: bool, worked: u64 },
    /// Whether somebody is on any monitor (`inhabited`): then it snows on this one, too.
    Inhabited { inhabited: bool },
    /// Whether nobody else could be watching the screen now, for a page that asks (`cover.rs`): null when that can't be told. As it was
    /// at that time (the computer's, in milliseconds since 1970): it can take a while until a page comes to read it.
    Alone { alone: Option<bool>, at: u64 },
    /// The cursor moved over this overlay while it ignores the mouse (or a companion dragged in
    /// from another monitor follows it); `pressed`: a mouse button is down (a drag, a click).
    Pointer { x: f64, y: f64, pressed: bool },
    /// The cursor went to another monitor: out of this page's reach until it comes back.
    PointerOut,
    /// The button of this grab is up: what is in the hand here is dropped at that place, unless the page
    /// heard of it itself already.
    Release { grab: u64, x: f64, y: f64 },
    /// This grab is over without a release (`press.rs`).
    Cancel { grab: u64 },
    /// Wander off over that side of the screen, if free to go (answer with `wandered` and the same
    /// `question`: `cast::Leaving::question`). `room`: to make room, where its mode or its way doesn't keep it.
    Wander { id: String, side: Side, question: u64, room: bool },
    /// Comes in over that side, `at` 0..1 along it (for the top and bottom).
    Arrive { id: String, side: Side, at: f64 },
    /// Appears the runtime's usual way: turned on in the settings, tried again after an error, or its
    /// monitor went away (or can't show anybody: `Overlay::given_up`).
    Appear { id: String },
    /// Dragged in from another monitor: held under the cursor. The grab keeps its number, and `turn` counts
    /// the monitors it went to.
    Hold { id: String, x: f64, y: f64, grab: u64, turn: u32 },
    /// Handed to another overlay in the hand: gone from here without a trace.
    Remove { id: String, grab: u64 },
    /// Turned off in the settings: goes with a puff.
    Vanish { id: String },
    /// Another page changed a setting (`settings::store_set`).
    Stored { key: String, value: String },
    /// The screen is in another mode, or it was chosen or stays now (`modes.rs`).
    Mode(Changed),
    /// What is saved for the modes changed (`modes::change_modes`): all of it.
    Modes(SavedModes),
    /// There is a new made companion, or one has another design now (`made.rs`): `text` is
    /// `{ "format", "version", "design" }`, `rev` the number of the change. It comes before the companion
    /// is told to appear.
    MadeSaved { id: String, rev: u64, text: String },
    /// A made companion was deleted. It comes after the companion was told to vanish.
    MadeRemoved { id: String, rev: u64 },
    /// A problem entry changed. No draft text or recovery copy goes to an overlay.
    FileProblems { draft: bool, rev: u64 },
    /// Plugged in, on battery or saving energy: the page paces its frames for it.
    Power { mode: PowerMode },
    /// Show me (`panel::show_me`): `id` does `key` now, with the partner `with` if any; one off
    /// screen comes as a visitor, but never one of `elsewhere` (on screen on another monitor). `what`:
    /// just that of what the key can be (`runtime/showme.js`). The page answers with `shown` and the
    /// same `ticket`.
    ShowMe { ticket: u64, id: String, key: String, with: Option<String>, what: Option<String>, elsewhere: Vec<String> },
    /// Tests only (`test_commands.rs`): `id` goes to a place of its choosing on `to` now.
    Go { id: String, to: String },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayConfig {
    label: String,
    report_first_frame: bool,
    /// This loading of the page, and the stretch between two pauses it begins in (`lease.rs`).
    page: u64,
    stretch: u64,
    primary: bool,
    /// The overlay's size in its page pixels: the runtime's viewport.
    width: f64,
    height: f64,
    /// Desktop units per page pixel.
    unit: f64,
    /// Page pixels per logical pixel: the runtime's `pixelScale` (sizes stay logical).
    pixel_scale: f64,
    /// `HALVES_CANVAS`.
    halves_canvas: bool,
    /// What is on this monitor (none before the first system snapshot, and on systems whose
    /// layer reports nothing yet).
    world: Option<World>,
    /// Who is on this monitor.
    companions: Vec<String>,
    /// `inhabited` (changes come as `Inhabited`).
    inhabited: bool,
    /// Every setting (the page's store starts from these; changes come as `Stored`).
    store: BTreeMap<String, String>,
    /// What is saved for the modes, which isn't in `store` (changes come as `Modes`).
    saved_modes: SavedModes,
    /// The mode the screen is in (changes come as `Mode`).
    mode: Told,
    /// Every made companion's design (changes come as `MadeSaved` and `MadeRemoved`).
    made: made::Listing,
    /// The primary overlay reports which designs it could load.
    report_made: bool,
    /// Said once by a companion on the primary monitor at the app's first start.
    hint: Option<Hint>,
    /// Said by a companion until somebody has clicked it, after the hint: some animations flash. On the primary monitor, or where
    /// somebody is (`State::says_notice`).
    notice: Option<&'static str>,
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

/// What a companion on the primary monitor offers once in a run, `after_ms` after the companions appear
/// (macOS: the Accessibility permission, `macos/accessibility.rs`; none elsewhere). A click on it
/// while it says so opens the settings window at `part`. The page asks the app again when the
/// moment comes (`first_start`), so it is never said once it's no longer wanted.
#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Offer {
    pub text: &'static str,
    pub after_ms: u64,
    pub part: &'static str,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FirstStart {
    Hint,
    Flashing,
    Accessibility,
}

#[derive(Serialize)]
pub struct DebugFlags {
    log: bool,
    freeze: bool,
    often: bool,
    measure: bool,
    fps: Option<u32>,
}

// ---------- state ----------

/// Shared by the Tauri channel and the macOS script queue. Only the newest unsent
/// world is kept (in Overlay::world). Control events use their normal ordered line.
#[derive(Default)]
struct Delivery {
    serial: u64,
    sent: Option<Instant>,
    pending: bool,
    look: Option<Look>,
    resume: bool,
}

struct Overlay {
    label: String,
    /// The monitor it covers.
    monitor: Monitor,
    /// The window: the monitor without its uncovered bottom rows.
    area: Rect,
    native: Option<platform::Native>,
    opening: desktop::Opening,
    /// The system doesn't list its monitor now: that was taken away and its window goes in a moment, or nothing is listed for a
    /// while (a computer that is being docked). Nobody comes to it and nobody sets off from it.
    unlisted: bool,
    /// Its window didn't open in all tries, or its page ended too often, and nothing is tried by itself any more. Or that page was loaded again
    /// and has given no sign of life (if it does in the end, all is well again). Its companions are on the other monitors, if there are any
    /// (`transfer::rehome`).
    given_up: bool,
    /// What its page heard last of `inhabited`.
    inhabited: bool,
    /// Its webview was asked to use little memory (paused, hidden, or nobody on it and nothing drawn).
    memory_low: bool,
    /// Its page draws, or has a picture standing there (`page_alive`): also with nobody on it, when it snows there.
    draws: bool,
    events: Option<Channel<HostEvent>>,
    drew: bool,
    /// Revisions sent to the page for validation. A save that leaves the shown text alone
    /// doesn't send a new revision.
    made_revs: BTreeMap<String, u64>,
    /// Its runtime answers even with no companions or hit regions.
    answered: Option<Instant>,
    /// Its companions' parts that take clicks, for as long as its page lives.
    lease: lease::Lease,
    /// The last grab its pages spoke of (`press.rs`): their numbers count up.
    grabs: u64,
    /// Its page wants to know whether the person is alone (`cover.rs`).
    asked: cover::Question,
    accepting: bool,
    /// Something fills this monitor (a video, a game), and whose window that is, as far as it is known (`fills`).
    fullscreen: bool,
    filled_by: Option<Arc<Program>>,
    /// That is an app companions never go to: one that is switched off on its own. "Windows" as a whole doesn't count, and
    /// neither does a window nobody can name (`keeps_out`).
    kept_out: bool,
    /// The system has put this monitor's windows aside (`Snapshot::overview`), and its own would stay over that (`stays_over`).
    overview: bool,
    /// The Spaces of its monitor slide, and its world stands still meanwhile.
    slide: space::Slide,
    /// Its page's CSS pixels are device pixels (its webview draws at scale 1, see `unit`).
    device_pixels: bool,
    /// Paused for any reason, as the page was last told.
    paused: bool,
    /// The latest desktop, including changes while the page was busy.
    world: Option<World>,
    delivery: Delivery,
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
            opening: desktop::Opening::default(),
            unlisted: false,
            given_up: false,
            inhabited: false,
            memory_low: false,
            draws: false,
            events: None,
            drew: false,
            made_revs: BTreeMap::new(),
            answered: None,
            lease: lease::Lease::default(),
            grabs: 0,
            asked: cover::Question::default(),
            accepting: false,
            fullscreen: false,
            filled_by: None,
            kept_out: false,
            overview: false,
            slide: space::Slide::default(),
            device_pixels: false,
            paused: false,
            world: None,
            delivery: Delivery::default(),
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
        self.area.contains_point(p.x, p.y) && self.lease.boxes().iter().any(|r| r.contains_point(p.x, p.y))
    }

    /// Whether the mouse is this overlay's now, else it goes to what is underneath: while a button is down whoever it
    /// began on has it (`press.rs`), else whatever is under the cursor.
    fn takes(&self, pointer: Option<Pointer>, hand: &press::Hand) -> bool {
        !self.paused && hand.takes(&self.label).unwrap_or_else(|| pointer.is_some_and(|p| self.over(p)))
    }

    /// It takes the mouse from now on, or not any more. While it does, its page sees the cursor itself, but maybe not where
    /// that is by now: from one look to the next it can be anywhere, and stay there, also on another monitor. So the page
    /// is told that afterwards in any case. (Where it was all along isn't a move: engine/pointer.js.)
    fn accepts(&mut self, want: bool) {
        self.accepting = want;
        if want {
            self.feed_out = false;
        } else {
            self.feed_seen = None;
        }
    }

    /// What fills its monitor in this look at the desktop. Whether that began or ended. `is_never`: whether companions never go to
    /// that app.
    fn fills(&mut self, now: &Snapshot, is_never: impl Fn(&str) -> bool) -> bool {
        self.filled_by = now.filled_by(&self.monitor.id);
        self.keeps_out(is_never);
        let full = now.fullscreen.contains(&self.monitor.id);
        std::mem::replace(&mut self.fullscreen, full) != full
    }

    /// Asks about the app that fills its monitor, and nothing while none does: a window that is dragged brings many looks a second.
    fn keeps_out(&mut self, is_never: impl Fn(&str) -> bool) {
        self.kept_out = self.filled_by.as_ref().is_some_and(|program| is_never(&program.app));
    }

    /// Mission Control, one app's windows or the desktop shows on its monitor in this look: from the ordinary Spaces macOS takes the
    /// overlay away by itself then, and from the overlays' own (`own`) it doesn't. Whether that began or ended.
    fn stays_over(&mut self, now: &Snapshot, own: bool) -> bool {
        let over = own && now.overview.contains(&self.monitor.id);
        std::mem::replace(&mut self.overview, over) != over
    }

    /// Full screen on its monitor hides and pauses it, unless the overlays stay over full-screen
    /// apps (`over`, the setting `OVER_FULL_SCREEN`) and this is none that companions never go to (`kept_out`).
    /// So does Mission Control where macOS doesn't (`overview`). The tray hides the window in either case.
    fn hidden(&self, over: bool, tray: bool) -> bool {
        tray || (self.fullscreen && !over) || self.kept_out || self.overview
    }

    /// Whether its webview has nothing to show: it is paused, or nobody is on it and it draws nothing either.
    fn shows_nothing(&self, cast: &Cast) -> bool {
        self.paused || (!self.draws && cast.on(&self.monitor.id).is_empty())
    }

    fn responsive(&self) -> bool {
        self.events.is_some() && self.answered.is_some_and(|at| at.elapsed() < lease::HOLDS)
    }

    fn ready(&self) -> bool {
        self.responsive() && !self.delivery.resume && self.delivery.sent.is_none_or(|at| at.elapsed() < lease::HOLDS)
    }

    /// Whether its companions count as on screen. A paused page may answer late: a hidden window's timers are slow.
    fn present(&self) -> bool {
        self.ready() || (self.paused && self.events.is_some())
    }

    fn new_world(&mut self, world: World, look: Option<Look>) {
        self.world = Some(world);
        self.delivery.pending = true;
        self.delivery.look = look;
        self.flush_world();
    }

    fn flush_world(&mut self) {
        if self.delivery.pending {
            if self.delivery.sent.is_some() || !self.responsive() {
                return;
            }
            let Some(world) = self.world.clone() else { return };
            self.delivery.serial += 1;
            self.delivery.sent = Some(Instant::now());
            self.delivery.pending = false;
            let look = self.delivery.look.take();
            self.send(HostEvent::World { serial: self.delivery.serial, world, look });
        }
        // Both transports keep send order. A wake must follow even a coalesced world.
        if std::mem::take(&mut self.delivery.resume) {
            self.send(HostEvent::Resume { stretch: self.lease.stretch() });
        }
    }

    /// (A page that is silent now learns it from the answer to its next signs of life: `transfer::Truth`.)
    fn appear(&self, id: &str) {
        if self.ready() {
            self.send(HostEvent::Appear { id: id.into() });
        }
    }

    fn answer(&mut self, world: Option<u64>, now: Instant) {
        self.answered = Some(now);
        if world == Some(self.delivery.serial) {
            self.delivery.sent = None;
        } else if self.delivery.sent.is_some_and(|at| now.saturating_duration_since(at) >= lease::HOLDS) {
            // That world never got there: the newest one goes out now.
            (self.delivery.sent, self.delivery.pending) = (None, true);
        }
        self.flush_world();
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
        // The page includes the room to catch a moving companion. The desktop cursor has integer
        // coordinates: [left, right) contains exactly the integers in [ceil(left), ceil(right)).
        // At 125% both parts thus put a shared edge of 126.25 at 127. Things and clipped parts
        // (exact) keep only whole pixels strictly within their bounds.
        let end = |v: f64| if r.exact { (v * s).floor() as i32 } else { (v * s).ceil() as i32 };
        let rect = Rect::new(
            self.area.left + (r.x * s).ceil() as i32,
            self.area.top + (r.y * s).ceil() as i32,
            self.area.left + end(r.x + r.width),
            self.area.top + end(r.y + r.height),
        );
        // Clipped to the overlay: the cursor beyond it belongs to the next one.
        rect.intersect(&self.area)
    }
}

/// Why everything is paused. Hiding everyone (`tray`) is the user's choice and wins: unlocking or
/// waking never undoes it.
#[derive(Clone, Copy, Debug, Default, Serialize)]
struct Pause {
    tray: bool,
    locked: bool,
    inactive: bool,
    asleep: bool,
    /// The display is off (or `COMPANIONS_DEBUG_POWER` pretends so).
    display: bool,
    /// The app is on its way out.
    quitting: bool,
}

impl Pause {
    fn any(&self) -> bool {
        self.tray || self.quitting || self.away()
    }

    /// Nobody is at this desktop.
    fn away(&self) -> bool {
        self.locked || self.inactive || self.asleep || self.display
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

/// Whether there can be snowballs to throw: only their owner asks when the person last worked, and on a system that can't
/// tell that afterwards (Windows), somebody has to look all the time (`Shared::tick`).
#[derive(Debug, Default)]
struct Snowballs {
    /// There can be some (`snow::can_be`).
    possible: bool,
    /// Somebody looks.
    watched: bool,
}

/// The sizes a person chose, as the pages save them (desktop/app/store.js, `companion.<id>` in runtime/index.js): the one for
/// everybody and what each companion has more or less than that. Places inside windows are measured for the smallest on screen.
#[derive(Debug, Default)]
struct Sizes {
    all: Option<f64>,
    own: BTreeMap<String, f64>,
}

impl Sizes {
    fn set(&mut self, key: &str, value: &str) {
        if key == SIZE {
            self.all = value.parse().ok().filter(|size| SIZES.contains(size));
        } else if let Some(id) = key.strip_prefix("companion.") {
            // (It was saved as a word once.)
            let own = serde_json::from_str::<serde_json::Value>(value).ok().and_then(|v| match v.get("size")? {
                serde_json::Value::String(size) => size.parse().ok(),
                size => size.as_f64(),
            });
            self.own.insert(id.to_string(), own.filter(|size| OWN_SIZES.contains(size)).unwrap_or_default());
        }
    }

    fn smallest(&self, on_screen: &[String]) -> f64 {
        let own = on_screen.iter().map(|id| self.own.get(id).copied().unwrap_or_default());
        self.all.unwrap_or(APP_SIZE) + own.reduce(f64::min).unwrap_or_default()
    }
}

struct State {
    overlays: Vec<Overlay>,
    pause: Pause,
    waiting_for_desktop: bool,
    missed: missed::Missed,
    /// Where the cursor was last seen, and whether the system doesn't say it any more.
    pointer: Option<Pointer>,
    unseen: bool,
    /// The press that is down anywhere, for telling which window it drags.
    drag: Option<desktop::Drag>,
    /// When the cursor last moved (for telling other input from pointer moves).
    moved_at: Instant,
    work: work::Work,
    watch: cover::Watch,
    snowballs: Snowballs,
    sizes: Sizes,
    cast: Cast,
    /// Chosen companions whose files the page couldn't use.
    unavailable: BTreeSet<String>,
    /// The default cast is on screen while the chosen companions are unavailable.
    fallback: bool,
    rng: Rng,
    /// The press that is down, and what is in the hand.
    hand: press::Hand,
    /// Counts the pages that attached.
    pages: u64,
    /// The latest system snapshot as the overlays see it (the debug split applied).
    snapshot: Option<Arc<Snapshot>>,
    /// The last one before the Spaces of a monitor began to slide, as long as somebody stands still for that (`space::Slide`).
    before_slide: Option<Arc<Snapshot>>,
    /// The monitors the overlays are built for, in overlay order.
    monitors: Vec<Monitor>,
    /// The debug split, when on.
    split: Option<Halves>,
    /// A rebuild of the overlays waits for the main thread.
    rebuild: bool,
    next_label: u32,
    on_top: desktop::OnTop,
    /// The first-start hint, until the primary overlay's page says it showed.
    hint: Option<Hint>,
    /// The notice about flashing light, until somebody has clicked it.
    notice: Option<&'static str>,
    /// The overlay whose page has been given the notice to say (`says_notice`).
    notice_at: Option<String>,
    /// The offer, until the primary overlay's page says it showed.
    offer: Option<Offer>,
    power: PowerState,
    /// The setting "Also in full screen" (`OVER_FULL_SCREEN`).
    over_full_screen: bool,
    /// Whether the overlays' windows can be in a Space of their own (macOS).
    space: space::OwnSpace,
    /// Show me's waiting for their page's answer: the ticket, the overlay playing it and where the
    /// answer goes; and the last ticket given.
    shows: BTreeMap<u64, (String, mpsc::Sender<Shown>)>,
    show_tickets: u64,
}

impl State {
    /// Whether the overlays' windows are to be in the Space of their own now.
    fn in_own_space(&self) -> bool {
        self.space.wanted(self.over_full_screen, self.pause.inactive)
    }

    /// Nobody is at the desktop (the lock screen, another user, sleep, a display that is off), or is again and it wasn't looked at since.
    /// Every page is paused then, whenever it hears of it. In the ordinary Spaces the system lies over the overlays; from the one of their
    /// own their windows go off the screen, whatever their pages do.
    fn nobody_there(&self) -> bool {
        self.space.wanted(self.over_full_screen, false) && (self.pause.away() || self.waiting_for_desktop)
    }

    /// Settings reports who has a live page. A temporary outage never edits the saved cast.
    fn present(&self) -> Vec<String> {
        self.cast.members.iter().filter(|m| self.overlays.iter().any(|o| o.monitor.id == m.monitor && o.present()))
            .map(|m| m.id.clone()).collect()
    }

    /// Whose page is to say the notice about flashing light: the one that has it for as long as somebody is there to say it, else
    /// the first one with somebody, the primary before the others.
    fn says_notice(&self) -> Option<&str> {
        self.notice?;
        let able: Vec<&str> = self.overlays.iter()
            .filter(|o| !o.paused && o.events.is_some() && self.cast.members.iter().any(|m| m.monitor == o.monitor.id && m.failed.is_none()))
            .map(|o| o.label.as_str()).collect();
        able.iter().find(|&&label| self.notice_at.as_deref() == Some(label)).or(able.first()).copied()
    }
}

/// Whether somebody is to be seen on any of several monitors: then it snows on all of them, also on those with nobody. Who stopped with an
/// error isn't, nor who is on a monitor that is hidden or paused, and a visitor (Show me) doesn't count. With one monitor its page knows
/// by itself who is there.
fn inhabited(cast: &Cast, overlays: &[Overlay]) -> bool {
    overlays.len() > 1
        && cast.members.iter().any(|m| m.failed.is_none() && overlays.iter().any(|o| !o.paused && o.monitor.id == m.monitor))
}

pub struct Overlays {
    shared: Arc<Shared>,
    reloads: Mutex<reloads::Reloads>,
    /// Whoever puts the user's switches in place (`set_places`).
    turn: Mutex<()>,
    /// The order of the changes of the screen's mode. (Here, where whoever attaches a page has it at hand.)
    modes: Modes,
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
            waiting_for_desktop: false,
            missed: missed::Missed::default(),
            pointer: None,
            unseen: false,
            drag: None,
            moved_at: Instant::now(),
            work: work::Work::new(Instant::now()),
            watch: cover::Watch::default(),
            snowballs: Snowballs::default(),
            sizes: Sizes::default(),
            hand: press::Hand::default(),
            pages: 0,
            cast,
            unavailable: BTreeSet::new(),
            fallback: false,
            rng,
            snapshot: None,
            before_slide: None,
            monitors: Vec::new(),
            split: config.split_now(),
            rebuild: false,
            next_label: 0,
            on_top: desktop::OnTop::default(),
            hint: None,
            notice: None,
            notice_at: None,
            offer: None,
            power,
            over_full_screen: over_full_screen(None),
            space: space::OwnSpace::default(),
            shows: BTreeMap::new(),
            show_tickets: 0,
        };
        let apps = AppsControl::default();
        apps.set_pace(AppsPace::Off); // No page has attached yet.
        let shared = Shared {
            config,
            started: Instant::now(),
            state: Mutex::new(state),
            apps,
            stopping: AtomicBool::new(false),
        };
        Overlays { shared: Arc::new(shared), reloads: Mutex::default(), turn: Mutex::default(), modes: Modes::default() }
    }

    /// A line for a companion on the primary monitor to say once, when its page starts.
    pub fn offer_hint(&self, hint: Hint) {
        self.shared.lock().hint = Some(hint);
    }

    /// The same for the notice about flashing light, which comes after the hint and stays until somebody has clicked it.
    pub fn offer_notice(&self, notice: &'static str) {
        self.shared.lock().notice = Some(notice);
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

    /// The whole cast, including companions waiting for their page.
    #[cfg(test)]
    pub fn cast(&self) -> Vec<String> {
        self.shared.lock().cast.ids()
    }

    /// A move can finish once each occupied monitor's current page has drawn.
    /// An intentionally empty cast needs no frame.
    #[cfg(any(target_os = "macos", test))]
    pub fn ready_after_move(&self) -> bool {
        let st = self.shared.lock();
        !self.shared.stopping.load(Ordering::SeqCst) && st.cast.members.iter().all(|member| {
            st.overlays.iter().any(|o| o.monitor.id == member.monitor && o.drew)
        })
    }

    #[cfg(any(target_os = "macos", test))]
    fn drew(&self, label: &str, page: u64) -> Result<(), String> {
        let mut st = self.shared.lock();
        let i = overlay_index(&st, label)?;
        let o = &mut st.overlays[i];
        if o.lease.is_from(page) {
            o.drew = true;
        }
        Ok(())
    }

    pub fn is_chosen(&self, id: &str) -> bool {
        let st = self.shared.lock();
        st.cast.get(id).is_some() || st.unavailable.contains(id)
    }

    pub fn present(&self) -> Vec<String> {
        self.shared.lock().present()
    }

    /// Whether there is a monitor on which "Extra sharp" changes anything.
    pub fn fine_screen(&self) -> bool {
        any_fine(HALVES_CANVAS, &self.shared.lock().monitors)
    }

    /// A setting changed on the page `from`: every other overlay's page applies it, and the
    /// overlays follow "Also in full screen" themselves.
    pub fn stored(&self, from: &str, key: &str, value: &str) {
        {
            let mut st = self.shared.lock();
            st.sizes.set(key, value);
            for o in st.overlays.iter().filter(|o| o.label != from) {
                o.send(HostEvent::Stored { key: key.to_string(), value: value.to_string() });
            }
        }
        if key == OVER_FULL_SCREEN {
            self.set_over_full_screen(over_full_screen(Some(value)));
        }
    }

    /// Whether there can be snowballs to throw from now on. `can_be` reads what is saved (`snow::follow`).
    pub fn snow_can_be(&self, can_be: impl FnOnce() -> bool) {
        let mut st = self.shared.lock();
        st.snowballs.possible = can_be();
    }

    pub fn modes(&self) -> &Modes {
        &self.modes
    }

    /// The screen is in another mode, or it was chosen or stays now: every overlay's page hears it. `modes.rs` calls it
    /// under its own lock, so they hear the changes in their order.
    pub fn mode_changed(&self, changed: Changed) {
        for o in &self.shared.lock().overlays {
            o.send(HostEvent::Mode(changed));
        }
    }

    /// The same for what is saved for the modes.
    pub fn modes_saved(&self, saved: &SavedModes) {
        for o in &self.shared.lock().overlays {
            o.send(HostEvent::Modes(saved.clone()));
        }
    }

    /// A made companion is there or has a new design: every overlay's page gets it (`text` as in
    /// `HostEvent::MadeSaved`). The caller holds `Made::hold`, so nobody asks for it to appear before.
    /// One that had stopped with an error gets another try with its new design.
    pub fn made_saved(&self, id: &str, rev: u64, text: &str) {
        let mut st = self.shared.lock();
        for o in &mut st.overlays {
            if o.events.is_some() && self.shared.config.companions.is_none() {
                o.made_revs.insert(id.to_string(), rev);
            }
            o.send(HostEvent::MadeSaved { id: id.to_string(), rev, text: text.to_string() });
        }
        try_again(&self.shared, &mut st, id);
        self.shared.sync_apps(&st);
    }

    /// Who stopped with an error and wasn't tried again since, for the settings window.
    pub fn failures(&self) -> Vec<Failed> {
        let st = self.shared.lock();
        st.cast.members.iter().filter_map(|m| Some(Failed { id: m.id.clone(), failure: m.failed.clone()? })).collect()
    }

    pub fn file_problems(&self, draft: bool, rev: u64) {
        for o in &mut self.shared.lock().overlays {
            o.send(HostEvent::FileProblems { draft, rev });
        }
    }

    /// A made companion is gone for every overlay's page. It has left the screen before.
    pub fn made_removed(&self, id: &str, rev: u64) {
        for o in &mut self.shared.lock().overlays {
            o.made_revs.remove(id);
            o.send(HostEvent::MadeRemoved { id: id.to_string(), rev });
        }
    }

    /// "Also in full screen" switched: every overlay at once, hidden and paused or shown
    /// again where something is full screen (on macOS also joining full-screen Spaces or not).
    pub fn set_over_full_screen(&self, on: bool) {
        let (switches, shows) = {
            let mut st = self.shared.lock();
            if st.over_full_screen == on {
                return;
            }
            st.over_full_screen = on;
            self.shared.sync_spaces(&mut st);
            let shows = self.shared.sync_pause(&mut st);
            (self.shared.reevaluate(&mut st), shows)
        };
        self.shared.log(json!({ "kind": "over_full_screen", "on": on }));
        apply(switches);
        desktop::show(shows);
    }

    /// Turned on or off in the settings. On: it appears the runtime's usual way on the monitor where there is the
    /// most room for one more (an overlay that isn't up yet gets it when its page starts). Off: it goes with a puff
    /// from whichever monitor it is on, even on its way to another. On for one that is in the cast but
    /// stopped with an error: it appears again where it was. Save the whole choice under the lock
    /// and return only the live list for Settings.
    pub fn set_on_screen(&self, id: &str, on: bool, save: impl FnOnce(&[String], &BTreeSet<String>)) -> Vec<String> {
        let mut st = self.shared.lock();
        st.unavailable.remove(id);
        st.fallback = false;
        if on {
            if !appear(&self.shared, &mut st, id) {
                try_again(&self.shared, &mut st, id);
            }
        } else {
            vanish(&self.shared, &mut st, id);
        }
        self.shared.sync_apps(&st);
        save(&st.cast.ids(), &st.unavailable);
        st.present()
    }

    /// Show me from the settings window: `id` does `key` now on the overlay that has it (or its
    /// partner `with`), else on the first one that isn't paused, where it visits (`Cast::show_place`); a partner on
    /// screen on another monitor comes over first (a puff there, a puff here: who is on screen
    /// stays the same, only where). The receiver gets the page's answer once it's over, at once
    /// when that overlay is paused. Err when it isn't ready or the partner is busy moving. A
    /// request that doesn't play moves nobody (`stage`).
    pub fn show_me(&self, id: &str, key: &str, with: Option<&str>, what: Option<&str>) -> Result<mpsc::Receiver<Shown>, String> {
        let mut st = self.shared.lock();
        let State { cast, overlays, monitors, hand, shows, show_tickets, .. } = &mut *st;
        let visits = transfer::taking_part(overlays).first().copied().or(monitors.first()).map(|m| m.id.clone()).unwrap_or_default();
        let place = cast.show_place(id, with, &visits);
        let dragged = hand.grab.as_ref().and_then(|g| g.companion.as_deref());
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
        o.send(HostEvent::ShowMe { ticket, id: id.to_string(), key: key.to_string(), with: with.map(String::from), what: what.map(String::from), elsewhere });
        self.shared.log(json!({ "kind": "show_me", "id": id, "key": key, "with": with, "what": what, "overlay": o.label, "ticket": ticket,
            "partner_from": place.partner_from }));
        self.shared.sync_apps(&st);
        Ok(receiver)
    }

    /// Tests only (`test_commands.rs`): `id` goes to a place of its choosing on `to` now, on the
    /// overlay that has it.
    pub fn go(&self, id: &str, to: &str) -> Result<(), String> {
        let st = self.shared.lock();
        let monitor = &st.cast.get(id).ok_or_else(|| format!("{id} is not on screen"))?.monitor;
        let overlay = st.overlays.iter().find(|o| &o.monitor.id == monitor && o.ready()).ok_or("no overlay is ready for it")?;
        overlay.send(HostEvent::Go { id: id.to_string(), to: to.to_string() });
        Ok(())
    }

    /// The user's switches for where companions go (`places::rules`): the finder and the watcher
    /// follow them at once, and every snapshot from then on (so every overlay's world) keeps only
    /// what they allow. An overlay whose monitor is filled by an app that nobody goes to any more, or again, is hidden or shown at
    /// once. Set at start, before the watcher, and whenever one of them changes. `rules` reads what is saved now. Two
    /// changes at once take turns at that: else the first one's rules could be put in place last, and stay.
    pub fn set_places(&self, rules: impl FnOnce() -> SpotRules) {
        let _turn = self.turn.lock().unwrap_or_else(|e| e.into_inner());
        let rules = rules();
        let logged = json!({
            "kind": "places", "icons": rules.icons, "taskbar": rules.taskbar, "windows": rules.windows, "apps": rules.apps,
            "keep_free": rules.keep_free,
        });
        if !self.shared.apps.set_rules(rules) {
            return;
        }
        self.shared.log(logged);
        let (switches, shows) = {
            let mut st = self.shared.lock();
            for o in st.overlays.iter_mut() {
                o.keeps_out(|app| self.shared.apps.is_window_off(app));
            }
            let shows = self.shared.sync_pause(&mut st);
            (self.shared.reevaluate(&mut st), shows)
        };
        apply(switches);
        desktop::show(shows);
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

    /// Quitting: whatever is in the hand is let go, no overlay takes the mouse any more, and the cursor tracker and the
    /// once-a-second tick stop.
    pub fn stop(&self) {
        self.shared.stopping.store(true, Ordering::SeqCst);
        let switches = {
            let mut st = self.shared.lock();
            st.pause.quitting = true;
            let _ = self.shared.sync_pause(&mut st); // (its windows go with the app)
            self.shared.reevaluate(&mut st)
        };
        apply(switches);
    }

    /// The page of the overlay `label` is gone: its process ended, or it begins to load anew. Until a page attaches there
    /// again, nothing there takes a click and nothing is in the hand. Nothing for any other window.
    pub fn page_lost(&self, label: &str, why: &str) {
        let switches = {
            let mut st = self.shared.lock();
            if !page_gone(&self.shared, &mut st, label, why) {
                return;
            }
            self.shared.sync_apps(&st);
            self.shared.reevaluate(&mut st)
        };
        apply(switches);
    }

    /// A sign of life (`page_alive`).
    fn alive(&self, label: &str, page: u64, world: Option<u64>, draws: Option<bool>, now: Instant) -> Result<Option<Truth>, String> {
        if let Some(draws) = draws {
            page_draws(&self.shared, label, page, draws);
        }
        let is_panel = label == crate::panel::LABEL;
        if is_panel || answered(&self.shared, label, page, world, now)? {
            self.reloads().alive(label, page, now);
        }
        if is_panel { Ok(None) } else { transfer::truth(&self.shared.lock(), label, page).map(Some) }
    }

    fn reloads(&self) -> MutexGuard<'_, reloads::Reloads> {
        self.reloads.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn page_attached(&self, label: &str, page: u64) {
        self.reloads().attached(label, page);
    }

    pub fn window_closed(&self, label: &str) {
        self.reloads().forget(label);
    }

    /// The renderer ended. Losing the page is immediate, loading it again waits for the tick.
    pub fn page_ended(&self, panel: &crate::panel::Panel, label: &str, renderer: bool) {
        if label == crate::panel::LABEL {
            if !panel.page_ended() {
                return;
            }
        } else if self.is_overlay(label) {
            self.page_lost(label, "its process ended");
        } else {
            return;
        }
        if renderer {
            self.loads_later(label);
        } else {
            // Losing WebView2 itself requires restarting the app.
            self.window_closed(label);
        }
        self.shared.log(json!({ "kind": "page", "window": label, "ended": true, "renderer": renderer }));
    }

    /// A page is gone, or couldn't be loaded anew: that is tried again in a while, as long as it wasn't too often already. Its companions
    /// wait for it, unless it isn't tried any more.
    fn loads_later(&self, label: &str) {
        let gave_up = {
            let mut pages = self.reloads();
            pages.ended(label, Instant::now());
            pages.gave_up(label)
        };
        if let Some(o) = self.shared.lock().overlays.iter_mut().find(|o| o.label == label) {
            o.given_up = gave_up;
        }
    }

    /// A page that was loaded again and gives no sign of life in time is loaded once more in a while, and nobody waits for it. If it gives one
    /// before that, it stays, and hears who is there now. (One that is paused is given more time: in a hidden window it may not get to run.)
    fn ends_silent_pages(&self, now: Instant) {
        let silent = self.reloads().silent(now);
        for label in silent {
            let switches = {
                let mut st = self.shared.lock();
                let Some(o) = st.overlays.iter_mut().find(|o| o.label == label && !o.paused) else {
                    self.reloads().loads(&label, now);
                    continue;
                };
                o.given_up = true;
                all_over(&self.shared, &mut st, &label, "no sign of life");
                self.reloads().hangs(&label, now);
                self.shared.log(json!({ "kind": "page_gone", "overlay": label, "why": "no sign of life" }));
                self.shared.sync_apps(&st);
                self.shared.reevaluate(&mut st)
            };
            apply(switches);
        }
    }

    pub fn retry_pages(&self) {
        self.reloads().retry(Instant::now());
    }

    fn reload_pages(&self, app: &AppHandle) {
        self.ends_silent_pages(Instant::now());
        let (due, stopped) = {
            let pages = self.reloads();
            (pages.due(Instant::now()), pages.stopped())
        };
        if !due && stopped == crate::tray::offers_retry(app) {
            return;
        }
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let host = handle.state::<Overlays>();
            let labels = host.reloads().take_due(Instant::now());
            for label in labels {
                let Some(window) = handle.get_webview_window(&label) else {
                    host.window_closed(&label);
                    continue;
                };
                if label == crate::panel::LABEL && handle.state::<crate::panel::Panel>().going() {
                    host.window_closed(&label);
                    continue;
                }
                if window.reload().is_err() {
                    host.loads_later(&label);
                }
            }
            let stopped = host.reloads().stopped();
            crate::tray::offer_retry(&handle, stopped);
        });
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

    /// Everyone is hidden (`tray::set_hidden`), and every overlay lets clicks through, until they are shown
    /// again. The same once more changes nothing. `then` runs still under the lock, so what is told of it comes in
    /// the order it happened.
    pub fn set_paused(&self, paused: bool, then: impl FnOnce()) {
        let (switches, shows) = {
            let mut st = self.shared.lock();
            if st.pause.tray == paused {
                return;
            }
            st.pause.tray = paused;
            let shows = self.shared.sync_pause(&mut st);
            then();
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
            over_full_screen: st.over_full_screen && !st.overlays.iter().any(|o| o.kept_out),
            paused: st.pause.tray,
            locked: st.pause.locked || st.pause.inactive,
            asleep: st.pause.asleep,
        }
    }

    /// The session was locked or unlocked, or the computer sleeps or woke.
    pub fn session(&self, event: SessionEvent) {
        self.shared.log(json!({ "kind": "session", "event": event }));
        let (switches, shows) = self.shared.session(&mut self.shared.lock(), event);
        apply(switches);
        desktop::show(shows);
    }

    /// A new look at the desktop (from the system watcher, or fresh after waking).
    pub fn snapshot(&self, app: &AppHandle, snapshot: Snapshot) {
        desktop::on_snapshot(&self.shared, app, snapshot);
    }

    /// About once a second: whether Wild is over, the idle time for every page, wandering, and the debug split and
    /// power switches.
    pub fn every_second(&self, app: &AppHandle) {
        crate::modes::tick(app);
        if let Some(stats) = crate::system::take_apps_stats() {
            self.shared.log(stats);
        }
        self.reload_pages(app);
        crate::panel::refresh_presence(&Parts::of(app));
        let ms = self.shared.idle_ms();
        let (typed, presses) = (crate::system::typed_ms(), crate::system::presses());
        let split = self.shared.config.split_now();
        let (split_changed, memory) = {
            let mut st = self.shared.lock();
            let active = !self.shared.config.away && pressed_somewhere(crate::system::idle_ms(), st.moved_at.elapsed());
            let now = Instant::now();
            st.work.heard(typed, presses, now);
            let worked = if self.shared.config.away { AWAY_MS } else { st.work.since(now).as_millis() as u64 };
            for o in st.overlays.iter().filter(|o| !o.paused && o.ready()) {
                o.send(HostEvent::Idle { ms, active, worked });
            }
            if st.overlays.iter().any(|o| o.given_up) {
                let moved = transfer::rehome(&mut st, now);
                if !moved.is_empty() {
                    self.shared.log(json!({ "kind": "transfer", "how": "given_up", "moved": moved }));
                }
            }
            transfer::wander(&self.shared, &mut st, now);
            self.shared.sync_inhabited(&mut st);
            self.shared.sync_apps(&st);
            self.shared.sync_notice(&mut st);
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
            self.shared.apps.refresh();
        }
        #[cfg(target_os = "macos")]
        {
            self.shared.look_who_is_back(crate::system::session_now);
            self.shared.look_after_space(own_space::failed, crate::system::own_on_screen);
            self.shared.look_after_strays(&own_space::astray());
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

    fn log_world(&self, label: &str, world: &World) {
        if self.logging() {
            let Ok(mut world) = serde_json::to_value(world) else { return };
            if let Some(surfaces) = world["surfaces"].as_array_mut() {
                for surface in surfaces {
                    if let Some(surface) = surface.as_object_mut() {
                        surface.remove("app");
                    }
                }
            }
            self.log(json!({ "kind": "world", "overlay": label, "world": world }));
        }
    }

    /// Webviews with nothing to show (paused, hidden by full screen, nobody on the monitor and no snow) are
    /// asked to use little memory, the others to use what they need; returns the ones to tell
    /// (by label, once their window is up).
    fn sync_memory(&self, st: &mut State) -> Vec<(String, bool)> {
        let mut changes = Vec::new();
        for o in st.overlays.iter_mut() {
            let low = o.shows_nothing(&st.cast);
            if low == o.memory_low || o.native.is_none() {
                continue;
            }
            o.memory_low = low;
            changes.push((o.label.clone(), low));
            self.log(json!({ "kind": "memory", "overlay": o.label, "low": low }));
        }
        changes
    }

    /// Tells every page whether somebody is on any monitor, when that has changed.
    fn sync_inhabited(&self, st: &mut State) {
        let inhabited = inhabited(&st.cast, &st.overlays);
        for o in st.overlays.iter_mut().filter(|o| o.events.is_some() && o.inhabited != inhabited) {
            o.inhabited = inhabited;
            o.send(HostEvent::Inhabited { inhabited });
        }
    }

    /// The notice about flashing light goes where somebody can say it: whoever should have said it may have gone to another
    /// monitor, or never was on the primary.
    fn sync_notice(&self, st: &mut State) {
        let at = st.says_notice().map(str::to_owned);
        if at == st.notice_at {
            return;
        }
        if let Some(o) = st.overlays.iter().find(|o| at.as_ref() == Some(&o.label)) {
            o.send(HostEvent::FirstStart { hint: None, notice: st.notice, offer: None, revisions: None });
        }
        st.notice_at = at;
    }

    /// What a message about the session changes. Coming back, the overlays first get a fresh look at the desktop, then resume (unless
    /// everyone is hidden).
    fn session(&self, st: &mut State, event: SessionEvent) -> (Vec<Switch>, Vec<desktop::Show>) {
        st.missed.told(event);
        let before = st.pause;
        match event {
            SessionEvent::Locked => st.pause.locked = true,
            SessionEvent::Unlocked => st.pause.locked = false,
            SessionEvent::Inactive => st.pause.inactive = true,
            SessionEvent::Active => st.pause.inactive = false,
            SessionEvent::Suspended => st.pause.asleep = true,
            SessionEvent::Resumed => st.pause.asleep = false,
            SessionEvent::Power(power) => st.power.real = power,
            SessionEvent::DisplayOff => st.power.display_off = true,
            SessionEvent::DisplayOn => st.power.display_off = false,
        }
        self.sync_power(st);
        if before.inactive != st.pause.inactive {
            self.sync_spaces(st);
        }
        if (before.locked && !st.pause.locked) || (before.inactive && !st.pause.inactive)
            || (before.asleep && !st.pause.asleep) || (before.display && !st.pause.display)
        {
            st.waiting_for_desktop = true;
            self.apps.refresh();
        }
        let shows = self.sync_pause(st);
        (self.reevaluate(st), shows)
    }

    /// Once a second, while nobody is said to be at the desktop, with a Space of their own or without: whether the system says so, too, when it
    /// is asked (`missed.rs`).
    #[cfg(any(target_os = "macos", test))]
    fn look_who_is_back(&self, ask: impl FnOnce() -> SessionNow) {
        if !self.lock().pause.away() {
            return;
        }
        // (Without the lock. A message that comes meanwhile has the count begin anew.)
        let now = ask();
        let changes: Vec<_> = {
            let mut st = self.lock();
            // (Not a display that is only said to be off, by `COMPANIONS_DEBUG_POWER`.)
            let paused = Pause { display: st.power.display_off, ..st.pause };
            let missed = st.missed.looked(&paused, now);
            missed.into_iter().map(|event| {
                self.log(json!({ "kind": "session", "event": event, "missed": true }));
                self.session(&mut st, event)
            }).collect()
        };
        for (switches, shows) in changes {
            apply(switches);
            desktop::show(shows);
        }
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

    /// Only an answering page with somebody on it can use places. A Show me can bring a visitor
    /// to an otherwise empty page. Keep the same measurements across pauses and monitor changes.
    fn sync_apps(&self, st: &State) {
        let watching = st.overlays.iter().any(|o| {
            !o.paused && o.ready()
                && (st.cast.members.iter().any(|m| m.monitor == o.monitor.id && m.failed.is_none())
                    || st.shows.values().any(|(label, _)| label == &o.label))
        });
        if watching {
            self.apps.set_size(st.sizes.smallest(&st.cast.ids()));
        }
        let pace = apps_pace(watching, st.power.mode);
        if self.apps.set_pace(pace) {
            self.log(json!({ "kind": "apps", "pace": pace }));
        }
    }

    /// Every overlay's window goes into the Spaces where it belongs by now: the ordinary ones, with full-screen apps' or without, or
    /// the overlays' own. Under the lock, so the latest decision is the one applied (it never waits for the main thread). Call
    /// `sync_pause` next: what Mission Control means for them changes with it.
    fn sync_spaces(&self, st: &mut State) {
        let own = st.in_own_space();
        self.apps.watch_spaces(own);
        #[cfg(target_os = "macos")]
        for native in st.overlays.iter().filter_map(|o| o.native.as_ref()) {
            platform::join_spaces(native, st.over_full_screen, own);
        }
        let State { overlays, snapshot, .. } = &mut *st;
        if let Some(now) = snapshot.as_deref() {
            for o in overlays.iter_mut() {
                o.stays_over(now, own);
            }
        }
    }

    /// Once a second, while it is used: whether the overlays' own Space holds. It doesn't when a step into it or out of it `failed` or a
    /// window is no longer in it (`platform::look_at_space` asks that), or when one that should be on the screen isn't among ours that
    /// are (`on_screen`, `None` when nobody knows).
    #[cfg(target_os = "macos")]
    fn look_after_space(&self, failed: impl FnOnce() -> Option<String>, on_screen: impl FnOnce() -> Option<Vec<u64>>) {
        if !self.lock().space.usable() {
            return;
        }
        // (Each asked without the lock: the main thread can have them for a moment.)
        let why = failed().or_else(|| {
            let windows: Vec<platform::Native> = {
                let st = self.lock();
                let used = st.in_own_space();
                st.overlays.iter().filter(|o| used && !o.paused).filter_map(|o| o.native.clone()).collect()
            };
            windows.iter().for_each(platform::look_at_space);
            let should: Vec<u64> = windows.iter().filter_map(platform::number).collect();
            let are = if should.is_empty() { Some(Vec::new()) } else { on_screen() };
            self.lock().space.looked(&should, are.as_deref()).then(|| "a window in it was not on the screen for two seconds".into())
        });
        if let Some(why) = why {
            self.give_up_space(&why);
        }
    }

    /// Once a second, also when the Space was given up since: the overlays that came out of it and weren't seen in an ordinary one
    /// (`own_space::astray`, the numbers of their windows) are asked for again, each time until they are there. The first time the log says so.
    #[cfg(target_os = "macos")]
    fn look_after_strays(&self, astray: &[u64]) {
        let windows: Vec<platform::Native> = {
            let st = self.lock();
            let all = st.overlays.iter().filter_map(|o| o.native.as_ref());
            all.filter(|native| platform::number(native).is_some_and(|number| astray.contains(&number))).cloned().collect()
        };
        windows.iter().for_each(platform::look_at_space);
        if self.lock().space.strays(!windows.is_empty()) {
            let why = "an overlay that came out of their own Space is in no ordinary one yet, and is ordered front again every second";
            crate::complain(std::io::stderr(), format_args!("{why}"));
            self.log(json!({ "kind": "own_space", "on": false, "why": why }));
        }
    }

    /// The overlays are in the ordinary Spaces for the rest of the run, and everything is as on a macOS without one of their own.
    #[cfg(any(target_os = "macos", test))]
    fn give_up_space(&self, why: &str) {
        let (switches, shows) = {
            let mut st = self.lock();
            if !st.space.give_up() {
                return;
            }
            self.sync_spaces(&mut st);
            let shows = self.sync_pause(&mut st);
            (self.reevaluate(&mut st), shows)
        };
        crate::complain(std::io::stderr(), format_args!("the overlays are back in the ordinary Spaces: {why}"));
        self.log(json!({ "kind": "own_space", "on": false, "why": why }));
        apply(switches);
        desktop::show(shows);
    }

    fn refreshed(&self, st: &mut State) {
        if !self.apps.pending() {
            st.waiting_for_desktop = false;
        }
    }

    /// Tells every page whether it is paused now (the tray, the session, the display, full
    /// screen on its monitor unless the overlays stay over it: `Overlay::hidden`); returns the windows to hide or
    /// show (full screen, Hide everyone and `State::nobody_there` hide the window itself).
    fn sync_pause(&self, st: &mut State) -> Vec<desktop::Show> {
        let any = st.pause.any() || st.waiting_for_desktop;
        let (over, nobody) = (st.over_full_screen, st.nobody_there());
        let (mut shows, mut pausing) = (Vec::new(), Vec::new());
        for o in st.overlays.iter_mut() {
            let hidden = o.hidden(over, st.pause.tray);
            let paused = any || hidden;
            if paused != o.paused {
                o.paused = paused;
                st.space.anew();
                if paused {
                    o.lease.pause();
                    st.cast.calls_off(&o.monitor.id);
                    pausing.push(o.label.clone());
                }
                o.delivery.resume = !paused;
                if paused {
                    o.send(HostEvent::Pause);
                } else {
                    o.flush_world();
                }
                o.feed_at = None;
                o.feed_seen = None;
                o.feed_out = false;
            }
            if let Some(native) = &o.native {
                if platform::want_shown(native, !hidden && !nobody) {
                    shows.push(native.clone());
                }
            }
        }
        for label in pausing {
            press::leaves(self, st, &label, "paused");
        }
        self.sync_inhabited(st);
        self.sync_apps(st);
        shows
    }

    /// The tracker saw the cursor or a button change.
    fn track(&self, p: Pointer) -> Vec<Switch> {
        let mut st = self.lock();
        let now = Instant::now();
        if st.pointer.is_none_or(|o| (o.x, o.y) != (p.x, p.y)) {
            st.moved_at = now;
        }
        (st.pointer, st.unseen) = (Some(p), false);
        desktop::pointer_went(&mut st, p, now);
        press::look(self, &mut st, p, now);
        let switches = self.reevaluate(&mut st);
        transfer::carry(self, &mut st, p);
        self.feed(&mut st);
        switches
    }

    /// The system doesn't say any more where the mouse is.
    fn lost_sight(&self) -> Vec<Switch> {
        let mut st = self.lock();
        st.unseen = true;
        press::unseen(self, &mut st);
        self.reevaluate(&mut st)
    }

    /// Between cursor changes: moves held back by the feed's pace go out now, and what a page said that it didn't
    /// say again runs out. And where the system knows only of input as a whole (`system::typed_ms`), it is asked
    /// every time: soon it can't be told any more from a move.
    fn tick(&self) -> Vec<Switch> {
        let mut st = self.lock();
        let now = Instant::now();
        if cfg!(windows) {
            watch_input(&mut st, now, || Duration::from_millis(crate::system::idle_ms()));
        }
        cover::work(self, &mut st, now, || (crate::system::typed_ms(), crate::system::presses()));
        press::tick(&mut st, now);
        let mut switches = self.expire(&mut st, now);
        switches.extend(self.released(&mut st, |o| o.native.as_ref().is_some_and(platform::lets_through)));
        self.feed(&mut st);
        switches
    }

    /// The watch let the mouse through (`watch.rs`) while the main thread was silent. It answers again, so whoever is under the
    /// mouse takes it again.
    fn released(&self, st: &mut State, lets_through: impl Fn(&Overlay) -> bool) -> Vec<Switch> {
        let mut any = false;
        for o in st.overlays.iter_mut().filter(|o| o.accepting && lets_through(o)) {
            o.accepts(false);
            any = true;
        }
        if any { self.reevaluate(st) } else { Vec::new() }
    }

    /// The boxes of pages that said nothing for too long are gone.
    fn expire(&self, st: &mut State, now: Instant) -> Vec<Switch> {
        let mut any = false;
        for o in st.overlays.iter_mut().filter(|o| !o.paused) {
            if o.lease.expire(now) {
                any = true;
                self.log(json!({ "kind": "regions", "overlay": o.label, "expired": true, "physical": [], "by_id": {} }));
            }
        }
        if any { self.reevaluate(st) } else { Vec::new() }
    }

    /// The cursor as `pointer` events for the page under it, while that page can't see the
    /// mouse itself (its overlay ignores it), at most every FEED_EVERY and only when it moved or a
    /// button went down or up; the pages of the other monitors hear once that it's gone
    /// (`pointerOut`). A companion dragged in from another monitor follows it once a frame instead.
    fn feed(&self, st: &mut State) {
        let Some(p) = st.pointer.filter(|_| !st.unseen) else { return };
        let host = st.hand.guest_of().map(String::from);
        let now = Instant::now();
        for o in st.overlays.iter_mut() {
            if o.paused || !o.ready() {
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
            if o.feed_seen == Some((p.x, p.y, p.pressed())) {
                continue;
            }
            let every = if hosting { DRAG_FEED_EVERY } else { FEED_EVERY };
            if o.feed_at.is_some_and(|t| now < t + every) {
                continue; // a later tick sends where it is then
            }
            o.feed_at = Some(now);
            o.feed_seen = Some((p.x, p.y, p.pressed()));
            o.feed_out = false;
            let (x, y) = o.to_page(p.x, p.y);
            o.send(HostEvent::Pointer { x, y, pressed: p.pressed() });
        }
    }

    /// Decide every overlay's acceptance from the last known pointer; returns the switches.
    fn reevaluate(&self, st: &mut State) -> Vec<Switch> {
        let mut switches = Vec::new();
        let State { overlays, pointer, hand, .. } = &mut *st;
        let pointer = *pointer;
        for o in overlays.iter_mut() {
            let want = o.takes(pointer, hand);
            let Some(native) = &o.native else { continue };
            if want != o.accepting {
                platform::want_click_through(native, !want);
                switches.push(native.clone());
                o.accepts(want);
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
            match platform::pointer() {
                Some(p) if last != Some(p) => {
                    last = Some(p);
                    apply(shared.track(p));
                }
                None if last.take().is_some() => apply(shared.lost_sight()),
                _ => {}
            }
            apply(shared.tick());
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

/// On the monitor where there is the most room for one more (`transfer::places`).
fn appear(shared: &Shared, st: &mut State, id: &str) -> bool {
    let monitor = st.cast.fairest(&transfer::places(&st.overlays, st.over_full_screen)).unwrap_or_default();
    if !st.cast.add(id, &monitor, Instant::now(), &mut st.rng) {
        return false;
    }
    if let Some(o) = st.overlays.iter().find(|o| o.monitor.id == monitor) {
        o.appear(id);
    }
    shared.log(json!({ "kind": "membership", "id": id, "on": true, "monitor": monitor }));
    true
}

fn vanish(shared: &Shared, st: &mut State, id: &str) -> bool {
    let Some(m) = st.cast.remove(id) else { return false };
    st.hand.forget(id);
    if let Some(o) = st.overlays.iter().find(|o| o.monitor.id == m.monitor) {
        o.send(HostEvent::Vanish { id: id.to_string() });
    }
    shared.log(json!({ "kind": "membership", "id": id, "on": false, "monitor": m.monitor }));
    true
}

/// One that stopped with an error appears again on the overlay that has it.
fn try_again(shared: &Shared, st: &mut State, id: &str) {
    let State { cast, overlays, .. } = &mut *st;
    let Some(m) = cast.get_mut(id) else { return };
    if m.failed.take().is_none() {
        return;
    }
    if let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) {
        o.appear(id);
    }
    shared.log(json!({ "kind": "membership", "id": id, "again": true, "monitor": m.monitor }));
}

/// (The page of `label` knows this answer: `gone` in app/overlay.js.)
fn no_overlay(label: &str) -> String {
    format!("{label} is not an overlay")
}

fn overlay_index(st: &State, label: &str) -> Result<usize, String> {
    st.overlays.iter().position(|o| o.label == label).ok_or_else(|| no_overlay(label))
}

/// What the page of the overlay `label` held, was playing or was asked is over.
fn all_over(shared: &Shared, st: &mut State, label: &str, why: &str) {
    press::leaves(shared, st, label, why);
    // Show me's it was playing are over (they answer false: their senders go).
    st.shows.retain(|_, (playing, _)| playing != label);
    for o in st.overlays.iter().filter(|o| o.label == label) {
        st.cast.starts_over(&o.monitor.id);
    }
}

/// The page of the overlay `label` is no more, and nothing there takes a click; false if there is no such overlay.
fn page_gone(shared: &Shared, st: &mut State, label: &str, why: &str) -> bool {
    if !st.overlays.iter().any(|o| o.label == label) {
        return false;
    }
    all_over(shared, st, label, why);
    for o in st.overlays.iter_mut().filter(|o| o.label == label) {
        if o.events.take().is_some() {
            shared.log(json!({ "kind": "page_gone", "overlay": label, "why": why }));
        }
        o.answered = None;
        o.delivery = Delivery::default();
        o.lease.lost();
        o.asked = cover::Question::default();
        o.drew = false;
        o.draws = false;
        o.made_revs.clear();
    }
    true
}

/// Windows: the last input anywhere, `idle` ago, while there can be snowballs and somebody is on screen with them. After a time
/// nobody looked, the person counts as having worked just now.
fn watch_input(st: &mut State, now: Instant, idle: impl FnOnce() -> Duration) {
    let watch = st.snowballs.possible && st.overlays.iter().any(|o| !o.paused && o.events.is_some() && !st.cast.on(&o.monitor.id).is_empty());
    let watched = std::mem::replace(&mut st.snowballs.watched, watch);
    if !watch {
        return;
    }
    if !watched {
        st.work.unwatched(now);
    }
    let moved_at = st.moved_at;
    st.work.any(idle(), moved_at, now);
}

/// The page is ready: it gets its monitor's world, who is on it and every setting, and passes a
/// channel for host events. The channel is in place before the settings are read, so a change
/// made meanwhile is in the copy or comes as `Stored` (or both: applying it twice is harmless).
/// No made companion comes or goes meanwhile, so the page knows everyone who is on its monitor.
#[tauri::command]
pub async fn attach(window: WebviewWindow, events: Channel<HostEvent>) -> Result<OverlayConfig, String> {
    let view = window.clone();
    attach_window(&Parts::of(window.app_handle()), window.label(), events, move |script| view.eval(script))
}

fn attach_window(
    parts: &Parts<'_>,
    label: &str,
    events: Channel<HostEvent>,
    run: impl Fn(String) -> tauri::Result<()> + Send + 'static,
) -> Result<OverlayConfig, String> {
    attach_page(parts, label, |page| if cfg!(target_os = "macos") { as_data(page, run) } else { Ok(events) })
}

/// A page's events on macOS: `run` gets each of them as a script that is one call with one argument, all of it JSON
/// (`fromApp` in app/overlay.js). WebKit reads such a script as data. Any other it compiles and keeps for a while, up to
/// 2000 of them, and Tauri's channel makes every event a script like no other, with a number in it. A played day of four
/// hours made the page 10 to 20 MB larger that way, and nothing larger like this. (On Windows the page didn't grow in
/// hours, so there the channel stays.)
///
/// `run` is only ever called on a thread of the page's own, one event after the other. A script that is asked for on the main
/// thread runs at once, and one asked for on any other waits until the main thread gets to it. So with events sent from both,
/// a later one could overtake an earlier one: the `Cancel` of a grab the `Hold` it ends, and the page would hold a companion
/// that nobody lets go. (Tauri's channel numbers its events for that.) From one other thread all of them wait in one line, in
/// the order they were sent under the overlays' lock. One that can't be run costs only itself: the next ones don't wait
/// for it. The thread ends with the page's channel, but a script can still be waiting when the same window loads anew.
/// The page takes only events with the number it got from `attach`.
fn as_data(page: u64, run: impl Fn(String) -> tauri::Result<()> + Send + 'static) -> Result<Channel<HostEvent>, String> {
    let (line, scripts) = mpsc::channel::<String>();
    std::thread::Builder::new()
        .name("companions-page".into())
        .spawn(move || {
            for script in scripts {
                let _ = run(script);
            }
        })
        .map_err(|e| format!("the page can't be sent events: {e}"))?;
    Ok(Channel::new(move |body| {
        // (No event is anything but JSON.)
        if let InvokeResponseBody::Json(event) = body {
            let _ = line.send(format!("fromApp([{page},{event}])"));
        }
        Ok(())
    }))
}

/// `attach` for the page of the overlay `label`.
fn attach_page(parts: &Parts<'_>, label: &str, events: impl FnOnce(u64) -> Result<Channel<HostEvent>, String>) -> Result<OverlayConfig, String> {
    let _still = parts.made.hold(); // before the overlays' lock (`made.rs`)
    let shared = &parts.overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let page = st.pages + 1;
    let events = events(page)?;
    page_gone(shared, &mut st, label, "attached anew");
    let snapshot = st.snapshot.clone();
    let inhabited = inhabited(&st.cast, &st.overlays);
    let State { overlays: list, cast, hint, offer, power, pages, .. } = &mut *st;
    let o = &mut list[i];
    o.inhabited = inhabited;
    // A (re)loaded page starts over: its first regions and their numbering are new.
    *pages = page;
    o.given_up = false;
    o.lease.begin(page);
    parts.overlays.page_attached(label, page);
    o.events = Some(events);
    o.feed_at = None;
    o.feed_seen = None;
    o.feed_out = false;
    o.world = snapshot.as_deref().and_then(|s| desktop::world_for(o, s));
    let companions = cast.on(&o.monitor.id);
    for m in cast.members.iter_mut().filter(|m| m.monitor == o.monitor.id) {
        m.failed = None; // the page tries it anew, and says so if it stops again
    }
    let s = o.unit();
    let made = parts.made.shown();
    // A secondary can become primary without loading a new page.
    let validate = shared.config.companions.is_none();
    let (store, saved_modes) = parts.settings.for_page();
    if validate {
        o.made_revs = made.files.iter().map(|file| (file.id.clone(), file.rev)).collect();
    }
    let mut config = OverlayConfig {
        label: o.label.clone(),
        report_first_frame: cfg!(target_os = "macos"),
        page,
        stretch: o.lease.stretch(),
        primary: o.monitor.primary,
        width: f64::from(o.area.width()) / s,
        height: f64::from(o.area.height()) / s,
        unit: s,
        pixel_scale: o.pixel_scale(),
        halves_canvas: HALVES_CANVAS,
        world: o.world.clone(),
        companions,
        inhabited,
        store,
        saved_modes,
        mode: parts.overlays.modes().now(parts.settings),
        made,
        report_made: o.monitor.primary && validate,
        hint: if o.monitor.primary { *hint } else { None },
        notice: None, // (below)
        offer: if o.monitor.primary { *offer } else { None },
        click_opens_by_default: crate::cast::DEFAULT_CAST,
        paused: o.paused,
        power: power.mode,
        debug: DebugFlags { log: shared.logging(), freeze: shared.config.freeze, often: shared.config.often, measure: shared.config.measure, fps: shared.config.fps },
    };
    if st.says_notice() == Some(label) {
        config.notice = st.notice;
        st.notice_at = Some(label.to_owned());
    }
    shared.log(json!({
        "kind": "attach", "overlay": config.label, "companions": config.companions.len(), "paused": config.paused,
        "settings": config.store.len(), "mode": config.mode.state.mode, "hint": config.hint.is_some(), "notice": config.notice.is_some(), "offer": config.offer,
    }));
    // The world the page starts with (later ones are logged as they are sent).
    if let Some(world) = &config.world {
        shared.log_world(&config.label, world);
    }
    shared.sync_apps(&st);
    Ok(config)
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn first_frame(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, page: u64) -> Result<(), String> {
    overlays.drew(window.label(), page)
}

#[derive(Deserialize)]
pub struct MadeReady {
    id: String,
    rev: u64,
    ready: bool,
}

/// The primary page has finished loading these designs, including their moves.
#[tauri::command]
pub async fn made_ready(window: WebviewWindow, page: u64, files: Vec<MadeReady>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        page_made_ready(&Parts::of(window.app_handle()), window.label(), page, &files)
    }).await.map_err(|e| e.to_string())?
}

fn page_made_ready(parts: &Parts<'_>, label: &str, page: u64, files: &[MadeReady]) -> Result<(), String> {
    let _still = parts.made.hold();
    let shared = &parts.overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let o = &st.overlays[i];
    if shared.config.companions.is_some() || !o.monitor.primary || !o.lease.is_from(page) {
        return Ok(());
    }
    let mut changed = false;
    for MadeReady { id, rev, ready } in files {
        if st.overlays[i].made_revs.get(id) != Some(rev) || !parts.made.is_companion(id) {
            continue;
        }
        if *ready {
            if st.unavailable.remove(id) {
                if std::mem::take(&mut st.fallback) {
                    for id in crate::cast::DEFAULT_CAST {
                        vanish(shared, &mut st, id);
                    }
                }
                changed |= appear(shared, &mut st, id);
            }
        } else if vanish(shared, &mut st, id) {
            st.unavailable.insert(id.clone());
            changed = true;
        }
    }
    if changed {
        let saved = parts.settings.get(crate::cast::SAVED_KEY);
        if st.cast.members.is_empty() && !crate::cast::restore(saved.as_deref(), |_| false).is_empty() {
            for id in crate::cast::DEFAULT_CAST {
                appear(shared, &mut st, id);
            }
            st.fallback = true;
        }
        shared.sync_apps(&st);
        parts.panel.cast_changed(crate::panel::OnScreen { rev: parts.made.next_rev(), companions: st.present() });
    }
    Ok(())
}

/// A page gives a sign of life, once a second and for each world it gets: also an overlay's on an empty monitor. An overlay's page hears what is
/// true for it, and sets itself right by that; one that has been replaced hears that it is none any more. (None for the settings window.)
/// `draws`: as in `Overlay::draws`; nothing is said of that while a world is acknowledged.
#[tauri::command]
pub async fn page_alive(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    page: u64,
    world: Option<u64>,
    draws: Option<bool>,
) -> Result<Option<Truth>, String> {
    overlays.alive(window.label(), page, world, draws, Instant::now())
}

/// The current primary page asks if a message is still due, then acknowledges a drawn bubble. The notice about flashing is for the
/// page that `State::says_notice` names, and a click on it counts from any.
#[tauri::command]
pub async fn first_start(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, crate::settings::Settings>,
    page: u64,
    kind: FirstStart,
    shown: bool,
) -> Result<bool, String> {
    let accepted = first_start_from(&overlays.shared, window.label(), page, kind, shown, |offer| {
        if let Some(offer) = offer {
            #[cfg(target_os = "macos")]
            return crate::macos::accessibility::first_start(&settings, offer.text, shown);
            #[cfg(not(target_os = "macos"))]
            {
                let _ = offer;
                return Ok(false);
            }
        }
        if shown {
            settings.set(if matches!(kind, FirstStart::Flashing) { FLASHING_TOLD } else { HINTED }, "1").map_err(|e| e.to_string())?;
        }
        Ok(true)
    })?;
    if matches!(kind, FirstStart::Accessibility) && !shown {
        overlays.logger()(json!({ "kind": "accessibility", "event": "offer", "offer": accepted, "overlay": window.label() }));
    }
    Ok(accepted)
}

fn first_start_from(
    shared: &Shared,
    label: &str,
    page: u64,
    kind: FirstStart,
    shown: bool,
    accept: impl FnOnce(Option<Offer>) -> Result<bool, String>,
) -> Result<bool, String> {
    let mut st = shared.lock();
    let Some(is_primary) = st.overlays.iter().find(|o| o.label == label && o.lease.is_from(page)).map(|o| o.monitor.primary) else {
        return Ok(false);
    };
    if matches!(kind, FirstStart::Flashing) {
        if !shown && st.says_notice() != Some(label) {
            // (That page is done with it until it is told again.)
            st.notice_at.take_if(|at| at.as_str() == label);
            return Ok(false);
        }
    } else if !is_primary {
        return Ok(false);
    }
    let offer = match kind {
        FirstStart::Hint if st.hint.is_some() => None,
        FirstStart::Flashing if st.notice.is_some() => None,
        FirstStart::Accessibility if st.offer.is_some() => st.offer,
        _ => return Ok(false),
    };
    let accepted = accept(offer)?;
    if accepted && shown {
        match kind {
            FirstStart::Hint => st.hint = None,
            FirstStart::Flashing => st.notice = None,
            FirstStart::Accessibility => st.offer = None,
        }
    }
    Ok(accepted)
}

/// What the page number `page` says of `Overlay::draws`.
fn page_draws(shared: &Shared, label: &str, page: u64, draws: bool) {
    for o in shared.lock().overlays.iter_mut().filter(|o| o.label == label && o.lease.is_from(page)) {
        o.draws = draws;
    }
}

fn answered(shared: &Shared, label: &str, page: u64, world: Option<u64>, now: Instant) -> Result<bool, String> {
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let o = &mut st.overlays[i];
    if !o.lease.is_from(page) {
        return Ok(false);
    }
    let before = o.ready();
    o.given_up = false;
    o.answer(world, now);
    let ready = o.ready();
    // The tick notices silence. The first answer starts the finder again immediately.
    if ready != before {
        shared.sync_apps(&st);
    }
    Ok(ready)
}

/// Where the page takes clicks now: parts of its companions and things, in its pixels. Sent when it changed, and again
/// as frames are drawn (`lease.rs`: with the page, the stretch between two pauses, and a number).
#[tauri::command]
pub async fn set_hit_regions(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    page: u64,
    stretch: u64,
    seq: u64,
    regions: Vec<Region>,
) -> Result<(), String> {
    apply(page_regions(&overlays.shared, window.label(), (page, stretch, seq), &regions, Instant::now())?);
    Ok(())
}

/// `set_hit_regions` from the page of the overlay `label`.
fn page_regions(shared: &Shared, label: &str, which: (u64, u64, u64), regions: &[Region], now: Instant) -> Result<Vec<Switch>, String> {
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let o = &mut st.overlays[i];
    let boxes: Vec<Rect> = regions.iter().filter_map(|r| o.to_physical(r)).collect();
    let same = o.lease.boxes() == boxes;
    if !o.lease.renew(which, boxes, now) || same {
        return Ok(Vec::new()); // (overtaken, or only that the page still lives)
    }
    shared.apps.set_bodies(st.overlays.iter().flat_map(|o| o.lease.boxes()).copied().collect());
    let o = &st.overlays[i];
    if shared.logging() && !shared.config.measure {
        // Of each companion (or thing) all its parts.
        let mut by_id: BTreeMap<&str, Vec<Rect>> = BTreeMap::new();
        for r in regions {
            if let Some(part) = o.to_physical(r) {
                by_id.entry(&r.id).or_default().push(part);
            }
        }
        shared.log(json!({ "kind": "regions", "overlay": o.label, "physical": o.lease.boxes(), "by_id": by_id }));
    }
    Ok(shared.reevaluate(&mut st))
}

/// The page grabbed a companion or, without one, a thing, or let it go (`press::says`). `grab` is that grab's number, `turn`
/// how often it had gone to another monitor.
#[tauri::command]
pub async fn set_capture(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    page: u64,
    grab: u64,
    turn: u32,
    active: bool,
    companion: Option<String>,
) -> Result<(), String> {
    apply(page_grabs(&overlays.shared, window.label(), press::Said { page, grab, turn, active, companion }, Instant::now())?);
    Ok(())
}

/// `set_capture` from the page of the overlay `label`.
fn page_grabs(shared: &Shared, label: &str, said: press::Said, now: Instant) -> Result<Vec<Switch>, String> {
    let mut st = shared.lock();
    overlay_index(&st, label)?;
    let pressed = st.pointer.is_some_and(|p| p.pressed());
    shared.log(json!({ "kind": "capture", "overlay": label, "active": said.active, "pressed": pressed, "companion": said.companion,
        "grab": said.grab, "turn": said.turn }));
    press::says(shared, &mut st, label, said, now);
    Ok(shared.reevaluate(&mut st))
}

/// The answer to `wander` of the page number `page`, with the `question`: `gone` when it went off over that side (at `x`, page
/// pixels, along the top or bottom), else it stayed (it was busy, a pause came between, or something interrupted it on the way).
#[tauri::command]
pub async fn wandered(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    page: u64,
    id: String,
    question: u64,
    gone: bool,
    x: f64,
) -> Result<(), String> {
    let shared = &overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, window.label())?;
    transfer::wandered(shared, &mut st, (i, page), &id, Answer { question, gone }, x);
    shared.sync_apps(&st);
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
pub async fn failed(window: WebviewWindow, page: u64, id: String, text: String, last: bool) -> Result<(), String> {
    page_failed(&Parts::of(window.app_handle()), (window.label(), page), &id, &text, last)
}

/// `failed` from the page number `page` of the overlay `label`. News of a companion that isn't on its monitor (any
/// more), or that only visited for a Show me, counts for nothing, and neither does any from a page that was replaced.
fn page_failed(parts: &Parts<'_>, (label, page): (&str, u64), id: &str, text: &str, last: bool) -> Result<(), String> {
    let shared = &parts.overlays.shared;
    let mut st = shared.lock();
    let i = overlay_index(&st, label)?;
    let State { overlays, cast, hand, .. } = &mut *st;
    let member = cast.get_mut(id).filter(|m| overlays[i].lease.is_from(page) && m.monitor == overlays[i].monitor.id);
    shared.log(json!({ "kind": "failed", "overlay": label, "id": id, "last": last, "counts": member.is_some() }));
    let Some(m) = member else { return Ok(()) };
    let failure = Failure { text: text.chars().take(MOST_TEXT).collect(), last };
    m.failed = Some(failure.clone());
    hand.forget(id);
    shared.sync_apps(&st);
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
    let Some(o) = overlays.iter().find(|o| o.monitor.id == place.monitor && o.ready()) else {
        return Err("no overlay is ready for it".into());
    };
    if o.paused {
        return Ok(None);
    }
    if let (Some(w), Some(from)) = (with, &place.partner_from) {
        if !overlays.iter().any(|left| &left.monitor.id == from && left.ready()) {
            return Err("the partner's overlay isn't ready".into());
        }
        if cast.get(w).is_some_and(|m| m.leaving.is_some()) || dragged == Some(w) {
            return Err(format!("{w} is on its way to another monitor"));
        }
        if let Some(m) = cast.get_mut(w) {
            m.moves_to(place.monitor.clone(), Instant::now());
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
    shared.sync_apps(&st);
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
    use crate::modes::{Ask, Mode, News, Wish};

    #[test]
    fn places_are_measured_for_the_smallest_on_screen() {
        let (mut sizes, both) = (Sizes::default(), ["bit".to_string(), "clawd".to_string()]);
        assert_eq!((sizes.smallest(&[]), sizes.smallest(&both)), (APP_SIZE, APP_SIZE));
        sizes.set("desktop.size", "5");
        sizes.set("companion.clawd", r#"{"skin":"gold","size":-2}"#);
        sizes.set("companion.duck", r#"{"size":-1}"#);
        assert_eq!((sizes.smallest(&both), sizes.smallest(&both[..1]), sizes.smallest(&[])), (3.0, 5.0, 5.0));
        sizes.set("companion.clawd", r#"{"size":"-1"}"#);
        assert_eq!(sizes.smallest(&both), 4.0);
        // All of them larger; and what can't be read counts as nothing chosen.
        sizes.set("companion.clawd", r#"{"size":1}"#);
        assert_eq!(sizes.smallest(&both[1..]), 6.0);
        sizes.set("companion.clawd", "[");
        for size in ["big", "1", "8.5", "NaN", "inf", ""] {
            sizes.set("desktop.size", size);
            assert_eq!(sizes.smallest(&both), APP_SIZE, "{size:?}");
        }
        // A size there isn't counts as the usual one, as on the pages.
        for size in ["-3", "0.5", "7", r#""huge""#, "null"] {
            sizes.set("companion.clawd", &format!(r#"{{"size":{size}}}"#));
            assert_eq!(sizes.smallest(&both), APP_SIZE, "{size}");
        }
    }

    #[test]
    fn a_press_somewhere_is_input_that_no_move_of_the_cursor_explains() {
        let still = Duration::from_secs(5);
        assert!(pressed_somewhere(300, still));
        assert!(!pressed_somewhere(300, Duration::from_millis(300)), "that was the cursor");
        assert!(!pressed_somewhere(5000, still), "nobody is there");
    }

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
    fn of_two_changes_at_once_the_rules_read_last_are_put_in_place_last() {
        let mut config = Config::from_env();
        config.log = None;
        let overlays = Overlays::new(config);
        let (first, second) = (SpotRules::new(true, true, true, ["one"]), SpotRules::new(true, true, true, ["one", "two"]));
        std::thread::scope(|both| {
            let (reads, read) = mpsc::channel();
            let (goes_on, go_on) = mpsc::channel::<()>();
            let (of, rules) = (&overlays, first.clone());
            both.spawn(move || {
                of.set_places(move || {
                    reads.send(()).unwrap();
                    // (Without turns the second one is through long before this.)
                    let _ = go_on.recv_timeout(Duration::from_millis(300));
                    rules
                })
            });
            read.recv().unwrap();
            overlays.set_places(|| second.clone());
            drop(goes_on);
        });
        assert!(overlays.shared.apps.rules() == second);
    }

    #[test]
    fn place_and_world_logs_omit_program_identifiers() {
        let (log, received) = mpsc::channel();
        let mut config = Config::from_env();
        config.log = Some(log);
        let overlays = Overlays::new(config);
        let app = "example-private-editor";
        overlays.set_places(|| SpotRules::new(true, true, true, [app]).with_windows_off([app]));
        let world = World {
            viewport: crate::system::Viewport { width: 1000.0, height: 800.0, dpr: 1.0 },
            ceiling: 0.0,
            floor: crate::system::Floor { x1: 0.0, x2: 1000.0, y: 800.0, z: 1, weight: 0.4 },
            surfaces: vec![crate::system::Surface {
                id: "win:1:spot".into(), owner_id: "win:1".into(), kind: "edge", x1: 100.0, x2: 500.0, y: 300.0,
                weight: 2.0, from: None, to: None, edge: None, scale: None, room: None, clearance: None, sit: None, inside: None,
                at: None, pill: None, wall_side: None, by_hand: false, near: None, app: Some(app.into()), slide: None,
            }],
            occluders: Vec::new(), icons: Vec::new(), over: Vec::new(), by_hand: false,
        };
        overlays.shared.log_world("overlay-0", &world);
        let lines: Vec<Value> = received.try_iter().filter_map(|line| match line {
            Logged::Line(line) => {
                assert!(!line.contains(app));
                Some(serde_json::from_str(&line).unwrap())
            }
            Logged::Finish(_) => None,
        }).collect();
        assert!(lines.iter().any(|e| e["kind"] == "places"));
        let line = lines.iter().find(|e| e["kind"] == "world").unwrap();
        assert_eq!(line["world"]["surfaces"][0]["id"], "win:1:spot");
        assert!(line["world"]["surfaces"][0].get("app").is_none());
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
    fn extra_sharp_is_for_a_screen_with_two_pixels_to_a_point() {
        let bounds = Rect::new(0, 0, 1000, 800);
        let screens = |dprs: &[f64]| -> Vec<Monitor> {
            dprs.iter().map(|&dpr| Monitor { id: format!("display:{dpr}"), primary: false, bounds, work: bounds, scale: 1.0, dpr, cutouts: Vec::new() }).collect()
        };
        for (dprs, there) in [(&[][..], false), (&[1.0], false), (&[1.0, 1.5], false), (&[2.0], true), (&[1.0, 2.0], true), (&[3.0], true)] {
            assert_eq!(any_fine(true, &screens(dprs)), there, "{dprs:?}");
            assert!(!any_fine(false, &screens(dprs)), "a system whose overlays have all the pixels anyway: {dprs:?}");
        }
    }

    #[test]
    fn a_move_waits_for_the_current_page_to_draw_unless_the_cast_is_empty() {
        with_two_overlays("move", |parts| {
            let overlays = parts.overlays;
            assert!(overlays.ready_after_move());
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            assert!(!overlays.ready_after_move(), "the native windows alone aren't enough");
            let (empty, _) = attached(parts, "overlay-1");
            overlays.drew("overlay-1", empty.page).unwrap();
            let (old, _) = attached(parts, "overlay-0");
            assert_eq!(old.companions, ["bit"]);
            assert!(!overlays.ready_after_move(), "the catalog may still fail after attach");
            let (new, _) = attached(parts, "overlay-0");
            overlays.drew("overlay-0", old.page).unwrap();
            assert!(!overlays.ready_after_move());
            overlays.drew("overlay-0", new.page).unwrap();
            assert!(overlays.ready_after_move());
            overlays.page_lost("overlay-0", "reload");
            assert!(!overlays.ready_after_move());
        });
    }

    #[test]
    fn the_settings_window_knows_whether_there_is_such_a_screen() {
        with_two_overlays("fine-screen", |parts| {
            assert!(!parts.overlays.fine_screen());
            parts.overlays.shared.lock().monitors[1].dpr = 2.0;
            assert_eq!(parts.overlays.fine_screen(), HALVES_CANVAS, "plugged in later, where the overlays go by it");
            let (config, _) = attached(parts, "overlay-0");
            assert_eq!(serde_json::to_value(&config).unwrap()["halvesCanvas"], json!(HALVES_CANVAS));
        });
    }

    #[test]
    fn settings_loses_its_dead_channel_and_gets_a_bounded_set_of_reloads() {
        with_two_overlays("settings-renderer", |parts| {
            let label = crate::panel::LABEL;
            let host = parts.overlays;
            let later = || Instant::now() + Duration::from_secs(60);
            for page in 1..=6 {
                let heard = parts.panel.listen();
                host.page_attached(label, page);
                host.page_ended(parts.panel, label, true);
                parts.panel.paused(true);
                assert!(heard.lock().unwrap().is_empty());
                let due = host.reloads().take_due(later());
                assert_eq!(due.len(), usize::from(page < 6));
            }
            assert!(host.reloads().stopped());
            host.window_closed(label);
            assert!(!host.reloads().stopped());
        });
    }

    #[test]
    fn one_missing_window_retries_on_its_own_without_a_monitor_change() {
        with_two_overlays("opening", |parts| {
            let shared = &parts.overlays.shared;
            shared.lock().next_label = 2;
            let start = Instant::now();
            let mut tried = Vec::new();
            for sec in 0..20 {
                desktop::open_due(shared, || start + Duration::from_secs(sec), |label, area, _| {
                    tried.push((sec, label.to_owned()));
                    if area.left == 0 { Err(tauri::Error::WebviewNotFound) } else { Ok(()) }
                });
            }
            assert_eq!(tried, [(0, 0), (0, 1), (1, 2), (3, 3), (7, 4)].map(|(s, n)| (s, format!("overlay-{n}"))));
            assert_eq!([0, 1].map(|i| shared.lock().overlays[i].given_up), [true, false]);
        });
    }

    #[test]
    fn returning_to_the_session_and_unlocking_each_clear_only_their_own_pause() {
        use SessionEvent::{Active, Inactive, Locked, Unlocked};
        with_two_overlays("switch-user", |parts| {
            let host = parts.overlays;
            let shared = &host.shared;
            let (_, heard) = attached(parts, "overlay-0");
            for (first, last) in [(Active, Unlocked), (Unlocked, Active)] {
                host.session(Locked);
                host.session(Inactive);
                host.session(first);
                host.session(first);
                assert!(shared.apps.take_refresh());
                {
                    let mut st = shared.lock();
                    shared.refreshed(&mut st);
                    shared.sync_pause(&mut st);
                    assert!(st.pause.any() && st.overlays[0].paused);
                }
                assert!(only(&heard, &["resume"]).is_empty());
                host.session(last);
                assert!(shared.apps.take_refresh());
                let mut st = shared.lock();
                shared.refreshed(&mut st);
                shared.sync_pause(&mut st);
                assert!(!st.pause.any() && !st.overlays[0].paused);
                heard.lock().unwrap().clear();
            }
        });
    }

    #[test]
    fn a_wake_refits_settings_even_when_the_overlays_can_stay() {
        with_two_overlays("wake-fit", |parts| {
            let host = parts.overlays;
            let shared = &host.shared;
            let mut snapshot = Snapshot { monitors: shared.lock().monitors.clone(), ..Snapshot::default() };
            desktop::update(shared, snapshot.clone());
            assert!(!desktop::update(shared, snapshot.clone()).fit_settings);
            host.session(SessionEvent::Suspended);
            host.session(SessionEvent::Resumed);
            assert!(shared.apps.take_refresh());
            snapshot.monitors[0].work.bottom -= 50;
            let changes = desktop::update(shared, snapshot.clone());
            assert!(changes.fit_settings && !changes.rebuild);
            assert!(!shared.lock().overlays[0].paused);
            snapshot.monitors[0].scale = 1.5;
            let changes = desktop::update(shared, snapshot);
            assert!(changes.fit_settings && changes.rebuild);
        });
    }

    #[test]
    fn waking_waits_for_the_watcher_even_when_nothing_changed() {
        with_two_overlays("wake", |parts| {
            use crate::system::{AppWindow, On, Spot, SpotKind};
            let host = parts.overlays;
            let shared = &host.shared;
            let icon = Spot {
                id: "icon".into(), on: On::Desktop, kind: SpotKind::Edge, x1: 100, x2: 200, y: 200,
                room: None, bar: None, line: None, at_left: false, stand_only: false, by_hand: false, hold: Default::default(),
                weight: 1.0, app: String::new(), app_name: String::new(),
            };
            let text = Spot {
                id: "seat".into(), on: On::Window(1), kind: SpotKind::Line,
                x1: 500, x2: 600, line: Some(20), ..icon.clone()
            };
            let snapshot = Snapshot {
                monitors: shared.lock().monitors.clone(),
                windows: vec![AppWindow {
                    id: 1, pid: 1, owner: String::new(), class: String::new(),
                    bounds: Rect::new(300, 100, 800, 600), z: 1, in_parts: None,
                }],
                spots: vec![icon, text],
                ..Snapshot::default()
            };
            let publish = || assert!(!desktop::update(shared, snapshot.clone()).rebuild);
            publish();
            let (config, heard) = attached(parts, "overlay-0");
            let surfaces = &config.world.as_ref().unwrap().surfaces;
            assert!(surfaces.iter().any(|s| s.id.ends_with(":icon:top")));
            assert!(surfaces.iter().any(|s| s.id.ends_with(":seat:t")));
            for (off, on) in [
                (SessionEvent::Suspended, SessionEvent::Resumed),
                (SessionEvent::Locked, SessionEvent::Unlocked),
                (SessionEvent::Inactive, SessionEvent::Active),
                (SessionEvent::DisplayOff, SessionEvent::DisplayOn),
            ] {
                heard.lock().unwrap().clear();
                host.session(off);
                host.session(on);
                publish(); // a look already in progress before wake
                assert!(shared.lock().overlays[0].paused);
                assert!(shared.apps.take_refresh(), "even an identical picture must be published");
                assert!(!desktop::update(shared, Snapshot::default()).rebuild);
                assert!(shared.lock().overlays[0].paused, "the displays are still coming back");
                publish();
                assert_eq!(shared.lock().overlays[0].world, config.world);
                assert_eq!(only(&heard, &["pause", "resume", "world"]).iter().map(|e| e["type"].clone()).collect::<Vec<_>>(),
                    [json!("pause"), json!("resume")]);
            }
        });
    }

    #[test]
    fn every_page_hears_at_once_that_a_window_is_switched_off_though_nothing_moved() {
        with_two_overlays("barred", |parts| {
            use crate::system::AppWindow;
            let shared = &parts.overlays.shared;
            // Across both monitors.
            let window = AppWindow {
                id: 1, pid: 1, owner: String::new(), class: String::new(),
                bounds: Rect::new(1500, 100, 2500, 600), z: 1, in_parts: None,
            };
            let on = Snapshot { monitors: shared.lock().monitors.clone(), windows: vec![window], ..Snapshot::default() };
            let off = Snapshot { barred: vec![1], ..on.clone() };
            let publish = |snapshot: &Snapshot| assert!(!desktop::update(shared, snapshot.clone()).rebuild);
            publish(&on);
            let pages = ["overlay-0", "overlay-1"].map(|label| (label, attached(parts, label)));
            for (n, (snapshot, tops)) in [(&off, 0), (&on, 1)].into_iter().enumerate() {
                publish(snapshot);
                publish(snapshot); // the next look, with nothing new in it
                for (label, (config, heard)) in &pages {
                    let worlds = only(heard, &["world"]);
                    assert_eq!(worlds.len(), n + 1, "{label}");
                    let world = &worlds[n]["world"];
                    assert_eq!(world["surfaces"].as_array().unwrap().len(), tops);
                    assert_eq!(world["occluders"].as_array().unwrap().len(), 1, "it hides what is behind it either way");
                    assert_eq!(world["occluders"][0]["walkable"], if tops == 0 { json!(false) } else { Value::Null });
                    answered(shared, label, config.page, Some(n as u64 + 1), Instant::now()).unwrap();
                }
            }
        });
    }

    #[test]
    fn every_page_starts_with_the_mode_that_counts_and_hears_of_the_next() {
        with_two_overlays("mode", |parts| {
            let mode = |config: &OverlayConfig| serde_json::to_value(config).unwrap()["mode"].clone();
            let (first, heard) = attached(parts, "overlay-0");
            assert_eq!(mode(&first), json!({ "mode": "lively", "until": null, "back": null, "chosen": false, "rev": 0 }));
            let change = |wish| parts.overlays.modes().change(parts.settings, wish, crate::modes::clock, |changed| parts.overlays.mode_changed(changed)).unwrap();
            change(Wish::Mode(Mode::Ambient));
            let (second, heard_there) = attached(parts, "overlay-1");
            assert_eq!(mode(&second), json!({ "mode": "ambient", "until": null, "back": null, "chosen": true, "rev": 1 }));
            change(Wish::Mode(Mode::Wild));
            change(Wish::Stay(true));
            let revs = |heard: &Mutex<Vec<Value>>| only(heard, &["mode"]).iter().map(|told| told["rev"].as_u64().unwrap()).collect::<Vec<_>>();
            assert_eq!((revs(&heard), revs(&heard_there)), (vec![1, 2, 3], vec![2, 3]));
            assert_eq!(only(&heard, &["mode"]).pop().unwrap(),
                json!({ "type": "mode", "mode": "wild", "until": null, "back": "ambient", "chosen": true, "rev": 3, "gently": false }));
        });
    }

    #[test]
    fn a_page_that_attaches_while_the_mode_changes_ends_with_the_last_one() {
        with_two_overlays("mode-race", |parts| {
            let (overlays, settings) = (parts.overlays, parts.settings);
            for round in 0..200 {
                let wanted = [Mode::Ambient, Mode::Relaxed][round % 2];
                let (config, heard) = std::thread::scope(|scope| {
                    scope.spawn(|| overlays.modes().change(settings, Wish::Mode(wanted), crate::modes::clock, |changed| overlays.mode_changed(changed)).unwrap());
                    attached(parts, "overlay-0")
                });
                // (As the page does it: only what is newer than what it has.)
                let mut has = serde_json::to_value(&config).unwrap()["mode"].clone();
                for told in only(&heard, &["mode"]) {
                    if told["rev"].as_u64() > has["rev"].as_u64() {
                        has = told;
                    }
                }
                assert_eq!(has["mode"], json!(wanted), "{round}");
            }
        });
    }

    /// Everything that page has about the modes: what it started with, or the newest of what it heard since.
    fn saved_modes(config: &OverlayConfig, heard: &Mutex<Vec<Value>>) -> Value {
        let mut has = serde_json::to_value(config).unwrap()["savedModes"].clone();
        for told in only(heard, &["modes"]) {
            if told["rev"].as_u64() > has["rev"].as_u64() {
                has = json!({ "is": told["is"], "rev": told["rev"] });
            }
        }
        has
    }

    /// Saves `n` for the modes and tells the overlays, as `modes::change_modes` does.
    fn save_modes(parts: &Parts<'_>, n: usize) {
        let (was, now) = (parts.settings.get("modes.all"), Some(n.to_string()));
        let ask = Ask { was: [("modes.all".to_string(), was)].into(), now: [("modes.all".to_string(), now)].into(), ..Ask::default() };
        let answer = parts.overlays.modes().save(parts.settings, &ask, crate::modes::clock, true, |news| {
            let News::Saved(saved) = news else { panic!("{news:?}") };
            parts.overlays.modes_saved(saved);
        });
        assert!(answer.unwrap().ok);
    }

    #[test]
    fn every_page_starts_with_what_is_saved_for_the_modes_and_hears_of_every_change() {
        with_two_overlays("modes", |parts| {
            parts.settings.set("activity", "calm").unwrap();
            let (first, heard) = attached(parts, "overlay-0");
            assert_eq!(serde_json::to_value(&first).unwrap()["savedModes"], json!({ "is": {}, "rev": 0 }));
            save_modes(parts, 1);
            let (second, heard_there) = attached(parts, "overlay-1");
            assert_eq!(serde_json::to_value(&second).unwrap()["savedModes"], json!({ "is": { "modes.all": "1" }, "rev": 1 }));
            assert_eq!(serde_json::to_value(&second).unwrap()["store"], json!({ "activity": "calm" }), "they are not among the others");
            save_modes(parts, 2);
            let all = json!({ "type": "modes", "is": { "modes.all": "2" }, "rev": 2 });
            assert_eq!(only(&heard, &["modes"]), [json!({ "type": "modes", "is": { "modes.all": "1" }, "rev": 1 }), all.clone()]);
            assert_eq!(only(&heard_there, &["modes"]), [all]);
        });
    }

    #[test]
    fn a_page_that_attaches_while_the_modes_are_saved_ends_with_the_last_change() {
        with_two_overlays("modes-race", |parts| {
            for round in 0..40 {
                let (config, heard) = std::thread::scope(|scope| {
                    scope.spawn(|| save_modes(parts, round));
                    attached(parts, "overlay-0")
                });
                assert_eq!(saved_modes(&config, &heard), json!({ "is": { "modes.all": round.to_string() }, "rev": round + 1 }));
            }
        });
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
        let config = attach_page(parts, label, |_| Ok(events)).unwrap();
        answered(&parts.overlays.shared, label, config.page, None, Instant::now()).unwrap();
        (config, heard)
    }

    /// A window whose page runs scripts as on macOS: one asked for on the main thread (the test's) at once, one asked for on
    /// any other when the main thread gets to it (`turn`).
    struct Scripts {
        main: std::thread::ThreadId,
        ran: Mutex<Vec<String>>,
        waiting: Mutex<Vec<String>>,
    }

    impl Scripts {
        fn new() -> Arc<Scripts> {
            Arc::new(Scripts { main: std::thread::current().id(), ran: Mutex::default(), waiting: Mutex::default() })
        }
        fn evaluator(self: &Arc<Self>) -> impl Fn(String) -> tauri::Result<()> + Send + 'static {
            let window = Arc::clone(self);
            move |script: String| {
                if script.contains("can't be run") {
                    return Err(tauri::Error::WebviewNotFound);
                }
                let at_once = std::thread::current().id() == window.main;
                if at_once { &window.ran } else { &window.waiting }.lock().unwrap().push(script);
                Ok(())
            }
        }
        /// On macOS only the window's evaluator stands in. Elsewhere exercise the same scripts directly.
        fn attach(self: &Arc<Self>, parts: &Parts<'_>, label: &str) -> OverlayConfig {
            let config = if cfg!(target_os = "macos") {
                let events = Channel::new(|_| panic!("macOS sent the event through the page's channel"));
                attach_window(parts, label, events, self.evaluator()).unwrap()
            } else {
                attach_page(parts, label, |page| as_data(page, self.evaluator())).unwrap()
            };
            answered(&parts.overlays.shared, label, config.page, None, Instant::now()).unwrap();
            config
        }
        /// The main thread gets to what waits, once `count` scripts have been asked for in all. What the page heard until then.
        fn turn(&self, page: u64, count: usize) -> Vec<Value> {
            self.turn_of(page, count, |_| true)
        }
        /// The same, but only those that are `about` something count, and only they are answered: others come between them.
        fn turn_of(&self, page: u64, count: usize, about: impl Fn(&Value) -> bool) -> Vec<Value> {
            let end = Instant::now() + Duration::from_secs(20);
            // (Anything beside the one argument, or one that isn't JSON, and WebKit compiles it.)
            let data = |script: &String| serde_json::from_str::<(u64, Value)>(script.strip_prefix("fromApp(")?.strip_suffix(')')?).ok();
            let heard = |scripts: &[String]| -> Vec<Value> {
                let all = scripts.iter().map(|script| {
                    let (number, event) = data(script).unwrap_or_else(|| panic!("not one call with plain data: {script}"));
                    assert_eq!(number, page);
                    event
                });
                all.filter(|event| about(event)).collect()
            };
            loop {
                let (mut ran, mut waiting) = (self.ran.lock().unwrap(), self.waiting.lock().unwrap());
                if heard(&ran).len() + heard(&waiting).len() >= count {
                    ran.append(&mut waiting);
                    return heard(&ran);
                }
                assert!(Instant::now() < end, "asked for: {ran:?} and {waiting:?}, not {count}");
                drop((ran, waiting));
                std::thread::sleep(Duration::from_millis(1));
            }
        }
    }

    #[test]
    fn one_world_in_flight_on_either_transport_and_the_newest_before_resume() {
        with_two_overlays("worlds", |parts| {
            let shared = &parts.overlays.shared;
            let (first, channel) = attached(parts, "overlay-0");
            let scripts = Scripts::new();
            let second = scripts.attach(parts, "overlay-1");
            let snapshot = Snapshot { monitors: shared.lock().monitors.clone(), ..Snapshot::default() };
            for (i, config) in [first, second].iter().enumerate() {
                let read = |count| if i == 0 { channel.lock().unwrap().clone() } else { scripts.turn(config.page, count) };
                let send = |n: u32| {
                    let mut st = shared.lock();
                    let o = &mut st.overlays[i];
                    let mut world = desktop::world_for(o, &snapshot).unwrap();
                    world.over = vec![crate::system::Bounds { l: 0.0, t: 0.0, r: 100.0, b: 100.0 }; 500];
                    world.ceiling = f64::from(n);
                    o.new_world(world, None);
                };
                let ack = |page, serial| answered(shared, &config.label, page, Some(serial), Instant::now()).unwrap();
                send(1);
                for n in 2..=100 {
                    send(n);
                }
                ack(config.page + 10, 1);
                {
                    let st = shared.lock();
                    let o = &st.overlays[i];
                    o.send(HostEvent::Hold { id: "bit".into(), x: 0.0, y: 0.0, grab: 7, turn: 1 });
                    o.send(HostEvent::Cancel { grab: 7 });
                }
                let events = read(3);
                assert_eq!(events.iter().map(|e| e["type"].as_str().unwrap()).collect::<Vec<_>>(), ["world", "hold", "cancel"]);
                assert_eq!(events[0]["world"]["ceiling"], 1.0);
                ack(config.page, 1);
                send(101);
                ack(config.page, 1); // duplicate
                let mut st = shared.lock();
                st.overlays[i].fullscreen = true;
                st.over_full_screen = false;
                shared.sync_pause(&mut st);
                st.overlays[i].fullscreen = false;
                shared.sync_pause(&mut st);
                drop(st);
                let events = read(5);
                assert_eq!(events.len(), 5);
                assert_eq!(events[3]["world"]["ceiling"], 100.0);
                assert_eq!(events[4]["type"], "pause");
                ack(config.page, 2);
                let events = read(7);
                assert_eq!(events[5]["world"]["ceiling"], 101.0);
                assert_eq!(events[6]["type"], "resume");
            }
        });
    }

    #[test]
    fn on_macos_a_page_gets_each_event_as_one_call_with_plain_data() {
        let window = Scripts::new();
        let events = as_data(3, window.evaluator()).unwrap();
        let said = [
            HostEvent::Pause,
            HostEvent::Idle { ms: 1000, active: true, worked: 2000 },
            HostEvent::Stored { key: "a \"key\"".into(), value: "one)\ntwo\u{2028}('three')".into() },
        ];
        for event in &said {
            events.send(event.clone()).unwrap();
        }
        assert_eq!(window.turn(3, said.len()), said.map(|event| serde_json::to_value(event).unwrap()));
    }

    #[test]
    fn a_pause_still_waiting_when_the_window_loads_anew_bears_the_old_page_number() {
        with_two_overlays("late-pause", |parts| {
            let _ = attached(parts, "overlay-0");
            let window = Scripts::new();
            let old = window.attach(parts, "overlay-1");
            parts.overlays.set_paused(true, || {});
            parts.overlays.page_lost("overlay-1", "test");
            parts.overlays.set_paused(false, || {});
            let new = window.attach(parts, "overlay-1");
            assert_eq!((old.page, new.page, new.paused), (2, 3, false));
            assert!(window.ran.lock().unwrap().is_empty(), "the pause should wait for the main thread");
            assert_eq!(window.turn(old.page, 1), [json!({ "type": "pause" })]);
            // The very call the new page gets in overlay.test.mjs.
            assert_eq!(window.ran.lock().unwrap()[0], include_str!("../../../tests/overlay-pause.js").trim());
        });
    }

    #[test]
    fn on_macos_an_event_that_cant_be_run_keeps_no_other_waiting() {
        let window = Scripts::new();
        let events = as_data(3, window.evaluator()).unwrap();
        for key in ["first", "can't be run", "last"] {
            events.send(HostEvent::Stored { key: key.into(), value: String::new() }).unwrap();
        }
        let keys: Vec<Value> = window.turn(3, 2).iter().map(|event| event["key"].clone()).collect();
        assert_eq!(keys, ["first", "last"]);
        // Its page is gone: nothing holds the window any more.
        drop(events);
        let end = Instant::now() + Duration::from_secs(20);
        while Arc::strong_count(&window) > 1 {
            assert!(Instant::now() < end, "the page's thread is still there");
            std::thread::sleep(Duration::from_millis(1));
        }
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

    #[test]
    fn all_first_start_messages_survive_replacing_the_page_until_acknowledged() {
        with_two_overlays("first-start", |parts| {
            parts.overlays.offer_hint(Hint { click: "Click me", tray: "Look there" });
            parts.overlays.offer_notice("Some of it flashes");
            let shared = &parts.overlays.shared;
            shared.lock().offer = Some(Offer { text: "Click for icons", after_ms: 1000, part: "accessibility" });
            let label = "overlay-0";
            put(parts, "bit", "display:0");
            let attach = |label| attach_page(parts, label, |_| Ok(Channel::new(|_| Ok(())))).unwrap();
            let first = attach(label);
            assert!(first.hint.is_some() && first.notice.is_some() && first.offer.is_some());
            for kind in [FirstStart::Hint, FirstStart::Flashing, FirstStart::Accessibility] {
                assert!(first_start_from(shared, label, first.page, kind, false, |_| Ok(true)).unwrap());
            }
            parts.overlays.page_lost(label, "reload");
            let other = attach("overlay-1");
            assert!(other.hint.is_none() && other.notice.is_none() && other.offer.is_none());
            // The other display becomes primary and a new page attaches.
            {
                let mut st = shared.lock();
                st.overlays[0].monitor.primary = false;
                st.overlays[1].monitor.primary = true;
            }
            put(parts, "bit", "display:1");
            let replacement = attach("overlay-1");
            assert!(replacement.hint.is_some() && replacement.notice.is_some() && replacement.offer.is_some());
            for kind in [FirstStart::Hint, FirstStart::Flashing, FirstStart::Accessibility] {
                let say = |label, page| first_start_from(shared, label, page, kind, true, |_| Ok(true)).unwrap();
                assert!(!say(label, first.page));
                assert!(!say("overlay-1", other.page));
                assert!(say("overlay-1", replacement.page));
                assert!(!say("overlay-1", replacement.page));
            }
            let after = attach("overlay-1");
            assert!(after.hint.is_none() && after.notice.is_none() && after.offer.is_none());
        });
    }

    /// On that monitor from now on, whether it was on screen before or not.
    fn put(parts: &Parts<'_>, id: &str, monitor: &str) {
        let mut st = parts.overlays.shared.lock();
        let State { cast, rng, .. } = &mut *st;
        if !cast.add(id, monitor, Instant::now(), rng) {
            cast.get_mut(id).unwrap().moves_to(monitor.into(), Instant::now());
        }
    }

    #[test]
    fn the_notice_is_said_where_somebody_is_and_read_everywhere() {
        with_two_overlays("notice", |parts| {
            parts.overlays.offer_notice("Some of it flashes");
            let shared = &parts.overlays.shared;
            put(parts, "bit", "display:1");
            let (left, left_heard) = attached(parts, "overlay-0");
            let (right, right_heard) = attached(parts, "overlay-1");
            assert!(left.notice.is_none() && right.notice.is_some(), "nobody is on the primary monitor");
            let asks = |(label, page): (&str, u64), read| first_start_from(shared, label, page, FirstStart::Flashing, read, |_| Ok(true)).unwrap();
            let (left, right) = (("overlay-0", left.page), ("overlay-1", right.page));
            // A look, as once a second: how many were told that it's for them now, left and right.
            let look = || {
                shared.sync_notice(&mut shared.lock());
                [&left_heard, &right_heard].map(|heard| {
                    let told = only(heard, &["firstStart"]);
                    heard.lock().unwrap().clear();
                    assert!(told.iter().all(|event| event["notice"] == "Some of it flashes" && event["hint"].is_null() && event["offer"].is_null()));
                    told.len()
                })
            };
            let may = || [asks(left, false), asks(right, false)];
            assert_eq!((look(), may()), ([0, 0], [false, true]));
            put(parts, "bit", "display:0");
            assert_eq!((look(), may()), ([1, 0], [true, false]), "it goes along with the only one there is");
            put(parts, "duck", "display:1");
            assert_eq!((look(), may()), ([0, 0], [true, false]), "one page alone");
            shared.lock().overlays[0].paused = true;
            assert_eq!((look(), may()), ([0, 1], [false, true]), "the first monitor is hidden");
            shared.lock().overlays[0].paused = false;
            assert_eq!((look(), may()), ([0, 0], [false, true]), "it stays where it is being said");
            for id in ["bit", "duck"] {
                shared.lock().cast.remove(id);
            }
            assert_eq!((look(), may()), ([0, 0], [false, false]));
            put(parts, "bit", "display:1");
            assert_eq!((look(), may()), ([0, 1], [false, true]), "somebody is there again");
            // Away for a moment only, and the page asked in that moment.
            shared.lock().cast.remove("bit");
            assert_eq!(may(), [false, false]);
            put(parts, "bit", "display:1");
            assert_eq!((look(), may()), ([0, 1], [false, true]), "it is told again");
            put(parts, "duck", "display:0");
            assert!(asks(left, true), "a click counts on either");
            assert_eq!((look(), may(), asks(right, true)), ([0, 0], [false, false], false));
        });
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
    fn a_show_me_tells_its_page_with_whom_and_what() {
        with_two_overlays("show-me-what", |parts| {
            let (_, heard) = attached(parts, "overlay-0");
            let _alone = parts.overlays.show_me("bit", "weather", None, None).unwrap();
            let _both = parts.overlays.show_me("bit", "weather", Some("clawd"), Some("fight")).unwrap();
            let told: Vec<_> = only(&heard, &["showMe"]).iter().map(|e| (e["key"].clone(), e["with"].clone(), e["what"].clone())).collect();
            assert_eq!(told, [(json!("weather"), Value::Null, Value::Null), (json!("weather"), json!("clawd"), json!("fight"))]);
        });
    }

    #[test]
    fn a_new_primary_validates_the_designs_its_page_already_has() {
        with_two_overlays("promoted", |parts| {
            save(parts, &whole(BLUE, ""));
            let (page, heard) = attached(parts, "overlay-1");
            assert!(!page.report_made);
            save(parts, &whole(GREEN, ""));
            let rev = parts.made.now(MADE).rev;
            let shared = &parts.overlays.shared;
            {
                let mut st = shared.lock();
                st.overlays[0].monitor.primary = false;
                st.overlays[1].monitor.primary = true;
                desktop::primary_changed(shared, &st, Some("overlay-0"));
            }
            assert_eq!(only(&heard, &["firstStart"])[0]["revisions"][MADE], rev);
            let now = crate::panel::put_on_screen(parts, MADE, true, None).unwrap();
            assert_eq!(now.companions, [MADE]);
            assert_eq!(only(&heard, &["appear"]).len(), 1, "the only answering monitor");
            let rejected = MadeReady { id: MADE.into(), rev, ready: false };
            page_made_ready(parts, &page.label, page.page, &[rejected]).unwrap();
            assert_eq!(parts.overlays.present(), ["bit"]);
        });
    }

    #[test]
    fn repairing_a_design_before_the_page_answers_cancels_the_queued_fallback() {
        with_two_overlays("deferred-repair", |parts| {
            let host = parts.overlays;
            save(parts, &whole(BLUE, ""));
            crate::panel::put_on_screen(parts, MADE, true, None).unwrap();
            let (page, heard) = attached(parts, "overlay-0");
            let menu = parts.panel.listen();
            let answer = |at| answered(&host.shared, &page.label, page.page, None, at).unwrap();
            assert!(!answer(Instant::now() - lease::HOLDS));
            let report = |ready| {
                let file = MadeReady { id: MADE.into(), rev: parts.made.now(MADE).rev, ready };
                page_made_ready(parts, &page.label, page.page, &[file]).unwrap();
            };
            report(false);
            assert!(host.is_chosen(MADE));
            assert_eq!(host.cast(), ["bit"]);
            save(parts, &whole(GREEN, ""));
            report(true);
            assert_eq!(host.cast(), [MADE]);
            assert_eq!(parts.settings.get(crate::cast::SAVED_KEY), Some(format!(r#"["{MADE}"]"#)));
            assert_eq!(only(&menu, &["cast"]).iter().map(|e| e["companions"].clone()).collect::<Vec<_>>(), [json!([]), json!([])]);
            assert!(only(&heard, &["appear"]).is_empty());
            assert_eq!(hears(parts, &page.label, page.page)["cast"], json!([MADE]));
        });
    }

    #[test]
    fn a_lost_page_leaves_no_drawing_validation_or_pending_delivery() {
        with_two_overlays("lost-page", |parts| {
            let host = parts.overlays;
            let label = "overlay-0";
            save(parts, &whole(BLUE, ""));
            let (page, _) = attached(parts, label);
            host.drew(label, page.page).unwrap();
            answered(&host.shared, label, page.page, None, Instant::now() - lease::HOLDS).unwrap();
            host.set_on_screen(MADE, true, |_, _| {});
            {
                let st = host.shared.lock();
                let o = &st.overlays[0];
                assert!(o.drew && o.answered.is_some() && o.made_revs.contains_key(MADE));
            }
            host.page_ended(parts.panel, label, true);
            {
                let st = host.shared.lock();
                let o = &st.overlays[0];
                assert!(!o.drew && o.answered.is_none() && o.made_revs.is_empty());
            }
            let (new, heard) = attached(parts, label);
            assert_eq!(new.companions, [MADE]);
            assert!(only(&heard, &["appear"]).is_empty(), "already in the initial cast");
            host.drew(label, page.page).unwrap();
            let rejected = MadeReady { id: MADE.into(), rev: page.made.files[0].rev, ready: false };
            page_made_ready(parts, label, page.page, &[rejected]).unwrap();
            assert!(!host.ready_after_move());
            assert_eq!(host.present(), [MADE]);
        });
    }

    #[test]
    fn unusable_startup_designs_leave_the_cast_without_losing_the_saved_choice() {
        let selected = format!(r#"["{MADE}"]"#);
        let mixed = format!(r#"["bit","{MADE}"]"#);
        let emptied = format!(r#"["{MADE}",null]"#);
        for (name, list, expected, fallback) in [
            ("only-choice", selected.as_str(), &["bit"][..], true),
            ("mixed", mixed.as_str(), &["bit"][..], false),
            ("empty", "[]", &[][..], false),
            ("emptied", emptied.as_str(), &[][..], false),
        ] {
            with_two_overlays(name, |parts| {
                let Parts { settings, overlays, panel, made, .. } = parts;
                let menu = panel.listen();
                save(parts, r#"{"format":"companion","version":1}"#);
                settings.set(crate::cast::SAVED_KEY, list).unwrap();
                let restored = crate::cast::restore(Some(list), |id| parts.is_companion(id));
                {
                    let mut st = overlays.shared.lock();
                    let State { cast, monitors, rng, .. } = &mut *st;
                    *cast = Cast::new(&[restored.clone()], monitors, WANDER_EVERY, Instant::now(), rng);
                }
                let (start, _) = attached(parts, "overlay-0");
                let (other, _) = attached(parts, "overlay-1");
                assert_eq!(start.companions, restored);
                let rejected = MadeReady { id: MADE.into(), rev: start.made.files[0].rev, ready: false };
                page_made_ready(parts, "overlay-1", other.page, std::slice::from_ref(&rejected)).unwrap();
                assert_eq!(overlays.cast(), restored, "wait for the primary page");
                page_made_ready(parts, "overlay-0", start.page, std::slice::from_ref(&rejected)).unwrap();
                assert_eq!(overlays.cast(), expected);
                assert_eq!(overlays.shared.apps.pace() == AppsPace::Off, expected.is_empty(),
                    "the finder follows the validated cast immediately");
                assert_eq!(settings.get(crate::cast::SAVED_KEY).as_deref(), Some(list));
                let seen = only(&menu, &["cast"]);
                if restored.iter().any(|id| id == MADE) {
                    assert_eq!(seen.len(), 1);
                    assert_eq!(seen[0]["companions"], json!(expected));
                } else {
                    assert!(seen.is_empty());
                }

                if fallback {
                    save(parts, &whole(BLUE, ""));
                    let fixed = MadeReady { id: MADE.into(), rev: made.now(MADE).rev, ready: true };
                    page_made_ready(parts, "overlay-0", start.page, &[fixed]).unwrap();
                    page_made_ready(parts, "overlay-0", start.page, &[rejected]).unwrap();
                    assert_eq!(overlays.cast(), [MADE]);
                    assert_eq!(settings.get(crate::cast::SAVED_KEY).as_deref(), Some(list));
                }
            });
        }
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
            let (here, first) = attached(parts, "overlay-0");
            let (there, second) = attached(parts, "overlay-1");
            let (here, there) = (("overlay-0", here.page), ("overlay-1", there.page));
            save(parts, &whole(BLUE, ""));
            let on = |on: bool| {
                crate::panel::put_on_screen(parts, MADE, on, None).unwrap();
            };
            on(true);
            let report = |last: bool| Failed { id: MADE.into(), failure: Failure { text: "oops".into(), last } };
            let appear = json!({ "type": "appear", "id": MADE });

            // Not from a page that doesn't have it, nor about one who only visits.
            page_failed(parts, there, MADE, "oops", false).unwrap();
            page_failed(parts, here, "bit", "oops", false).unwrap();
            assert!(page_failed(parts, ("settings", here.1), MADE, "oops", false).is_err());
            assert!(overlays.failures().is_empty() && only(&menu, &["failed"]).is_empty());

            // A window opened later finds it in its list. It is in the cast and saved all the same.
            page_failed(parts, here, MADE, "oops", false).unwrap();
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
            page_failed(parts, here, MADE, "oops", true).unwrap();
            assert_eq!(overlays.failures(), [report(true)]);
            save(parts, &whole(BLUE, "2"));
            assert_eq!(overlays.failures(), [report(true)], "the same design would only stop again");
            save(parts, &whole(GREEN, "2"));
            let last_two: Vec<Value> = first.lock().unwrap().iter().rev().take(2).rev().cloned().collect();
            assert_eq!(last_two, [json!({ "type": "madeSaved", "id": MADE, "rev": parts.made.now(MADE).rev, "text": design(GREEN) }), appear]);
            assert!(overlays.failures().is_empty());

            // Taken off, or its page starts over: nothing is left of it.
            page_failed(parts, here, MADE, "oops", false).unwrap();
            on(false);
            assert!(overlays.failures().is_empty());
            on(true);
            page_failed(parts, here, MADE, "oops", false).unwrap();
            attached(parts, "overlay-0");
            assert!(overlays.failures().is_empty());
            assert!(only(&second, &["appear", "vanish"]).is_empty());
        });
    }

    /// What the page with that number hears when it gives a sign of life now.
    fn hears(parts: &Parts<'_>, label: &str, page: u64) -> Value {
        json!(parts.overlays.alive(label, page, None, None, Instant::now()).unwrap())
    }

    #[test]
    fn a_sign_of_life_is_answered_with_who_is_there_who_goes_what_is_in_the_hand_and_whether_it_is_paused() {
        at_a_desk("truth", |d| {
            let hears = |i: usize| hears(d.parts, &format!("overlay-{i}"), d.pages[i]);
            let stretch = d.shared.lock().overlays[0].lease.stretch();
            let quiet = |cast: &[&str]| json!({ "cast": cast, "trip": null, "grab": null, "paused": false, "stretch": stretch });
            assert_eq!([hears(0), hears(1)], [quiet(&["bit"]), quiet(&[])]);
            let question = asks(d.shared, "bit", settled(d.shared)).unwrap();
            assert_eq!((hears(0)["trip"].clone(), hears(1)["trip"].clone()), (json!(question), Value::Null));
            // In the hand it belongs to whoever holds it.
            let g = d.grab(0, 1);
            d.mouse(ON_IT, LEFT);
            d.says(0, g, 0, true, Some("bit"));
            assert_eq!((hears(0)["cast"].clone(), hears(0)["grab"].clone()), (json!(["bit"]), json!(g)));
            d.mouse(THERE, LEFT);
            assert_eq!(hears(0), quiet(&[]), "and where it was carried away from nobody is asked any more");
            assert_eq!((hears(1)["cast"].clone(), hears(1)["grab"].clone()), (json!(["bit"]), json!(g)));
            d.mouse(THERE, 0);
            assert_eq!(hears(1), quiet(&["bit"]));
            // One that stopped is off the screen until it is tried again.
            page_failed(d.parts, ("overlay-1", d.pages[1]), "bit", "oops", false).unwrap();
            assert_eq!(hears(1), quiet(&[]));
            d.pause(|st| st.pause.locked = true);
            assert_eq!((hears(1)["paused"].clone(), hears(1)["stretch"].clone()), (json!(true), json!(stretch + 1)));
            d.pause(|st| st.pause.locked = false);
            assert_eq!((hears(1)["paused"].clone(), hears(1)["stretch"].clone()), (json!(false), json!(stretch + 1)));
        });
    }

    #[test]
    fn a_page_that_was_replaced_hears_that_it_is_none_and_what_it_says_changes_nothing() {
        at_a_desk("replaced", |d| {
            let host = d.parts.overlays;
            let (new, _) = attached(d.parts, "overlay-0");
            let old = host.alive("overlay-0", d.pages[0], None, None, Instant::now());
            assert_eq!(old, Err("overlay-0 is not an overlay".into()));
            page_failed(d.parts, ("overlay-0", d.pages[0]), "bit", "oops", true).unwrap();
            assert!(host.failures().is_empty());
            assert_eq!(hears(d.parts, "overlay-0", new.page)["cast"], json!(["bit"]));
            page_failed(d.parts, ("overlay-0", new.page), "bit", "oops", true).unwrap();
            assert_eq!(host.failures().len(), 1);
        });
    }

    #[test]
    fn a_page_that_only_hung_goes_on_when_it_gives_a_sign_of_life_after_all() {
        // With somebody else to go to, and alone.
        for alone in [false, true] {
            at_a_desk("wakes", |d| {
                let host = d.parts.overlays;
                let start = Instant::now() + Duration::from_secs(60);
                d.shared.lock().overlays[1].given_up = alone;
                host.page_ended(d.parts.panel, "overlay-0", true);
                assert_eq!(host.reloads().take_due(start), ["overlay-0"]);
                // It attaches, and then it hangs before its first sign of life.
                let hung = attach_page(d.parts, "overlay-0", |_| Ok(Channel::new(|_| Ok(())))).unwrap();
                host.ends_silent_pages(start + Duration::from_secs(30));
                assert!(d.shared.lock().overlays[0].given_up);
                let moved = transfer::rehome(&mut d.shared.lock(), Instant::now());
                assert_eq!(moved.len(), usize::from(!alone));
                let truth = host.alive("overlay-0", hung.page, None, Some(true), start + Duration::from_secs(31)).unwrap();
                assert_eq!(json!(truth)["cast"], if alone { json!(["bit"]) } else { json!([]) });
                {
                    let st = d.shared.lock();
                    assert!(!st.overlays[0].given_up && st.overlays[0].ready());
                }
                assert!(host.reloads().take_due(start + Duration::from_secs(600)).is_empty(), "nothing is loaded anew");
                assert!(!host.reloads().stopped());
            });
        }
    }

    #[test]
    fn a_world_that_never_got_there_goes_out_again_and_the_end_of_the_pause_with_it() {
        with_two_overlays("lost-world", |parts| {
            let shared = &parts.overlays.shared;
            let (page, heard) = attached(parts, "overlay-0");
            {
                let mut st = shared.lock();
                let snapshot = Snapshot { monitors: st.monitors.clone(), ..Snapshot::default() };
                let world = desktop::world_for(&st.overlays[0], &snapshot).unwrap();
                // One is under way, and the next one waits behind it.
                st.overlays[0].new_world(world.clone(), None);
                st.overlays[0].new_world(world, None);
                for locked in [true, false] {
                    st.pause.locked = locked;
                    let _ = shared.sync_pause(&mut st);
                }
            }
            let after = |sec: u64| {
                let at = Instant::now() + Duration::from_secs(sec);
                json!(parts.overlays.alive("overlay-0", page.page, None, None, at).unwrap())["paused"].clone()
            };
            let of_it = || only(&heard, &["world", "resume"]).iter().map(|e| (e["type"].clone(), e["serial"].clone())).collect::<Vec<_>>();
            assert_eq!(after(1), json!(true), "it waits for that world");
            assert_eq!(of_it(), [(json!("world"), json!(1))]);
            assert_eq!(after(4), json!(false));
            assert_eq!(of_it(), [(json!("world"), json!(1)), (json!("world"), json!(2)), (json!("resume"), Value::Null)]);
        });
    }

    /// The monitors are looked at for the first time; from when on somebody can be asked to go to another one.
    fn settled(shared: &Shared) -> Instant {
        let now = Instant::now();
        transfer::wander(shared, &mut shared.lock(), now);
        now + Duration::from_secs(20)
    }

    /// Its time to go to another monitor comes at `now`. The number of the question, if it is asked.
    fn asks(shared: &Shared, id: &str, now: Instant) -> Option<u64> {
        let mut st = shared.lock();
        st.cast.get_mut(id).unwrap().next_wander = now;
        transfer::wander(shared, &mut st, now);
        st.cast.get(id).unwrap().leaving.as_ref().map(|asked| asked.question)
    }

    /// The page of that overlay, with that number, says that it is gone.
    fn gone(shared: &Shared, from: (usize, u64), id: &str, question: u64) {
        transfer::wandered(shared, &mut shared.lock(), from, id, Answer { question, gone: true }, 1920.0);
    }

    fn monitor_of(shared: &Shared, id: &str) -> Option<String> {
        shared.lock().cast.get(id).map(|m| m.monitor.clone())
    }

    #[test]
    fn an_answer_about_an_earlier_question_moves_nobody() {
        with_two_overlays("stays", |parts| {
            let shared = &parts.overlays.shared;
            let (page, first) = attached(parts, "overlay-0");
            let (_, second) = attached(parts, "overlay-1");
            save(parts, &whole(BLUE, ""));
            crate::panel::put_on_screen(parts, MADE, true, None).unwrap();
            let start = settled(shared);
            let asked = |minute: u64| asks(shared, MADE, start + Duration::from_secs(60 * minute)).unwrap();
            let answer = |question: u64| {
                gone(shared, (0, page.page), MADE, question);
                monitor_of(shared, MADE)
            };
            // The page hears the number of the question.
            let old = asked(0);
            assert_eq!(only(&first, &["wander"]), [json!({ "type": "wander", "id": MADE, "side": "right", "question": old, "room": false })]);
            remove(parts);
            assert_eq!(answer(old), None);
            // Back before the answer came: it is where it appeared, and only there.
            bring_back(parts);
            let old = asked(1);
            remove(parts);
            bring_back(parts);
            let new = asked(2);
            assert_ne!(old, new);
            assert_eq!(answer(old).as_deref(), Some("display:0"));
            assert!(shared.lock().cast.get(MADE).unwrap().leaving.is_some(), "it is still asked");
            assert!(only(&second, &["arrive"]).is_empty());
            assert_eq!(answer(new).as_deref(), Some("display:1"));
            assert_eq!(answer(new).as_deref(), Some("display:1"), "and an answer counts once");
            assert_eq!(only(&second, &["arrive"]), [json!({ "type": "arrive", "id": MADE, "side": "left", "at": 0.5 })]);
            assert!(only(&first, &["arrive"]).is_empty());
        });
    }

    /// How many times each page heard that somebody comes in.
    fn came(d: &Desk<'_>) -> [usize; 2] {
        [0, 1].map(|i| only(&d.heard[i], &["arrive"]).len())
    }

    #[test]
    fn an_answer_that_comes_again_or_from_an_old_page_brings_nobody_anywhere() {
        at_a_desk("again", |d| {
            let [here, there] = [0, 1].map(|i| (i, d.pages[i]));
            let start = settled(d.shared);
            let asked = |minute: u64| asks(d.shared, "bit", start + Duration::from_secs(60 * minute)).unwrap();
            let first = asked(0);
            gone(d.shared, here, "bit", first);
            gone(d.shared, there, "bit", asked(1));
            assert_eq!(came(d), [1, 1]);
            // On its way a third time, when the first answer comes once more.
            let third = asked(2);
            gone(d.shared, here, "bit", first);
            assert_eq!(came(d), [1, 1]);
            for _ in 0..2 {
                gone(d.shared, here, "bit", third);
                assert_eq!(came(d), [1, 2]);
                assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:1"));
            }
            gone(d.shared, there, "bit", asked(3));
            assert_eq!(came(d), [2, 2]);
            // Its page loads anew while it is on its way: it is on the new one, whatever the old one has let go.
            let fourth = asked(4);
            let (new, heard) = attached(d.parts, "overlay-0");
            assert_eq!(new.companions, ["bit"]);
            gone(d.shared, here, "bit", fourth);
            let fifth = asked(5);
            gone(d.shared, here, "bit", fifth);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:0"));
            assert!(only(&heard, &["arrive"]).is_empty());
            assert_eq!(came(d), [2, 2]);
            gone(d.shared, (0, new.page), "bit", fifth);
            assert_eq!(came(d), [2, 3]);
        });
    }

    #[test]
    fn a_pause_calls_off_who_is_on_the_way_however_short_it_is() {
        at_a_desk("called-off", |d| {
            let here = (0, d.pages[0]);
            let start = settled(d.shared);
            let trip = || hears(d.parts, "overlay-0", d.pages[0])["trip"].clone();
            let question = asks(d.shared, "bit", start).unwrap();
            assert_eq!(trip(), json!(question));
            // Everybody is hidden and shown again within a second.
            d.pause(|st| st.pause.locked = true);
            assert_eq!(trip(), Value::Null);
            d.pause(|st| st.pause.locked = false);
            // It had just gone over the edge: nothing comes of that, and its page hears that it belongs there.
            gone(d.shared, here, "bit", question);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:0"));
            assert_eq!(came(d), [0, 0]);
            assert_eq!(hears(d.parts, "overlay-0", d.pages[0])["cast"], json!(["bit"]));
            // Nobody sets off right after that.
            let later = start + Duration::from_secs(60);
            assert!(asks(d.shared, "bit", later).is_none());
            assert!(asks(d.shared, "bit", later + Duration::from_secs(19)).is_none());
            assert!(asks(d.shared, "bit", later + Duration::from_secs(20)).is_some());
        });
    }

    #[test]
    fn nobody_goes_to_or_from_a_monitor_that_is_not_listed_any_more() {
        at_a_desk("unlisted", |d| {
            let all = d.shared.lock().monitors.clone();
            let lists = |monitors: &[Monitor]| {
                desktop::update(d.shared, Snapshot { monitors: monitors.to_vec(), ..Snapshot::default() });
            };
            lists(&all);
            let here = (0, d.pages[0]);
            let start = settled(d.shared);
            let asked = |minute: u64| asks(d.shared, "bit", start + Duration::from_secs(60 * minute));
            // The other one is taken away while it is on its way there, and its window is still there.
            let question = asked(0).unwrap();
            lists(&all[..1]);
            gone(d.shared, here, "bit", question);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:0"));
            assert_eq!(came(d), [1, 0]);
            assert!(asked(1).is_none() && asked(2).is_none());
            assert!(appear(d.shared, &mut d.shared.lock(), "clawd"));
            assert_eq!(monitor_of(d.shared, "clawd").as_deref(), Some("display:0"));
            d.shared.lock().cast.remove("clawd");
            // For a moment none at all is listed.
            lists(&all);
            assert!(asked(3).is_none(), "they have just changed");
            let question = asked(4).unwrap();
            lists(&[]);
            gone(d.shared, here, "bit", question);
            assert_eq!(came(d), [2, 0]);
            assert!(asked(5).is_none() && asked(6).is_none());
            lists(&all);
            assert!(asked(7).is_none());
            gone(d.shared, here, "bit", asked(8).unwrap());
            assert_eq!(came(d), [2, 1]);
        });
    }

    #[test]
    fn a_page_that_draws_for_nobody_is_not_to_be_small() {
        at_a_desk("small", |d| {
            let small = || {
                let st = d.shared.lock();
                [0, 1].map(|i| st.overlays[i].shows_nothing(&st.cast))
            };
            assert_eq!(small(), [false, true]);
            page_draws(d.shared, "overlay-1", d.pages[1], true);
            page_draws(d.shared, "overlay-1", d.pages[0], false);
            assert_eq!(small(), [false, false], "and another page's word doesn't count");
            d.pause(|st| st.pause.locked = true);
            assert_eq!(small(), [true, true]);
            d.pause(|st| st.pause.locked = false);
            page_draws(d.shared, "overlay-1", d.pages[1], false);
            assert_eq!(small(), [false, true]);
            page_draws(d.shared, "overlay-1", d.pages[1], true);
            attached(d.parts, "overlay-1");
            assert_eq!(small(), [false, true], "a new page has drawn nothing yet");
        });
    }

    #[test]
    fn with_one_monitor_nobody_is_asked_and_nothing_is_drawn_for_it() {
        at_a_desk("one-monitor", |d| {
            {
                let mut st = d.shared.lock();
                st.overlays.pop();
                st.monitors.pop();
            }
            let start = settled(d.shared);
            for minute in 0..60 {
                let now = start + Duration::from_secs(60 * minute);
                assert!(asks(d.shared, "bit", now).is_none());
                assert_eq!(d.shared.lock().cast.get("bit").unwrap().next_wander, now);
            }
            assert!(only(&d.heard[0], &["wander"]).is_empty());
        });
    }

    #[test]
    fn every_page_hears_whether_somebody_is_on_any_monitor() {
        with_two_overlays("inhabited", |parts| {
            let shared = &parts.overlays.shared;
            let (first, here) = attached(parts, "overlay-0");
            let (_, there) = attached(parts, "overlay-1");
            assert!(!first.inhabited);
            // What both heard until now.
            let heard = || {
                shared.sync_inhabited(&mut shared.lock());
                let [a, b] = [&here, &there].map(|heard| only(heard, &["inhabited"]).iter().map(|e| e["inhabited"] == json!(true)).collect::<Vec<bool>>());
                assert_eq!(a, b);
                a
            };
            assert!(heard().is_empty());
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            assert_eq!(heard(), [true]);
            assert_eq!(heard(), [true], "and once is enough");
            // Nobody sees one that stopped, nor one on a monitor that is paused.
            shared.lock().cast.get_mut("bit").unwrap().failed = Some(Failure { text: "broken".into(), last: false });
            assert_eq!(heard(), [true, false]);
            shared.lock().cast.get_mut("bit").unwrap().failed = None;
            assert_eq!(heard(), [true, false, true]);
            let on = monitor_of(shared, "bit").unwrap();
            let pause = |paused: bool| shared.lock().overlays.iter_mut().filter(|o| o.monitor.id == on).for_each(|o| o.paused = paused);
            pause(true);
            assert_eq!(heard(), [true, false, true, false]);
            pause(false);
            assert_eq!(heard(), [true, false, true, false, true]);
            // A pause of all of them tells it with it.
            for (tray, times) in [(true, 6), (false, 7)] {
                let mut st = shared.lock();
                st.pause.tray = tray;
                let _ = shared.sync_pause(&mut st);
                drop(st);
                assert_eq!(only(&there, &["inhabited"]).len(), times);
            }
            // A page that starts has it from the beginning.
            assert!(attached(parts, "overlay-1").0.inhabited);
            // With one monitor it doesn't matter.
            shared.lock().overlays.pop();
            assert!(!attached(parts, "overlay-0").0.inhabited);
        });
    }

    #[test]
    fn a_page_hears_that_somebody_is_to_make_room() {
        at_a_desk("room", |d| {
            let start = settled(d.shared);
            {
                let mut st = d.shared.lock();
                let State { cast, rng, .. } = &mut *st;
                assert!(cast.add("clawd", "display:0", start, rng));
                cast.members.iter_mut().for_each(|m| m.next_wander = start + Duration::from_secs(3600));
            }
            // Two on the first monitor and nobody on the other one: that may be for a minute.
            let asked = |second: u64| {
                transfer::wander(d.shared, &mut d.shared.lock(), start + Duration::from_secs(second));
                only(&d.heard[0], &["wander"])
            };
            assert!(asked(0).is_empty());
            assert!(asked(20).is_empty());
            let asked = asked(120);
            assert_eq!(asked.len(), 1);
            assert_eq!([&asked[0]["side"], &asked[0]["room"]], [&json!("right"), &json!(true)]);
        });
    }

    #[test]
    fn nobody_comes_to_a_hidden_monitor_while_there_is_another_one() {
        with_two_overlays("hidden-main", |parts| {
            let shared = &parts.overlays.shared;
            // A video on these, and the overlays don't stay over it.
            let fills = |which: [bool; 2]| {
                let mut st = shared.lock();
                st.over_full_screen = false;
                for (o, full) in st.overlays.iter_mut().zip(which) {
                    o.fullscreen = full;
                }
                let _ = shared.sync_pause(&mut st);
            };
            let comes = || {
                let mut st = shared.lock();
                st.cast.remove("bit");
                assert!(appear(shared, &mut st, "bit"));
                st.cast.get("bit").unwrap().monitor.clone()
            };
            // Everybody at a start, before there is any page.
            let starts = || {
                let mut st = shared.lock();
                let State { cast, rng, .. } = &mut *st;
                let lists = [["bit", "clawd", "duck"].map(String::from).to_vec()];
                *cast = Cast::new(&lists, &[], WANDER_EVERY, Instant::now(), rng);
                assert_eq!(transfer::rehome(&mut st, Instant::now()), ["bit", "clawd", "duck"]);
                ["display:0", "display:1"].map(|id| st.cast.on(id))
            };
            assert_eq!(starts(), [vec!["bit", "duck"], vec!["clawd"]]);
            fills([true, false]);
            assert_eq!(starts(), [vec![], vec!["bit", "clawd", "duck"]]);
            shared.lock().cast.members.clear();
            let mut pages = Vec::new();
            for _ in 0..2 {
                for (which, there) in [([true, false], "display:1"), ([true, true], "display:0"), ([false, true], "display:0"), ([false, false], "display:0")] {
                    fills(which);
                    assert_eq!(comes(), there, "{which:?}, {} pages", pages.len());
                }
                // Hide everyone hides them wherever they are.
                shared.lock().pause.tray = true;
                fills([true, false]);
                assert_eq!(comes(), "display:1");
                shared.lock().pause.tray = false;
                fills([false, false]);
                pages = vec![attached(parts, "overlay-0"), attached(parts, "overlay-1")];
            }
            // A visitor for a Show me neither.
            fills([true, false]);
            let _shown = parts.overlays.show_me("clawd", "wave", None, None).unwrap();
            assert!(only(&pages[0].1, &["showMe"]).is_empty());
            assert_eq!(only(&pages[1].1, &["showMe"]).len(), 1);
        });
    }

    #[test]
    fn nobody_waits_for_long_on_a_page_that_hangs_after_it_was_loaded_again() {
        at_a_desk("hangs", |d| {
            let host = d.parts.overlays;
            let start = Instant::now() + Duration::from_secs(60);
            // As every second.
            let second = |after: u64| {
                host.ends_silent_pages(start + Duration::from_secs(after));
                transfer::rehome(&mut d.shared.lock(), Instant::now())
            };
            host.page_ended(d.parts.panel, "overlay-0", true);
            assert_eq!(host.reloads().take_due(start), ["overlay-0"]);
            let hangs = attach_page(d.parts, "overlay-0", |_| Ok(Channel::new(|_| Ok(())))).unwrap();
            assert_eq!(hangs.companions, ["bit"]);
            assert!(second(29).is_empty());
            // (A hidden window's page may not get to run: its time begins anew.)
            d.pause(|st| st.pause.locked = true);
            assert!(second(40).is_empty());
            d.pause(|st| st.pause.locked = false);
            assert!(second(69).is_empty());
            assert_eq!(second(70), ["bit"]);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:1"));
            assert_eq!(only(&d.heard[1], &["appear"]), [json!({ "type": "appear", "id": "bit" })]);
            assert!(second(200).is_empty(), "once");
            // It is tried again, and this time it lives.
            assert_eq!(host.reloads().take_due(start + Duration::from_secs(200)), ["overlay-0"]);
            let (lives, _) = attached(d.parts, "overlay-0");
            host.reloads().alive("overlay-0", lives.page, start + Duration::from_secs(210));
            assert!(second(600).is_empty());
            let st = d.shared.lock();
            assert!(!st.overlays[0].given_up && st.overlays[0].ready());
        });
    }

    #[test]
    fn whoever_is_on_a_monitor_that_gave_up_appears_on_another_one() {
        at_a_desk("gave-up", |d| {
            let ends = || {
                d.parts.overlays.page_ended(d.parts.panel, "overlay-0", true);
                d.parts.overlays.reloads().take_due(Instant::now() + Duration::from_secs(60));
                transfer::rehome(&mut d.shared.lock(), Instant::now())
            };
            for _ in 0..5 {
                assert!(ends().is_empty(), "it is loaded anew");
            }
            assert_eq!(ends(), ["bit"]);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:1"));
            assert_eq!(only(&d.heard[1], &["appear"]), [json!({ "type": "appear", "id": "bit" })]);
            assert!(ends().is_empty(), "once");
            // With none that is left they stay where they are.
            d.shared.lock().overlays[1].given_up = true;
            assert!(ends().is_empty());
            // Tried again, and it loads.
            attached(d.parts, "overlay-0");
            assert!(!d.shared.lock().overlays[0].given_up);
        });
    }

    /// Two monitors with a page each, "bit" on the first one, and what a person and the pages do there. The boxes of the
    /// first page are at (100, 100) and 20 large.
    struct Desk<'a> {
        parts: &'a Parts<'a>,
        shared: &'a Shared,
        heard: [Arc<Mutex<Vec<Value>>>; 2],
        pages: [u64; 2],
        lists: std::cell::Cell<u64>,
    }

    /// Where "bit" and the ball are.
    const ON_IT: (i32, i32) = (110, 110);
    /// On the second monitor.
    const THERE: (i32, i32) = (2000, 300);
    const LEFT: u8 = 1;
    const RIGHT: u8 = 2;

    fn at_a_desk(name: &str, test: impl Fn(&Desk<'_>)) {
        with_two_overlays(name, |parts| {
            crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            let (first, heard) = attached(parts, "overlay-0");
            let (second, heard_there) = attached(parts, "overlay-1");
            let desk = Desk { parts, shared: &parts.overlays.shared, heard: [heard, heard_there], pages: [first.page, second.page], lists: std::cell::Cell::new(0) };
            desk.shows(0, true);
            test(&desk);
        });
    }

    impl Desk<'_> {
        /// Gives both overlays a window, and returns whether each is on the screen.
        fn windows(&self) -> [Arc<AtomicBool>; 2] {
            let there = [0, 1].map(|_| Arc::new(AtomicBool::new(true)));
            for (o, there) in self.shared.lock().overlays.iter_mut().zip(&there) {
                o.native = Some(platform::Native::pretend(there.clone()));
            }
            there
        }
        /// Which are away: their pages paused and their windows hidden, always both.
        fn away(&self, there: &[Arc<AtomicBool>; 2]) -> [bool; 2] {
            let paused = {
                let st = self.shared.lock();
                [0, 1].map(|n| st.overlays[n].paused)
            };
            assert_eq!([0, 1].map(|n| !there[n].load(Ordering::SeqCst)), paused, "the windows, as their pages");
            paused
        }
        /// A look at the desktop: on which monitors the system has put the windows aside. Which overlays are away then.
        fn aside(&self, there: &[Arc<AtomicBool>; 2], on: &[&str]) -> [bool; 2] {
            let monitors = self.shared.lock().monitors.clone();
            let now = Snapshot { monitors, overview: on.iter().map(|id| id.to_string()).collect(), ..Snapshot::default() };
            assert!(!desktop::update(self.shared, now).rebuild);
            self.away(there)
        }
        /// The page's list: a box, or nothing.
        fn shows(&self, page: usize, there: bool) {
            self.lists.set(self.lists.get() + 1);
            let boxes = [Region { id: "bit".into(), x: 100.0, y: 100.0, width: 20.0, height: 20.0, exact: true }];
            let label = format!("overlay-{page}");
            let stretch = self.shared.lock().overlays[page].lease.stretch();
            page_regions(self.shared, &label, (self.pages[page], stretch, self.lists.get()), if there { &boxes } else { &[] }, Instant::now()).unwrap();
        }
        fn mouse(&self, (x, y): (i32, i32), buttons: u8) {
            self.shared.track(Pointer { x, y, buttons });
        }
        /// The `n`th grab of that page.
        fn grab(&self, page: usize, n: u64) -> u64 {
            (self.pages[page] << 20) + n
        }
        fn says(&self, page: usize, grab: u64, turn: u32, active: bool, companion: Option<&str>) {
            let said = press::Said { page: self.pages[page], grab, turn, active, companion: companion.map(String::from) };
            page_grabs(self.shared, &format!("overlay-{page}"), said, Instant::now()).unwrap();
        }
        /// Whether each overlay takes the mouse now.
        fn taken(&self) -> [bool; 2] {
            let st = self.shared.lock();
            [0, 1].map(|n| st.overlays[n].takes(st.pointer, &st.hand))
        }
        /// What is in the hand: who, how often it moved on, and where it is.
        fn hand(&self) -> Option<(Option<String>, u32, String)> {
            self.shared.lock().hand.grab.as_ref().map(|g| (g.companion.clone(), g.turn, g.holder.clone()))
        }
        /// What that page heard of grabs since the last time.
        fn told(&self, page: usize) -> Vec<Value> {
            let told = only(&self.heard[page], &["hold", "remove", "release", "cancel"]);
            self.heard[page].lock().unwrap().clear();
            told
        }
        /// What it heard of the mouse since the last time, with what the feed's pace held back.
        fn told_of_the_mouse(&self, page: usize) -> Vec<Value> {
            std::thread::sleep(FEED_EVERY);
            self.shared.tick();
            let told = only(&self.heard[page], &["pointer", "pointerOut"]);
            self.heard[page].lock().unwrap().clear();
            told
        }
        fn accepts(&self, page: usize, want: bool) {
            self.shared.lock().overlays[page].accepts(want);
        }
        fn pause(&self, switch: impl FnOnce(&mut State)) {
            let mut st = self.shared.lock();
            st.over_full_screen = false;
            switch(&mut st);
            let _ = self.shared.sync_pause(&mut st);
        }
        /// Whatever was before: a press and a release anywhere, then a whole grab.
        fn the_next_press_works(&self, how: &str, page: usize, n: u64) {
            self.mouse((ON_IT.0 + 1920 * page as i32, ON_IT.1), 0);
            self.shows(page, true);
            self.told(page);
            let mut expected = [false; 2];
            expected[page] = true;
            assert_eq!(self.taken(), expected, "{how}: over it");
            self.mouse((ON_IT.0 + 1920 * page as i32, ON_IT.1), LEFT);
            let grab = self.grab(page, n);
            self.says(page, grab, 0, true, None);
            assert_eq!(self.hand(), Some((None, 0, format!("overlay-{page}"))), "{how}: the next grab");
            assert_eq!(self.taken(), expected, "{how}: and it is ours");
            self.mouse((ON_IT.0 + 1920 * page as i32, ON_IT.1), 0);
            assert_eq!(self.told(page), [json!({ "type": "release", "grab": grab, "x": 110.0, "y": 110.0 })], "{how}: its release");
            assert!(self.hand().is_none());
        }
    }

    #[test]
    fn an_overlay_the_watch_let_the_mouse_through_takes_it_again() {
        at_a_desk("released", |d| {
            d.mouse(ON_IT, 0);
            d.accepts(0, true);
            let accepting = |released: &str| {
                let mut st = d.shared.lock();
                d.shared.released(&mut st, |o| o.label == released);
                st.overlays[0].accepting
            };
            assert!(accepting("overlay-1"), "another monitor's window");
            // (No window here that could be switched on again at once: it only counts as let go.)
            assert!(!accepting("overlay-0"));
            assert_eq!(d.taken(), [true, false], "and it is to have the mouse");
        });
    }

    #[test]
    fn a_page_hears_where_the_mouse_went_that_left_a_companion_at_one_go() {
        at_a_desk("left", |d| {
            d.mouse(ON_IT, 0);
            d.told_of_the_mouse(0);
            // While its window takes the mouse the page sees that itself.
            d.accepts(0, true);
            d.mouse((600, 300), 0);
            assert!(d.told_of_the_mouse(0).is_empty());
            d.accepts(0, false);
            let there = [json!({ "type": "pointer", "x": 600.0, "y": 300.0, "pressed": false })];
            assert_eq!(d.told_of_the_mouse(0), there);
            assert!(d.told_of_the_mouse(0).is_empty(), "once");
            // Also when it is back where the page last heard of it from here: meanwhile the page saw it elsewhere.
            d.accepts(0, true);
            d.mouse(ON_IT, 0);
            d.mouse((600, 300), 0);
            d.accepts(0, false);
            assert_eq!(d.told_of_the_mouse(0), there);
        });
    }

    #[test]
    fn a_page_hears_each_time_that_the_mouse_left_its_monitor() {
        at_a_desk("left-again", |d| {
            d.mouse(ON_IT, 0);
            d.told_of_the_mouse(0);
            d.mouse(THERE, 0);
            assert_eq!(d.told_of_the_mouse(0), [json!({ "type": "pointerOut" })]);
            // Right onto a companion here, whose window takes the mouse, and back.
            d.accepts(0, true);
            d.mouse(ON_IT, 0);
            assert!(d.told_of_the_mouse(0).is_empty());
            d.accepts(0, false);
            d.mouse(THERE, 0);
            assert_eq!(d.told_of_the_mouse(0), [json!({ "type": "pointerOut" })]);
            assert!(d.told_of_the_mouse(0).is_empty(), "once");
        });
    }

    #[test]
    fn a_press_belongs_to_whoever_it_began_on_until_the_button_is_up() {
        at_a_desk("owner", |d| {
            // Beside it, at its corners, and on it.
            for at in [(99, 110), (120, 110), (110, 99), (110, 120), (99, 99), (120, 120)] {
                for buttons in [0, LEFT, 0] {
                    d.mouse(at, buttons);
                    assert_eq!(d.taken(), [false; 2], "{at:?}");
                }
            }
            for at in [(100, 100), (119, 119), ON_IT] {
                for buttons in [0, LEFT, 0] {
                    d.mouse(at, buttons);
                    assert_eq!(d.taken(), [true, false], "{at:?}");
                }
            }
            // It is taken out of the hand, and gone: the release still comes here, the next press doesn't.
            d.mouse(ON_IT, LEFT);
            d.says(0, d.grab(0, 1), 0, true, None);
            d.shows(0, false);
            d.says(0, d.grab(0, 1), 0, false, None);
            for at in [ON_IT, (400, 300), THERE] {
                d.mouse(at, LEFT);
                assert_eq!(d.taken(), [true, false]);
            }
            d.mouse((400, 300), 0);
            d.mouse(ON_IT, LEFT);
            assert_eq!(d.taken(), [false; 2]);
        });
    }

    #[test]
    fn a_press_from_elsewhere_stays_the_apps_underneath_wherever_it_is_dragged() {
        at_a_desk("elsewhere", |d| {
            d.shows(1, true);
            for buttons in [LEFT, RIGHT] {
                d.mouse((90, 110), 0);
                d.mouse((90, 110), buttons);
                // Over one here, over one on the other monitor, with a new list meanwhile, and one that comes to it.
                for at in [ON_IT, (ON_IT.0 + 1920, ON_IT.1), ON_IT] {
                    d.mouse(at, buttons);
                    assert_eq!(d.taken(), [false; 2], "{at:?}");
                    d.shows(0, false);
                    d.shows(0, true);
                    assert_eq!(d.taken(), [false; 2]);
                }
                // One more button on it doesn't make it ours, and one less neither.
                d.mouse(ON_IT, LEFT | RIGHT);
                assert_eq!(d.taken(), [false; 2]);
                d.mouse(ON_IT, LEFT);
                assert_eq!(d.taken(), [false; 2]);
                d.mouse(ON_IT, 0);
                assert_eq!(d.taken(), [true, false], "after the release it takes the mouse again");
            }
            d.the_next_press_works("after it", 0, 1);
        });
    }

    #[test]
    fn a_second_button_leaves_the_grab_alone_and_the_first_ones_release_ends_it() {
        at_a_desk("second-button", |d| {
            d.mouse(ON_IT, LEFT);
            d.says(0, d.grab(0, 1), 0, true, Some("bit"));
            for buttons in [LEFT | RIGHT, LEFT, LEFT | RIGHT] {
                d.mouse((300, 300), buttons);
                assert_eq!((d.hand(), d.taken()), (Some((Some("bit".into()), 0, "overlay-0".into())), [true, false]));
            }
            d.mouse((300, 300), RIGHT);
            assert_eq!(d.told(0), [json!({ "type": "release", "grab": d.grab(0, 1), "x": 300.0, "y": 300.0 })]);
            assert_eq!((d.hand(), d.taken()), (None, [true, false]), "the mouse is ours until both are up");
            d.mouse((300, 300), 0);
            assert_eq!(d.taken(), [false; 2]);
        });
    }

    #[test]
    fn the_grab_keeps_its_number_over_the_monitors_and_only_who_holds_it_ends_it() {
        at_a_desk("handed-on", |d| {
            let g = d.grab(0, 1);
            d.mouse(ON_IT, LEFT);
            d.says(0, g, 0, true, Some("bit"));
            d.mouse(THERE, LEFT);
            assert_eq!(d.told(0), [json!({ "type": "remove", "id": "bit", "grab": g })]);
            assert_eq!(d.told(1), [json!({ "type": "hold", "id": "bit", "x": 80.0, "y": 300.0, "grab": g, "turn": 1 })]);
            assert_eq!(d.taken(), [true, false], "the press is still the first one's");
            // The one before lets go of it, and says so late: it goes on.
            d.says(0, g, 0, false, Some("bit"));
            assert_eq!(d.hand(), Some((Some("bit".into()), 1, "overlay-1".into())));
            // Back again, and the second one is late too.
            d.mouse((500, 300), LEFT);
            assert_eq!(d.told(1), [json!({ "type": "remove", "id": "bit", "grab": g })]);
            assert_eq!(d.told(0), [json!({ "type": "hold", "id": "bit", "x": 500.0, "y": 300.0, "grab": g, "turn": 2 })]);
            for (page, turn) in [(1, 1), (0, 0), (1, 2)] {
                d.says(page, g, turn, false, Some("bit"));
                assert_eq!(d.hand().map(|(_, turn, _)| turn), Some(2));
            }
            // Its page follows the cursor by what the app tells it, also here.
            std::thread::sleep(DRAG_FEED_EVERY);
            d.mouse((510, 300), LEFT);
            assert_eq!(only(&d.heard[0], &["pointer"]).last(), Some(&json!({ "type": "pointer", "x": 510.0, "y": 300.0, "pressed": true })));
            // Its holder lets it go (it has another design now): over, though the button is still down.
            d.told(0);
            d.says(0, g, 2, false, Some("bit"));
            assert_eq!((d.hand(), d.taken()), (None, [true, false]));
            d.mouse(THERE, LEFT);
            d.mouse(THERE, 0);
            assert!(d.told(0).is_empty() && d.told(1).is_empty());
            d.the_next_press_works("after it", 1, 1);
        });
    }

    #[test]
    fn on_macos_a_page_hears_of_a_grab_before_it_hears_that_it_is_over() {
        at_a_desk("in-order", |d| {
            let window = Scripts::new();
            let page = window.attach(d.parts, "overlay-1").page;
            let g = d.grab(0, 1);
            let (on_it, there) = (Pointer { x: ON_IT.0, y: ON_IT.1, buttons: LEFT }, Pointer { x: THERE.0, y: THERE.1, buttons: LEFT });
            let said = press::Said { page: d.pages[0], grab: g, turn: 0, active: true, companion: Some("bit".into()) };
            // The cursor's thread sees it carried to the second monitor, and before the main thread got to that, the page it came
            // from begins to load anew, which the main thread hears itself.
            std::thread::scope(|s| {
                s.spawn(|| {
                    d.shared.track(on_it);
                    page_grabs(d.shared, "overlay-0", said, Instant::now()).unwrap();
                    d.shared.track(there);
                });
            });
            d.parts.overlays.page_lost("overlay-0", "test");
            let hold = json!({ "type": "hold", "id": "bit", "x": 80.0, "y": 300.0, "grab": g, "turn": 1 });
            assert_eq!(window.turn_of(page, 2, |e| e.get("grab").is_some()), [hold, json!({ "type": "cancel", "grab": g })]);
            // Another page there, with a line of its own: it hears only what is for it.
            let window = Scripts::new();
            let next = window.attach(d.parts, "overlay-1").page;
            assert!(next > page);
            d.shared.lock().overlays[1].send(HostEvent::PointerOut);
            assert_eq!(window.turn(next, 1), [json!({ "type": "pointerOut" })]);
        });
    }

    #[test]
    fn a_release_only_the_app_sees_reaches_whoever_holds_it() {
        at_a_desk("released", |d| {
            // On its own monitor, on the other one, and beside every monitor.
            for (n, (at, page, x)) in [((500, 300), 0, 500.0), (THERE, 1, 80.0), ((-50, 300), 0, -50.0)].into_iter().enumerate() {
                let g = d.grab(0, n as u64 + 1);
                d.shared.lock().cast.get_mut("bit").unwrap().moves_to("display:0".into(), Instant::now());
                d.mouse(ON_IT, 0);
                d.mouse(ON_IT, LEFT);
                d.says(0, g, 0, true, Some("bit"));
                d.mouse(at, LEFT);
                d.told(page);
                d.mouse(at, 0);
                assert_eq!(d.told(page), [json!({ "type": "release", "grab": g, "x": x, "y": 300.0 })]);
                assert!(d.hand().is_none());
                // What the page says of it now is old, and doesn't begin or end anything.
                d.says(0, g, 0, false, Some("bit"));
                d.says(0, g, 0, true, Some("bit"));
                assert!(d.hand().is_none() && d.shared.lock().overlays[0].grabs == g);
            }
        });
    }

    #[test]
    fn whatever_ends_a_grab_ends_it_once_at_every_step_and_the_next_press_works() {
        /// What happens, and whether it ends a grab held on the first monitor, and one carried to the second.
        type End = (&'static str, fn(&Desk<'_>), [bool; 2]);
        const ENDS: [End; 8] = [
            ("the tray", |d| d.pause(|st| st.pause.tray = true), [true, true]),
            ("locked", |d| d.pause(|st| st.pause.locked = true), [true, true]),
            ("full screen here", |d| d.pause(|st| st.overlays[0].fullscreen = true), [true, true]),
            ("full screen there", |d| d.pause(|st| st.overlays[1].fullscreen = true), [false, true]),
            ("this page loads anew", |d| d.parts.overlays.page_lost("overlay-0", "test"), [true, true]),
            ("that page loads anew", |d| d.parts.overlays.page_lost("overlay-1", "test"), [false, true]),
            ("that monitor goes", |d| drop(desktop::closing(d.shared, &mut d.shared.lock(), &["overlay-1".into()])), [false, true]),
            ("the app quits", |d| d.parts.overlays.stop(), [true, true]),
        ];
        // The steps: its page said it before the tracker saw the press; pressed, and not said yet; in the hand; over the other
        // monitor. Then the end, and after it whatever was still on its way.
        for (how, end, ends) in ENDS {
            for step in ["said first", "pressed", "in the hand", "handed on"] {
                at_a_desk("ends", |d| {
                    let (what, g) = (format!("{how}, {step}"), d.grab(0, 1));
                    let say = |active: bool| d.says(0, g, 0, active, Some("bit"));
                    if step == "said first" { say(true) }
                    if step != "said first" { d.mouse(ON_IT, LEFT) }
                    if step != "said first" && step != "pressed" { say(true) }
                    if step == "handed on" { d.mouse(THERE, LEFT) }
                    let page = usize::from(step == "handed on");
                    let ended = ends[page];
                    d.told(0);
                    d.told(1);
                    end(d);
                    // Only a grab that was there already is said to be over, once, to whoever holds it.
                    let cancels = [d.told(0), d.told(1)];
                    let hears = ended && step != "pressed";
                    assert_eq!(cancels[page], if hears { vec![json!({ "type": "cancel", "grab": g })] } else { Vec::new() }, "{what}");
                    assert!(cancels[1 - page].is_empty(), "{what}");
                    if ended {
                        assert!(d.hand().is_none(), "{what}");
                    }
                    // The button is still down: the mouse stays with whoever it was pressed on, or with nobody of ours when that
                    // is gone, wherever it goes, and nothing is carried on.
                    let mouse_is = [!ends[0], false];
                    if step == "said first" { d.mouse(ON_IT, LEFT) }
                    if step == "pressed" { say(true) }
                    if ended {
                        for at in [ON_IT, THERE, ON_IT] {
                            d.mouse(at, LEFT);
                            assert_eq!(d.taken(), mouse_is, "{what}: at {at:?}");
                        }
                        assert!(d.hand().is_none(), "{what}: what was on its way begins nothing");
                        say(false);
                    } else {
                        assert_eq!((d.hand().is_some(), d.taken()), (true, [true, false]), "{what}: it goes on");
                    }
                    d.mouse(ON_IT, 0);
                    assert!(d.hand().is_none(), "{what}");
                    if how == "the app quits" {
                        return;
                    }
                    // Everything back, with new pages where they were lost.
                    let mut now = Desk { parts: d.parts, shared: d.shared, heard: d.heard.clone(), pages: d.pages, lists: d.lists.clone() };
                    d.pause(|st| {
                        (st.pause.tray, st.pause.locked) = (false, false);
                        st.overlays.iter_mut().for_each(|o| o.fullscreen = false);
                    });
                    for n in 0..2 {
                        if d.shared.lock().overlays[n].events.is_none() {
                            let (config, heard) = attached(d.parts, &format!("overlay-{n}"));
                            (now.pages[n], now.heard[n]) = (config.page, heard);
                        }
                    }
                    now.the_next_press_works(&what, 0, 2);
                    now.the_next_press_works(&what, 1, 1);
                });
            }
        }
    }

    #[test]
    fn a_companion_whose_holder_is_gone_is_on_a_monitor_that_is_there_and_not_in_the_hand() {
        at_a_desk("holder-gone", |d| {
            let g = d.grab(0, 1);
            d.mouse(ON_IT, LEFT);
            d.says(0, g, 0, true, Some("bit"));
            d.mouse(THERE, LEFT);
            let mut st = d.shared.lock();
            assert_eq!(desktop::closing(d.shared, &mut st, &["overlay-1".into()]), [("overlay-1".to_string(), true)], "its page gets a moment to finish");
            assert_eq!(desktop::closing(d.shared, &mut st, &["overlay-1".into()]), [("overlay-1".to_string(), false)]);
            st.overlays.pop();
            st.monitors.pop();
            assert_eq!(transfer::rehome(&mut st, Instant::now()), ["bit"]);
            drop(st);
            assert_eq!(d.shared.lock().cast.get("bit").unwrap().monitor, "display:0");
            assert!(d.hand().is_none());
        });
    }

    #[test]
    fn a_page_that_speaks_before_the_tracker_saw_the_press_means_that_press() {
        let long = Duration::from_secs(60);
        // What it grabbed, and whether it let go again before the tracker's next look.
        for (companion, over) in [(None, false), (Some("bit"), false), (None, true), (Some("bit"), true)] {
            at_a_desk("early", |d| {
                let g = d.grab(0, 1);
                let start = Instant::now() - long;
                d.shared.lock().work = work::Work::new(start);
                d.says(0, g, 0, true, companion);
                assert!(d.hand().is_none(), "there is no press yet");
                if over {
                    d.says(0, g, 0, false, companion);
                }
                d.mouse(ON_IT, LEFT);
                assert_eq!(d.hand().is_some(), !over);
                let since = |d: &Desk<'_>| d.shared.lock().work.since(Instant::now());
                assert_eq!(since(d) >= long, companion.is_none(), "a ball is no work, also while it is held");
                d.mouse(ON_IT, 0);
                assert_eq!(since(d) >= long, companion.is_none());
                assert_eq!(d.told(0).len(), usize::from(!over));
                d.the_next_press_works("after it", 0, 2);
            });
        }
    }

    #[test]
    fn what_a_page_says_of_a_press_that_is_over_only_tells_whether_that_was_work() {
        at_a_desk("late", |d| {
            let long = Duration::from_secs(60);
            d.shared.lock().work = work::Work::new(Instant::now() - long);
            d.mouse(ON_IT, LEFT);
            d.mouse(ON_IT, 0);
            assert!(d.shared.lock().work.since(Instant::now()) < long);
            d.says(0, d.grab(0, 1), 0, true, None);
            assert!(d.hand().is_none() && d.shared.lock().work.since(Instant::now()) >= long);
            assert_eq!(d.told(0), [json!({ "type": "release", "grab": d.grab(0, 1), "x": 110.0, "y": 110.0 })]);
            // Its end overtook its beginning: nothing begins.
            d.mouse(ON_IT, LEFT);
            d.says(0, d.grab(0, 2), 0, false, Some("bit"));
            d.says(0, d.grab(0, 2), 0, true, Some("bit"));
            assert!(d.hand().is_none() && d.taken() == [true, false]);
            d.mouse(ON_IT, 0);
            d.the_next_press_works("after it", 0, 3);
            // One the tracker never saw: it is over after a moment, and the page hears that.
            d.says(0, d.grab(0, 4), 0, true, None);
            press::tick(&mut d.shared.lock(), Instant::now());
            assert!(d.told(0).is_empty());
            press::tick(&mut d.shared.lock(), Instant::now() + Duration::from_millis(100));
            assert_eq!(d.told(0).len(), 1);
            d.mouse(ON_IT, LEFT);
            assert!(d.hand().is_none());
        });
    }

    #[test]
    fn a_late_word_of_a_press_that_is_over_never_takes_the_next_one() {
        // Beside everything here, and on the other monitor.
        for at in [(400, 300), THERE] {
            at_a_desk("too-late", |d| {
                let g = d.grab(0, 1);
                d.mouse(at, 0);
                d.says(0, g, 0, true, Some("bit"));
                d.mouse(at, LEFT);
                assert_eq!((d.hand(), d.taken()), (None, [false; 2]), "the press is the app's underneath");
                assert_eq!(d.told(0), [json!({ "type": "cancel", "grab": g })]);
                assert!(d.told(1).is_empty(), "and nobody is carried anywhere");
                d.mouse(at, 0);
                d.the_next_press_works("after it", 0, 2);
            });
        }
    }

    #[test]
    fn a_late_word_of_a_grab_counts_where_its_button_went_up_though_the_mouse_goes_on_with_another_one_down() {
        at_a_desk("two-buttons", |d| {
            for (n, all_up) in [(1, false), (2, true)] {
                let (g, far) = (d.grab(0, n), (190, 110));
                d.mouse(ON_IT, 0);
                d.mouse(ON_IT, LEFT);
                d.mouse(ON_IT, LEFT | RIGHT);
                d.mouse(ON_IT, RIGHT);
                d.mouse(far, RIGHT);
                if all_up {
                    d.mouse(far, 0);
                }
                d.says(0, g, 0, true, Some("bit"));
                assert_eq!(d.told(0), [json!({ "type": "release", "grab": g, "x": 110.0, "y": 110.0 })]);
                assert!(d.hand().is_none() && d.shared.lock().cast.get("bit").unwrap().put_at.is_none(), "nobody put it anywhere");
                d.mouse(far, 0);
            }
        });
    }

    #[test]
    fn where_the_mouse_cant_be_seen_nothing_is_in_the_hand_and_the_next_press_isnt_taken_for_this_one() {
        at_a_desk("unseen", |d| {
            let g = d.grab(0, 1);
            d.mouse(ON_IT, LEFT);
            d.says(0, g, 0, true, Some("bit"));
            d.shared.lost_sight();
            assert_eq!((d.hand(), d.taken()), (None, [false; 2]));
            assert_eq!(d.told(0), [json!({ "type": "cancel", "grab": g })]);
            // Nobody is told where it was before that, with the button down.
            d.accepts(0, false);
            assert!(d.told_of_the_mouse(0).is_empty());
            // Let go and pressed again before it can be seen, somewhere else.
            d.mouse((400, 300), LEFT);
            assert_eq!(d.told_of_the_mouse(0), [json!({ "type": "pointer", "x": 400.0, "y": 300.0, "pressed": true })]);
            d.mouse(THERE, LEFT);
            assert_eq!((d.hand(), d.taken()), (None, [false; 2]));
            assert!(d.told(0).is_empty() && d.told(1).is_empty());
            d.mouse(THERE, 0);
            d.the_next_press_works("after it", 0, 2);
        });
    }

    #[test]
    fn a_page_proves_that_a_press_was_its_own_when_it_says_so_at_once() {
        at_a_desk("proof", |d| {
            d.shows(0, false);
            d.mouse(ON_IT, LEFT);
            assert_eq!(d.taken(), [false; 2]);
            d.says(0, d.grab(0, 1), 0, true, None);
            assert_eq!((d.hand().is_some(), d.taken()), (true, [true, false]));
            d.mouse(ON_IT, 0);
            // Much later it is some other press it means.
            d.mouse(ON_IT, LEFT);
            d.told(0);
            let said = press::Said { page: d.pages[0], grab: d.grab(0, 2), turn: 0, active: true, companion: None };
            page_grabs(d.shared, "overlay-0", said, Instant::now() + Duration::from_secs(1)).unwrap();
            assert_eq!((d.hand().is_some(), d.taken()), (false, [false; 2]));
            assert_eq!(d.told(0), [json!({ "type": "cancel", "grab": d.grab(0, 2) })]);
        });
    }

    #[test]
    fn an_overlay_takes_the_mouse_only_for_as_long_as_its_page_lives() {
        at_a_desk("lease", |d| {
            let later = |ms: u64| Instant::now() + Duration::from_millis(ms);
            d.mouse(ON_IT, 0);
            assert_eq!(d.taken(), [true, false]);
            // Slow, but alive: the same list again is enough.
            let stretch = d.shared.lock().overlays[0].lease.stretch();
            let same = [Region { id: "bit".into(), x: 100.0, y: 100.0, width: 20.0, height: 20.0, exact: true }];
            page_regions(d.shared, "overlay-0", (d.pages[0], stretch, 100), &same, later(2500)).unwrap();
            d.shared.expire(&mut d.shared.lock(), later(5000));
            assert_eq!(d.taken(), [true, false]);
            // The page still answers, but has stopped drawing.
            assert!(answered(d.shared, "overlay-0", d.pages[0], None, later(5500)).unwrap());
            d.shared.expire(&mut d.shared.lock(), later(5600));
            assert_eq!(d.taken(), [false; 2]);
            d.lists.set(100);
            d.shows(0, true);
            assert_eq!(d.taken(), [true, false], "it was only slow");
            // It is gone. What it said last comes after that.
            d.parts.overlays.page_lost("overlay-0", "test");
            assert_eq!(d.taken(), [false; 2]);
            d.shows(0, true);
            assert_eq!(d.taken(), [false; 2]);
            // A new one takes nothing before it says where, whatever is still on its way from the one before.
            let (config, _) = attached(d.parts, "overlay-0");
            d.shows(0, true);
            assert_eq!((d.taken(), config.page > d.pages[0]), ([false; 2], true));
            page_regions(d.shared, "overlay-0", (config.page, config.stretch, 1), &same, Instant::now()).unwrap();
            assert_eq!(d.taken(), [true, false]);
        });
    }

    #[test]
    fn hiding_everyone_twice_is_hiding_them_once_and_it_is_told_in_order() {
        with_two_overlays("hidden", |parts| {
            let (_, heard) = attached(parts, "overlay-0");
            let told = parts.panel.listen();
            for on in [true, true, false, false, true] {
                parts.overlays.set_paused(on, || parts.panel.paused(on));
                assert_eq!((parts.overlays.is_paused(), parts.overlays.moment().paused), (on, on));
            }
            assert_eq!(*told.lock().unwrap(), [true, false, true].map(|on| json!({ "type": "paused", "on": on })));
            let page: Vec<Value> = only(&heard, &["pause", "resume"]).iter().map(|event| event["type"].clone()).collect();
            assert_eq!(page, ["pause", "resume", "pause"]);
        });
    }

    #[test]
    fn a_pause_ends_what_a_page_said_and_the_first_word_after_it_counts() {
        at_a_desk("stretch", |d| {
            d.mouse(ON_IT, 0);
            let same = [Region { id: "bit".into(), x: 100.0, y: 100.0, width: 20.0, height: 20.0, exact: true }];
            let old = d.shared.lock().overlays[0].lease.stretch();
            d.pause(|st| st.pause.tray = true);
            assert_eq!(d.taken(), [false; 2]);
            page_regions(d.shared, "overlay-0", (d.pages[0], old, 50), &same, Instant::now()).unwrap();
            d.pause(|st| st.pause.tray = false);
            assert_eq!(d.taken(), [false; 2], "nothing until its page speaks again");
            page_regions(d.shared, "overlay-0", (d.pages[0], old, 51), &same, Instant::now()).unwrap();
            assert_eq!(d.taken(), [false; 2], "still from before the pause");
            let stretch = only(&d.heard[0], &["resume"])[0]["stretch"].as_u64().unwrap();
            page_regions(d.shared, "overlay-0", (d.pages[0], stretch, 52), &same, Instant::now()).unwrap();
            assert_eq!(d.taken(), [true, false]);
        });
    }

    #[test]
    fn the_systems_last_input_is_asked_for_only_while_somebody_can_throw_a_snowball() {
        at_a_desk("asked", |d| {
            let asked = || {
                let asked = std::cell::Cell::new(false);
                watch_input(&mut d.shared.lock(), Instant::now(), || {
                    asked.set(true);
                    Duration::from_secs(5)
                });
                asked.get()
            };
            let follow = || d.parts.overlays.snow_can_be(|| d.parts.settings.look(|saved| crate::snow::can_be(saved, crate::modes::clock(), false)));
            let set = |key: &str, value: &str| {
                d.parts.settings.set(key, value).unwrap();
                follow();
            };
            follow();
            assert!(asked(), "nobody chose, and the modes bring snow of their own");
            set("weather", "off");
            assert!(!asked());
            set("weather.calm", "snow");
            assert!(asked(), "only in Ambient");
            set("weather.calm", "");
            assert!(!asked());
            set("weather", "snow");
            assert!(asked());
            set("weather.balls", "false");
            assert!(!asked());
            set("weather.balls", "true");
            d.pause(|st| st.pause.tray = true);
            assert!(!asked(), "paused");
            d.pause(|st| st.pause.tray = false);
            crate::panel::put_on_screen(d.parts, "bit", false, None).unwrap();
            assert!(!asked(), "nobody on screen");
            crate::panel::put_on_screen(d.parts, "bit", true, None).unwrap();
            // Nobody looked until now: it isn't known what the person did meanwhile.
            d.shared.lock().work = work::Work::new(Instant::now() - Duration::from_secs(60));
            assert!(asked() && d.shared.lock().work.since(Instant::now()) < Duration::from_secs(1));
            set("weather", "off");
            assert!(!asked());
        });
    }

    /// That page asks, once more each time.
    fn asks_now(d: &Desk<'_>, page: usize, snow: cover::Snow, now: Instant) -> bool {
        d.lists.set(d.lists.get() + 1);
        cover::asks(d.shared, &format!("overlay-{page}"), (d.pages[page], d.lists.get()), snow, now).unwrap()
    }

    #[test]
    fn a_page_hears_whether_anybody_could_be_watching_only_as_long_as_it_asks() {
        at_a_desk("alone", |d| {
            use cover::Snow;
            let start = Instant::now();
            let at = |ms: u64| start + Duration::from_millis(ms);
            let heard = |page: usize| only(&d.heard[page], &["alone"]).iter().map(|e| e["alone"].clone()).collect::<Vec<_>>();
            let look = |in_call, ms| cover::goes_on(d.shared, at(ms)) && { cover::tell(d.shared, in_call, 1234, at(ms)); true };
            let sees = |full: &[&str], monitors: Vec<Monitor>| {
                d.shared.lock().snapshot = Some(Arc::new(Snapshot { monitors, fullscreen: full.iter().map(|id| id.to_string()).collect(), ..Snapshot::default() }));
            };
            let both = d.shared.lock().monitors.clone();
            sees(&[], both.clone());
            assert!(!look(Some(false), 0), "nobody asked: nobody looks");
            assert!(!cover::asks(d.shared, "overlay-0", (d.pages[0] + 100, 1), Snow::None, start).unwrap(), "from another page");
            assert!(asks_now(d, 0, Snow::None, start), "somebody has to begin to look");
            assert!(!asks_now(d, 0, Snow::None, at(1000)) && !asks_now(d, 1, Snow::Comes, at(1000)), "once for all of them");
            for (in_call, alone) in [(Some(false), json!(true)), (Some(true), json!(false)), (None, Value::Null)] {
                assert!(look(in_call, 1500));
                assert_eq!((heard(0).last(), heard(1).last()), (Some(&alone), Some(&alone)));
            }
            assert_eq!(only(&d.heard[0], &["alone"])[0]["at"], json!(1234));
            // Full screen on the other monitor counts, whoever asked, also where the system says nothing about a call, and before the overlays follow.
            for in_call in [Some(false), None] {
                d.shared.lock().overlays[1].fullscreen = true;
                assert!(look(in_call, 1500));
                assert_eq!(heard(0).last(), Some(&json!(false)));
                d.shared.lock().overlays[1].fullscreen = false;
                sees(&["display:9"], both.clone());
                assert!(look(in_call, 1500));
                assert_eq!(heard(0).last(), Some(&json!(false)), "on a monitor that has no overlay yet");
                sees(&[], both.clone());
            }
            // It isn't known what is on the screens: just awake, without any monitor, or while they change.
            let unknown = |why: &str| {
                assert!(look(Some(false), 1500));
                assert_eq!(heard(0).last(), Some(&Value::Null), "{why}");
                assert!(look(Some(true), 1500));
                assert_eq!(heard(0).last(), Some(&json!(false)), "{why}, in a call");
            };
            d.shared.lock().waiting_for_desktop = true;
            unknown("awake");
            d.shared.lock().waiting_for_desktop = false;
            sees(&[], Vec::new());
            unknown("no monitor");
            sees(&[], both);
            d.shared.lock().rebuild = true;
            unknown("another monitor");
            d.shared.lock().rebuild = false;
            assert!(look(Some(false), 1500));
            assert_eq!(heard(0).last(), Some(&json!(true)));
            // One doesn't want to know any more, the other just asks no more. Then nobody looks, until somebody asks again.
            asks_now(d, 1, Snow::Over, at(2000));
            let before = heard(1).len();
            assert!(look(Some(false), 3900));
            assert_eq!(heard(1).len(), before);
            assert!(!look(Some(false), 4000));
            assert!(asks_now(d, 0, Snow::None, at(4100)));
            // Its page is gone.
            d.parts.overlays.page_lost("overlay-0", "test");
            assert!(!look(Some(false), 4200));
        });
    }

    #[test]
    fn a_question_that_was_overtaken_changes_nothing_and_each_page_hears_of_the_last_work_once() {
        at_a_desk("overtaken", |d| {
            use cover::Snow;
            let start = Instant::now();
            let at = |ms: u64| start + Duration::from_millis(ms);
            let look = |ms: u64, typed: u64| cover::work(d.shared, &mut d.shared.lock(), at(ms), || (Some(typed), None));
            let told = |page: usize| only(&d.heard[page], &["idle"]).iter().map(|e| e["worked"].as_u64().unwrap()).collect::<Vec<_>>();
            let ask = |page: usize, seq, snow| cover::asks(d.shared, &format!("overlay-{page}"), (d.pages[page], seq), snow, start).unwrap();
            d.shared.lock().work = work::Work::new(start - Duration::from_secs(60));
            ask(0, 2, Snow::Comes);
            ask(0, 1, Snow::None);
            look(0, 60_000);
            assert_eq!(told(0), [60_000], "the older one came later");
            // A key, which the first page hears of. Then the second one begins.
            look(40, 0);
            assert_eq!((told(0).len(), told(1).len()), (2, 0));
            ask(1, 1, Snow::Comes);
            look(80, 40);
            assert_eq!(told(1), [40]);
            ask(1, 2, Snow::Comes);
            look(120, 80);
            assert_eq!(told(1).len(), 1, "it goes on, and nothing is new");
        });
    }

    #[test]
    fn while_big_snow_comes_its_page_hears_of_work_as_soon_as_it_is_seen() {
        at_a_desk("work-at-once", |d| {
            let start = Instant::now();
            let at = |ms: u64| start + Duration::from_millis(ms);
            let look = |ms: u64, typed: Option<u64>, presses: Option<(u32, u64)>| cover::work(d.shared, &mut d.shared.lock(), at(ms), || (typed, presses));
            let told = |page: usize| only(&d.heard[page], &["idle"]).iter().map(|e| e["worked"].as_u64().unwrap()).collect::<Vec<_>>();
            let ask = |snow| asks_now(d, 0, snow, start);
            d.shared.lock().work = work::Work::new(start - Duration::from_secs(60));
            ask(cover::Snow::None);
            cover::work(d.shared, &mut d.shared.lock(), start, || panic!("nothing comes yet"));
            ask(cover::Snow::Comes);
            look(0, Some(60_000), None);
            assert_eq!(told(0), [60_000], "where it stands");
            look(40, Some(60_040), None);
            look(80, Some(60_080), None);
            assert_eq!(told(0).len(), 1, "nothing new");
            look(120, Some(5), None);
            assert_eq!(told(0)[1..], [5], "a key");
            look(125, Some(0), None);
            look(160, Some(45), None);
            look(200, Some(84), None);
            assert_eq!(told(0).len(), 2, "the same key, a millisecond more or less");
            // A press somewhere else goes on, and its end is news as well.
            d.shared.lock().work.pressed(false, at(240));
            look(240, None, None);
            look(280, None, None);
            assert_eq!(told(0)[2..], [0, 0]);
            d.shared.lock().work.released(at(310));
            look(320, None, None);
            look(360, None, None);
            assert_eq!(told(0)[4..], [10]);
            // One so short that only the system counted it.
            look(400, None, Some((7, 5000)));
            look(700, None, Some((8, 120)));
            assert_eq!(told(0)[5..], [120]);
            assert!(told(1).is_empty(), "the other page asked for nothing");
            // It holds three seconds.
            cover::work(d.shared, &mut d.shared.lock(), at(3000), || panic!("nobody asks any more"));
        });
    }

    #[test]
    fn wandering_rechecks_the_destination_when_the_departure_finishes() {
        at_a_desk("wander-silent", |d| {
            let start = settled(d.shared);
            let question = asks(d.shared, "bit", start).unwrap();
            d.shared.lock().overlays[1].answered = Some(Instant::now() - lease::HOLDS);
            gone(d.shared, (0, d.pages[0]), "bit", question);
            assert_eq!(monitor_of(d.shared, "bit").as_deref(), Some("display:0"));
            assert_eq!(came(d), [1, 0]);
            for after in [60, 120] {
                assert!(asks(d.shared, "bit", start + Duration::from_secs(after)).is_none());
            }
        });
    }

    #[test]
    fn who_is_put_somewhere_by_hand_stays_there_for_a_while() {
        at_a_desk("put", |d| {
            // Where it is let go of, and how that ends: the app sees the button go up first, its page does, its page says all of it only when
            // that is over, its page lets it go though the button stays down, or everything is paused.
            for (n, (at, how, put)) in [
                (THERE, "the app", true), ((300, 110), "the app", true), ((300, 110), "the page", true), ((130, 120), "the app", false),
                ((130, 120), "the page", false), (ON_IT, "the page", false), ((300, 110), "late", true), ((130, 120), "late", false),
                ((300, 110), "not at all", false), (THERE, "a pause", false),
            ].into_iter().enumerate() {
                d.shared.lock().cast.get_mut("bit").unwrap().moves_to("display:0".into(), Instant::now());
                let g = d.grab(0, n as u64 + 1);
                d.mouse(ON_IT, 0);
                d.mouse(ON_IT, LEFT);
                if how != "late" {
                    d.says(0, g, 0, true, Some("bit"));
                }
                d.mouse(at, LEFT);
                match how {
                    "the page" => d.says(0, g, 0, false, Some("bit")),
                    "not at all" => {
                        d.says(0, g, 0, false, Some("bit"));
                        std::thread::sleep(Duration::from_millis(150));
                    }
                    "a pause" => d.pause(|st| st.pause.locked = true),
                    _ => {}
                }
                d.mouse(at, 0);
                if how == "late" {
                    d.says(0, g, 0, true, Some("bit"));
                }
                assert!(d.hand().is_none());
                let st = d.shared.lock();
                let bit = st.cast.get("bit").unwrap();
                assert_eq!(bit.put_at.is_some(), put, "{at:?}, {how}");
                assert_eq!(bit.monitor, if at == THERE { "display:1" } else { "display:0" });
            }
        });
    }

    #[test]
    fn a_silent_page_hears_of_new_members_when_it_answers_and_the_settings_list_recovers() {
        with_two_overlays("deferred", |parts| {
            let shared = &parts.overlays.shared;
            let (page, heard) = attached(parts, "overlay-0");
            let menu = parts.panel.listen();
            answered(shared, &page.label, page.page, None, Instant::now() - lease::HOLDS).unwrap();
            let now = crate::panel::put_on_screen(parts, "bit", true, None).unwrap();
            assert!(now.companions.is_empty());
            assert_eq!(parts.settings.get(crate::cast::SAVED_KEY).as_deref(), Some(r#"["bit"]"#));
            assert_eq!(only(&menu, &["cast"])[0]["companions"], json!([]));
            menu.lock().unwrap().clear();
            assert!(parts.overlays.present().is_empty());
            assert_eq!(hears(parts, &page.label, page.page)["cast"], json!(["bit"]));
            assert!(only(&heard, &["appear"]).is_empty());
            crate::panel::refresh_presence(parts);
            assert_eq!(only(&menu, &["cast"])[0]["companions"], json!(["bit"]));
            answered(shared, &page.label, page.page, None, Instant::now() - lease::HOLDS).unwrap();
            crate::panel::refresh_presence(parts);
            assert_eq!(only(&menu, &["cast"])[1]["companions"], json!([]));
            assert_eq!(parts.overlays.cast(), ["bit"]);
        });
    }

    #[test]
    fn a_silent_page_is_absent_and_cannot_take_a_handoff_until_it_answers() {
        at_a_desk("silent", |d| {
            let host = d.parts.overlays;
            let old = Instant::now() - lease::HOLDS;
            answered(d.shared, "overlay-0", d.pages[0], None, old).unwrap();
            assert!(host.present().is_empty());
            assert_eq!(host.cast(), ["bit"]);
            answered(d.shared, "overlay-0", d.pages[0], None, Instant::now()).unwrap();
            assert_eq!(host.present(), ["bit"]);
            answered(d.shared, "overlay-1", d.pages[1], None, old).unwrap();
            answered(d.shared, "overlay-1", d.pages[0], None, Instant::now()).unwrap();
            d.mouse(ON_IT, LEFT);
            d.says(0, d.grab(0, 1), 0, true, Some("bit"));
            d.mouse(THERE, LEFT);
            assert!(d.told(1).is_empty());
            assert_eq!(d.hand().unwrap().2, "overlay-0");
            answered(d.shared, "overlay-1", d.pages[1], None, Instant::now()).unwrap();
            d.mouse((2010, 300), LEFT);
            assert_eq!(d.hand().unwrap().2, "overlay-1");
        });
    }

    #[test]
    fn a_page_that_is_paused_is_there_however_late_it_answers_and_one_that_is_gone_is_not() {
        at_a_desk("paused-late", |d| {
            let host = d.parts.overlays;
            let late = || answered(d.shared, "overlay-0", d.pages[0], None, Instant::now() - lease::HOLDS).unwrap();
            d.pause(|st| st.pause.tray = true);
            late();
            assert_eq!(host.present(), ["bit"]);
            host.page_lost("overlay-0", "a test");
            assert!(host.present().is_empty());
            assert_eq!(host.cast(), ["bit"]);
        });
    }

    #[test]
    fn a_thing_in_the_hand_is_never_carried_to_another_monitor() {
        at_a_desk("a-thing", |d| {
            d.mouse(ON_IT, LEFT);
            d.says(0, d.grab(0, 1), 0, true, None);
            d.mouse(THERE, LEFT);
            assert_eq!(d.hand(), Some((None, 0, "overlay-0".into())));
            d.mouse(THERE, 0);
            assert!(d.told(1).is_empty());
            assert_eq!(d.told(0), [json!({ "type": "release", "grab": d.grab(0, 1), "x": 2000.0, "y": 300.0 })], "its own page drops it");
        });
    }

    #[test]
    fn full_screen_hides_an_overlay_unless_it_stays_over_it() {
        let bounds = Rect::new(0, 0, 1512, 982);
        let monitor = Monitor { id: "display:1".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 2.0, cutouts: Vec::new() };
        let mut o = Overlay::new("overlay-0".into(), monitor, 1);
        assert!(!o.hidden(false, false) && !o.hidden(true, false));
        assert!(o.hidden(true, true), "Hide everyone hides even a frozen window");
        o.fullscreen = true;
        assert!(o.hidden(false, false));
        assert!(!o.hidden(true, false));
    }

    #[test]
    fn a_look_at_the_desktop_asks_about_an_app_only_while_one_fills_the_monitor() {
        let bounds = Rect::new(0, 0, 1512, 982);
        let monitor = Monitor { id: "display:1".into(), primary: true, bounds, work: bounds, scale: 1.0, dpr: 2.0, cutouts: Vec::new() };
        let mut o = Overlay::new("overlay-0".into(), monitor.clone(), 1);
        let program = |id: u64, app: &str| (id, Arc::new(Program { app: app.into(), name: app.into() }));
        let mut now = Snapshot { monitors: vec![monitor], programs: vec![program(5, "editor"), program(6, "game")], ..Snapshot::default() };
        assert!(!o.fills(&now, |app| panic!("asked about {app}")));
        // One that nobody can name, or on another monitor.
        now.fullscreen = vec!["display:1".into(), "display:2".into()];
        now.fullscreen_owners = vec![crate::system::FullScreenOwner { monitor: "display:2".into(), window: 5, pid: 50 }];
        assert!(o.fills(&now, |app| panic!("asked about {app}")));
        assert!(!o.kept_out);
        now.fullscreen_owners.push(crate::system::FullScreenOwner { monitor: "display:1".into(), window: 6, pid: 60 });
        assert!(!o.fills(&now, |app| app == "game"), "it was full screen before");
        assert!(o.kept_out);
    }

    #[test]
    fn an_app_nobody_goes_to_has_the_monitor_it_fills_to_itself() {
        at_a_desk("kept-out", |d| {
            let host = d.parts.overlays;
            d.shared.lock().over_full_screen = true;
            let there = d.windows();
            // A look at the desktop: which window fills which monitor, and of which app it is, if anybody knows.
            let look = |full: &[(usize, u64, Option<&str>)]| {
                let mut now = Snapshot { monitors: d.shared.lock().monitors.clone(), ..Snapshot::default() };
                for &(n, window, app) in full {
                    let monitor = format!("display:{n}");
                    now.fullscreen.push(monitor.clone());
                    now.fullscreen_owners.push(crate::system::FullScreenOwner { monitor, window, pid: 11 });
                    now.programs.extend(app.map(|app| (window, Arc::new(Program { app: app.into(), name: app.into() }))));
                }
                assert!(!desktop::update(d.shared, now).rebuild);
            };
            let away = || d.away(&there);
            let never = |apps: &[&str]| host.set_places(|| SpotRules::default().with_windows_off(apps));
            let (editor, browser) = ((0, 5, Some("Editor.exe")), (1, 6, Some("browser.exe")));
            look(&[editor, browser]);
            assert_eq!((away(), host.moment().over_full_screen), ([false, false], true));
            // Chosen while it is there, and taken back: at once, and only where it is.
            never(&["editor.exe"]);
            assert_eq!((away(), host.moment().over_full_screen), ([true, false], false));
            never(&[]);
            assert_eq!((away(), host.moment().over_full_screen), ([false, false], true));
            never(&["editor.exe"]);
            // Out of full screen, back on the other monitor, and another app in its place there.
            look(&[]);
            assert_eq!(away(), [false, false]);
            look(&[(1, 5, Some("Editor.exe"))]);
            assert_eq!(away(), [false, true]);
            look(&[browser]);
            assert_eq!(away(), [false, false]);
            // Nobody can say whose window it is: the switch for full screen decides alone.
            look(&[(0, 7, None)]);
            assert_eq!(away(), [false, false]);
            // No windows at all is no choice of an app, and takes none back.
            look(&[editor, browser]);
            for (app, want) in [(Some("editor.exe"), [true, false]), (None, [false, false]), (Some("browser.exe"), [false, true])] {
                host.set_places(|| SpotRules::default().with_windows(false).with_windows_off(app));
                assert_eq!(away(), want, "{app:?}");
                look(&[editor, browser]);
                assert_eq!(away(), want, "{app:?}, at the next look");
            }
            never(&[]);
            // Not over full screen: hidden whatever fills it.
            d.shared.lock().over_full_screen = false;
            look(&[(0, 7, None), browser]);
            assert_eq!(away(), [true, true]);
        });
    }

    #[test]
    fn mission_control_hides_the_overlay_of_its_monitor_in_a_space_of_its_own_and_only_there() {
        at_a_desk("overview", |d| {
            let there = d.windows();
            d.shared.lock().over_full_screen = true;
            assert_eq!(d.aside(&there, &["display:0"]), [false, false], "from the ordinary Spaces macOS takes them away by itself");
            d.shared.lock().space = space::OwnSpace::open(true, 26).unwrap();
            assert_eq!(d.aside(&there, &["display:1"]), [false, true]);
            assert_eq!(d.aside(&there, &["display:0", "display:1"]), [true, true]);
            assert_eq!(d.aside(&there, &["display:0"]), [true, false]);
            assert_eq!(d.aside(&there, &[]), [false, false]);
        });
    }

    #[test]
    fn out_of_the_space_of_their_own_everything_is_as_without_it() {
        at_a_desk("own-space", |d| {
            let host = d.parts.overlays;
            let there = d.windows();
            {
                let mut st = d.shared.lock();
                st.over_full_screen = true;
                st.space = space::OwnSpace::open(true, 26).unwrap();
            }
            assert_eq!(d.aside(&there, &["display:0"]), [true, false]);
            // "Also in full screen" off, and on again.
            host.set_over_full_screen(false);
            assert_eq!(d.away(&there), [false, false]);
            host.set_over_full_screen(true);
            assert_eq!(d.away(&there), [true, false]);
            // Another user at the computer, and this one back.
            let held_back = || {
                let st = d.shared.lock();
                [0, 1].map(|n| st.overlays[n].overview)
            };
            host.session(SessionEvent::Inactive);
            assert!(!d.shared.lock().in_own_space());
            assert_eq!(held_back(), [false, false]);
            host.session(SessionEvent::Active);
            assert_eq!(held_back(), [true, false]);
            assert!(d.shared.apps.take_refresh());
            assert_eq!(d.aside(&there, &["display:0"]), [true, false]);
            // Something of it didn't work: for the rest of the run.
            d.shared.give_up_space("a step of it");
            assert_eq!(d.away(&there), [false, false]);
            assert_eq!(d.aside(&there, &["display:0"]), [false, false]);
            host.set_over_full_screen(false);
            host.set_over_full_screen(true);
            assert_eq!(d.aside(&there, &["display:0", "display:1"]), [false, false]);
        });
    }

    #[test]
    fn while_the_spaces_slide_the_world_stands_still_and_then_it_is_in_the_one_that_came() {
        at_a_desk("slide", |d| {
            let monitors = d.shared.lock().monitors.clone();
            // A look at the desktop: a window that begins there, if it is in the Space at all. Where its upper edge begins on the page then.
            let (at, moved) = (std::cell::Cell::new(Instant::now()), || d.heard[0].lock().unwrap().iter().filter(|e| e["type"] == "world").count());
            let wait = |ms: u64| at.set(at.get() + Duration::from_millis(ms));
            let look = |left: Option<i32>, sliding: bool| {
                wait(16);
                let windows = left.map(|left| crate::system::AppWindow {
                    id: 7, pid: 11, owner: "Editor".into(), class: String::new(), bounds: Rect::new(left, 300, left + 400, 600), z: 1, in_parts: None,
                });
                let sliding = if sliding { vec!["display:0".to_string()] } else { Vec::new() };
                let seen = crate::system::Seen(Some(at.get()));
                let now = Snapshot { monitors: monitors.clone(), windows: windows.into_iter().collect(), sliding, seen, ..Snapshot::default() };
                assert!(!desktop::update(d.shared, now).rebuild);
                let (world, serial) = {
                    let st = d.shared.lock();
                    (st.overlays[0].world.clone().unwrap(), st.overlays[0].delivery.serial)
                };
                // (The page has it, and can be told the next one.)
                d.parts.overlays.alive("overlay-0", d.pages[0], Some(serial), None, Instant::now()).unwrap();
                world.surfaces.iter().find(|s| s.id == "win:7:top").map(|s| s.x1)
            };
            let from = look(Some(300), false).unwrap();
            // From the ordinary Spaces the overlays go along.
            d.shared.lock().over_full_screen = true;
            let along = look(Some(200), true).unwrap();
            assert!(along < from);
            d.shared.apps.take_refresh();
            d.shared.lock().space = space::OwnSpace::open(true, 26).unwrap();
            assert_eq!(look(Some(300), false), Some(from));
            assert!(!d.shared.apps.take_refresh());
            for left in [250, 120, 20] {
                assert_eq!(look(Some(left), true), Some(from), "{left}");
                assert!(d.shared.apps.take_refresh(), "the next look comes, whatever moves");
            }
            let told = moved();
            // A look that sees nothing of it in the middle of it: nothing of what moves goes out.
            assert_eq!([look(Some(18), false), look(Some(10), true), look(Some(4), false)], [Some(from); 3]);
            assert!(d.shared.apps.take_refresh(), "whether that was the end is asked again in any case");
            assert_eq!(moved(), told);
            wait(100);
            assert_eq!(look(None, false), None, "in the other Space the window isn't there");
            assert!(!d.shared.apps.take_refresh());
            assert_eq!(moved(), told + 1);
            // And back, where the window is again.
            assert_eq!(look(Some(20), true), None);
            assert_eq!(look(Some(300), false), None);
            wait(100);
            assert_eq!(look(Some(300), false), Some(from));
            // One after which all is as before: the pages hear nothing of it.
            let told = moved();
            assert_eq!([look(Some(200), true), look(Some(100), true), look(Some(300), false)], [Some(from); 3]);
            d.shared.apps.take_refresh();
            wait(100);
            assert_eq!(look(Some(300), false), Some(from));
            assert!(!d.shared.apps.take_refresh(), "nor is another look asked for");
            assert_eq!(moved(), told);
            // Given up in the middle of it: soon.
            assert_eq!(look(Some(200), true), Some(from));
            d.shared.give_up_space("a step of it");
            assert_eq!(look(Some(200), true), Some(from));
            wait(100);
            assert_eq!(look(Some(200), true), Some(along));
        });
    }

    #[test]
    fn while_the_spaces_of_one_monitor_slide_their_windows_are_on_no_other_one() {
        at_a_desk("slide-beside", |d| {
            {
                let mut st = d.shared.lock();
                st.over_full_screen = true;
                st.space = space::OwnSpace::open(true, 26).unwrap();
            }
            let (monitors, clock) = (d.shared.lock().monitors.clone(), std::cell::Cell::new(Instant::now()));
            // A look: where the windows begin (7 is on the first monitor at first, 8 on the second). Which the second page has then, and where.
            let look = |ms: u64, sliding: bool, lefts: &[(u64, i32)]| {
                clock.set(clock.get() + Duration::from_millis(ms));
                let windows = lefts.iter().map(|&(id, left)| crate::system::AppWindow {
                    id, pid: 11, owner: "Editor".into(), class: String::new(), bounds: Rect::new(left, 300, left + 800, 600), z: id as u32, in_parts: None,
                }).collect();
                let sliding = if sliding { vec!["display:0".to_string()] } else { Vec::new() };
                let seen = crate::system::Seen(Some(clock.get()));
                assert!(!desktop::update(d.shared, Snapshot { monitors: monitors.clone(), windows, sliding, seen, ..Snapshot::default() }).rebuild);
                let st = d.shared.lock();
                let world = st.overlays[1].world.as_ref().unwrap();
                world.occluders.iter().map(|o| (o.id.clone(), o.l)).collect::<Vec<_>>()
            };
            let only = |left: f64| vec![("win:8".to_string(), left)];
            assert_eq!(look(0, false, &[(7, 300), (8, 2100)]), only(180.0));
            // The Space goes to the right, and another one follows; on the second monitor somebody moves the window meanwhile.
            assert_eq!(look(16, true, &[(7, 1400), (8, 2110), (9, -500)]), only(190.0));
            assert_eq!(look(16, true, &[(7, 2200), (8, 2120), (9, 1300)]), only(200.0));
            assert_eq!(look(16, false, &[(7, 2200), (8, 2130), (9, 1300)]), only(210.0), "one look that sees nothing of it");
            assert_eq!(look(16, true, &[(7, 2200), (8, 2140), (9, 100)]), only(220.0));
            // Over: by now a window of the first one lies over both, and that is so.
            look(16, false, &[(7, 1500), (8, 2150)]);
            assert_eq!(look(100, false, &[(7, 1500), (8, 2150)]).len(), 2);
        });
    }

    /// What goes on between the two monitors, a step at a time: trips there and back, one that somebody doesn't make, one that a pause calls
    /// off and whose answer comes all the same, and one in a person's hand. `question`: the number of the trip's.
    fn goes_on(d: &Desk<'_>, step: usize, start: Instant, question: &mut u64) {
        let asked = || asks(d.shared, "bit", start + Duration::from_secs(60 * step as u64)).unwrap();
        let left = |i: usize, question: u64| gone(d.shared, (i, d.pages[i]), "bit", question);
        let locks = |on: bool| {
            let mut st = d.shared.lock();
            st.pause.locked = on;
            let _ = d.shared.sync_pause(&mut st);
        };
        match step {
            0 | 3 | 5 | 7 => *question = asked(),
            2 => left(0, *question),
            4 => left(1, *question),
            6 => transfer::wandered(d.shared, &mut d.shared.lock(), (0, d.pages[0]), "bit", Answer { question: *question, gone: false }, 0.0),
            8 => locks(true),
            9 => left(0, *question),
            10 => locks(false),
            11 => {
                d.shows(0, true);
                d.mouse(ON_IT, LEFT);
                d.says(0, d.grab(0, 1), 0, true, Some("bit"));
            }
            12 => d.mouse(THERE, LEFT),
            13 => d.mouse(THERE, 0),
            _ => {}
        }
    }
    const STEPS: usize = 15;

    /// All of that, while the Spaces of a monitor slide (which one, and at which steps). After each step what is true for each page, and in
    /// the end what each has heard but for the worlds and where the mouse is.
    fn story(slide: Option<(usize, std::ops::Range<usize>)>) -> (Vec<[Value; 2]>, [Vec<Value>; 2]) {
        let told = std::cell::RefCell::new(None);
        at_a_desk("story", |d| {
            {
                let mut st = d.shared.lock();
                st.over_full_screen = true;
                st.space = space::OwnSpace::open(true, 26).unwrap();
            }
            let monitors = d.shared.lock().monitors.clone();
            let start = settled(d.shared);
            let (mut question, mut truths, mut seen_at, mut slid) = (0, Vec::new(), [0; 2], false);
            let clock = std::cell::Cell::new(start);
            for step in 0..STEPS {
                goes_on(d, step, start, &mut question);
                // A look at the desktop: on each monitor a window goes to the right.
                let windows: Vec<_> = monitors.iter().zip(7..).map(|(m, id)| {
                    let left = m.bounds.left + 300 + 10 * step as i32;
                    crate::system::AppWindow { id, pid: 11, owner: "Editor".into(), class: String::new(), bounds: Rect::new(left, 300, left + 400, 600), z: 1, in_parts: None }
                }).collect();
                let slides = |i: usize| slide.as_ref().is_some_and(|(which, steps)| *which == i && steps.contains(&step));
                let sliding: Vec<_> = monitors.iter().enumerate().filter(|(i, _)| slides(*i)).map(|(_, m)| m.id.clone()).collect();
                let look = |ms: u64| {
                    clock.set(clock.get() + Duration::from_millis(ms));
                    let seen = crate::system::Seen(Some(clock.get()));
                    let now = Snapshot { monitors: monitors.clone(), windows: windows.clone(), sliding: sliding.clone(), seen, ..Snapshot::default() };
                    assert!(!desktop::update(d.shared, now).rebuild);
                };
                assert_eq!(d.shared.apps.take_refresh(), slid, "the next look comes in any case while one stands still");
                look(10);
                // (That it is over shows a moment later.)
                if slid && sliding.is_empty() {
                    assert!(d.shared.apps.take_refresh());
                    look(100);
                }
                slid = !sliding.is_empty();
                let truth = [0, 1].map(|i| {
                    if !slides(i) {
                        seen_at[i] = step;
                    }
                    let (serial, at) = {
                        let st = d.shared.lock();
                        let o = &st.overlays[i];
                        (o.delivery.serial, o.world.as_ref().and_then(|w| w.surfaces.iter().find(|s| s.owner_id == format!("win:{}", 7 + i)).map(|s| s.x1)))
                    };
                    let first = 300.0 + 10.0 * seen_at[i] as f64;
                    // (Nothing of it is there yet for one that slid from the very first look.)
                    let never = slide.as_ref().is_some_and(|(which, steps)| *which == i && steps.start == 0 && steps.contains(&step));
                    assert!(if never { at.is_none() } else { at.is_some_and(|x1| (first..first + 10.0).contains(&x1)) }, "{i} at {step}: {at:?}, {slide:?}");
                    json!(d.parts.overlays.alive(&format!("overlay-{i}"), d.pages[i], Some(serial), None, Instant::now()).unwrap())
                });
                let there: Vec<&Value> = truth.iter().flat_map(|t| t["cast"].as_array().unwrap()).collect();
                assert_eq!(there, [&json!("bit")], "once, at {step}, {slide:?}");
                truths.push(truth);
            }
            let heard = [0, 1].map(|i| d.heard[i].lock().unwrap().iter().filter(|e| !["world", "pointer", "pointerOut"].iter().any(|t| e["type"] == *t)).cloned().collect());
            *told.borrow_mut() = Some((truths, heard));
        });
        told.into_inner().unwrap()
    }

    #[test]
    fn while_the_spaces_of_one_monitor_slide_all_else_goes_on_as_without_that() {
        let plain = story(None);
        // It is a story: there and back, asked twice more, and over in the hand.
        let casts: Vec<bool> = plain.0.iter().map(|truth| truth[1]["cast"] == json!(["bit"])).collect();
        assert_eq!(casts, [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1].map(|there| there == 1));
        let of = |i: usize, what: &str| plain.1[i].iter().filter(|e| e["type"] == what).count();
        assert_eq!([of(0, "wander"), of(1, "wander"), of(0, "arrive"), of(1, "arrive"), of(0, "remove"), of(1, "hold"), of(1, "release")], [3, 1, 1, 1, 1, 1, 1]);
        for which in [0, 1] {
            for from in 0..STEPS {
                for to in [from + 1, from + 3, STEPS] {
                    assert_eq!(story(Some((which, from..to))), plain, "monitor {which} slides from {from} to {to}");
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_step_that_failed_or_a_window_that_is_missing_ends_the_space_of_their_own() {
        at_a_desk("missing", |d| {
            let host = d.parts.overlays;
            let there = d.windows();
            let open = || {
                let mut st = d.shared.lock();
                st.over_full_screen = true;
                st.space = space::OwnSpace::open(true, 26).unwrap();
            };
            for (o, number) in d.shared.lock().overlays.iter_mut().zip([71, 72]) {
                o.native = o.native.take().map(|native| native.numbered(number));
            }
            let used = || d.shared.lock().in_own_space();
            let looks = |times: usize, on_screen: Option<&[u64]>| {
                for _ in 0..times {
                    d.shared.look_after_space(|| None, || on_screen.map(<[u64]>::to_vec));
                }
            };
            // Without one nobody asks anything, every second.
            d.shared.look_after_space(|| panic!("asked for a step"), || panic!("asked for the windows"));
            open();
            looks(5, Some(&[9, 72, 71]));
            looks(5, None);
            // One that is hidden isn't missed, and neither is one that is away for Mission Control.
            host.set_paused(true, || {});
            looks(5, Some(&[]));
            host.set_paused(false, || {});
            assert_eq!(d.aside(&there, &["display:1"]), [false, true]);
            looks(5, Some(&[71]));
            assert_eq!(d.aside(&there, &[]), [false, false]);
            assert!(used());
            looks(2, Some(&[71]));
            // Hidden and there again before the next look: that starts anew.
            host.set_paused(true, || {});
            host.set_paused(false, || {});
            looks(2, Some(&[71]));
            assert!(used());
            looks(1, Some(&[71]));
            assert!(!used());
            open();
            d.shared.look_after_space(|| Some("a step of it".into()), || Some(vec![71, 72]));
            assert!(!used());
        });
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn an_overlay_that_came_out_and_is_in_no_ordinary_space_is_asked_for_also_when_the_space_was_given_up() {
        at_a_desk("astray", |d| {
            let there = d.windows();
            for (o, number) in d.shared.lock().overlays.iter_mut().zip([71, 72]) {
                o.native = o.native.take().map(|native| native.numbered(number));
            }
            // (Whatever is done with a made-up window puts it on the screen, when it is to be there.)
            let asked_for = |astray: &[u64]| {
                there.iter().for_each(|there| there.store(false, Ordering::SeqCst));
                d.shared.look_after_strays(astray);
                [0, 1].map(|n| there[n].load(Ordering::SeqCst))
            };
            for given_up in [false, true] {
                {
                    let mut st = d.shared.lock();
                    st.over_full_screen = true;
                    st.space = space::OwnSpace::open(true, 26).unwrap();
                }
                if given_up {
                    d.shared.give_up_space("a step of it");
                }
                assert_eq!(asked_for(&[]), [false, false]);
                for _ in 0..5 {
                    assert_eq!(asked_for(&[72]), [false, true]);
                }
                assert_eq!(asked_for(&[71, 72, 99]), [true, true]);
            }
        });
    }

    #[test]
    fn only_while_the_windows_are_in_a_space_of_their_own_is_it_looked_what_the_spaces_do() {
        at_a_desk("watch-spaces", |d| {
            let (host, watched) = (d.parts.overlays, || d.shared.apps.spaces());
            host.set_over_full_screen(true);
            host.session(SessionEvent::Inactive);
            host.session(SessionEvent::Active);
            assert!(!watched(), "without one, whatever happens");
            d.shared.lock().space = space::OwnSpace::open(true, 26).unwrap();
            host.set_over_full_screen(false);
            assert!(!watched());
            host.set_over_full_screen(true);
            assert!(watched());
            host.session(SessionEvent::Inactive);
            assert!(!watched());
            host.session(SessionEvent::Active);
            assert!(watched());
            d.shared.give_up_space("a step of it");
            assert!(!watched());
        });
    }

    #[test]
    fn while_nobody_is_at_the_desktop_the_windows_are_off_the_screen_until_it_was_looked_at_again() {
        at_a_desk("nobody", |d| {
            let (host, there) = (d.parts.overlays, d.windows());
            let on_screen = || [0, 1].map(|n| there[n].load(Ordering::SeqCst));
            let passes = || [0, 1].map(|n| platform::lets_through(d.shared.lock().overlays[n].native.as_ref().unwrap()));
            let monitors = d.shared.lock().monitors.clone();
            let look = || assert!(!desktop::update(d.shared, Snapshot { monitors: monitors.clone(), ..Snapshot::default() }).rebuild);
            let events = [
                (SessionEvent::Locked, SessionEvent::Unlocked),
                (SessionEvent::Suspended, SessionEvent::Resumed),
                (SessionEvent::DisplayOff, SessionEvent::DisplayOn),
                (SessionEvent::Inactive, SessionEvent::Active),
            ];
            host.set_over_full_screen(true);
            look();
            for own in [false, true] {
                if own {
                    d.shared.lock().space = space::OwnSpace::open(true, 26).unwrap();
                }
                for (off, on) in events {
                    // Somebody is under the mouse. The pages say nothing to anything of this, as ones that hang.
                    d.shows(0, true);
                    d.mouse(ON_IT, 0);
                    assert_eq!((on_screen(), passes()[0]), ([true, true], false), "{off:?}");
                    host.session(off);
                    assert_eq!((on_screen(), passes()), ([!own, !own], [true, true]), "{off:?}, in a Space of their own: {own}");
                    host.session(on);
                    assert_eq!(on_screen(), [!own, !own], "{on:?}: the desktop wasn't looked at yet");
                    d.shared.apps.take_refresh();
                    look();
                    assert_eq!(on_screen(), [true, true], "{on:?}");
                }
            }
            // Everything of it failed while the screen was locked: as without it.
            host.session(SessionEvent::Locked);
            assert_eq!(on_screen(), [false, false]);
            d.shared.give_up_space("a step of it");
            assert_eq!(on_screen(), [true, true]);
        });
    }

    #[test]
    fn a_pause_whose_end_was_never_told_ends_once_the_system_says_so_when_it_is_asked() {
        at_a_desk("missed", |d| {
            let (host, there) = (d.parts.overlays, d.windows());
            let monitors = d.shared.lock().monitors.clone();
            let look = || assert!(!desktop::update(d.shared, Snapshot { monitors: monitors.clone(), ..Snapshot::default() }).rebuild);
            let state = || {
                let paused = { let st = d.shared.lock(); [0, 1].map(|n| st.overlays[n].paused) };
                ([0, 1].map(|n| there[n].load(Ordering::SeqCst)), paused)
            };
            let asked = |times: usize, now: SessionNow| (0..times).for_each(|_| d.shared.look_who_is_back(|| now));
            let in_use = SessionNow { awake: true, active: Some(true), locked: None };
            // What begins it, what comes although its end doesn't, and what the system says while it lasts.
            let pauses = [
                (vec![SessionEvent::DisplayOff], SessionNow { awake: false, ..in_use }),
                (vec![SessionEvent::DisplayOff, SessionEvent::Suspended, SessionEvent::Resumed], SessionNow { awake: false, ..in_use }),
                (vec![SessionEvent::Suspended, SessionEvent::DisplayOff, SessionEvent::DisplayOn], SessionNow { awake: false, ..in_use }),
                (vec![SessionEvent::Locked], SessionNow { locked: Some(true), ..in_use }),
                (vec![SessionEvent::Inactive], SessionNow { active: Some(false), ..in_use }),
                (vec![SessionEvent::Inactive, SessionEvent::Locked, SessionEvent::DisplayOff], SessionNow { awake: false, active: Some(false), locked: Some(true) }),
            ];
            host.set_over_full_screen(true);
            look();
            for own in [false, true] {
                if own {
                    d.shared.lock().space = space::OwnSpace::open(true, 26).unwrap();
                }
                d.shared.look_who_is_back(|| panic!("somebody is there, so nobody asks"));
                let away = ([!own, !own], [true, true]);
                for (begins, lasts) in &pauses {
                    assert_eq!(state(), ([true, true], [false, false]));
                    d.heard[0].lock().unwrap().clear();
                    begins.iter().for_each(|&event| host.session(event));
                    d.shared.apps.take_refresh();
                    look();
                    asked(9, *lasts);
                    look();
                    assert_eq!(state(), away, "{begins:?}, in a Space of their own: {own}: it lasts");
                    asked(2, in_use);
                    look();
                    assert_eq!(state(), away, "{begins:?}: that can be a moment before its message");
                    asked(1, in_use);
                    assert!(d.shared.apps.take_refresh(), "{begins:?}: first a fresh look at the desktop");
                    assert_eq!(state(), away, "{begins:?}");
                    look();
                    assert_eq!(state(), ([true, true], [false, false]), "{begins:?}, in a Space of their own: {own}");
                    assert_eq!(only(&d.heard[0], &["pause", "resume"]).iter().map(|e| e["type"].clone()).collect::<Vec<_>>(), [json!("pause"), json!("resume")]);
                }
            }
            // Everybody hidden by hand meanwhile: that stays.
            host.session(SessionEvent::DisplayOff);
            host.set_paused(true, || {});
            asked(3, in_use);
            d.shared.apps.take_refresh();
            look();
            assert_eq!(state(), ([false, false], [true, true]));
            host.set_paused(false, || {});
            assert_eq!(state(), ([true, true], [false, false]));
        });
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
                o.answered = Some(Instant::now());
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
        assert_eq!(apps_pace(true, PowerMode::Mains), AppsPace::Mains);
        assert_eq!(apps_pace(true, PowerMode::Battery), AppsPace::Battery);
        assert_eq!(apps_pace(true, PowerMode::Saver), AppsPace::Saver);
        assert_eq!(apps_pace(false, PowerMode::Mains), AppsPace::Off);
    }

    #[test]
    fn the_finder_starts_off_before_the_first_monitor_is_known() {
        let overlays = Overlays::new(Config::from_env());
        assert_eq!(overlays.shared.apps.pace(), AppsPace::Off);
    }

    #[test]
    fn the_finder_rests_with_a_hidden_primary_and_an_empty_second_screen() {
        at_a_desk("finder", |d| {
            let apps = &d.shared.apps;
            let pace = apps.pace();
            assert_ne!(pace, AppsPace::Off);
            let (wake, wakes) = mpsc::channel();
            apps.set_waker(Some(Box::new(move || wake.send(()).unwrap())));
            d.pause(|st| st.overlays[0].fullscreen = true);
            assert_eq!(apps.pace(), AppsPace::Off);
            assert!(wakes.try_recv().is_ok());
            d.pause(|st| st.overlays[1].fullscreen = true);
            assert_eq!(apps.pace(), AppsPace::Off);
            assert!(wakes.try_recv().is_err());
            d.pause(|st| st.overlays[0].fullscreen = false);
            assert_eq!(apps.pace(), pace);
            assert!(wakes.try_recv().is_ok(), "resume without waiting for the next poll");
            d.pause(|st| st.overlays[0].fullscreen = true);
            d.parts.overlays.set_over_full_screen(true);
            assert_eq!(apps.pace(), pace);
            d.parts.overlays.set_paused(true, || {});
            assert_eq!(apps.pace(), AppsPace::Off);
            apps.set_waker(None);
        });
    }

    #[test]
    fn the_finder_rests_until_the_current_page_answers_again() {
        at_a_desk("finder-recovery", |d| {
            let pace = || d.shared.apps.pace();
            let active = pace();
            assert_ne!(active, AppsPace::Off);
            let label = "overlay-0";
            let old = d.pages[0];
            answered(d.shared, label, old, None, Instant::now() - lease::HOLDS).unwrap();
            assert_eq!(pace(), AppsPace::Off);
            let new = attach_page(d.parts, label, |_| Ok(Channel::new(|_| Ok(())))).unwrap();
            assert!(!answered(d.shared, label, old, None, Instant::now()).unwrap());
            assert_eq!(pace(), AppsPace::Off);
            assert!(answered(d.shared, label, new.page, None, Instant::now()).unwrap());
            assert_eq!(pace(), active);
            assert!(!answered(d.shared, label, old, None, Instant::now()).unwrap());
        });
    }

    #[test]
    fn the_finder_follows_the_last_companion_and_its_page() {
        with_two_overlays("finder-page", |parts| {
            let overlays = parts.overlays;
            let apps = &overlays.shared.apps;
            overlays.set_on_screen("bit", true, |_, _| {});
            attached(parts, "overlay-1");
            assert_eq!(apps.pace(), AppsPace::Off);
            attached(parts, "overlay-0");
            assert_ne!(apps.pace(), AppsPace::Off);
            overlays.page_lost("overlay-0", "gone");
            assert_eq!(apps.pace(), AppsPace::Off);
            let (page, _) = attached(parts, "overlay-0");
            assert_ne!(apps.pace(), AppsPace::Off);
            page_failed(parts, ("overlay-0", page.page), "bit", "stopped", false).unwrap();
            assert_eq!(apps.pace(), AppsPace::Off);
            overlays.set_on_screen("bit", true, |_, _| {});
            assert_ne!(apps.pace(), AppsPace::Off);
            overlays.set_on_screen("bit", false, |_, _| {});
            assert_eq!(apps.pace(), AppsPace::Off);
            let _answer = overlays.show_me("bit", "walk", None, None).unwrap();
            assert_ne!(apps.pace(), AppsPace::Off, "visiting");
            overlays.page_lost("overlay-0", "gone");
            assert_eq!(apps.pace(), AppsPace::Off);
        });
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
