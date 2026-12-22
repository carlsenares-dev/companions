//! What the app writes itself, without a page: the tray's menu, and on a Mac the messages about moving
//! to Applications and the app's own menu. (What companions say for it, `tray::HINT` and the like, the pages translate:
//! `engine/speech.js`.)
//!
//! The texts are where all the others are: the English in `ui/strings.js`, the other languages in
//! `i18n/<code>.json`. `build.rs` takes the ones named in `texts/keys.rs` out of there and builds them into the
//! program, so nothing is read while it runs.
//!
//! The language is the one the pages speak: the choice in the settings (`language`), and for "auto" what the
//! system prefers, matched to a language there is by the rule of `engine/i18n.js` (`closest`). Of the system's
//! languages only the first counts, because it is the only one a page hears of on macOS. It is looked up
//! whenever a text is written, so a change counts at once; the menus are written again then
//! (`tray::write_again`).

use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde_json::{Map, Value};

use crate::settings::Settings;

mod keys;
pub use keys::*;

/// The setting with the language chosen: "auto" or a code (`runtime/language.js`).
pub const CHOICE: &str = "language";

const ENGLISH: &str = "en";

/// The texts by language and key.
struct Tables(BTreeMap<String, Map<String, Value>>);

static TABLES: LazyLock<Tables> = LazyLock::new(|| Tables::read(include_str!(concat!(env!("OUT_DIR"), "/texts.json"))));

impl Tables {
    fn read(json: &str) -> Tables {
        Tables(serde_json::from_str(json).unwrap_or_default())
    }

    fn codes(&self) -> impl Iterator<Item = &str> + Clone {
        self.0.keys().map(String::as_str)
    }

    /// The text with `vars` filled in. One that is missing or damaged (no text, empty, or without one of the
    /// `vars` the English has) is the English one.
    fn say(&self, code: &str, text: Text, vars: &[(&str, &str)]) -> String {
        let find = |code: &str| self.0.get(code)?.get(text.0)?.as_str().filter(|said| !said.trim().is_empty());
        // (`build.rs` doesn't build the app without the English one.)
        let english = find(ENGLISH).unwrap_or(text.0);
        let whole = |said: &&str| {
            vars.iter().map(|(name, _)| format!("{{{name}}}")).all(|var| !english.contains(&var) || said.contains(&var))
        };
        fill(find(code).filter(whole).unwrap_or(english), vars)
    }
}

/// `text` with its {name} and the like filled in, in one go: a value with braces in it stays as it is, and so
/// does a name `vars` lacks (`fill` in `engine/i18n.js`).
fn fill(text: &str, vars: &[(&str, &str)]) -> String {
    let mut filled = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(open) = rest.find('{') {
        filled.push_str(&rest[..open]);
        rest = &rest[open..];
        let var = vars.iter().find_map(|(name, value)| Some((value, rest[1..].strip_prefix(name)?.strip_prefix('}')?)));
        match var {
            Some((value, after)) => {
                filled.push_str(value);
                rest = after;
            }
            None => {
                filled.push('{');
                rest = &rest[1..];
            }
        }
    }
    filled + rest
}

/// A language there are texts in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Language(&'static str);

impl Language {
    /// The one the app speaks now.
    pub fn now(settings: &Settings) -> Language {
        Language::of(settings.get(CHOICE).as_deref(), system)
    }

    /// The one the system prefers, whatever the settings say.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub fn of_the_system() -> Language {
        Language::of(None, system)
    }

    /// `choice` if there is such a language, else ("auto", nothing chosen yet, nonsense) the closest to the
    /// `system`'s.
    fn of(choice: Option<&str>, system: impl FnOnce() -> Option<String>) -> Language {
        let chosen = choice.and_then(|choice| TABLES.codes().find(|code| *code == choice));
        Language(chosen.unwrap_or_else(|| closest(system().as_deref(), TABLES.codes())))
    }

    pub fn say(self, text: Text, vars: &[(&str, &str)]) -> String {
        TABLES.say(self.0, text, vars)
    }
}

/// The language of `codes` closest to a list of preferred ones, best first: "de-AT" is "de", "pt" is "pt-BR",
/// "zh-CN" is "zh-Hans". There is no traditional Chinese yet, so that one is passed over. English when nothing
/// fits. The same rule as `matchLanguage` in `engine/i18n.js`: `tests/language-cases.json` is checked against
/// both.
fn closest<'a, 'c>(tags: impl IntoIterator<Item = &'a str>, codes: impl Iterator<Item = &'c str> + Clone) -> &'c str {
    let is = |wanted: &str| codes.clone().find(|code| code.to_lowercase() == wanted);
    for tag in tags {
        let tag = tag.trim().to_lowercase();
        let mut parts = tag.split(['-', '_']);
        let found = match parts.next().unwrap_or_default() {
            "zh" if parts.any(|part| ["hant", "tw", "hk", "mo"].contains(&part)) => None,
            "zh" => is("zh-hans"),
            "pt" => is("pt-br"),
            base => is(base),
        };
        if let Some(code) = found {
            return code;
        }
    }
    ENGLISH
}

/// The language the system prefers: the first of the preferred languages, as WKWebView tells the pages.
#[cfg(target_os = "macos")]
fn system() -> Option<String> {
    objc2_foundation::NSLocale::preferredLanguages().firstObject().map(|language| language.to_string())
}

/// The language the system prefers: Windows' display language, as WebView2 tells the pages.
#[cfg(windows)]
fn system() -> Option<String> {
    use ::windows::core::PWSTR;
    use ::windows::Win32::Globalization::{GetUserPreferredUILanguages, MUI_LANGUAGE_NAME};
    let (mut count, mut length) = (0, 0);
    // Asked twice: for the length, then for the names, each with a 0 behind it, the display language first.
    unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, None, &mut length) }.ok()?;
    let mut names = vec![0u16; length as usize];
    unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, Some(PWSTR(names.as_mut_ptr())), &mut length) }.ok()?;
    names.split(|unit| *unit == 0).next().filter(|name| !name.is_empty()).map(String::from_utf16_lossy)
}

#[cfg(not(any(windows, target_os = "macos")))]
fn system() -> Option<String> {
    None
}

#[cfg(test)]
pub(crate) mod testing {
    use super::*;

    /// The language with this code, as if it was chosen in the settings.
    pub(crate) fn language(code: &str) -> Language {
        let language = Language::of(Some(code), || None);
        assert_eq!(language.0, code, "there is such a language");
        language
    }

    /// Every language there is.
    pub(crate) fn languages() -> Vec<Language> {
        TABLES.codes().map(language).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::testing::{language, languages};
    use super::*;
    use std::collections::BTreeSet;

    /// The {name}s in a text.
    fn vars(text: &str) -> BTreeSet<&str> {
        text.split('{').skip(1).filter_map(|part| part.split_once('}')).map(|(name, _)| name).collect()
    }

    #[test]
    fn every_language_has_every_text_with_its_placeholders() {
        assert_eq!(TABLES.0.len(), 10, "{:?}", TABLES.codes().collect::<Vec<_>>());
        for (code, table) in &TABLES.0 {
            for text in ALL {
                let said = table.get(text.0).and_then(Value::as_str).unwrap_or_default();
                assert!(!said.trim().is_empty(), "{code} lacks {}", text.0);
                assert_eq!(vars(said), vars(TABLES.0[ENGLISH][text.0].as_str().unwrap()), "{code}: {}", text.0);
            }
        }
    }

    #[test]
    fn the_language_is_the_closest_by_the_pages_rule() {
        let cases: Vec<(Vec<String>, String)> = serde_json::from_str(include_str!("../../tests/language-cases.json")).unwrap();
        assert!(cases.len() > 20);
        for (tags, expected) in &cases {
            assert_eq!(closest(tags.iter().map(String::as_str), TABLES.codes()), expected, "{tags:?}");
        }
    }

    #[test]
    fn the_choice_counts_and_auto_is_the_systems_language() {
        let system = |tag: &str| {
            let tag = tag.to_string();
            move || Some(tag)
        };
        assert_eq!(Language::of(Some("ja"), system("de-DE")), language("ja"));
        assert_eq!(Language::of(Some("zh-Hans"), || None), language("zh-Hans"));
        for choice in [Some("auto"), None, Some(""), Some("xx"), Some("DE")] {
            assert_eq!(Language::of(choice, system("fr-CA")), language("fr"), "{choice:?}");
        }
        assert_eq!(Language::of(Some("auto"), system("nl-NL")), language("en"));
        assert_eq!(Language::of(None, || None), language("en"), "a system that doesn't say");
    }

    #[cfg(any(windows, target_os = "macos"))]
    #[test]
    fn the_system_names_its_language() {
        let tag = system().expect("a language");
        assert!(tag.len() >= 2 && tag.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'), "{tag:?}");
    }

    #[test]
    fn a_missing_or_damaged_text_is_the_english_one() {
        let tables = Tables::read(
            r#"{ "en": { "menu.tray.update": "Install update {version}" }, "de": {}, "es": { "menu.tray.update": "" },
                "fr": { "menu.tray.update": " " }, "it": { "menu.tray.update": 5 }, "ja": { "menu.tray.update": null },
                "ko": { "menu.tray.update": "without it" }, "ru": { "menu.tray.update": "Обновить до {version}" } }"#,
        );
        let say = |code| tables.say(code, UPDATE, &[("version", "1.2.3")]);
        for code in ["en", "de", "es", "fr", "it", "ja", "ko", "xx"] {
            assert_eq!(say(code), "Install update 1.2.3", "{code}");
        }
        assert_eq!(say("ru"), "Обновить до 1.2.3");
        assert_eq!(tables.say("ru", UPDATE, &[("version", "1.2.3"), ("name", "x")]), "Обновить до 1.2.3", "a var it has no use for");
        assert!(!Tables::read("{ half a fi").say("de", UPDATE, &[]).is_empty(), "and never nothing at all");
    }

    #[test]
    fn the_vars_are_filled_in_wherever_they_stand() {
        let vars = [("name", "{version}"), ("version", "1.2")];
        assert_eq!(fill("{version}: {name}, {name}", &vars), "1.2: {version}, {version}");
        assert_eq!(fill("{other} {name {} ü{version}", &vars), "{other} {name {} ü1.2");
        assert_eq!(fill("", &vars), "");
        for language in languages() {
            let said = language.say(UPDATE, &[("version", "1.2.3")]);
            assert!(said.contains("1.2.3") && !said.contains('{'), "{said}");
        }
    }
}
