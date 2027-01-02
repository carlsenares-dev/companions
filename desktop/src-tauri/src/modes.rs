//! Which mode the screen is in: how much the companions do (engine/modes.js). A person picks it in the tray or in the
//! settings window, and it counts on every monitor. Wild ends by itself after half an hour, unless it is to stay.
//!
//! The saved text (`KEY`) is all there is to know: `count` works out of it, and of the clock on the wall, which mode counts.
//! Nothing here keeps a copy, so whoever only wants to know asks `Modes::now` and waits for nobody.
//!
//! The changes go one after the other (`Modes::change`): read, work out, save, count on, tell the pages. So of two that
//! come at once the last one counts, everywhere. The overlays' lock may be taken in there, never this one under it. The
//! tray only gets the order to write itself again, and that comes after: its calls wait for the UI thread, where a click
//! may want a change, too.
//!
//! A companion's own mode (`mode.<id>`) is a setting like any other, which the pages write (`app/store.js`).

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Serialize, Serializer};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::settings::{Rejected, Settings};

/// The setting: `{"mode":"wild","until":1798600000000,"back":"lively"}`. `until` (ms since 1970) and `back` are there only
/// for Wild, and Wild without `until` stays. Only the app writes it (`settings::NATIVE_ONLY`).
pub const KEY: &str = "mode";
/// The settings from before there were modes were looked at (`begin`). Only the app writes it.
pub const BEGUN: &str = "desktop.modesBegun";
/// With a companion's id: its own mode.
pub const OWN: &str = "mode.";

/// How long Wild lasts, in ms.
const WILD_FOR: u64 = 30 * 60 * 1000;
/// An end further away than this is none: the clock was put back meanwhile.
const LONGEST: u64 = WILD_FOR + 60 * 1000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Mode {
    Ambient,
    Relaxed,
    Lively,
    Wild,
}

impl Mode {
    /// All of them, the calmest first.
    pub const ALL: [Mode; 4] = [Mode::Ambient, Mode::Relaxed, Mode::Lively, Mode::Wild];

    /// What it is called in the settings and on the pages.
    pub fn name(self) -> &'static str {
        match self {
            Mode::Ambient => "ambient",
            Mode::Relaxed => "relaxed",
            Mode::Lively => "lively",
            Mode::Wild => "wild",
        }
    }

    pub fn named(name: &str) -> Option<Mode> {
        Mode::ALL.into_iter().find(|mode| mode.name() == name)
    }
}

impl Serialize for Mode {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.serialize_str(self.name())
    }
}

/// The mode that counts at one moment.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct State {
    pub mode: Mode,
    /// In Wild: when it ends, in ms since 1970. None while it stays.
    pub until: Option<u64>,
    /// In Wild: the mode that comes after it.
    pub back: Option<Mode>,
    /// Whether a mode was ever saved. Until then the companions keep still for people who asked their system for less motion.
    pub chosen: bool,
}

/// What the pages get: the state, and the number of the change it came with. They take only a higher number than the one they
/// have, because an answer and an event can overtake each other.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Told {
    #[serde(flatten)]
    pub state: State,
    pub rev: u64,
}

/// The same as an event of its own.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Changed {
    #[serde(flatten)]
    pub now: Told,
    /// Wild ran out by itself: what goes on may finish. False when a person chose.
    pub gently: bool,
}

/// What is to change.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Wish {
    Mode(Mode),
    /// Whether Wild is to stay. Only while Wild counts.
    Stay(bool),
    /// Wild's time is up.
    Over,
}

/// The clock on the wall, in ms since 1970: time asleep counts, too.
pub fn clock() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

/// What a saved text says, field by field. Nothing where it can't be read.
fn fields(saved: Option<&str>) -> Map<String, Value> {
    saved.and_then(|text| serde_json::from_str::<Map<String, Value>>(text).ok()).unwrap_or_default()
}

/// The mode that counts at `now`, going by what is saved. A mode this version doesn't know counts as Lively, and stays
/// saved until somebody chooses.
pub fn count(saved: Option<&str>, now: u64) -> State {
    let fields = fields(saved);
    let mode = |field: &str| fields.get(field).and_then(Value::as_str).and_then(Mode::named);
    let plain = |mode| State { mode, until: None, back: None, chosen: saved.is_some() };
    let wanted = mode("mode").unwrap_or(Mode::Lively);
    if wanted != Mode::Wild {
        return plain(wanted);
    }
    let back = mode("back").filter(|back| *back != Mode::Wild).unwrap_or(Mode::Lively);
    let until = match fields.get("until") {
        None => None,
        Some(until) => match until.as_f64().map(|ms| ms as u64) {
            Some(until) if until > now && until - now <= LONGEST => Some(until),
            _ => return plain(back),
        },
    };
    State { mode: wanted, until, back: Some(back), chosen: true }
}

/// Whether Wild is saved, but its time is up.
fn is_over(saved: Option<&str>, now: u64) -> bool {
    fields(saved).get("mode").and_then(Value::as_str) == Some(Mode::Wild.name()) && count(saved, now).mode != Mode::Wild
}

/// How many minutes there are until `until`, as the tray says it: rounded up, and never 0.
pub fn minutes(until: u64, now: u64) -> u64 {
    until.saturating_sub(now).div_ceil(60 * 1000).max(1)
}

/// The fields as they are after `wish`; those nobody here knows stay as they are. Nothing changes where they are the same.
fn after(saved: Option<&str>, wish: Wish, now: u64) -> Result<Map<String, Value>, String> {
    let (mut fields, counts) = (fields(saved), count(saved, now));
    let mut plain = |mode: Mode| {
        fields.insert("mode".into(), json!(mode.name()));
        fields.remove("until");
        fields.remove("back");
    };
    match wish {
        Wish::Mode(Mode::Wild) if counts.mode == Mode::Wild => {}
        Wish::Mode(mode) => {
            plain(mode);
            if mode == Mode::Wild {
                fields.insert("until".into(), json!(now + WILD_FOR));
                fields.insert("back".into(), json!(counts.mode.name()));
            }
        }
        Wish::Stay(_) if counts.mode != Mode::Wild => return Err("only Wild can stay".into()),
        Wish::Stay(true) => drop(fields.remove("until")),
        Wish::Stay(false) => drop(fields.insert("until".into(), json!(now + WILD_FOR))),
        Wish::Over if is_over(saved, now) => plain(counts.mode),
        Wish::Over => {}
    }
    Ok(fields)
}

/// The order of the changes, and how many there were.
#[derive(Default)]
pub struct Modes {
    /// Whoever changes it. Nobody who only reads takes this.
    turn: Mutex<()>,
    /// The changes since the app started.
    rev: AtomicU64,
}

impl Modes {
    /// The mode that counts now.
    pub fn now(&self, settings: &Settings) -> Told {
        self.at(settings, clock())
    }

    /// The number is read first. With a change in between it is too low for the text that is read then, and the page
    /// takes the event of that change, too; a number too high would have it leave that out.
    fn at(&self, settings: &Settings, now: u64) -> Told {
        let rev = self.rev.load(Ordering::SeqCst);
        Told { state: count(settings.get(KEY).as_deref(), now), rev }
    }

    /// Does what `wish` says and tells it, or refuses, and nothing is changed then. Answers with what counts now, also
    /// when that is what counted before.
    pub fn change(&self, settings: &Settings, wish: Wish, now: u64, tell: impl FnOnce(Changed)) -> Result<Told, String> {
        let _turn = self.turn.lock().unwrap_or_else(|e| e.into_inner());
        let saved = settings.get(KEY);
        let next = after(saved.as_deref(), wish, now)?;
        if next != fields(saved.as_deref()) {
            // (Only kept in memory here: nobody waits for the disk.)
            settings.set(KEY, &Value::Object(next).to_string()).map_err(|e| e.to_string())?;
            self.rev.fetch_add(1, Ordering::SeqCst);
            tell(Changed { now: self.at(settings, now), gently: wish == Wish::Over });
        }
        Ok(self.at(settings, now))
    }
}

/// Changes the mode for everybody. `by`: who wants it, for the debug log.
pub fn change(app: &AppHandle, wish: Wish, by: &str) -> Result<Told, String> {
    let settings = app.try_state::<Settings>().ok_or("the settings aren't open yet")?;
    let overlays = app.state::<Overlays>();
    let done = overlays.modes().change(&settings, wish, clock(), |changed| {
        overlays.mode_changed(changed);
        app.state::<Panel>().mode_changed(changed);
        let State { mode, until, back, .. } = changed.now.state;
        overlays.logger()(json!({ "kind": "mode", "mode": mode, "until": until, "back": back, "by": by }));
    });
    // Also when nothing changed, or it was refused: the item that was clicked has switched its tick by itself.
    crate::tray::write_again(app);
    done
}

/// Once a second, and first of all when the computer wakes: whether Wild is over, and whether the tray has to say another
/// number of minutes.
pub fn tick(app: &AppHandle) {
    let Some(settings) = app.try_state::<Settings>() else { return };
    let (saved, now) = (settings.get(KEY), clock());
    if is_over(saved.as_deref(), now) {
        let _ = change(app, Wish::Over, "time");
    } else {
        crate::tray::count_down(app, count(saved.as_deref(), now).until.map(|until| minutes(until, now)));
    }
}

// ---------- the settings window's commands ----------

/// Another mode for the whole screen. Answers with what counts now. Refused, and nothing changes, when there is no such mode
/// or it can't be saved.
#[tauri::command]
pub async fn set_mode(window: WebviewWindow, mode: String) -> Result<Told, String> {
    crate::panel::check(&window)?;
    let mode = Mode::named(&mode).ok_or("there is no such mode")?;
    change(window.app_handle(), Wish::Mode(mode), "settings")
}

/// Whether Wild is to stay, and doesn't end by itself. Refused while Wild doesn't count.
#[tauri::command]
pub async fn stay_in_wild(window: WebviewWindow, on: bool) -> Result<Told, String> {
    crate::panel::check(&window)?;
    change(window.app_handle(), Wish::Stay(on), "settings")
}

// ---------- the settings from before ----------

/// The mode for a level of activity (engine/activity.js), as it was chosen before there were modes.
fn mode_for(level: &str) -> Option<Mode> {
    match level {
        "lively" | "normal" => Some(Mode::Lively),
        "calm" => Some(Mode::Relaxed),
        "chill" | "background" => Some(Mode::Ambient),
        _ => None,
    }
}

/// Once, at the first start with modes: whoever had chosen how active the companions are, all of them or one, has the
/// mode for it from here on. What was saved for that stays, for an older version of the app, and what is chosen already
/// wins. Where one of them can't be saved, the next start does it all again.
pub fn begin(settings: &Settings) -> Result<(), Rejected> {
    if settings.get(BEGUN).is_some() {
        return Ok(());
    }
    let values = settings.values();
    let choose = |key: String, text: String| if values.contains_key(&key) { Ok(false) } else { settings.set(&key, &text) };
    if let Some(mode) = values.get("activity").and_then(|level| mode_for(level)) {
        choose(KEY.into(), json!({ "mode": mode }).to_string())?;
    }
    for (key, text) in &values {
        let Some(id) = key.strip_prefix("companion.") else { continue };
        let saved = serde_json::from_str::<Value>(text).unwrap_or_default();
        let own = match saved.get("activity").and_then(Value::as_str) {
            Some("still") => Some("still"),
            level => level.and_then(mode_for).map(Mode::name),
        };
        if let Some(own) = own {
            choose(format!("{OWN}{id}"), own.into())?;
        }
    }
    settings.set(BEGUN, "1").map(drop)
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::path::PathBuf;
    use std::sync::Arc;

    use super::*;
    use crate::settings::{Timing, MAX_KEYS};

    /// Any day at noon.
    const NOW: u64 = 1_800_000_000_000;
    const MINUTE: u64 = 60 * 1000;

    fn plain(mode: Mode) -> State {
        State { mode, until: None, back: None, chosen: true }
    }
    fn wild(until: Option<u64>, back: Mode) -> State {
        State { mode: Mode::Wild, until, back: Some(back), chosen: true }
    }
    fn text(value: Value) -> Option<String> {
        Some(value.to_string())
    }

    /// Settings in a folder of their own.
    struct Store {
        dir: PathBuf,
        settings: Settings,
    }

    impl Store {
        fn new(name: &str) -> Store {
            let dir = std::env::temp_dir().join(format!("companions-modes-test-{}-{name}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            let settings = Settings::open(&dir, Timing::default(), Arc::new(|_| {})).settings;
            Store { dir, settings }
        }
        fn saved(&self) -> Value {
            self.settings.get(KEY).map_or(Value::Null, |text| serde_json::from_str(&text).unwrap())
        }
        /// So many other settings that there is room for `room` more.
        fn fill(&self, room: usize) {
            for n in self.settings.values().len()..MAX_KEYS - room {
                self.settings.set(&format!("other.{n}"), "1").unwrap();
            }
        }
    }

    impl Drop for Store {
        fn drop(&mut self) {
            self.settings.close();
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    #[test]
    fn the_saved_text_and_the_clock_say_which_mode_counts() {
        let until = |until: u64| json!({ "mode": "wild", "until": until, "back": "ambient" });
        let nobody = State { chosen: false, ..plain(Mode::Lively) };
        for (what, saved, counts) in [
            ("nothing saved", None, nobody),
            ("no text", Some(String::new()), plain(Mode::Lively)),
            ("not to be read", Some(r#"{"mode":"amb"#.into()), plain(Mode::Lively)),
            ("no object", Some(r#""ambient""#.into()), plain(Mode::Lively)),
            ("no mode in it", text(json!({})), plain(Mode::Lively)),
            ("one of a later version", text(json!({ "mode": "dreamy" })), plain(Mode::Lively)),
            ("no word", text(json!({ "mode": 1 })), plain(Mode::Lively)),
            ("ambient", text(json!({ "mode": "ambient" })), plain(Mode::Ambient)),
            ("relaxed", text(json!({ "mode": "relaxed" })), plain(Mode::Relaxed)),
            ("lively", text(json!({ "mode": "lively" })), plain(Mode::Lively)),
            ("an end is only for wild", text(json!({ "mode": "relaxed", "until": NOW + 5, "back": "wild" })), plain(Mode::Relaxed)),
            ("wild that stays", text(json!({ "mode": "wild", "back": "relaxed" })), wild(None, Mode::Relaxed)),
            ("its last ms", text(until(NOW + 1)), wild(Some(NOW + 1), Mode::Ambient)),
            ("its end", text(until(NOW)), plain(Mode::Ambient)),
            ("just over", text(until(NOW - 1)), plain(Mode::Ambient)),
            ("long over", text(until(1)), plain(Mode::Ambient)),
            ("as long as it can be", text(until(NOW + 31 * MINUTE)), wild(Some(NOW + 31 * MINUTE), Mode::Ambient)),
            ("the clock was put back", text(until(NOW + 31 * MINUTE + 1)), plain(Mode::Ambient)),
            ("an end that is a word", text(json!({ "mode": "wild", "until": "soon", "back": "relaxed" })), plain(Mode::Relaxed)),
            ("an end that is null", text(json!({ "mode": "wild", "until": null, "back": "relaxed" })), plain(Mode::Relaxed)),
            ("an end before all time", text(json!({ "mode": "wild", "until": -1, "back": "relaxed" })), plain(Mode::Relaxed)),
            ("over, and nothing to go back to", text(json!({ "mode": "wild", "until": 1 })), plain(Mode::Lively)),
            ("back to nothing we know", text(json!({ "mode": "wild", "until": 1, "back": "dreamy" })), plain(Mode::Lively)),
            ("back to wild", text(json!({ "mode": "wild", "until": 1, "back": "wild" })), plain(Mode::Lively)),
            ("staying, back to wild", text(json!({ "mode": "wild", "back": "wild" })), wild(None, Mode::Lively)),
        ] {
            assert_eq!(count(saved.as_deref(), NOW), counts, "{what}");
        }
    }

    #[test]
    fn the_minutes_are_rounded_up_and_never_none() {
        for (left, said) in [(30 * MINUTE, 30), (29 * MINUTE + 1, 30), (29 * MINUTE, 29), (MINUTE + 1, 2), (MINUTE, 1), (1, 1), (0, 1)] {
            assert_eq!(minutes(NOW + left, NOW), said, "{left}");
        }
        assert_eq!(minutes(NOW, NOW + 5), 1);
    }

    /// Changes of a mode, each at its minute: what was told, and what is saved then.
    struct Screen {
        store: Store,
        modes: Modes,
        told: RefCell<Vec<Changed>>,
    }

    impl Screen {
        fn new(name: &str) -> Screen {
            Screen { store: Store::new(name), modes: Modes::default(), told: RefCell::default() }
        }
        fn wants(&self, wish: Wish, at: u64) -> Result<Told, String> {
            self.modes.change(&self.store.settings, wish, NOW + at * MINUTE, |changed| self.told.borrow_mut().push(changed))
        }
        /// The wish is done: what counts then. It was told if that `changes` anything, and else nobody heard of it.
        #[track_caller]
        fn does(&self, wish: Wish, at: u64, changes: bool) -> State {
            let (rev, told) = (self.modes.at(&self.store.settings, NOW).rev, self.told.borrow().len());
            let now = self.wants(wish, at).unwrap();
            assert_eq!(now.rev, rev + u64::from(changes), "{wish:?}");
            let told = self.told.borrow()[told..].to_vec();
            assert_eq!(told, if changes { vec![Changed { now, gently: wish == Wish::Over }] } else { Vec::new() }, "{wish:?}");
            now.state
        }
        #[track_caller]
        fn refuses(&self, wish: Wish, at: u64) {
            let (before, told) = (self.store.settings.get(KEY), self.told.borrow().len());
            let rev = self.modes.at(&self.store.settings, NOW).rev;
            assert!(self.wants(wish, at).is_err(), "{wish:?}");
            assert_eq!((self.store.settings.get(KEY), self.told.borrow().len()), (before, told), "{wish:?}");
            assert_eq!(self.modes.at(&self.store.settings, NOW).rev, rev, "{wish:?}");
        }
    }

    #[test]
    fn wild_ends_after_half_an_hour_and_goes_back() {
        let screen = Screen::new("half-an-hour");
        assert_eq!(screen.does(Wish::Mode(Mode::Relaxed), 0, true), plain(Mode::Relaxed));
        assert_eq!(screen.store.saved(), json!({ "mode": "relaxed" }));
        let until = NOW + 40 * MINUTE;
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 10, true), wild(Some(until), Mode::Relaxed));
        assert_eq!(screen.store.saved(), json!({ "mode": "wild", "until": until, "back": "relaxed" }));
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 25, false), wild(Some(until), Mode::Relaxed), "its time doesn't start again");
        assert_eq!(screen.does(Wish::Over, 39, false), wild(Some(until), Mode::Relaxed), "not yet");
        assert_eq!(screen.does(Wish::Over, 40, true), plain(Mode::Relaxed));
        assert_eq!(screen.store.saved(), json!({ "mode": "relaxed" }));
        assert_eq!(screen.does(Wish::Over, 41, false), plain(Mode::Relaxed), "once");
    }

    #[test]
    fn a_mode_chosen_in_wild_or_after_it_goes_by_what_counts_then() {
        let screen = Screen::new("in-wild");
        screen.does(Wish::Mode(Mode::Ambient), 0, true);
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        assert_eq!(screen.does(Wish::Mode(Mode::Lively), 5, true), plain(Mode::Lively));
        assert_eq!(screen.store.saved(), json!({ "mode": "lively" }));
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 5, true).back, Some(Mode::Lively));
        // Its time is up, and nobody has noticed yet.
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 50, true), wild(Some(NOW + 80 * MINUTE), Mode::Lively));
        assert_eq!(screen.does(Wish::Mode(Mode::Lively), 90, true), plain(Mode::Lively));
    }

    #[test]
    fn choosing_what_counts_already_is_a_choice_the_first_time() {
        let screen = Screen::new("first-choice");
        assert!(!screen.modes.at(&screen.store.settings, NOW).state.chosen);
        assert!(!screen.does(Wish::Over, 0, false).chosen);
        assert_eq!(screen.does(Wish::Mode(Mode::Lively), 0, true), plain(Mode::Lively));
        assert_eq!(screen.does(Wish::Mode(Mode::Lively), 1, false), plain(Mode::Lively));
        // Whoever chose Wild has chosen, also once that is over.
        let screen = Screen::new("first-wild");
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 0, true), wild(Some(NOW + 30 * MINUTE), Mode::Lively));
        assert_eq!(screen.does(Wish::Over, 30, true), plain(Mode::Lively));
    }

    #[test]
    fn wild_stays_for_as_long_as_it_is_to() {
        let screen = Screen::new("stay");
        screen.refuses(Wish::Stay(true), 0);
        screen.does(Wish::Mode(Mode::Ambient), 0, true);
        for on in [true, false] {
            screen.refuses(Wish::Stay(on), 0);
        }
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        assert_eq!(screen.does(Wish::Stay(true), 10, true), wild(None, Mode::Ambient));
        assert_eq!(screen.store.saved(), json!({ "mode": "wild", "back": "ambient" }));
        assert_eq!(screen.does(Wish::Stay(true), 11, false), wild(None, Mode::Ambient));
        assert_eq!(screen.does(Wish::Over, 500, false), wild(None, Mode::Ambient));
        assert_eq!(screen.does(Wish::Mode(Mode::Wild), 500, false), wild(None, Mode::Ambient));
        assert_eq!(screen.does(Wish::Stay(false), 500, true), wild(Some(NOW + 530 * MINUTE), Mode::Ambient));
        assert_eq!(screen.does(Wish::Over, 530, true), plain(Mode::Ambient));
        // Over, and nobody has noticed yet.
        screen.does(Wish::Mode(Mode::Wild), 600, true);
        screen.refuses(Wish::Stay(true), 630);
    }

    #[test]
    fn what_a_later_version_saved_beside_it_stays() {
        let screen = Screen::new("later");
        let more = json!({ "glow": [1, 2] });
        screen.store.settings.set(KEY, &json!({ "mode": "dreamy", "more": more }).to_string()).unwrap();
        assert_eq!(screen.does(Wish::Over, 0, false), plain(Mode::Lively), "it stays as it is until somebody chooses");
        for wish in [Wish::Mode(Mode::Wild), Wish::Stay(true), Wish::Stay(false), Wish::Mode(Mode::Relaxed)] {
            screen.does(wish, 0, true);
            assert_eq!(screen.store.saved()["more"], more, "{wish:?}");
        }
        assert_eq!(screen.store.saved(), json!({ "mode": "relaxed", "more": more }));
        // One that can't be read is written anew.
        screen.store.settings.set(KEY, "{ half a fi").unwrap();
        screen.does(Wish::Mode(Mode::Lively), 0, true);
        assert_eq!(screen.store.saved(), json!({ "mode": "lively" }));
    }

    #[test]
    fn a_mode_that_cannot_be_saved_changes_nothing() {
        let screen = Screen::new("full");
        screen.store.fill(0);
        for mode in Mode::ALL {
            screen.refuses(Wish::Mode(mode), 0);
        }
        assert!(!screen.modes.at(&screen.store.settings, NOW).state.chosen);
    }

    #[test]
    fn the_pages_get_one_flat_object() {
        let screen = Screen::new("told");
        let now = screen.modes.at(&screen.store.settings, NOW);
        assert_eq!(serde_json::to_value(now).unwrap(), json!({ "mode": "lively", "until": null, "back": null, "chosen": false, "rev": 0 }));
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        assert_eq!(serde_json::to_value(screen.told.borrow()[0]).unwrap(),
            json!({ "mode": "wild", "until": NOW + 30 * MINUTE, "back": "lively", "chosen": true, "rev": 1, "gently": false }));
        let panel = Panel::default();
        let heard = panel.listen();
        panel.mode_changed(screen.told.borrow()[0]);
        assert_eq!(heard.lock().unwrap()[0],
            json!({ "type": "mode", "mode": "wild", "until": NOW + 30 * MINUTE, "back": "lively", "chosen": true, "rev": 1, "gently": false }));
        for mode in Mode::ALL {
            assert_eq!(Mode::named(mode.name()), Some(mode));
        }
        for name in ["", "still", "Wild", "wild ", "dreamy"] {
            assert_eq!(Mode::named(name), None, "{name}");
        }
    }

    #[test]
    fn two_places_that_choose_at_once_leave_everybody_with_the_last_one() {
        let screen = Screen::new("at-once");
        let (settings, told) = (&screen.store.settings, Mutex::new(Vec::new()));
        std::thread::scope(|scope| {
            for mode in [Mode::Ambient, Mode::Relaxed, Mode::Lively] {
                let (modes, told) = (&screen.modes, &told);
                scope.spawn(move || {
                    for _ in 0..50 {
                        modes.change(settings, Wish::Mode(mode), NOW, |changed| told.lock().unwrap().push(changed.now)).unwrap();
                    }
                });
            }
        });
        let told = told.into_inner().unwrap();
        assert_eq!(told.last(), Some(&screen.modes.at(settings, NOW)));
        assert_eq!(told.iter().map(|told| told.rev).collect::<Vec<_>>(), (1..=told.len() as u64).collect::<Vec<_>>());
    }

    /// The settings of an older version, and which of them there are afterwards beside those and the marker.
    #[test]
    fn what_was_chosen_before_there_were_modes_becomes_one_once() {
        let companion = |activity: Value| json!({ "skin": "original", "activity": activity }).to_string();
        for (name, before, gets) in [
            ("nothing", vec![], vec![]),
            ("lively", vec![("activity", "lively".to_string())], vec![(KEY, r#"{"mode":"lively"}"#)]),
            ("normal", vec![("activity", "normal".into())], vec![(KEY, r#"{"mode":"lively"}"#)]),
            ("calm", vec![("activity", "calm".into())], vec![(KEY, r#"{"mode":"relaxed"}"#)]),
            ("chill", vec![("activity", "chill".into())], vec![(KEY, r#"{"mode":"ambient"}"#)]),
            ("background", vec![("activity", "background".into())], vec![(KEY, r#"{"mode":"ambient"}"#)]),
            ("undone", vec![("activity", String::new())], vec![]),
            ("unknown", vec![("activity", "still".into()), ("companion.bit", companion(json!("wild")))], vec![]),
            ("chosen-already", vec![("activity", "calm".into()), (KEY, r#"{"mode":"wild"}"#.into()), ("companion.bit", companion(json!("calm"))), ("mode.bit", String::new())], vec![]),
            ("their-own", vec![
                ("companion.bit", companion(json!("normal"))), ("companion.clawd", companion(json!("lively"))), ("companion.frog", companion(json!("calm"))),
                ("companion.ghost", companion(json!("chill"))), ("companion.my-aaaaaaaaaaaa", companion(json!("background"))), ("companion.robot", companion(json!("still"))),
            ], vec![
                ("mode.bit", "lively"), ("mode.clawd", "lively"), ("mode.frog", "relaxed"), ("mode.ghost", "ambient"), ("mode.my-aaaaaaaaaaaa", "ambient"), ("mode.robot", "still"),
            ]),
            ("none-of-their-own", vec![
                ("companion.bit", companion(Value::Null)), ("companion.clawd", companion(json!(""))), ("companion.frog", companion(json!(5))), ("companion.ghost", "{ half a fi".into()),
                ("companion.robot", "[]".into()), ("companion.snail", "{}".into()),
            ], vec![]),
        ] {
            let store = Store::new(&format!("begin-{name}"));
            for (key, value) in &before {
                store.settings.set(key, value).unwrap();
            }
            begin(&store.settings).unwrap();
            let mut expected: Vec<(String, String)> = before.iter().map(|(key, value)| (key.to_string(), value.clone())).collect();
            expected.extend(gets.iter().map(|(key, value)| (key.to_string(), value.to_string())));
            expected.push((BEGUN.into(), "1".into()));
            expected.sort();
            assert_eq!(store.settings.values().into_iter().collect::<Vec<_>>(), expected, "{name}");
            // From here on a level says nothing any more: an older version of the app may save one.
            store.settings.set("activity", "background").unwrap();
            store.settings.set("companion.zebra", &companion(json!("still"))).unwrap();
            let modes = |store: &Store| [KEY, "mode.zebra"].map(|key| store.settings.get(key));
            let had = modes(&store);
            begin(&store.settings).unwrap();
            assert_eq!(modes(&store), had, "{name}: again");
        }
    }

    #[test]
    fn a_start_that_cannot_save_all_of_it_leaves_the_rest_to_the_next_one() {
        let companion = json!({ "activity": "calm" }).to_string();
        for room in 0..4 {
            let store = Store::new(&format!("begin-full-{room}"));
            store.settings.set("activity", "background").unwrap();
            for id in ["bit", "clawd"] {
                store.settings.set(&format!("companion.{id}"), &companion).unwrap();
            }
            store.fill(room);
            assert_eq!(begin(&store.settings), Err(Rejected::Full), "{room}");
            assert_eq!(store.settings.get(BEGUN), None, "{room}");
            for n in 100..110 {
                store.settings.remove(&format!("other.{n}"));
            }
            begin(&store.settings).unwrap();
            assert_eq!([KEY, "mode.bit", "mode.clawd", BEGUN].map(|key| store.settings.get(key).unwrap()), [r#"{"mode":"ambient"}"#, "relaxed", "relaxed", "1"], "{room}");
        }
    }
}
