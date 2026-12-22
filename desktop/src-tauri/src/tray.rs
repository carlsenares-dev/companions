//! The tray icon (the menu bar on macOS): a click opens the settings window (on macOS the menu,
//! as with every menu bar icon; Settings… heads it); its menu has Settings…, Pause or Resume,
//! the start-with-the-system switch and Quit. The switch shows the
//! system's real state, also when it was changed in the settings window (`show_autostart`).
//! While a downloaded update waits for a quiet moment, "Install update" heads the menu
//! (`offer_update`), and Quit installs it without starting the app again.

use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::autostart::{self, Autostart};
use crate::identity::Identity;
use crate::overlay::Overlays;
use crate::panel;
use crate::updater;
use crate::updates::Shown;

/// What a companion says once at the first start when no one's click opens the settings
/// (`overlay::Hint`), so the icon can be found: Windows 11 hides new tray icons behind the ^ next
/// to the clock.
#[cfg(not(target_os = "macos"))]
pub const HINT: &str = "Find me by the clock, under ^";
#[cfg(target_os = "macos")]
pub const HINT: &str = "Find me up in the menu bar";

/// Whether a click opens the menu: on macOS every menu bar icon does that (a click that opened a
/// window would surprise, and the menu's first item is Settings…). On Windows a click opens the
/// settings and the right button the menu.
const MENU_ON_CLICK: bool = cfg!(target_os = "macos");

/// Quit: the item's id, for the tray's menu and the app's own on macOS (what is chosen in either comes to the
/// same place, below), and its text.
pub const QUIT: &str = "quit";
pub const QUIT_LABEL: &str = "Quit Companions";

/// The menu and the items whose state changes.
pub struct Tray {
    menu: Menu<Wry>,
    /// "Pause", or "Resume" while everyone is paused from here.
    pause: MenuItem<Wry>,
    autostart: CheckMenuItem<Wry>,
    /// "Install update" and the separator under it, while an update waits.
    update: Mutex<Option<(MenuItem<Wry>, PredefinedMenuItem<Wry>)>>,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pause", true, None::<&str>)?;
    let on = app.state::<Autostart>().is_on();
    let autostart = CheckMenuItem::with_id(app, "autostart", autostart::LABEL, true, on, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, QUIT_LABEL, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&settings, &pause, &autostart, &PredefinedMenuItem::separator(app)?, &quit])?;
    app.manage(Tray { menu: menu.clone(), pause, autostart: autostart.clone(), update: Mutex::new(None) });
    // "Companions", or for a copy that isn't installed, that it is a development copy.
    let tooltip = app.state::<Identity>().name().to_string();
    app.state::<Overlays>().logger()(serde_json::json!({ "kind": "tray", "tooltip": tooltip }));
    let mut tray = TrayIconBuilder::with_id("companions")
        .tooltip(&tooltip)
        .menu(&menu)
        .show_menu_on_left_click(MENU_ON_CLICK)
        .on_tray_icon_event(|icon, event| {
            if MENU_ON_CLICK {
                return;
            }
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                panel::open(icon.app_handle());
            }
        })
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "settings" => panel::open(app),
            "pause" => {
                // Off the UI thread: pausing talks to every overlay and waits for their windows.
                let app = app.clone();
                std::thread::spawn(move || switch_pause(&app));
            }
            "autostart" => {
                // The item has already toggled its check: that is the wish. Writing the registry
                // is quick, but keep the UI thread free anyway.
                let (app, wanted) = (app.clone(), autostart.is_checked().unwrap_or(false));
                std::thread::spawn(move || {
                    let _ = set_autostart(&app, wanted);
                });
            }
            "update" => {
                // Off the UI thread: asking whether it is still offered and writing the installer take a
                // moment. Ends the app.
                let app = app.clone();
                std::thread::spawn(move || updater::install_from_tray(&app));
            }
            QUIT => quit_app(app),
            _ => {}
        });
    // macOS: Bit as a template image, colored by the system for light and dark menu bars.
    #[cfg(target_os = "macos")]
    {
        tray = tray.icon(crate::macos::menu_bar_icon()).icon_as_template(true);
    }
    // Windows: the app icon's own picture for the tray's size, so its pixel art stays sharp.
    #[cfg(windows)]
    if let Some(icon) = tray_sized_icon().or_else(|| app.default_window_icon().map(|icon| icon.clone().to_owned())) {
        tray = tray.icon(icon);
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Pause, or Resume while everyone is paused from here: the item says which, and an open settings
/// window hears of it. Not on the UI thread, which it waits for.
pub fn switch_pause(app: &AppHandle) {
    let overlays = app.state::<Overlays>();
    let paused = !overlays.is_paused();
    overlays.set_paused(paused);
    if let Some(tray) = app.try_state::<Tray>() {
        let _ = tray.pause.set_text(if paused { "Resume" } else { "Pause" });
    }
    app.state::<panel::Panel>().paused(paused);
}

/// Quit Companions, from the tray's menu or with Cmd+Q (`macos::app_menu`). What is typed in the open settings
/// window is saved first (`panel::quit_waits`); asked a second time, the app quits at once.
pub fn quit_app(app: &AppHandle) {
    if !panel::quit_waits(app) {
        quit_now(app);
    }
}

/// The app quits, and waits for no page any more, only for what is still being written (`save_all`) and for a
/// word about the update that waits. From any thread. It waits on one of its own, so Quit can be asked for a
/// second time meanwhile.
pub fn quit_now(app: &AppHandle) {
    let quitting = app.clone();
    let waiting = std::thread::Builder::new().name("companions-quitting".into()).spawn(move || {
        crate::save_all(&quitting);
        updater::ask_for_quit(&quitting);
        end(&quitting);
    });
    if waiting.is_err() {
        end(app);
    }
}

fn end(app: &AppHandle) {
    let ending = app.clone();
    let _ = app.run_on_main_thread(move || leave(&ending));
}

/// On the UI thread.
fn leave(app: &AppHandle) {
    // A waiting update installs now (the app stays closed); on Windows that ends the app here,
    // after saving the settings.
    updater::install_at_quit(app);
    app.exit(0);
}

/// The app icon at the size Windows draws tray icons (its small icon size: 16 pixels at 100 %, 24
/// at 150 %, 32 at 200 %), taken from the icon file's own picture for that size (`icon.ico` has one
/// for each: `scripts/icons.mjs`). The default window icon is the large size, which the tray would
/// shrink and blur.
#[cfg(windows)]
fn tray_sized_icon() -> Option<tauri::image::Image<'static>> {
    use ::windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSMICON};
    // (It only reads a system value; 0 if that fails.)
    let size = match unsafe { GetSystemMetrics(SM_CXSMICON) } {
        n if n > 0 => n as u32,
        _ => 16,
    };
    tauri::image::Image::from_app_icon_resource(size).ok()
}

/// Switches starting with the system on or off from either place, then shows the real state in
/// both (the tray's check and the settings window's switch). Returns that state.
pub fn set_autostart(app: &AppHandle, on: bool) -> Result<bool, String> {
    let autostart = app.state::<Autostart>();
    let result = autostart.set(on);
    let now = autostart.is_on();
    let checked = show_autostart(app, now);
    app.state::<panel::Panel>().autostart(now);
    let entry = serde_json::json!({ "kind": "autostart", "wanted": on, "on": now, "tray_checked": checked, "error": result.as_ref().err() });
    app.state::<Overlays>().logger()(entry);
    result
}

/// Sets the tray's check; returns what it shows now.
fn show_autostart(app: &AppHandle, on: bool) -> Option<bool> {
    let tray = app.try_state::<Tray>()?;
    let _ = tray.autostart.set_checked(on);
    tray.autostart.is_checked().ok()
}

/// What the menu says of an update: "Install update <version>" heads it while one waits.
pub fn show_update(app: &AppHandle, shown: Shown) {
    match shown {
        Shown::Nothing => withdraw_update(app),
        Shown::Waits(version) => offer_update(app, &format!("Install update {version}"), true),
        // Asking whether it is still offered can take a moment: the item says that it was chosen.
        Shown::Works(version) => offer_update(app, &format!("Installing update {version}…"), false),
    }
}

fn offer_update(app: &AppHandle, label: &str, enabled: bool) {
    let Some(tray) = app.try_state::<Tray>() else { return };
    withdraw_update(app);
    let (Ok(item), Ok(separator)) = (MenuItem::with_id(app, "update", label, enabled, None::<&str>), PredefinedMenuItem::separator(app)) else {
        return;
    };
    if tray.menu.insert_items(&[&item, &separator], 0).is_ok() {
        *tray.update.lock().unwrap_or_else(|e| e.into_inner()) = Some((item, separator));
    }
}

/// The update is installing or gone: the item goes.
fn withdraw_update(app: &AppHandle) {
    let Some(tray) = app.try_state::<Tray>() else { return };
    // Taken out first: the menu calls below wait for the UI thread, never under the lock.
    let taken = tray.update.lock().unwrap_or_else(|e| e.into_inner()).take();
    if let Some((item, separator)) = taken {
        let _ = tray.menu.remove(&item);
        let _ = tray.menu.remove(&separator);
    }
}
