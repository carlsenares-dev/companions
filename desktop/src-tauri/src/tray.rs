//! The tray icon (the menu bar on macOS): a click opens the settings window (on macOS the menu,
//! as with every menu bar icon; Settings… heads it); its menu has Settings…, Hide everyone or Show everyone,
//! the start-with-the-system switch and Quit. Both show what is so, also when it was changed in the
//! settings window (`set_hidden`, `show_autostart`).
//! While a downloaded update waits for a quiet moment, "Install update" heads the menu
//! (`offer_update`), and Quit installs it without starting the app again.
//! The texts are in the app's language (`texts.rs`), and written again when that changes (`write_again`).

use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::autostart::{self, Autostart};
use crate::identity::Identity;
use crate::overlay::Overlays;
use crate::panel;
use crate::settings::Settings;
use crate::texts::{self, Language};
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
/// same place, below).
pub const QUIT: &str = "quit";

/// The menu, its items, and what it says of an update.
pub struct Tray {
    menu: Menu<Wry>,
    settings: MenuItem<Wry>,
    /// "Hide everyone", or "Show everyone" while they are hidden.
    hide: MenuItem<Wry>,
    autostart: CheckMenuItem<Wry>,
    quit: MenuItem<Wry>,
    /// "Install update" and the separator under it, while an update waits.
    update: Mutex<Option<(MenuItem<Wry>, PredefinedMenuItem<Wry>)>>,
    shown: Mutex<Shown>,
    retry: Mutex<Option<MenuItem<Wry>>>,
}

/// An item with a text of its own.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Item {
    Settings,
    Hide,
    Autostart,
    Update,
    Quit,
}

/// What the items' texts depend on.
struct Now {
    language: Language,
    start: autostart::Status,
    hidden: bool,
    update: Shown,
}

impl Now {
    fn of(app: &AppHandle) -> Now {
        let update = app.try_state::<Tray>().map_or(Shown::Nothing, |tray| tray.shown.lock().unwrap_or_else(|e| e.into_inner()).clone());
        let start = app.state::<Autostart>().status();
        Now { language: Language::now(&app.state::<Settings>()), start, hidden: app.state::<Overlays>().is_paused(), update }
    }

    /// The item's text; none for an update there isn't.
    fn text(&self, item: Item) -> Option<String> {
        let (text, version) = match (item, &self.update) {
            (Item::Settings, _) => (texts::SETTINGS, None),
            (Item::Hide, _) if self.hidden => (texts::SHOW, None),
            (Item::Hide, _) => (texts::HIDE, None),
            (Item::Autostart, _) if self.start.blocked => (texts::START_UNAVAILABLE, None),
            (Item::Autostart, _) => (autostart::LABEL, None),
            (Item::Quit, _) => (texts::QUIT, None),
            (Item::Update, Shown::Nothing) => return None,
            (Item::Update, Shown::Waits(version)) => (texts::UPDATE, Some(version)),
            (Item::Update, Shown::Works(version)) => (texts::UPDATING, Some(version)),
        };
        Some(self.language.say(text, version.map(|version| ("version", version.as_str())).as_slice()))
    }

    /// Every item's text, for `write`.
    fn write(&self, mut write: impl FnMut(Item, &str)) {
        for item in [Item::Settings, Item::Hide, Item::Autostart, Item::Update, Item::Quit] {
            if let Some(text) = self.text(item) {
                write(item, &text);
            }
        }
    }
}

impl Tray {
    fn write(&self, item: Item, text: &str) {
        // (The menu's calls may wait for the UI thread: never under the lock.)
        let update = self.update.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|(item, _)| item.clone());
        let _ = match item {
            Item::Settings => self.settings.set_text(text),
            Item::Hide => self.hide.set_text(text),
            Item::Autostart => self.autostart.set_text(text),
            Item::Quit => self.quit.set_text(text),
            Item::Update => update.map_or(Ok(()), |update| update.set_text(text)),
        };
    }
}

/// Writes the menu's texts as they are now: after another language was chosen, or hiding everyone or an update changed one.
/// From any thread. All of it happens on the UI thread, one after the other, so the last change is what the
/// menu says in the end.
pub fn write_again(app: &AppHandle) {
    let writing = app.clone();
    let _ = app.run_on_main_thread(move || {
        let Some(tray) = writing.try_state::<Tray>() else { return };
        let now = Now::of(&writing);
        now.write(|item, text| tray.write(item, text));
        #[cfg(windows)]
        {
            let _ = tray.autostart.set_checked(now.start.on);
            let _ = tray.autostart.set_enabled(!now.start.blocked);
        }
        let retry = tray.retry.lock().unwrap_or_else(|e| e.into_inner()).clone();
        if let Some(item) = retry {
            let _ = item.set_text(now.language.say(texts::RETRY, &[]));
        }
        #[cfg(target_os = "macos")]
        crate::macos::menu::write(&writing, now.language);
    });
}

pub(crate) fn offers_retry(app: &AppHandle) -> bool {
    app.try_state::<Tray>().is_some_and(|tray| tray.retry.lock().unwrap_or_else(|e| e.into_inner()).is_some())
}

/// On the main thread. A stopped renderer can be tried again without restarting the other windows.
pub(crate) fn offer_retry(app: &AppHandle, offer: bool) {
    let Some(tray) = app.try_state::<Tray>() else { return };
    let current = tray.retry.lock().unwrap_or_else(|e| e.into_inner()).clone();
    match (current, offer) {
        (None, true) => {
            let text = Now::of(app).language.say(texts::RETRY, &[]);
            if let Ok(item) = MenuItem::with_id(app, "retry", text, true, None::<&str>) {
                if tray.menu.insert(&item, 0).is_ok() {
                    *tray.retry.lock().unwrap_or_else(|e| e.into_inner()) = Some(item);
                }
            }
        }
        (Some(item), false) => {
            if tray.menu.remove(&item).is_ok() {
                *tray.retry.lock().unwrap_or_else(|e| e.into_inner()) = None;
            }
        }
        _ => {}
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let now = Now::of(app);
    let text = |item| now.text(item).unwrap_or_default();
    let settings = MenuItem::with_id(app, "settings", text(Item::Settings), true, None::<&str>)?;
    let hide = MenuItem::with_id(app, "hide", text(Item::Hide), true, None::<&str>)?;
    let on = now.start.on;
    let autostart = CheckMenuItem::with_id(app, "autostart", text(Item::Autostart), !now.start.blocked, on, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, text(Item::Quit), true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&settings, &hide, &autostart, &PredefinedMenuItem::separator(app)?, &quit])?;
    app.manage(Tray { menu: menu.clone(), settings, hide, autostart: autostart.clone(), quit, update: Mutex::new(None), shown: Mutex::new(Shown::Nothing), retry: Mutex::new(None) });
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
            "retry" => app.state::<Overlays>().retry_pages(),
            "hide" => {
                // What the item says at the click is the wish. Off the UI thread: it talks to every overlay
                // and waits for their windows.
                let (app, on) = (app.clone(), !app.state::<Overlays>().is_paused());
                std::thread::spawn(move || set_hidden(&app, on));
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
    write_again(app); // the app's own menu on macOS, too
    Ok(())
}

/// Hides everyone, or shows them again: from here, and from the settings window (`panel::set_hidden`). The item
/// says what comes next, and an open settings window hears of it. The app doesn't keep it: at the next start
/// everyone is there. Not on the UI thread, which it waits for.
pub fn set_hidden(app: &AppHandle, on: bool) {
    app.state::<Overlays>().set_paused(on, || app.state::<panel::Panel>().paused(on));
    write_again(app);
}

/// Quit Companions, from the tray's menu or with Cmd+Q (`macos::menu`). What is typed in the open settings
/// window is saved first (`panel::quit_waits`). What can't be saved keeps the app running once, and that window
/// says so: nothing of quitting has begun by then. Asked a second time, the app quits.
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
        if panel::warn_before_quit(&quitting) {
            return;
        }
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
    let status = autostart.status();
    let now = status.on;
    let checked = show_autostart(app, now);
    app.state::<panel::Panel>().autostart(status);
    #[cfg(windows)]
    write_again(app);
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
    let Some(tray) = app.try_state::<Tray>() else { return };
    // Asking whether it is still offered can take a moment: the item says that it was chosen, and can't be again.
    let enabled = matches!(shown, Shown::Waits(_));
    *tray.shown.lock().unwrap_or_else(|e| e.into_inner()) = shown;
    match Now::of(app).text(Item::Update) {
        None => withdraw_update(app),
        Some(text) => offer_update(app, &text, enabled),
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
    write_again(app); // the language may have changed since `label`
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::{follow, Timing};
    use crate::texts::testing::{language, languages};
    use std::collections::BTreeMap;
    use std::sync::Arc;

    /// A menu without a window: its items' texts.
    #[derive(Default)]
    struct Said(BTreeMap<Item, String>);

    impl Said {
        fn write(&mut self, now: &Now) {
            now.write(|item, text| drop(self.0.insert(item, text.to_string())));
        }
        fn all(&self) -> Vec<&str> {
            self.0.values().map(String::as_str).collect()
        }
    }

    const LOGIN: [&str; 2] = if cfg!(target_os = "macos") { ["Open at login", "Beim Anmelden öffnen"] } else { ["Start with Windows", "Mit Windows starten"] };

    #[test]
    fn a_conflicting_startup_command_is_reported_in_the_tray() {
        let start = autostart::Status { on: false, blocked: true };
        let now = Now { language: language("en"), start, hidden: false, update: Shown::Nothing };
        assert_eq!(now.text(Item::Autostart).as_deref(), Some("Can’t start with Windows"));
    }

    #[test]
    fn the_menu_says_what_is_going_on_in_its_language() {
        let mut said = Said::default();
        said.write(&Now { start: Default::default(), language: language("en"), hidden: false, update: Shown::Nothing });
        assert_eq!(said.all(), ["Settings…", "Hide everyone", LOGIN[0], "Quit Companions"]);
        said.write(&Now { start: Default::default(), language: language("en"), hidden: true, update: Shown::Waits("1.2.3".into()) });
        assert_eq!(said.all(), ["Settings…", "Show everyone", LOGIN[0], "Install update 1.2.3", "Quit Companions"]);
        said.write(&Now { start: Default::default(), language: language("de"), hidden: true, update: Shown::Works("1.2.3".into()) });
        assert_eq!(said.all(), ["Einstellungen …", "Alle einblenden", LOGIN[1], "Update 1.2.3 wird installiert …", "Companions beenden"]);
        for language in languages() {
            let mut said = Said::default();
            said.write(&Now { start: Default::default(), language, hidden: true, update: Shown::Nothing });
            let show = said.0.remove(&Item::Hide);
            said.write(&Now { start: Default::default(), language, hidden: false, update: Shown::Waits("1.2.3".into()) });
            assert_ne!(said.0.get(&Item::Hide), show.as_ref(), "{language:?}: hide and show");
            assert_eq!(said.0.len(), 5);
            assert!(said.all().iter().all(|text| !text.trim().is_empty() && !text.contains('{')), "{language:?}: {said:?}", said = said.all());
        }
    }

    #[test]
    fn a_language_chosen_in_the_settings_reaches_the_open_menu() {
        let dir = std::env::temp_dir().join(format!("companions-tray-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let settings = Settings::open(&dir, Timing::default(), Arc::new(|_| {})).settings;
        let mut said = Said::default();
        // What `store_set` does with a page's change, the app's part of it.
        let mut choose = |key: &str, value: &str| {
            assert_eq!(settings.set_from_page(key, value), Ok(true));
            let mut written = false;
            follow(key, || {}, || {
                written = true;
                said.write(&Now { start: Default::default(), language: Language::now(&settings), hidden: false, update: Shown::Waits("1.2.3".into()) });
            });
            (written, said.0.get(&Item::Quit).cloned())
        };
        assert_eq!(choose("language", "de"), (true, Some("Companions beenden".into())));
        assert_eq!(choose("activity", "calm"), (false, Some("Companions beenden".into())), "no other setting writes it again");
        assert_eq!(choose("language", "ru"), (true, Some("Завершить Companions".into())));
        assert_eq!(choose("language", "en"), (true, Some("Quit Companions".into())));
        let system = Language::of_the_system().say(texts::QUIT, &[]);
        assert_eq!(choose("language", "auto"), (true, Some(system)));
        settings.close();
        let _ = std::fs::remove_dir_all(&dir);
    }
}
