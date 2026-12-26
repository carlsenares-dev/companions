//! The settings window's look around its page: light or dark for its title bar, and the ground, which is the color of the
//! title bar and what shows before the page has drawn anything. The menu says which (`panel::settings_look`), in the
//! colors a person chose for it, for light and for dark. It is kept (`KEY`), so the next window opens in it.
//!
//! With the theme "Same as computer" (none here) the window takes the other ground by itself when the computer changes
//! between light and dark (`follow`).

use serde_json::{json, Value};
use tauri::window::Color;
use tauri::{Theme, WebviewWindow};

use crate::settings::Settings;

/// The setting. Only the app writes it (`settings::NATIVE_ONLY`).
pub const KEY: &str = "desktop.look";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Look {
    /// None: the same as the computer.
    pub theme: Option<Theme>,
    /// The grounds of the two themes.
    pub light: Color,
    pub dark: Color,
}

impl Look {
    /// Exactly `{ "theme": "light" | "dark" | null, "light": "#rrggbb", "dark": "#rrggbb" }`: what the page may ask for, and
    /// what is kept. None for anything else.
    pub fn read(look: &Value) -> Option<Look> {
        let fields = look.as_object().filter(|fields| fields.len() == 3)?;
        let theme = match fields.get("theme")? {
            Value::Null => None,
            Value::String(name) if name == "light" => Some(Theme::Light),
            Value::String(name) if name == "dark" => Some(Theme::Dark),
            _ => return None,
        };
        Some(Look { theme, light: color(fields.get("light")?)?, dark: color(fields.get("dark")?)? })
    }

    /// The one that is kept. None when there is none, or when it can't be read.
    pub fn kept(settings: &Settings) -> Option<Look> {
        Look::read(&serde_json::from_str(&settings.get(KEY)?).ok()?)
    }

    /// As it is kept.
    pub fn text(&self) -> String {
        let theme = self.theme.map(|theme| if theme == Theme::Dark { "dark" } else { "light" });
        let hex = |Color(r, g, b, _): Color| format!("#{r:02x}{g:02x}{b:02x}");
        json!({ "theme": theme, "light": hex(self.light), "dark": hex(self.dark) }).to_string()
    }

    /// The window's ground while the computer is light or dark.
    pub fn ground(&self, computer: Theme) -> Color {
        if self.theme.unwrap_or(computer) == Theme::Dark { self.dark } else { self.light }
    }

    /// The window gets this look: before it shows, and when the menu changes it. Main thread only.
    pub fn wear(&self, window: &WebviewWindow) {
        // (On macOS Tauri's `set_theme` is for the whole app: the companions' windows and the tray's menu, too.)
        #[cfg(target_os = "macos")]
        crate::overlay::set_theme(window, self.theme);
        #[cfg(not(target_os = "macos"))]
        let _ = window.set_theme(self.theme);
        if let Ok(computer) = window.theme() {
            self.follow(window, computer);
        }
    }

    /// The computer is light or dark now (`WindowEvent::ThemeChanged`).
    pub fn follow(&self, window: &WebviewWindow, computer: Theme) {
        let _ = window.set_background_color(Some(self.ground(computer)));
    }
}

fn color(value: &Value) -> Option<Color> {
    let digits = value.as_str()?.strip_prefix('#').filter(|digits| digits.len() == 6 && digits.bytes().all(|b| b.is_ascii_hexdigit()))?;
    let [_, r, g, b] = u32::from_str_radix(digits, 16).ok()?.to_be_bytes();
    Some(Color(r, g, b, 0xff))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::settings::Timing;

    const LIGHT: Color = Color(0xf0, 0xe0, 0xd0, 0xff);
    const DARK: Color = Color(0x10, 0x20, 0x30, 0xff);

    fn asked(theme: Value) -> Value {
        json!({ "theme": theme, "light": "#f0e0d0", "dark": "#102030" })
    }

    #[test]
    fn a_theme_or_none_and_two_colors_are_a_look() {
        for (name, theme) in [(json!("light"), Some(Theme::Light)), (json!("dark"), Some(Theme::Dark)), (Value::Null, None)] {
            assert_eq!(Look::read(&asked(name)), Some(Look { theme, light: LIGHT, dark: DARK }));
        }
        let capitals = json!({ "theme": null, "light": "#F0E0D0", "dark": "#102030" });
        assert_eq!(Look::read(&capitals), Look::read(&asked(Value::Null)));
    }

    #[test]
    fn anything_else_is_none() {
        for theme in [json!(""), json!("Dark"), json!("system"), json!("dark "), json!(1), json!(true), json!(["dark"])] {
            assert_eq!(Look::read(&asked(theme.clone())), None, "{theme}");
        }
        for color in [
            json!(""), json!("#"), json!("#fff"), json!("f0e0d0"), json!("#f0e0d0ff"), json!("#f0e0dg"), json!(" #f0e0d0"), json!("#f0e0d0 "), json!("##f0e0d"),
            json!("#+0e0d0"), json!("#é0e0d"), json!("red"), json!("rgb(1, 2, 3)"), json!(0xf0e0d0), Value::Null, json!([240, 224, 208]),
        ] {
            assert_eq!(Look::read(&json!({ "theme": "dark", "light": color, "dark": "#102030" })), None, "{color}");
            assert_eq!(Look::read(&json!({ "theme": "dark", "light": "#f0e0d0", "dark": color })), None, "{color}");
        }
        for look in [
            json!({ "light": "#f0e0d0", "dark": "#102030" }),
            json!({ "theme": null, "light": "#f0e0d0" }),
            json!({ "theme": null, "light": "#f0e0d0", "dark": "#102030", "more": 1 }),
            json!(["dark", "#f0e0d0", "#102030"]),
            json!("dark"),
            Value::Null,
        ] {
            assert_eq!(Look::read(&look), None, "{look}");
        }
    }

    #[test]
    fn what_is_kept_is_the_same_look_again() {
        for theme in [None, Some(Theme::Light), Some(Theme::Dark)] {
            let look = Look { theme, light: LIGHT, dark: DARK };
            assert_eq!(Look::read(&serde_json::from_str(&look.text()).unwrap()), Some(look), "{}", look.text());
        }
        assert_eq!(Look { theme: None, light: LIGHT, dark: DARK }.text(), r##"{"dark":"#102030","light":"#f0e0d0","theme":null}"##);
    }

    #[test]
    fn it_is_there_again_after_a_restart_and_what_can_not_be_read_is_none() {
        let dir = std::env::temp_dir().join(format!("companions-look-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let open = || Settings::open(&dir, Timing::default(), Arc::new(|_| {})).settings;
        let look = Look { theme: Some(Theme::Dark), light: LIGHT, dark: DARK };
        let settings = open();
        assert_eq!(Look::kept(&settings), None, "never there");
        for damaged in ["", "null", "dark", "{", r##"{"theme":"dark","light":"#f0e0d0"}"##] {
            settings.set(KEY, damaged).unwrap();
            assert_eq!(Look::kept(&settings), None, "{damaged}");
        }
        settings.set(KEY, &look.text()).unwrap();
        settings.close();
        assert_eq!(Look::kept(&open()), Some(look));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_ground_is_the_chosen_themes_and_without_one_the_computers() {
        let ground = |theme, computer| Look { theme, light: LIGHT, dark: DARK }.ground(computer);
        assert_eq!((ground(None, Theme::Light), ground(None, Theme::Dark)), (LIGHT, DARK));
        assert_eq!((ground(Some(Theme::Light), Theme::Light), ground(Some(Theme::Light), Theme::Dark)), (LIGHT, LIGHT));
        assert_eq!((ground(Some(Theme::Dark), Theme::Light), ground(Some(Theme::Dark), Theme::Dark)), (DARK, DARK));
    }
}
