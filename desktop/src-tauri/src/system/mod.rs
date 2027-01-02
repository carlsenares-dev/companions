//! What is on screen, for the companions' overlays: monitors, windows, taskbars, full screen,
//! idle time and power. One module per system behind the same functions; the conversion into
//! the runtime's world (`to_world_in`; `to_world` for logical pixels) is shared and lives here.
//!
//! # Interface every system module provides (`windows.rs`, `macos/`)
//!
//! - `snapshot() -> Snapshot`: what is on screen now. Cheap enough to call a few dozen times a
//!   second, but don't call it every frame: use `watch`.
//! - `watch(options, on_change) -> Watcher`: calls `on_change(&Snapshot)` on its own thread, once right
//!   away and then whenever the snapshot changes: within a frame (about 16 ms), at most about 60
//!   times a second while a window is dragged, and within about 2 s for what the system doesn't
//!   announce (monitors added or removed, DPI changes). Unchanged snapshots are not reported.
//!   Dropping the `Watcher` stops the thread. Keep `on_change` short (convert and send).
//!   With `WatchOptions::apps`, snapshots also carry `spots` and `web` (found on a thread of
//!   their own: spots on a window move with it at once, new ones come within a fraction of a
//!   second; `WatchOptions::control` says how often to look, and nothing is looked at while it's
//!   off).
//! - `take_apps_stats() -> Option<serde_json::Value>`: what looking into apps cost lately, for
//!   the debug log (None when there is nothing new).
//! - `program_file(&AppWindow) -> Option<String>`: the file of the program a window belongs to
//!   (the executable on Windows, the app bundle on macOS), kept with the list of apps for its
//!   icon. Cheap; called when an app first shows up.
//! - `app_icon(file, size) -> Option<Vec<u8>>`: that program's icon, `size` pixels square, as
//!   RGBA bytes row by row from the top (not premultiplied). Only a local program file.
//! - `Processes`: how `programs.rs` asks which program a window is of (`programs::Ask`).
//! - `installed_apps(own) -> Vec<InstalledApp>`: the apps installed on this computer, in no order and some
//!   maybe twice (`installed::in_order` sorts that out), without our own (`own`: this copy's identifier). It reads
//!   the disk: not on the main thread. What can't be read is missing; nothing on a network share is looked at.
//! - `installed_icon(place, size) -> Option<Vec<u8>>`: the icon of one of them (`InstalledApp::place`), as
//!   `app_icon` gives it. It can take a moment too.
//! - `open_page(address) -> Result<(), String>`: that web page in the person's browser. It can take a moment
//!   (the browser starts), so not on the main thread.
//! - macOS only, `trusted() -> bool`: whether the app has the Accessibility permission, which
//!   spots inside apps need (asked at most once a second; never prompts).
//! - `idle_ms() -> u64`: time since the last keyboard or mouse input anywhere. No key logging.
//! - `typed_ms() -> Option<u64>`: time since the last key or turn of the wheel, never which key; and
//!   `presses() -> Option<(u32, u64)>`: how many mouse buttons went down so far (it starts over at its end), and
//!   the time since the last one. `None` where the system only knows of input as a whole (Windows).
//! - `in_call() -> Option<bool>`: whether a microphone or a camera is in use anywhere, never by whom, and never with a
//!   question to the person. `None`: the system doesn't say. It can take some milliseconds: not on the main thread.
//! - `power() -> Power`: on battery, battery saver on.
//! - `watch_session(on_event) -> SessionWatcher`: calls `on_event(SessionEvent)` on its own
//!   thread when the session locks, unlocks, disconnects or returns, when the computer sleeps or wakes
//!   (hibernation included), when the power changes (`Power`: the source, battery or energy
//!   saver; once right away with the current state) and when the display goes off or on.
//!   Dropping the `SessionWatcher` stops it.
//!
//! # Coordinates
//!
//! Every rectangle in a `Snapshot` is in *desktop coordinates*: one space for all monitors,
//! y grows downwards, (0, 0) is the primary monitor's top-left, other monitors can be negative.
//! `Monitor::scale` is how many desktop units make one logical (CSS) pixel of that monitor's
//! overlay, and `Monitor::dpr` how many device pixels make one logical pixel.
//!
//! - Windows: desktop units are physical pixels (the process must be per-monitor-v2 DPI aware;
//!   Tauri does that, and `snapshot()` also sets it for its own thread). `scale == dpr ==
//!   effective DPI / 96`.
//! - macOS: points in the global display space with the origin at the main display's top-left
//!   (CoreGraphics' space; `NSScreen` frames, which start bottom-left, are flipped), `scale =
//!   1.0`, `dpr` the screen's `backingScaleFactor`. `Monitor::id` is `display:<CGDirectDisplayID
//!   in decimal>`: Tauri's `Monitor::name()` there is "Monitor #<model number>", the same for two
//!   identical displays, so the app reads Tauri's monitors only when a snapshot has none. Windows
//!   from `CGWindowListCopyWindowInfo` (on-screen only, `kCGWindowBounds`, owner name and pid,
//!   layer 0, list order gives z); no titles, no screen recording, no Accessibility, so no
//!   permission prompts (spots inside apps need Accessibility: `trusted`). The Dock is the
//!   `Taskbar`: its edge from `NSScreen.frame` vs `visibleFrame` (or its settings when it hides
//!   itself; while such a Dock shows, its real frame from Accessibility). Nothing announces
//!   window moves, so `watch` polls, every frame while things move (`macos/watch.rs`).
//!
//! # Ids and z
//!
//! `AppWindow::id` is the system's window handle (HWND on Windows, CGWindowID on macOS).
//! `z` is shared by windows and taskbars of one snapshot: unique, higher is further in front.
//! Behind them are the desktop's widgets and its icons, equally far (`DESKTOP_Z`).
//! In a world, a window is `win:<id in hex>` (owner and occluder id), its top edge
//! `win:<id in hex>:top`, a taskbar `taskbar:<id in hex>`, a widget `widget:<id in hex>`, its top
//! `widget:<id in hex>:top`.
//!
//! # Windows switched off
//!
//! Companions use the windows of every program but those that the person switched off ("Windows": all, or one program's;
//! `SpotRules::window_on`). The watcher names each window's program and marks those windows in every snapshot (`programs.rs`,
//! `Snapshot::barred`), with or without `WatchOptions::apps`, and looks again at once when the rules change
//! (`AppsControl::on_rules`). In a world such a window is an occluder as ever, with `walkable: false`, and has no surface: neither its
//! top nor any spot on it.
//!
//! # Spots inside apps
//!
//! `Snapshot::spots` are places found through the system's accessibility interface (UI
//! Automation on Windows, `windows_apps/`; the Accessibility API on macOS): the top of a search
//! or address box or of any other box, picture or bar with free room above, the inside of the
//! taskbar's (Dock's) search box, the seat right after the end of a line of text, a desktop icon.
//! What a system module does for them:
//!
//! - Only when `WatchOptions::apps` is set (`AppParts` says which kinds), on a thread of its own:
//!   accessibility calls cross into other apps and can block.
//! - **Geometry only**: rectangles, what kind of control something is, whether a field is a
//!   password field. Never names, values or text, and never into a web page whose app's pages aren't
//!   on (a browser builds a page's accessibility tree for any client that reaches into it, which
//!   costs it a lot: read it only through its own controls then, and nothing when its layout isn't
//!   the known one). Password fields, our own windows and apps out of reach are skipped quietly.
//! - **Pace** from `WatchOptions::control` (`spots::AppsControl`): `AppsPace::Off` means no calls
//!   at all (nobody on screen, locked, asleep, display off, paused); otherwise
//!   `spots::Cadence::at(pace)` gives how often to look (foreground window first and most often,
//!   slower on battery), and `spots::backoff` how long to leave alone an app that failed or was
//!   slow.
//! - **The user's switches** (`SpotRules` in `WatchOptions::control`, set from the settings):
//!   desktop icons, the taskbar's search box, inside apps, text kept free, and each program on
//!   its own (by `Spot::app`). What they switch off is not read at all: a program's windows are passed over
//!   before any accessibility call, and with everything off nothing is called. (Only where the desktop's icons are is still
//!   read while text is kept free: `SpotRules::looks_at_icons`.) A change applies
//!   at once: what was switched off is gone from the next snapshot, what was switched on is
//!   looked at on the finder's next wake-up.
//! - **Web pages** are read only for a program whose pages are on (`SpotRules::page_on`: what the
//!   user chose for it, else `Engine::pages_on`: reading a page turns on the app's own accessibility
//!   until it quits, which costs Chromium the most), only while its window is the one in front, only the visible part, capped, on
//!   change and at most once a second (`spots::page_step`), never while it moves (`spots::Scroll`:
//!   while it scrolls its spots go, after one jump they stay). Their elements
//!   go through the same `window_spots` (a browser's with its own toolbar, `spots::join_page`).
//!   With a page switched off, a window that shows web content is read as before: a browser's own
//!   controls only, anything else not at all. Such windows are reported in `Snapshot::web`.
//! - **Which are kept**: every snapshot's spots go through `spots::choose`, the one place that
//!   decides (the switches, through `SpotRules::keeps`, and caps per window and kind).
//! - **Moving**: spots on a window move with it in the same snapshot (keep them relative to the
//!   window); a window that changes size has none until it is looked at again.
//! - The shared geometry is in `spots.rs`: `free` (where a companion's body covers nothing, and
//!   the room above), `merge_lines` / `line_seats` / `scrolled` / `full_rows` (lines of text), the
//!   website's rules (`web/page-world.js`) in short; and `window_spots`, the tops of fields and
//!   every other free edge in a window, and the clear lines where a companion covers something
//!   (`Spot::by_hand`: a person may put one there, nobody goes there on its own), from its
//!   elements as `Part`s: a system module only says what each element is (`Role`), where it is
//!   and what holds it, and gets the same spots. They are measured with the smallest size on
//!   screen (`AppsControl::size`), and each says how much room it has, so a larger companion
//!   stands only where it fits.
//!
//! In a world (`to_world_in`) a spot becomes a runtime surface: `Edge` an `edge` (with `room`,
//! `sit: false` when `stand_only`, and `byHand` when only a person puts somebody there), `Bar` a `pill` (it hops down inside and leans on the
//! right end; its size follows the bar's height), `Line` a `text` seat (`at: 'x1'`, `inside`,
//! its size from the line's height). A spot on a window belongs to that window (`win:<id>`:
//! hidden by what is in front of it, and text is reached from inside it); desktop icons belong to
//! `desktop`, behind every window; a taskbar's spots to that taskbar.

use std::sync::Arc;
use std::time::Instant;

use serde::Serialize;

#[cfg(windows)]
pub(crate) mod windows;
#[cfg(windows)]
mod windows_apps;
#[cfg(windows)]
mod windows_calls;
#[cfg(windows)]
mod windows_session;
#[cfg(windows)]
pub use self::windows::{idle_ms, open_page, power, presses, snapshot, typed_ms, watch, Watcher};
#[cfg(windows)]
pub use self::windows_apps::{app_icon, installed_apps, installed_icon, program_file, take_stats as take_apps_stats};
#[cfg(windows)]
use self::windows_apps::Processes;
#[cfg(windows)]
pub use self::windows_calls::in_call;
#[cfg(windows)]
pub use self::windows_session::{watch_session, SessionWatcher};

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use self::macos::{
    app_icon, idle_ms, in_call, installed_apps, installed_icon, open_page, power, presses, program_file, snapshot, take_apps_stats, typed_ms,
    watch, watch_session, SessionWatcher, Watcher,
};
#[cfg(target_os = "macos")]
use self::macos::Processes;
/// For the overlays' own pointer, which knows the buttons too.
#[cfg(target_os = "macos")]
pub use self::macos::pointer_at;
/// For whether the overlays' windows are where they should be (`overlay/space.rs`).
#[cfg(target_os = "macos")]
pub use self::macos::own_on_screen;
/// For whether a pause still lasts (`overlay/missed.rs`).
#[cfg(target_os = "macos")]
pub use self::macos::session_now;
/// For who has the keyboard while the settings window is open (`macos/front.rs`).
#[cfg(target_os = "macos")]
pub use self::macos::Observers;
/// The Accessibility permission, for the settings window's request (and the spot finder).
#[cfg(target_os = "macos")]
#[allow(unused_imports)]
pub use self::macos::{desktop_folder, desktop_path, open_folder, trusted, try_one_picture, Access};

mod covered;
#[cfg(test)]
mod f11;
#[cfg(test)]
mod windows_outside;
#[cfg(test)]
mod follow;
pub mod installed;
mod lines;
#[cfg(any(windows, test))]
mod long;
mod picture;
mod programs;
#[cfg(any(windows, test))]
pub(crate) mod shell;
pub mod spots;
#[cfg(any(windows, target_os = "macos"))]
mod tab;
#[cfg(test)]
mod tests;
#[cfg(all(test, any(windows, target_os = "macos")))]
mod two_tabs;
mod widgets;

pub use crate::geometry::Rect;
pub use self::programs::{first_look, Program};
pub use self::spots::{app_key, short_name, AppsControl, AppsPace, Engine, SpotRules};
pub use self::widgets::Widget;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Monitor {
    /// Windows: the device name, the same as Tauri's `Monitor::name()` (`\\.\DISPLAY5`); macOS: `display:<id>`.
    pub id: String,
    pub primary: bool,
    pub bounds: Rect,
    /// The part not taken by taskbars and other docked bars.
    pub work: Rect,
    /// Desktop units per logical pixel of this monitor's overlay.
    pub scale: f64,
    /// Device pixels per logical pixel.
    pub dpr: f64,
    /// Parts of it with no pixels (a Mac's camera notch), in desktop coordinates: nobody stands
    /// where its body would reach into one (`to_world_in`). Empty on Windows.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub cutouts: Vec<Rect>,
}

/// A top-level window a person would call a window. Never carries its title.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppWindow {
    pub id: u64,
    pub pid: u32,
    /// The program: executable file name on Windows (`chrome.exe`), owner name on macOS.
    /// Empty when the system doesn't tell (protected processes).
    pub owner: String,
    /// The window class on Windows (for diagnostics); empty on macOS.
    pub class: String,
    /// The visible frame, without invisible resize borders or shadows.
    pub bounds: Rect,
    pub z: u32,
    /// macOS: a window in native full screen that its app shows in parts. `id` is the page's then, and `bounds` all of them together.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub in_parts: Option<InParts>,
}

/// The parts of one window (`AppWindow::in_parts`): the page, and what lies above or over it (tabs, a toolbar).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))] // only a Mac has them
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InParts {
    /// The page's own frame, which is the window's for its app and for Accessibility.
    pub page: Rect,
    /// The other parts' ids, in their order.
    pub others: Vec<u64>,
}

impl AppWindow {
    /// The window's frame as its app knows it.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub fn own(&self) -> Rect {
        self.in_parts.as_ref().map_or(self.bounds, |parts| parts.page)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Edge {
    Left,
    #[cfg_attr(target_os = "macos", allow(dead_code))] // only Windows has a taskbar there
    Top,
    Right,
    Bottom,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Taskbar {
    pub id: u64,
    /// `Monitor::id` of the monitor it belongs to.
    pub monitor: String,
    /// Where it is now: a hidden auto-hide taskbar is mostly off the monitor.
    pub bounds: Rect,
    pub edge: Edge,
    pub auto_hide: bool,
    pub z: u32,
    /// macOS: a Dock along the bottom that hides itself, on its way in or out.
    #[serde(skip)]
    pub slide: Option<Slide>,
}

/// One look at a Dock on its way in or out (`Taskbar::bounds`: where it was then).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))] // only a Mac tells
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Slide {
    pub seen: Instant,
    /// Which look that was: two of them can find it at the same place.
    pub look: u32,
    /// Where its top is once it is all out.
    pub out: i32,
}

/// The window that fills a monitor in full screen.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FullScreenOwner {
    /// `Monitor::id`.
    pub monitor: String,
    /// `AppWindow::id`. It can be none of `Snapshot::windows`: a game above the ordinary windows (macOS), a pop-up (Windows).
    pub window: u64,
    pub pid: u32,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub monitors: Vec<Monitor>,
    /// Front to back.
    pub windows: Vec<AppWindow>,
    pub taskbars: Vec<Taskbar>,
    /// The foreground window's id when it is one of `windows` (Windows: also while a bubble of it or the shell has the focus,
    /// `shell::in_front`).
    pub foreground: Option<u64>,
    /// The foreground window's id whatever it is (also a tool window, a menu or the taskbar),
    /// so every change of focus gives a new snapshot. The app keeps its overlays on top with it.
    pub active: Option<u64>,
    /// Monitors with a full-screen window (even behind small windows), or every monitor in
    /// Windows presentation mode. The overlays follow the user's full-screen setting.
    pub fullscreen: Vec<String>,
    /// Whose window each of those is, also behind small windows or without the focus, and one below a menu bar. A monitor whose
    /// window nobody can name (presentation mode) isn't here.
    #[serde(skip)]
    pub fullscreen_owners: Vec<FullScreenOwner>,
    /// The program of each window, by the window's id, in their order: of those whose program is known, and never of our own (`programs.rs`).
    /// After them that of a window in full screen that is none of `windows` (`FullScreenOwner::window`).
    #[serde(skip)]
    pub programs: Vec<(u64, Arc<Program>)>,
    /// The windows nobody may use (`programs.rs`): they hide what is behind them, and nothing else.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub barred: Vec<u64>,
    /// Places inside apps, on desktop icons and on taskbars (`WatchOptions::apps`), as
    /// `spots::choose` keeps them. Only spots on windows and taskbars of this snapshot.
    pub spots: Vec<Spot>,
    /// A person may put a companion where it covers something (`SpotRules::by_hand`), also on a
    /// place with less room than it needs. Set together with the spots.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub by_hand: bool,
    /// Windows of this snapshot that show web content, as the finder told them apart
    /// (`WatchOptions::apps`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub web: Vec<WebWindow>,
    /// What lies above the windows and below our overlays: a palette, a small player kept in front. Presses there are
    /// for it, though ours come first. macOS only: on Windows such a window lies above the overlays and gets its presses.
    /// Of a change of this alone the watcher tells once in a while (`macos/watch.rs`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub over: Vec<Rect>,
    /// The widgets on the desktop, behind every window (macOS only). The watcher leaves them out when the desktop's icons
    /// are switched off (`SpotRules::icons`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub widgets: Vec<Widget>,
    /// While text and controls are kept free (`SpotRules::keep_free`): where the desktop's icons are, and the widgets that are left out.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub icons: Vec<OnDesktop>,
    /// The monitors whose desktop is on screen, for the finder of its icons (macOS only).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub desktops: Vec<Desktop>,
    /// The monitors on which the system has put the windows aside to show them side by side or the desktop behind them, or lies over all of
    /// them: Mission Control, one app's windows, show desktop, the screen saver, the lock screen. What is in a Space of its own stays as
    /// it was there (`overlay/space.rs`). This and `sliding` are looked at only while somebody needs it (`AppsControl::watch_spaces`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub overview: Vec<String>,
    /// The monitors whose windows slide away with their Space just now while those of another one come (macOS only): one goes to full
    /// screen or comes back from it, or somebody goes to another Space. What is in a Space of its own stays meanwhile (`overlay/space.rs`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub sliding: Vec<String>,
    /// When all of this was read.
    #[serde(skip)]
    pub seen: Seen,
}

/// When the windows of a snapshot were read, for how fast one of them goes (`None`: nobody read any). Two snapshots that show the
/// same are the same, whenever that was: it never counts as a change.
#[derive(Clone, Copy, Debug, Default)]
pub struct Seen(pub Option<std::time::Instant>);

impl Seen {
    pub fn now() -> Seen {
        Seen(Some(std::time::Instant::now()))
    }
}

impl PartialEq for Seen {
    fn eq(&self, _: &Seen) -> bool {
        true
    }
}

/// A monitor's desktop with its icons.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Desktop {
    /// `Monitor::id`.
    pub monitor: String,
    /// Stage Manager hides the icons there just now.
    pub icons_hidden: bool,
}

/// Something on the desktop that a companion would cover (`Snapshot::icons`).
#[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))]
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct OnDesktop {
    /// As its top is called in a world, without the `:top`: `desktop:icon1`, `widget:<id in hex>`.
    pub key: String,
    pub bounds: Rect,
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
impl OnDesktop {
    /// The icon whose spot has this id.
    fn icon(spot: &str, bounds: Rect) -> OnDesktop {
        OnDesktop { key: format!("{DESKTOP_KEY}:{spot}"), bounds }
    }

    fn widget(widget: &Widget) -> OnDesktop {
        OnDesktop { key: widget_key(widget.id), bounds: widget.bounds }
    }
}

impl Snapshot {
    /// The window with the keyboard, when it fills its whole screen (`fullscreen`).
    pub fn full_screen_in_use(&self) -> Option<u64> {
        let front = self.windows.iter().find(|w| Some(w.id) == self.foreground)?;
        self.monitors.iter().any(|m| self.fullscreen.contains(&m.id) && front.bounds.contains(&m.bounds)).then_some(front.id)
    }

    /// The program that fills this monitor in full screen (`fullscreen_owners`), wherever the focus is; `None` when nothing does or
    /// nobody knows whose window it is.
    pub fn filled_by(&self, monitor: &str) -> Option<Arc<Program>> {
        let owner = self.fullscreen_owners.iter().find(|o| o.monitor == monitor)?;
        self.programs.iter().find(|(id, _)| *id == owner.window).map(|(_, program)| Arc::clone(program))
    }
}

/// A window that shows web content (a browser, an app made with Electron, CEF or WebView2), told
/// apart before anything in it is read. Its program's page has a switch of its own
/// (`SpotRules::page_on`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WebWindow {
    /// `AppWindow::id`.
    pub id: u64,
    /// Its program, as `Spot::app` and `Spot::app_name`.
    pub app: String,
    pub app_name: String,
    /// What draws it.
    pub engine: Engine,
    /// It has controls of its own that are read without its page (a browser's address bar, a mail
    /// app's lists). Otherwise all it shows is its page.
    pub browser: bool,
    /// It is the window in front, as pages are read (the foreground window).
    pub front: bool,
}

/// What `watch` looks at besides windows and taskbars.
#[derive(Clone, Debug, Default)]
pub struct WatchOptions {
    /// Spots inside apps, on desktop icons and on taskbars; `None` for none.
    pub apps: Option<AppParts>,
    /// How often to look for them, and which to keep; the app changes it as things change.
    pub control: AppsControl,
}

/// Which spots to look for (the debug switch can choose, for measurements).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct AppParts {
    /// Desktop icons where the desktop shows.
    pub desktop: bool,
    /// The search box on taskbars.
    pub taskbar: bool,
    /// Search and address boxes and text fields inside windows.
    pub controls: bool,
    /// Every other free top edge inside windows (`spots::window_spots`), from the same read.
    pub edges: bool,
    /// Seats at the ends of the visible lines of text in documents.
    pub text: bool,
}

impl AppParts {
    pub const ALL: AppParts = AppParts { desktop: true, taskbar: true, controls: true, edges: true, text: true };
}

/// A companion's default size (pixels of the screen per pixel of its drawing at 100 %). Places
/// inside windows are measured with the smallest size on screen instead (`spots::Measure`); the
/// engine checks each companion's own size (`room`).
pub const DEFAULT_SIZE: f64 = 5.0;

/// A place found through the system's accessibility interface. Geometry in desktop units (see
/// Coordinates: physical pixels on Windows, points on macOS), like every rectangle here.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Spot {
    /// Unique within what it is on, and stable while the element it comes from lives (a line of
    /// text: while its document doesn't scroll).
    pub id: String,
    pub on: On,
    pub kind: SpotKind,
    /// Where it can be stood on, sat on or leant in: `y` is the top it stands on (`Edge`), the
    /// baseline it sits on (`Line`), the bar's inner bottom (`Bar`).
    pub x1: i32,
    pub x2: i32,
    pub y: i32,
    /// Free height above it (nothing it would cover), when known.
    pub room: Option<i32>,
    /// `Bar`: the bar's rectangle.
    pub bar: Option<Rect>,
    /// `Line`: the line's height (the companion's size there follows the text's).
    pub line: Option<i32>,
    /// `Line`: the text is to the right of the seat. `Bar`: the companion leans on the left end.
    #[serde(skip)]
    pub at_left: bool,
    /// `Edge`: legs hanging over the edge would cover what is right under it: stand only.
    pub stand_only: bool,
    /// `Edge`: a companion covers something there, or it is one place too many on its window.
    /// Nobody goes there on its own (its `weight` is 0), but whoever is put there by hand stays.
    pub by_hand: bool,
    /// Whether nobody else goes there just now, whatever its `weight`.
    pub hold: Hold,
    pub weight: f64,
    /// The program, the key of the per-app switches: its executable's file name on Windows
    /// (`chrome.exe`), its bundle id on macOS (`com.google.Chrome`). Compared without case.
    pub app: String,
    /// The program's name for people (`Google Chrome`): the file's description on Windows, the
    /// app's name on macOS; else `app`.
    pub app_name: String,
}

/// A place that is only for whoever is on it or on the way there, for now. That says nothing of the place itself: what the
/// person switched off and how many places a window may have (`spots::choose`) go by what it is otherwise.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Hold {
    #[default]
    No,
    /// Nobody knows whether something lies over it (`covered`), or whether it stays where it was found: on a Mac, in a window that
    /// has just changed its size.
    Unsure,
    /// It is gone, and stays a moment longer for whoever is on it, however many others there are.
    Leaving,
}

impl Spot {
    /// Whether companions go there on their own.
    pub fn free(&self) -> bool {
        !self.by_hand && self.hold == Hold::No
    }
}

/// What a spot is on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum On {
    /// A window of this snapshot (`AppWindow::id`): hidden by what is in front of it.
    Window(u64),
    /// The desktop's icons (Windows' desktop, the Finder's desktop), behind every window.
    Desktop,
    /// A taskbar of this snapshot (`Taskbar::id`; the Dock on macOS).
    Taskbar(u64),
}

/// What kind of place a spot is, and which of its fields matter.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SpotKind {
    /// The top of something (a search or address box, a desktop icon): stand or sit on it.
    /// `x1..x2` at `y`, the part where nothing would be covered; `room` the free height above;
    /// `stand_only` when legs hanging over the edge would cover what is right under it.
    Edge,
    /// An edge nobody can say is drawn (a page's box that may only hold others): as `Edge`, and always `by_hand`, but only
    /// for who is let go right at it.
    Guess,
    /// The inside of a round bar (a search box): it hops down inside and leans on its free end.
    /// `bar` the bar's rectangle; `x1..x2` its free part beside its icon and placeholder.
    #[cfg_attr(target_os = "macos", allow(dead_code))] // only Windows has one
    Bar,
    /// A seat beside the end of a line of text, where
    /// its body covers no other line. `line` the line's height (the companion's size there
    /// follows it), `room` the free height above, `y` a quarter of the line above its bottom.
    Line,
}

/// What `watch_session` reports.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SessionEvent {
    Locked,
    Unlocked,
    /// Another user has the console, or the remote session disconnected, independently of locking.
    Inactive,
    Active,
    /// Going to sleep or hibernating.
    Suspended,
    /// Back from sleep or hibernation (may come twice for one wake).
    Resumed,
    /// The power source or the saver changed (and once at the start, with the current state).
    Power(Power),
    /// The session's display went off (dimmed counts as on).
    DisplayOff,
    DisplayOn,
}

/// What the system says when it is asked (`session_now`): of what `SessionEvent` tells, for when that didn't come.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
#[derive(Clone, Copy, Debug, Default)]
pub struct SessionNow {
    /// A display is on.
    pub awake: bool,
    /// Whether this session is the one at the computer, and whether it is locked. `None`: the system doesn't say.
    pub active: Option<bool>,
    pub locked: Option<bool>,
}

/// Reconcile known session facts without clearing an unknown one. Set new pauses before releasing old ones.
fn session_status(active: Option<bool>, locked: Option<bool>, mut tell: impl FnMut(SessionEvent)) {
    if active == Some(false) {
        tell(SessionEvent::Inactive);
    }
    if let Some(locked) = locked {
        tell(if locked { SessionEvent::Locked } else { SessionEvent::Unlocked });
    }
    if active == Some(true) {
        tell(SessionEvent::Active);
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Power {
    pub on_battery: bool,
    pub battery_saver: bool,
}

// ---------- the runtime's world for one overlay ----------
// Shapes follow "World provider" in runtime/README.md, in the overlay's logical pixels with
// (0, 0) at the monitor's top-left.

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct World {
    pub viewport: Viewport,
    /// Where the screen begins for companions: the bottom of the menu bar (or of a taskbar at the
    /// top), else 0. Nobody stands where their body would reach above it, on any kind of surface
    /// (`clearsTop` in engine/companion.js).
    pub ceiling: f64,
    pub floor: Floor,
    pub surfaces: Vec<Surface>,
    pub occluders: Vec<Occluder>,
    /// `Snapshot::icons` on this monitor (engine/occupied.js).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub icons: Vec<Icon>,
    /// `Snapshot::over` on this monitor (`overIn` in engine/world.js).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub over: Vec<Bounds>,
    /// `Snapshot::by_hand` (`byHand` in engine/world.js).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub by_hand: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Viewport {
    pub width: f64,
    pub height: f64,
    pub dpr: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Floor {
    pub x1: f64,
    pub x2: f64,
    pub y: f64,
    /// The z of what the floor is: the bottom taskbar it lies on, or in front of every window
    /// when there is none (it is then the screen's bottom edge). A companion on it is hidden by
    /// what is in front of that (engine/world.js).
    pub z: u32,
    /// How much companions like it next to the surfaces' weights (`FLOOR_WEIGHT`).
    pub weight: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Surface {
    pub id: String,
    pub owner_id: String,
    pub kind: &'static str,
    pub x1: f64,
    pub x2: f64,
    pub y: f64,
    pub weight: f64,
    /// Where the whole edge begins, when that isn't at `x1`: the edge goes on past the monitor's
    /// left side, or this is a later piece of one (`around_cutouts`). Whoever is on it keeps this
    /// distance while the window is dragged.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<f64>,
    /// Where the whole edge ends, when that is past the monitor's right side.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to: Option<f64>,
    /// The edge this is a piece of: its first piece's id, on the pieces after that.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub edge: Option<String>,
    // The rest only on spots inside apps (runtime/README.md, "World provider").
    /// Pixels per pixel of a companion there (text and the inside of a bar are smaller).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub room: Option<f64>,
    /// Physical space up to a cutout, even when placed by hand.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clearance: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sit: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inside: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pill: Option<Bounds>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wall_side: Option<&'static str>,
    /// Only for who is put there (`Spot::by_hand`) or is there already (`Spot::hold`).
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub by_hand: bool,
    /// Of those only for who is let go so close to it, in the engine's pixels (`SpotKind::Guess`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub near: Option<f64>,
    /// The program it belongs to (`Spot::app`), for the log and per-app switches.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app: Option<String>,
    /// Of a `bar` on its way in or out (`Slide`): the page knows where it is from then on (desktop/app/slide.js).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slide: Option<Sliding>,
}

/// `Slide` in a page's world.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Sliding {
    /// How many milliseconds before this world was made it was looked at.
    pub ago: f64,
    pub look: u32,
    pub out: f64,
}

/// The same look, however long ago: a world is no other one for that.
impl PartialEq for Sliding {
    fn eq(&self, other: &Sliding) -> bool {
        (self.look, self.out) == (other.look, other.out)
    }
}

impl Surface {
    /// What is on a page `width` wide of an edge from `from` to `to`, if anything is.
    fn edge(id: String, owner_id: String, [from, to]: [f64; 2], width: f64, y: f64, weight: f64) -> Option<Surface> {
        let (x1, x2) = (from.max(0.0), to.min(width));
        let edge = Surface::new(id, owner_id, "edge", x1, x2, y, weight);
        (x2 > x1).then(|| Surface { from: (from < x1).then_some(from), to: (to > x2).then_some(to), ..edge })
    }

    fn new(id: String, owner_id: String, kind: &'static str, x1: f64, x2: f64, y: f64, weight: f64) -> Surface {
        Surface {
            id,
            owner_id,
            kind,
            x1,
            x2,
            y,
            weight,
            from: None,
            to: None,
            edge: None,
            scale: None,
            room: None,
            clearance: None,
            sit: None,
            inside: None,
            at: None,
            pill: None,
            wall_side: None,
            by_hand: false,
            near: None,
            app: None,
            slide: None,
        }
    }
}

/// A rectangle in a page's pixels, as the runtime names it.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Bounds {
    pub l: f64,
    pub t: f64,
    pub r: f64,
    pub b: f64,
}

/// Something on the desktop that nobody may stay over but who is on it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Icon {
    /// The id of its top, if that is a surface (`Surface::id`).
    pub id: String,
    #[serde(flatten)]
    pub at: Bounds,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Occluder {
    pub id: String,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub fullscreen: bool,
    /// `false` on a window that nobody may use (`Snapshot::barred`): its sides and its bottom are no places either. Left out
    /// everywhere else.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub walkable: Option<bool>,
    pub z: u32,
    pub l: f64,
    pub t: f64,
    pub r: f64,
    pub b: f64,
}

/// A window's top edge counts as much as in the preview's fake desktop.
const EDGE_WEIGHT: f64 = 2.0;
/// The floor (the taskbar's top, the Dock's) counts less than any window's top or box inside an
/// app (the engine's own default is 1.2): it is one place among many. Companions still come to
/// it whenever nothing else is in reach, and fall onto it, nap and party there.
const FLOOR_WEIGHT: f64 = 0.4;
/// The bottom taskbar's occluder starts this far below the floor. The engine checks the point
/// one pixel under a companion's feet, and the floor lies exactly on the taskbar.
const FLOOR_CLEARANCE: f64 = 2.0;
/// A bar that hides itself is a place to stand from this many logical pixels above the floor on:
/// a hidden one may keep a strip of its own on the screen (Windows leaves 2 pixels of its taskbar,
/// macOS may end the work area a few points early for its Dock).
const BAR_SHOWS: f64 = 8.0;
/// How far below a cutout a companion on a surface may still reach into it, in logical
/// pixels: the tallest drawing with a hat (40 of its pixels, the website's ROOM_CAP) at the
/// biggest size (10 logical pixels each: size 8 made Huge). Edges lower down stay whole.
const CUTOUT_REACH: f64 = 400.0;

/// Desktop icons' owner (its occluder has no area).
const DESKTOP_KEY: &str = "desktop";
/// Where everything on the desktop is, its icons and its widgets (`Occluder::z`): behind every window, whose z begin at 1, and none
/// in front of another, so a widget hides nobody who stands on an icon.
const DESKTOP_Z: u32 = 0;

/// Whether either of two is so, where None is "nobody knows": one that is says enough, and a no needs both.
fn either(one: Option<bool>, other: impl FnOnce() -> Option<bool>) -> Option<bool> {
    if one == Some(true) {
        return one;
    }
    let other = other();
    if other == Some(true) { other } else { one.and(other) }
}

pub fn window_key(id: u64) -> String {
    format!("win:{id:x}")
}

pub fn taskbar_key(id: u64) -> String {
    format!("taskbar:{id:x}")
}

pub fn widget_key(id: u64) -> String {
    format!("widget:{id:x}")
}

/// The runtime's world for the overlay on `monitor_id` in its logical pixels, or `None` when
/// there is no such monitor. `inset` (logical pixels) is trimmed from both ends of every window's
/// top edge, so nobody stands on a rounded corner. Every window that reaches into this monitor is
/// included, in this monitor's coordinates; edges and rectangles are clipped to the monitor.
/// Whether an edge is hidden behind another window is left to the engine, and so is whether a
/// companion has room below the ceiling. No surface lets a companion reach into a monitor's
/// cutout (`around_cutouts`). A window nobody may use (`Snapshot::barred`) has its rectangle alone.
#[cfg(test)]
pub fn to_world(snapshot: &Snapshot, monitor_id: &str, inset: f64) -> Option<World> {
    let m = snapshot.monitors.iter().find(|m| m.id == monitor_id)?;
    to_world_in(snapshot, monitor_id, inset, positive_or_one(m.scale))
}

/// The same in a page's own pixels: `unit` desktop units each (the monitor's `scale` for logical
/// pixels, `scale / dpr` for device pixels). `inset` is in those pixels too, and the viewport's
/// `dpr` says how many device pixels make one of them.
pub fn to_world_in(snapshot: &Snapshot, monitor_id: &str, inset: f64, unit: f64) -> Option<World> {
    let m = snapshot.monitors.iter().find(|m| m.id == monitor_id)?;
    let scale = positive_or_one(unit);
    let dpr = positive_or_one(m.dpr) * scale / positive_or_one(m.scale);
    let inset = if inset.is_finite() { inset.max(0.0) } else { 0.0 };
    let x = |v: i32| (v as f64 - m.bounds.left as f64) / scale;
    let y = |v: i32| (v as f64 - m.bounds.top as f64) / scale;
    let width = m.bounds.width().max(0) as f64 / scale;
    let height = m.bounds.height().max(0) as f64 / scale;
    let cutouts: Vec<_> = m.cutouts.iter().map(|c| [x(c.left), y(c.top), x(c.right), y(c.bottom)]).collect();
    let reach = CUTOUT_REACH * positive_or_one(m.scale) / scale;

    // The floor: on top of a bottom taskbar that stays up, all along the monitor however wide that is, else the work area's
    // bottom, which is the very edge of the monitor but for another bar that takes room there.
    let floor_bar = snapshot.taskbars.iter().find(|t| {
        t.monitor == m.id && t.edge == Edge::Bottom && !t.auto_hide && m.bounds.intersect(&t.bounds).is_some()
    });
    let front = snapshot.windows.iter().map(|w| w.z).chain(snapshot.taskbars.iter().map(|t| t.z)).max().unwrap_or(0);
    let shows = BAR_SHOWS * positive_or_one(m.scale) / scale;
    let floor = Floor {
        x1: x(m.work.left).clamp(0.0, width),
        x2: x(m.work.right).clamp(0.0, width),
        y: match floor_bar {
            Some(t) => y(t.bounds.top).clamp(0.0, height),
            None if height - y(m.work.bottom) < shows => height,
            None => y(m.work.bottom).max(0.0),
        },
        z: floor_bar.map_or(front.saturating_add(1), |t| t.z),
        weight: FLOOR_WEIGHT,
    };

    let mut surfaces = Vec::new();
    let mut occluders = Vec::new();
    let barred = |id: u64| snapshot.barred.contains(&id);
    for w in &snapshot.windows {
        let Some(seen) = w.bounds.intersect(&m.bounds) else { continue };
        let key = window_key(w.id);
        // The top edge belongs to this monitor only if it lies on it.
        if !barred(w.id) && w.bounds.top >= m.bounds.top && w.bounds.top < m.bounds.bottom {
            let ends = [x(w.bounds.left) + inset, x(w.bounds.right) - inset];
            surfaces.extend(Surface::edge(format!("{key}:top"), key.clone(), ends, width, y(w.bounds.top), EDGE_WEIGHT));
        }
        let (l, t, r, b) = (x(seen.left), y(seen.top), x(seen.right), y(seen.bottom));
        let fullscreen = snapshot.fullscreen_owners.iter().any(|o| o.monitor == m.id && o.window == w.id);
        occluders.push(Occluder { id: key, fullscreen, walkable: barred(w.id).then_some(false), z: w.z, l, t, r, b });
    }
    // Taskbars hide things. The top of a bottom one is the floor, or, on one that hides itself, a surface
    // over the floor while it shows ("bar": it takes up whoever is there; `newWorld` in engine/edges.js).
    for t in snapshot.taskbars.iter().filter(|t| !hides_into(t, &m.bounds)) {
        let Some(seen) = t.bounds.intersect(&m.bounds) else { continue };
        let mut top = y(seen.top);
        if floor_bar.is_some_and(|f| f.id == t.id) {
            top = top.max(floor.y + FLOOR_CLEARANCE);
        }
        let bottom = y(seen.bottom);
        if bottom > top {
            let (l, r) = (x(seen.left), x(seen.right));
            occluders.push(Occluder { fullscreen: false, walkable: None, id: taskbar_key(t.id), z: t.z, l, t: top, r, b: bottom });
            // (One on its way is no hidden one that keeps a strip: the page hears of it from the first look on that sees anything of it.)
            let least = if t.slide.is_some() { shows.min(1.0) } else { shows };
            if t.auto_hide && t.edge == Edge::Bottom && floor.y - top >= least {
                let key = taskbar_key(t.id);
                let ends = [x(t.bounds.left), x(t.bounds.right)];
                let slide = t.slide.map(|s| Sliding { ago: s.seen.elapsed().as_secs_f64() * 1e3, look: s.look, out: y(s.out) });
                surfaces.extend(Surface::edge(format!("{key}:top"), key, ends, width, top, 0.0).map(|s| Surface { kind: "bar", slide, ..s }));
            }
        }
    }

    for w in &snapshot.widgets {
        let Some(seen) = w.bounds.intersect(&m.bounds) else { continue };
        let key = widget_key(w.id);
        if let Some(top) = widgets::top(w, &snapshot.widgets, m) {
            let weight = widgets::weight(snapshot.widgets.len());
            let mut s = Surface::new(format!("{key}:top"), key.clone(), "edge", x(top.x1), x(top.x2), y(w.bounds.top), weight);
            s.room = top.room.map(|r| (r as f64 / scale).floor());
            surfaces.push(s);
        }
        let (l, t, r, b) = (x(seen.left), y(seen.top), x(seen.right), y(seen.bottom));
        occluders.push(Occluder { fullscreen: false, walkable: None, id: key, z: DESKTOP_Z, l, t, r, b });
    }

    // Spots inside apps, on desktop icons and taskbars: where the point they stand on lies on
    // this monitor, clipped to it.
    let mut on_desktop = false;
    for spot in &snapshot.spots {
        let owner = match spot.on {
            On::Window(id) if !barred(id) && snapshot.windows.iter().any(|w| w.id == id) => window_key(id),
            On::Taskbar(id) if snapshot.taskbars.iter().any(|t| t.id == id && !hides_into(t, &m.bounds)) => taskbar_key(id),
            On::Desktop => DESKTOP_KEY.to_string(),
            _ => continue,
        };
        // (Of an icon's top only what no widget lies over.)
        let along = if spot.on == On::Desktop { widgets::beside(spot.x1, spot.x2, spot.y, &snapshot.widgets) } else { Some((spot.x1, spot.x2)) };
        let Some((from, to)) = along else { continue };
        if spot.y < m.bounds.top || spot.y >= m.bounds.bottom {
            continue;
        }
        let (x1, x2) = (x(from).max(0.0), x(to).min(width));
        if x2 <= x1 {
            continue;
        }
        let id = format!("{owner}:{}", spot.id);
        let mut s = match spot.kind {
            SpotKind::Edge | SpotKind::Guess => {
                let ends = [x(from), x(to)];
                let Some(mut s) = Surface::edge(format!("{id}:top"), owner, ends, width, y(spot.y), spot.weight) else { continue };
                s.sit = spot.stand_only.then_some(false);
                s.near = (spot.kind == SpotKind::Guess).then_some(spots::NEAR_BY);
                s
            }
            SpotKind::Bar => {
                let Some(bar) = spot.bar else { continue };
                let pill = Bounds { l: x(bar.left), t: y(bar.top), r: x(bar.right), b: y(bar.bottom) };
                // As on the website: it shrinks to fit inside (search bars), at least 2.
                let size = ((pill.b - pill.t - 6.0) / 8.0).floor();
                if size < 2.0 {
                    continue;
                }
                let side = if spot.at_left { "L" } else { "R" };
                let Some(mut s) = Surface::edge(format!("{id}:top:in{side}"), owner, [pill.l + 4.0, pill.r - 4.0], width, pill.b - 3.0, spot.weight) else { continue };
                s.kind = "pill";
                s.scale = Some(size);
                s.pill = Some(pill);
                s.wall_side = Some(side);
                s
            }
            SpotKind::Line => {
                let line = spot.line.unwrap_or(16).max(1) as f64 / scale;
                let Some(mut s) = Surface::edge(format!("{id}:t"), owner, [x(from), x(to)], width, y(spot.y), spot.weight) else { continue };
                s.kind = "text";
                s.scale = Some((line / spots::LINE_PER_SCALE).round().clamp(2.0, 8.0));
                s.inside = Some(true);
                s.at = Some(if spot.at_left { "x2" } else { "x1" });
                s
            }
        };
        if !spot.free() {
            (s.by_hand, s.weight) = (true, 0.0);
        }
        on_desktop |= spot.on == On::Desktop;
        s.room = spot.room.map(|r| (r.max(0) as f64 / scale).floor());
        s.app = Some(spot.app.clone());
        surfaces.push(s);
    }
    if on_desktop {
        occluders.push(Occluder { fullscreen: false, walkable: None, id: DESKTOP_KEY.to_string(), z: DESKTOP_Z, l: 0.0, t: 0.0, r: 0.0, b: 0.0 });
    }
    let surfaces = around_cutouts(surfaces, &cutouts, reach);

    let on_page = |r: &Rect| r.intersect(&m.bounds).map(|r| Bounds { l: x(r.left), t: y(r.top), r: x(r.right), b: y(r.bottom) });
    let over = snapshot.over.iter().filter_map(on_page).collect();
    let icons = snapshot.icons.iter().filter_map(|i| Some(Icon { id: format!("{}:top", i.key), at: on_page(&i.bounds)? })).collect();

    let ceiling = y(m.work.top).clamp(0.0, height);
    Some(World { viewport: Viewport { width, height, dpr }, ceiling, floor, surfaces, occluders, icons, over, by_hand: snapshot.by_hand })
}

/// Whether a bar that hides itself is on this monitor only because it went out over the side of its own that this one
/// is beside: nothing of it is seen here. (It may lie a little beyond that side, or be on its way out or back: by no more than
/// its own thickness. On a monitor of its own it is at the other end.)
fn hides_into(t: &Taskbar, m: &Rect) -> bool {
    let b = &t.bounds;
    t.auto_hide
        && match t.edge {
            Edge::Bottom => b.top <= m.top + b.height(),
            Edge::Top => b.bottom >= m.bottom - b.height(),
            Edge::Left => b.right >= m.right - b.width(),
            Edge::Right => b.left <= m.left + b.width(),
        }
}

/// Every surface made to keep companions out of the monitor's cutouts (`[left, top, right,
/// bottom]` in page pixels), the same rule for every kind. Where a cutout lies over part of a
/// surface and less than `reach` above it, the part under the cutout keeps the room up to it
/// (only companions that fit take it; with less than a pixel it is left out). An edge is cut
/// there: the stretches beside the cutout keep bodies whole on their side (`inside`), so no head
/// reaches in from the side either. A place that isn't a stretch to walk along (a bar's inside,
/// a seat at a line's end) stays whole and takes the room. A cut edge's first stretch keeps its
/// id, the others get `:<k>` before the `:top` the engine reads and say which edge they are a
/// piece of. All of them say where that begins (`from`): whoever is on it goes from piece to
/// piece as they slide under him, come and go (`newWorld` in engine/edges.js).
fn around_cutouts(surfaces: Vec<Surface>, cutouts: &[[f64; 4]], reach: f64) -> Vec<Surface> {
    if cutouts.is_empty() {
        return surfaces;
    }
    let mut out = Vec::with_capacity(surfaces.len());
    for surface in surfaces {
        let id = surface.id.clone();
        let mut pieces = vec![surface];
        for &[left, top, right, bottom] in cutouts {
            let mut next = Vec::new();
            for p in pieces {
                if p.y <= top || p.y - bottom >= reach || p.x2 <= left || p.x1 >= right {
                    next.push(p);
                    continue;
                }
                let room = (p.y - bottom).floor();
                let under = p.room.map_or(room, |r| r.min(room));
                let clearance = Some(p.clearance.map_or(room, |r| r.min(room)));
                let from = Some(p.from.unwrap_or(p.x1));
                if p.kind == "edge" && p.at.is_none() {
                    if p.x1 < left {
                        next.push(Surface { x2: left, inside: Some(true), ..p.clone() });
                    }
                    if under >= 1.0 {
                        let x1 = p.x1.max(left);
                        let from = if x1 > p.x1 { from } else { p.from };
                        next.push(Surface { x1, x2: p.x2.min(right), room: Some(under), clearance, from, ..p.clone() });
                    }
                    if p.x2 > right {
                        next.push(Surface { x1: right, inside: Some(true), from, ..p });
                    }
                } else if under >= 1.0 {
                    next.push(Surface { room: Some(under), clearance, ..p });
                }
            }
            pieces = next;
        }
        for (k, mut p) in pieces.into_iter().enumerate() {
            if k > 0 {
                p.id = match id.strip_suffix(":top") {
                    Some(base) => format!("{base}:{k}:top"),
                    None => format!("{id}:{k}"),
                };
                p.edge = Some(id.clone());
            }
            out.push(p);
        }
    }
    out
}

fn positive_or_one(v: f64) -> f64 {
    if v.is_finite() && v > 0.0 { v } else { 1.0 }
}
