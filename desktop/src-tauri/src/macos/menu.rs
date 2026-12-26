//! The app's own menu. An app without a Dock icon has no menu bar to show it in (Apple says so of
//! `NSApplicationActivationPolicyAccessory`), but the shortcuts in the settings window come from it: Cmd+W, Cmd+Q,
//! undo, copy and paste, those of the services, and macOS's own for emoji and dictation. So only what that window
//! needs is in it. Not Enter Full Screen: a window of an app without a Dock icon can't, unless it is told to
//! (`NSWindowCollectionBehaviorFullScreenPrimary`), and Tauri doesn't tell it.
//!
//! The words are macOS's own for these, in the app's language (`texts.rs`), and written again when that changes.
//! What macOS adds by itself (dictation, emoji, the window's places, Close All) is in macOS's language for this
//! app: Info.plist lists the ones there are, and macOS picks when the app starts.

use tauri::menu::{AboutMetadata, IsMenuItem, Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu, WINDOW_SUBMENU_ID};
use tauri::{AppHandle, Manager, Wry};

use crate::texts::{self, Language, Text};

/// Makes an item that macOS knows, with its usual shortcut.
type Make = fn(&AppHandle, Option<&str>) -> tauri::Result<PredefinedMenuItem<Wry>>;

/// What stands in a menu.
#[derive(Clone, Copy)]
enum Entry {
    Line,
    About,
    Usual(Make, Text),
    /// The tray's Quit (Cmd+Q). The system's own would end the app before the settings page can save what is typed.
    Quit,
}

/// Under the app's name.
const APP: &[Entry] = &[
    Entry::About,
    Entry::Line,
    Entry::Usual(PredefinedMenuItem::services, texts::MAC_SERVICES),
    Entry::Line,
    Entry::Usual(PredefinedMenuItem::hide, texts::MAC_HIDE),
    Entry::Usual(PredefinedMenuItem::hide_others, texts::MAC_HIDE_OTHERS),
    Entry::Line,
    Entry::Quit,
];

const EDIT: &[Entry] = &[
    Entry::Usual(PredefinedMenuItem::undo, texts::MAC_UNDO),
    Entry::Usual(PredefinedMenuItem::redo, texts::MAC_REDO),
    Entry::Line,
    Entry::Usual(PredefinedMenuItem::cut, texts::MAC_CUT),
    Entry::Usual(PredefinedMenuItem::copy, texts::MAC_COPY),
    Entry::Usual(PredefinedMenuItem::paste, texts::MAC_PASTE),
    Entry::Usual(PredefinedMenuItem::select_all, texts::MAC_SELECT_ALL),
];

const WINDOW: &[Entry] = &[
    Entry::Usual(PredefinedMenuItem::minimize, texts::MAC_MINIMIZE),
    Entry::Usual(PredefinedMenuItem::maximize, texts::MAC_ZOOM),
    Entry::Line,
    Entry::Usual(PredefinedMenuItem::close_window, texts::MAC_CLOSE),
];

/// Everything in the menu that has a text, to write it again.
struct AppMenu(Vec<(MenuItemKind<Wry>, Text)>);

/// It is made before the settings are read, so in the system's language; `tray::create` writes it again.
pub fn create(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let mut making = Making { app, language: Language::of_the_system(), written: Vec::new() };
    // (macOS writes the app's name over the first one's title.)
    let ours = Submenu::new(app, &app.package_info().name, true)?;
    making.fill(&ours, APP)?;
    let edit = Submenu::new(app, making.say(texts::MAC_EDIT), true)?;
    making.keep(edit.kind(), texts::MAC_EDIT);
    making.fill(&edit, EDIT)?;
    // (By this id Tauri tells macOS which one it is.)
    let window = Submenu::with_id(app, WINDOW_SUBMENU_ID, making.say(texts::MAC_WINDOW), true)?;
    making.keep(window.kind(), texts::MAC_WINDOW);
    making.fill(&window, WINDOW)?;
    let menu = Menu::with_items(app, &[&ours, &edit, &window])?;
    app.manage(AppMenu(making.written));
    Ok(menu)
}

struct Making<'a> {
    app: &'a AppHandle,
    language: Language,
    written: Vec<(MenuItemKind<Wry>, Text)>,
}

impl Making<'_> {
    fn say(&self, text: Text) -> String {
        self.language.say(text, &[])
    }

    fn keep(&mut self, item: MenuItemKind<Wry>, text: Text) {
        self.written.push((item, text));
    }

    fn fill(&mut self, menu: &Submenu<Wry>, entries: &[Entry]) -> tauri::Result<()> {
        for entry in entries {
            let (item, text) = match *entry {
                Entry::Line => {
                    menu.append(&PredefinedMenuItem::separator(self.app)?)?;
                    continue;
                }
                Entry::About => (self.about()?.kind(), texts::MAC_ABOUT),
                Entry::Usual(make, text) => (make(self.app, Some(&self.say(text)))?.kind(), text),
                Entry::Quit => {
                    let quit = MenuItem::with_id(self.app, crate::tray::QUIT, self.say(texts::QUIT), true, Some("CmdOrCtrl+Q"))?;
                    (quit.kind(), texts::QUIT)
                }
            };
            menu.append(&item)?;
            self.keep(item, text);
        }
        Ok(())
    }

    /// Opens macOS's own window about the app.
    fn about(&self) -> tauri::Result<PredefinedMenuItem<Wry>> {
        let info = self.app.package_info();
        let about = AboutMetadata {
            name: Some(info.name.clone()),
            version: Some(info.version.to_string()),
            copyright: self.app.config().bundle.copyright.clone(),
            ..Default::default()
        };
        PredefinedMenuItem::about(self.app, Some(&self.say(texts::MAC_ABOUT)), Some(about))
    }
}

/// Writes all of it in this language. On the UI thread (`tray::write_again`).
pub fn write(app: &AppHandle, language: Language) {
    let Some(menu) = app.try_state::<AppMenu>() else { return };
    for (item, text) in &menu.0 {
        let said = language.say(*text, &[]);
        let _ = match item {
            MenuItemKind::MenuItem(item) => item.set_text(said),
            MenuItemKind::Predefined(item) => item.set_text(said),
            MenuItemKind::Submenu(item) => item.set_text(said),
            _ => Ok(()),
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::texts::testing::{language, languages};

    fn text(entry: &Entry) -> Option<Text> {
        match *entry {
            Entry::Line => None,
            Entry::About => Some(texts::MAC_ABOUT),
            Entry::Usual(_, text) => Some(text),
            Entry::Quit => Some(texts::QUIT),
        }
    }

    fn said(entries: &[Entry], language: Language) -> Vec<String> {
        entries.iter().filter_map(text).map(|text| language.say(text, &[])).collect()
    }

    #[test]
    fn it_is_in_macos_own_words() {
        let german = language("de");
        assert_eq!(said(APP, german), ["Über Companions", "Dienste", "Companions ausblenden", "Andere ausblenden", "Companions beenden"]);
        assert_eq!(said(EDIT, german), ["Widerrufen", "Wiederholen", "Ausschneiden", "Kopieren", "Einsetzen", "Alles auswählen"]);
        assert_eq!(said(WINDOW, german), ["Im Dock ablegen", "Zoomen", "Schließen"]);
        assert_eq!(said(WINDOW, language("en")), ["Minimize", "Zoom", "Close"]);
    }

    #[test]
    fn no_two_entries_of_a_menu_say_the_same_in_any_language() {
        for language in languages() {
            for entries in [APP, EDIT, WINDOW] {
                let mut said = said(entries, language);
                let count = said.len();
                said.sort();
                said.dedup();
                assert_eq!(said.len(), count, "{language:?}: {said:?}");
            }
        }
    }

    #[test]
    fn every_text_for_it_is_in_it() {
        let used: Vec<Text> = [APP, EDIT, WINDOW].concat().iter().filter_map(text).chain([texts::MAC_EDIT, texts::MAC_WINDOW]).collect();
        for text in texts::ALL.iter().filter(|text| text.0.starts_with("menu.mac.")) {
            assert!(used.contains(text), "{} is translated for nothing", text.0);
        }
    }
}
