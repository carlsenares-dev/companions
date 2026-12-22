//! The settings window: a normal window (title bar, in the taskbar while open, the app's icon) on
//! the primary monitor that shows the shared settings panel (`app/settings.html`, `ui/panel.js`).
//! It is made when asked for (the tray, launching the app again, a click on a companion whose
//! switch says so) and destroyed when closed, so its memory comes back; asking again while it is
//! open brings it to the front. A click on a companion opens it showing that companion
//! (`open_settings`).
//!
//! Its page has a runtime of its own that never runs (no drawing): it knows every companion, and
//! its membership is the cast (`crate::cast`). Turning a companion on or off there is
//! `set_on_screen`; every other change is a setting (`settings::store_set`). The page hears what
//! changes elsewhere over its channel (`PanelEvent`).

use std::sync::Mutex;

use serde::Serialize;
use std::collections::BTreeMap;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::autostart::{self, Autostart};
use crate::identity::Identity;
use crate::overlay::{Overlays, Shown};
use crate::settings::Settings;

pub const LABEL: &str = "settings";
const PAGE: &str = "app/settings.html";
/// Logical pixels: the panel's two columns and its companion list at full height (620), the
/// desktop row below it (macOS: and Where companions go as it is before the Accessibility
/// permission is given, only its row, 96 more). A longer card ("What it does") or a longer
/// Where companions go scrolls the page.
const WIDTH: f64 = 1040.0;
#[cfg(not(target_os = "macos"))]
const HEIGHT: f64 = 744.0;
#[cfg(target_os = "macos")]
const HEIGHT: f64 = 744.0 + 96.0;
const MIN_WIDTH: f64 = 760.0;
const MIN_HEIGHT: f64 = 520.0;
/// Free above the window where the screen allows it, so companions can stand on it: they show whole or
/// don't stand there (`World::ceiling`), and at the size they start with most need 40 to 60.
const ABOVE: f64 = 72.0;
/// The page's background, also shown while it loads (no white flash): the menu's frame in its
/// Blue colors (ui/theme.js), light or dark like the system.
const BACKGROUND_LIGHT: tauri::window::Color = tauri::window::Color(0xdc, 0xe7, 0xf2, 0xff);
const BACKGROUND_DARK: tauri::window::Color = tauri::window::Color(0x0a, 0x14, 0x20, 0xff);

/// Sent to the settings page over the channel it passed to `settings_attach`.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PanelEvent {
    /// Another page changed a setting.
    Stored { key: String, value: String },
    /// Who is on screen now.
    Cast { companions: Vec<String> },
    /// Starting with the system was switched (from the tray).
    StartWithWindows { on: bool },
    /// Show this companion's card (it was clicked).
    Show { id: String },
    /// Scroll to this part of the window and point it out (a companion's offer was clicked).
    Reveal { part: String },
    /// Tests only (`test_commands.rs`): Show me, as the companion's button does.
    TryShowMe { id: String, key: String },
}

/// The parts of the window a click on a companion's offer opens it at (`overlay::Offer`).
#[cfg(target_os = "macos")]
const PARTS: &[&str] = &[crate::macos::accessibility::PART];
#[cfg(not(target_os = "macos"))]
const PARTS: &[&str] = &[];

/// What a companion whose click opens the settings says once at the app's first start (the
/// pixel font is small: keep it short).
pub const CLICK_HINT: &str = "Click me for settings";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PanelConfig {
    store: BTreeMap<String, String>,
    cast: Vec<String>,
    start_with_windows: bool,
    /// What the switch is called on this system.
    start_label: &'static str,
    /// Whose click opens the settings until it is switched (`desktop.clickOpens.<id>`): the
    /// companions of the first start.
    click_opens_by_default: &'static [&'static str],
    /// "Show over full-screen apps" until it is switched (`desktop.overFullScreen`), or none where
    /// this system has no such switch.
    over_full_screen_default: Option<bool>,
    /// Whether this system finds places inside apps, so the page shows "Where companions go"
    /// (Windows and macOS).
    places: bool,
    /// The taskbar is the Dock (macOS): its row is the Dock's icons, not a search box.
    dock: bool,
    /// Whether the Accessibility permission is given now (macOS: the row "Icons and text in
    /// apps"), or none where this system needs no permission for spots inside apps.
    accessibility: Option<bool>,
    /// The companion to show first (a click on it opened the window).
    show: Option<String>,
    /// The part to point out first (a click on a companion's offer opened the window).
    reveal: Option<String>,
    debug: bool,
}

/// The settings page's channel while the window is open, and the companion to show once it is.
#[derive(Default)]
pub struct Panel {
    state: Mutex<PanelState>,
}

#[derive(Default)]
struct PanelState {
    events: Option<Channel<PanelEvent>>,
    /// Asked for before the page was ready: it gets them when it attaches.
    show: Option<String>,
    reveal: Option<String>,
}

impl Panel {
    fn lock(&self) -> std::sync::MutexGuard<'_, PanelState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn send(&self, event: PanelEvent) {
        if let Some(events) = self.lock().events.as_ref() {
            let _ = events.send(event);
        }
    }

    /// Show the companion `id`: now if the page is ready, else when it attaches.
    fn show(&self, id: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Show { id: id.to_string() });
            }
            None => st.show = Some(id.to_string()),
        }
    }

    /// Point out the part `part`: now if the page is ready, else when it attaches.
    fn reveal(&self, part: &str) {
        let mut st = self.lock();
        match st.events.as_ref() {
            Some(events) => {
                let _ = events.send(PanelEvent::Reveal { part: part.to_string() });
            }
            None => st.reveal = Some(part.to_string()),
        }
    }

    /// A setting changed on the page `from`.
    pub fn stored(&self, from: &str, key: &str, value: &str) {
        if from != LABEL {
            self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
        }
    }

    /// The app itself changed a setting the page shows (the list of apps companions have been in).
    pub fn changed(&self, key: &str, value: &str) {
        self.send(PanelEvent::Stored { key: key.to_string(), value: value.to_string() });
    }

    pub fn autostart(&self, on: bool) {
        self.send(PanelEvent::StartWithWindows { on });
    }

    fn closed(&self) {
        *self.lock() = PanelState::default();
    }
}

/// Opens the settings window, or brings it to the front when it is open. From any thread.
pub fn open(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        // macOS: the app in front now gets the keyboard back when the window closes.
        #[cfg(target_os = "macos")]
        crate::macos::settings_opening();
        if let Some(window) = handle.get_webview_window(LABEL) {
            let _ = come_forward(&handle, &window);
            return;
        }
        if let Err(e) = build(&handle) {
            handle.state::<Overlays>().logger()(serde_json::json!({ "kind": "error", "message": format!("the settings window did not open: {e}") }));
        }
    });
}

/// Shows the window in front with the keyboard, as the person who asked for it expects; in a test on a
/// computer in use (`Overlays::stays_behind`) behind everything instead.
fn come_forward(app: &AppHandle, window: &WebviewWindow) -> tauri::Result<()> {
    if app.state::<Overlays>().stays_behind() {
        crate::overlay::show_behind(window);
        return Ok(());
    }
    window.unminimize()?;
    window.show()?;
    window.set_focus()
}

fn build(app: &AppHandle) -> tauri::Result<()> {
    // Made at the size it keeps: on macOS a change of size waits for the event loop, so
    // `place_on_primary` would still measure the window as it was, and put it too high.
    let (width, height) = app.primary_monitor().ok().flatten().map_or((WIDTH, HEIGHT), |monitor| size_on(&monitor));
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title(app.state::<Identity>().name())
        .inner_size(width, height)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .background_color(BACKGROUND_LIGHT)
        .additional_browser_args(crate::BROWSER_ARGS)
        .visible(false);
    // macOS: Tauri's usual title bar lays the page under it, so the page would be the title bar's
    // height short (the desktop row at the bottom cut off). This one has the page below it, in
    // the window's background, with the title in the system's letters for it.
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Transparent);
    let window = builder.build()?;
    // Dark like the system: the window can tell once it's made (it isn't shown yet).
    if matches!(window.theme(), Ok(tauri::Theme::Dark)) {
        let _ = window.set_background_color(Some(BACKGROUND_DARK));
    }
    let closing = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            closing.state::<Panel>().closed();
            closing.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "closed": true }));
            // macOS: the app you were in gets the keyboard back.
            #[cfg(target_os = "macos")]
            crate::macos::settings_closed();
        }
    });
    place_on_primary(app, &window);
    come_forward(app, &window)?;
    // Which window it is, for the debug log: it can stand in the companions' world like any other.
    app.state::<Overlays>().logger()(serde_json::json!({ "kind": "panel", "window": crate::overlay::world_name(&window) }));
    Ok(())
}

/// Centered on the primary monitor's work area, but with room for companions above it (`ABOVE`), and no
/// bigger than the area. Moving onto a monitor at another scale makes Windows resize the window, so it
/// gets its size again there and the second pass places the final one.
fn place_on_primary(app: &AppHandle, window: &WebviewWindow) {
    let Ok(Some(monitor)) = app.primary_monitor() else { return };
    let work = *monitor.work_area();
    let scale = monitor.scale_factor();
    let (w, h) = size_on(&monitor);
    let _ = window.set_size(tauri::LogicalSize::new(w, h));
    for _ in 0..2 {
        let Ok(outer) = window.outer_size() else { return };
        let x = work.position.x + (work.size.width as i32 - outer.width as i32) / 2;
        let y = work.position.y + room_above(work.size.height as i32 - outer.height as i32, scale);
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

/// The page's size on this monitor, in logical pixels.
fn size_on(monitor: &tauri::Monitor) -> (f64, f64) {
    let (area, scale) = (monitor.work_area().size, monitor.scale_factor());
    size_in(f64::from(area.width) / scale, f64::from(area.height) / scale)
}

/// The page's size in a work area (all in logical pixels). 48: the title bar and a little space around.
fn size_in(width: f64, height: f64) -> (f64, f64) {
    let most = height - 48.0;
    (WIDTH.min(width - 16.0), HEIGHT.min(most).min((most - ABOVE).max(MIN_HEIGHT)))
}

/// How much of the `spare` height goes above the window: half, or what companions need.
fn room_above(spare: i32, scale: f64) -> i32 {
    let spare = spare.max(0);
    (spare / 2).max((ABOVE * scale).ceil() as i32).min(spare)
}

// ---------- commands (the settings page calls these) ----------

pub(crate) fn check(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == LABEL {
        Ok(())
    } else {
        Err(format!("{} is not the settings window", window.label()))
    }
}

/// Opens the settings window showing the companion `id`, or brings it to the front showing it.
pub fn open_showing(app: &AppHandle, id: &str) {
    app.state::<Panel>().show(id);
    open(app);
}

/// Opens the settings window at the part `part`, or brings it to the front there.
fn open_revealing(app: &AppHandle, part: &str) {
    app.state::<Panel>().reveal(part);
    open(app);
}

/// Tests only (`test_commands.rs`): the open window's page asks for a Show me as its button does.
pub fn try_show_me(app: &AppHandle, id: &str, key: &str) -> Result<(), String> {
    let panel = app.state::<Panel>();
    if panel.lock().events.is_none() {
        return Err("the settings window's page is not ready".into());
    }
    panel.send(PanelEvent::TryShowMe { id: id.to_string(), key: key.to_string() });
    Ok(())
}

/// The page is ready: every setting, who is on screen and whether the app starts with the system.
/// The channel is in place before any of them is read, so nothing changed meanwhile is missed.
#[tauri::command]
pub async fn settings_attach(
    window: WebviewWindow,
    panel: tauri::State<'_, Panel>,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    autostart: tauri::State<'_, Autostart>,
    events: Channel<PanelEvent>,
) -> Result<PanelConfig, String> {
    check(&window)?;
    let (show, reveal) = {
        let mut st = panel.lock();
        st.events = Some(events);
        (st.show.take(), st.reveal.take())
    };
    let config = PanelConfig {
        store: settings.values(),
        cast: overlays.cast(),
        start_with_windows: autostart.is_on(),
        start_label: autostart::LABEL,
        click_opens_by_default: crate::cast::DEFAULT_CAST,
        over_full_screen_default: crate::overlay::OVER_FULL_SCREEN_DEFAULT,
        places: cfg!(any(windows, target_os = "macos")),
        dock: cfg!(target_os = "macos"),
        #[cfg(target_os = "macos")]
        accessibility: Some(crate::system::trusted()),
        #[cfg(not(target_os = "macos"))]
        accessibility: None,
        show,
        reveal,
        debug: overlays.logging(),
    };
    overlays.logger()(serde_json::json!({
        "kind": "panel", "cast": config.cast, "settings": config.store.len(), "autostart": autostart.describe(), "show": config.show,
        "reveal": config.reveal, "accessibility": config.accessibility,
    }));
    Ok(config)
}

/// A companion turned on or off in the settings. Saved, and the page hears who is on screen now
/// (also when nothing changed, so a page that was behind catches up).
#[tauri::command]
pub async fn set_on_screen(
    window: WebviewWindow,
    panel: tauri::State<'_, Panel>,
    overlays: tauri::State<'_, Overlays>,
    settings: tauri::State<'_, Settings>,
    id: String,
    on: bool,
) -> Result<(), String> {
    check(&window)?;
    if !crate::is_companion(window.app_handle(), &id) {
        return Err(format!("{id} is not a companion"));
    }
    overlays.set_on_screen(&id, on, |companions| {
        let _ = settings.set(crate::cast::SAVED_KEY, &crate::cast::saved(companions));
        panel.send(PanelEvent::Cast { companions: companions.to_vec() });
    });
    Ok(())
}

/// A click on a companion whose switch says so (an overlay's page): the settings window opens, or
/// comes to the front, showing that companion. A click on a companion's offer (`overlay::Offer`)
/// opens it at the offer's `part` instead.
#[tauri::command]
pub async fn open_settings(
    window: WebviewWindow,
    overlays: tauri::State<'_, Overlays>,
    id: String,
    part: Option<String>,
) -> Result<(), String> {
    if !overlays.is_overlay(window.label()) {
        return Err(format!("{} is not an overlay", window.label()));
    }
    if !crate::is_companion(window.app_handle(), &id) {
        return Err(format!("{id} is not a companion"));
    }
    if let Some(part) = part.as_deref().filter(|p| !PARTS.contains(p)) {
        return Err(format!("{part} is not a part of the settings window"));
    }
    overlays.logger()(serde_json::json!({ "kind": "panel", "open": "click", "show": id, "part": part, "overlay": window.label() }));
    match part {
        Some(part) => open_revealing(window.app_handle(), &part),
        None => open_showing(window.app_handle(), &id),
    }
    Ok(())
}

/// The longest a Show me is waited for: a page that never answers (it was reloaded, its monitor
/// went away) counts as not played after this.
const SHOW_ME_WAIT: std::time::Duration = std::time::Duration::from_secs(6 * 60);

/// Show me (the menu's button): the companion `id` does `key` now (`runtime/showme.js`), with the
/// partner `with` if it needs one, on the overlay that has it, or visiting the primary monitor
/// (`Overlays::show_me`). Resolves once it is over: whether it played, and the reason why not.
/// The settings window's own runtime never runs, so it plays on an overlay.
#[tauri::command]
pub async fn show_me(window: WebviewWindow, overlays: tauri::State<'_, Overlays>, id: String, key: String, with: Option<String>) -> Result<Shown, String> {
    check(&window)?;
    for who in std::iter::once(&id).chain(with.as_ref()) {
        if !crate::is_companion(window.app_handle(), who) {
            return Err(format!("{who} is not a companion"));
        }
    }
    if key.is_empty() || key.len() > 64 || key.chars().any(char::is_control) {
        return Err("not a Show me".into());
    }
    let answer = overlays.show_me(&id, &key, with.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || answer.recv_timeout(SHOW_ME_WAIT).unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

/// The settings window's switch: returns whether the app starts with the system now.
#[tauri::command]
pub async fn set_start_with_windows(window: WebviewWindow, on: bool) -> Result<bool, String> {
    check(&window)?;
    crate::tray::set_autostart(window.app_handle(), on)
}

/// The icon of an app in the list of apps companions have been in (`places::SEEN`), `size`
/// pixels square (16 to 64), as RGBA bytes row by row from the top. Only apps in that list: the
/// page names the app, the app knows its file.
#[tauri::command]
pub async fn app_icon(window: WebviewWindow, settings: tauri::State<'_, Settings>, app: String, size: u32) -> Result<tauri::ipc::Response, String> {
    check(&window)?;
    let key = crate::system::app_key(&app);
    let list = crate::places::seen_list(settings.get(crate::places::SEEN).as_deref());
    let file = list.into_iter().find(|e| crate::system::app_key(&e.app) == key).map(|e| e.file).unwrap_or_default();
    if file.is_empty() {
        return Err(format!("no file known for {app}"));
    }
    let size = size.clamp(16, 64);
    crate::system::app_icon(&file, size).map(tauri::ipc::Response::new).ok_or_else(|| format!("no icon for {app}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn companions_have_room_above_the_window() {
        // A title bar of 32, on work areas from a small laptop's to a large monitor's.
        for height in [674.0, 728.0, 800.0, 875.0, 950.0, 1032.0, 1400.0] {
            for scale in [1.0, 1.25, 2.0] {
                let (_, h) = size_in(1440.0, height);
                let spare = ((height - h - 32.0) * scale) as i32;
                let above = room_above(spare, scale);
                assert!(f64::from(above) >= ABOVE * scale, "{height} at {scale}: {above} above");
                assert!(above <= spare && h >= MIN_HEIGHT, "{height} at {scale}: it stays in the area, {h} high");
            }
        }
        assert_eq!(size_in(2560.0, 1400.0), (WIDTH, HEIGHT), "its own size where there is room");
        assert_eq!(room_above(400, 1.0), 200, "and then in the middle");
    }

    #[test]
    fn on_a_very_small_screen_it_still_fits() {
        let (w, h) = size_in(800.0, 560.0);
        assert_eq!((w, h), (784.0, 512.0));
        assert_eq!(room_above(16, 1.0), 16);
        assert_eq!(room_above(-20, 1.0), 0);
    }
}
