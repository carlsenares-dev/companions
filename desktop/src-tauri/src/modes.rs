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
//!
//! What a person changed about the modes themselves is under `modes.` (`SAVED`). For the app these are texts: a page reads them,
//! works out the new ones (engine/saved-modes.js), and has all it changes saved together (`change_modes`), or nothing of it.
//! It says what it worked from, so a change that came in between is never written over. These take turns with the changes
//! of the screen's mode, and every page hears them in their order. Whoever changes what Wild does while it runs is trying it out:
//! its half an hour starts anew with that, in the same write.
//!
//! None of it counts before it is taken over from the settings there were until then (`TAKEN`), which a page does, once. The app
//! itself goes by it for the snow (`snow.rs`). In a version where it isn't in force (`IN_FORCE`) these texts are kept, and that is all.
//!
//! Whoever saves waits for the disk while it is their turn. So the app's look once a second, which a lot depends on, never waits for
//! its turn: what it can't do now it does a second later (`Modes::look`).

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, TryLockError};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Serialize, Serializer};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::settings::{check_key, short, Commit, Rejected, SavedModes, Settings, Values, Why, Writes, MAX_KEYS, MAX_VALUE};

/// The setting: `{"mode":"wild","until":1798600000000,"back":"lively"}`. `until` (ms since 1970) and `back` are there only
/// for Wild, and Wild without `until` stays. Only the app writes it (`settings::NATIVE_ONLY`).
pub const KEY: &str = "mode";
/// The settings from before there were modes were looked at (`begin`). Only the app writes it.
pub const BEGUN: &str = "desktop.modesBegun";
/// With a companion's id: its own mode.
pub const OWN: &str = "mode.";
/// What a person changed about the modes: with a mode's name what it does, with `of.` and a companion's id what that one does in
/// each, with `all` what everybody does. Values this version can't read stay as they are. Only `change_modes` writes them.
pub const SAVED: &str = "modes.";
/// What a companion does in each mode, with its id.
pub const OF: &str = "modes.of.";
/// It is there: what is under `SAVED` counts. Not there: the settings from before do.
pub const TAKEN: &str = "modes.taken";
/// Whether any of that counts in this version. Off, the settings from before do, whatever is saved. The pages say the same
/// (`MODES_IN_FORCE` in engine/saved-modes.js): desktop/tests/kinds.test.mjs.
pub const IN_FORCE: bool = false;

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

/// Whether what is saved for the modes counts, and not the settings from before.
pub fn taken(saved: &Values, in_force: bool) -> bool {
    in_force && saved.contains_key(TAKEN)
}

/// Whether what has this name is switched on or off in `mode` (`{"on":{"snow":false}}` under `modes.<mode>`). None: nobody
/// chose, or it can't be read.
pub fn switched(saved: &Values, mode: Mode, name: &str) -> Option<bool> {
    let all = fields(saved.get(&format!("{SAVED}{}", mode.name())).map(String::as_str));
    all.get("on")?.get(name)?.as_bool()
}

/// The saved text with Wild's half an hour starting at `now`. None unless Wild counts and ends by itself.
fn anew(saved: Option<&str>, now: u64) -> Option<String> {
    count(saved, now).until?;
    let mut fields = fields(saved);
    fields.insert("until".into(), json!(now + WILD_FOR));
    Some(Value::Object(fields).to_string())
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

/// What a page wants saved together (`change_modes`).
#[derive(Debug, Default)]
pub struct Ask {
    /// The mode it is about, or none. For Wild its time starts anew.
    pub of: Option<String>,
    /// What it worked from: each key's value, or none where there was no such key. Also keys it only read, of any kind.
    pub was: Writes,
    /// The new values, or none for a key that goes. Each of them has to be in `was`, too.
    pub now: Writes,
    /// With the number the page has (`SavedModes`): refused if anything under `modes.` changed since.
    pub rev: Option<u64>,
}

impl Ask {
    /// More than there can ever be in the settings.
    fn is_too_large(&self) -> bool {
        [&self.was, &self.now].into_iter().any(|texts| texts.len() > MAX_KEYS || texts.values().flatten().any(|text| text.len() > MAX_VALUE))
    }

    /// Refuses what no page of ours means: a key nothing can be saved under, other settings than the modes', or a value without
    /// what it was.
    fn check(&self) -> Result<(), String> {
        for key in self.was.keys().chain(self.now.keys()) {
            check_key(key).map_err(|e| format!("{}: {e}", short(key)))?;
        }
        for key in self.now.keys() {
            if !key.starts_with(SAVED) {
                return Err(format!("{}: this isn't saved with the modes", short(key)));
            }
            if !self.was.contains_key(key) {
                return Err(format!("{}: what it was is missing", short(key)));
            }
        }
        Ok(())
    }

    /// What is to be saved at `time`, if everything it was worked out from is what is `saved` now. Wild's time is left alone where
    /// what is saved for the modes isn't `in_force`: nobody is trying out anything then.
    fn writes(&self, saved: &Values, rev: u64, time: u64, in_force: bool) -> Result<Writes, Why> {
        let newest = self.rev.is_none_or(|known| known == rev);
        if !newest || self.was.iter().any(|(key, was)| saved.get(key) != was.as_ref()) {
            return Err(Why::Conflict);
        }
        let mut writes = self.now.clone();
        let changes = writes.iter().any(|(key, value)| saved.get(key) != value.as_ref());
        if in_force && changes && self.of.as_deref() == Some(Mode::Wild.name()) {
            if let Some(text) = anew(saved.get(KEY).map(String::as_str), time) {
                writes.insert(KEY.into(), Some(text));
            }
        }
        Ok(writes)
    }
}

/// What everybody hears of a change.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum News<'a> {
    /// Another mode counts, or the same one until another time.
    Mode(Changed),
    /// What is saved for the modes: all of it.
    Saved(&'a SavedModes),
}

/// What the page gets for it: whether the change counts, why not, and everything saved under `modes.` then. With `Why::Readonly`
/// it counts, but only until the app ends.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Answer {
    pub ok: bool,
    pub why: Option<Why>,
    #[serde(flatten)]
    pub saved: SavedModes,
}

/// The order of the changes, and how many there were.
#[derive(Default)]
pub struct Modes {
    /// Whoever changes it, or what is saved for the modes. Nobody who only reads takes this.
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

    /// Nobody changes the mode, or what is saved for the modes, until `what` is done.
    pub fn in_turn<T>(&self, what: impl FnOnce() -> T) -> T {
        let _turn = self.turn.lock().unwrap_or_else(|e| e.into_inner());
        what()
    }

    /// The same, but it never waits: none, and nothing is done, while it is somebody else's turn. They may be waiting for the disk.
    pub fn in_turn_if_free<T>(&self, what: impl FnOnce() -> T) -> Option<T> {
        let _turn = match self.turn.try_lock() {
            Ok(turn) => turn,
            Err(TryLockError::Poisoned(e)) => e.into_inner(),
            Err(TryLockError::WouldBlock) => return None,
        };
        Some(what())
    }

    /// Ends Wild if its time is up. Not while it is somebody else's turn: then the next look does. Whether it was done.
    pub fn look(&self, settings: &Settings, clock: impl FnOnce() -> u64, tell: impl FnOnce(Changed)) -> bool {
        self.in_turn_if_free(|| self.change_at(settings, Wish::Over, clock(), tell)).is_some()
    }

    /// Does what `wish` says and tells it, or refuses, and nothing is changed then. Answers with what counts now, also
    /// when that is what counted before. (`clock` is read once it is this change's turn: that can have taken a while.)
    pub fn change(&self, settings: &Settings, wish: Wish, clock: impl FnOnce() -> u64, tell: impl FnOnce(Changed)) -> Result<Told, String> {
        self.in_turn(|| self.change_at(settings, wish, clock(), tell))
    }

    /// The same, in its turn.
    fn change_at(&self, settings: &Settings, wish: Wish, now: u64, tell: impl FnOnce(Changed)) -> Result<Told, String> {
        let saved = settings.get(KEY);
        let next = after(saved.as_deref(), wish, now)?;
        if next != fields(saved.as_deref()) {
            // (Only kept in memory here: nobody waits for the disk.)
            settings.set(KEY, &Value::Object(next).to_string()).map_err(|e| e.to_string())?;
            tell(self.changed(settings, now, wish == Wish::Over));
        }
        Ok(self.at(settings, now))
    }

    /// Another mode is saved: the next number, and what the pages get.
    fn changed(&self, settings: &Settings, now: u64, gently: bool) -> Changed {
        self.rev.fetch_add(1, Ordering::SeqCst);
        Changed { now: self.at(settings, now), gently }
    }

    /// Saves what a page changed about the modes and tells it, or refuses, and nothing is changed then. Waits for the disk, but for
    /// what is too large nobody waits. `in_force`: whether what is saved for the modes counts (`IN_FORCE`).
    pub fn save(&self, settings: &Settings, ask: &Ask, clock: impl Fn() -> u64, in_force: bool, tell: impl FnMut(News<'_>)) -> Result<Answer, String> {
        if ask.is_too_large() {
            return Ok(Answer { ok: false, why: Some(Why::Full), saved: settings.for_page().1 });
        }
        ask.check()?;
        Ok(self.in_turn(|| self.save_at(settings, ask, clock, in_force, tell)))
    }

    /// The same, in its turn.
    fn save_at(&self, settings: &Settings, ask: &Ask, clock: impl Fn() -> u64, in_force: bool, mut tell: impl FnMut(News<'_>)) -> Answer {
        // Wild's time is up and nobody has noticed yet: then it is over, whatever becomes of this. So nothing starts it again,
        // and a clock that is put back doesn't either.
        let _ = self.change_at(settings, Wish::Over, clock(), |changed| tell(News::Mode(changed)));
        // (The time once more: until then somebody else may have been writing the file.)
        let mut now = 0;
        let Commit { done, modes: saved } = settings.commit(|saved, rev| {
            now = clock();
            ask.writes(saved, rev, now, in_force)
        });
        let changed: &[String] = done.as_deref().unwrap_or_default();
        if !changed.is_empty() {
            tell(News::Saved(&saved));
        }
        if changed.iter().any(|key| key == KEY) {
            tell(News::Mode(self.changed(settings, now, false)));
        }
        // It ran out while this waited.
        let _ = self.change_at(settings, Wish::Over, now, |changed| tell(News::Mode(changed)));
        let only_here = !changed.is_empty() && !settings.saves();
        let why = done.err().or(only_here.then_some(Why::Readonly));
        Answer { ok: matches!(why, None | Some(Why::Readonly)), why, saved }
    }
}

/// Every page hears it, in its turn, and what the app does itself goes by it. `by`: who wanted it, for the debug log.
fn tell_all(app: &AppHandle, news: News<'_>, by: &str) {
    let (overlays, panel) = (app.state::<Overlays>(), app.state::<Panel>());
    match news {
        News::Mode(changed) => {
            overlays.mode_changed(changed);
            panel.mode_changed(changed);
            let State { mode, until, back, .. } = changed.now.state;
            overlays.logger()(json!({ "kind": "mode", "mode": mode, "until": until, "back": back, "by": by }));
        }
        News::Saved(saved) => {
            overlays.modes_saved(saved);
            panel.modes_saved(saved);
        }
    }
    crate::snow::modes_changed(app);
}

/// Changes the mode for everybody. `by`: who wants it, for the debug log.
pub fn change(app: &AppHandle, wish: Wish, by: &str) -> Result<Told, String> {
    let settings = app.try_state::<Settings>().ok_or("the settings aren't open yet")?;
    let done = app.state::<Overlays>().modes().change(&settings, wish, clock, |changed| tell_all(app, News::Mode(changed), by));
    // Also when nothing changed, or it was refused: the item that was clicked has switched its tick by itself.
    crate::tray::write_again(app);
    done
}

/// Once a second, and first of all when the computer wakes: whether Wild is over, and whether the tray has to say another
/// number of minutes. Nothing here waits for the disk, or for somebody who does.
pub fn tick(app: &AppHandle) {
    let Some(settings) = app.try_state::<Settings>() else { return };
    let (saved, now) = (settings.get(KEY), clock());
    if is_over(saved.as_deref(), now) {
        if app.state::<Overlays>().modes().look(&settings, clock, |changed| tell_all(app, News::Mode(changed), "time")) {
            crate::tray::write_again(app);
        }
    } else {
        crate::tray::count_down(app, count(saved.as_deref(), now).until.map(|until| minutes(until, now)));
    }
    crate::snow::tick(app);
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

/// What a person changed about the modes: all of `now` is saved, or nothing. Answers with `Answer`, once it is on the disk;
/// every page gets the same as an event, the asking one too.
#[tauri::command]
pub async fn change_modes(window: WebviewWindow, of: Option<String>, was: Writes, now: Writes, rev: Option<u64>) -> Result<Answer, String> {
    crate::panel::check(&window)?;
    let app = window.app_handle().clone();
    // Off the threads the pages' commands share: saving waits for the disk.
    tauri::async_runtime::spawn_blocking(move || save(&app, &Ask { of, was, now, rev })).await.map_err(|e| e.to_string())?
}

fn save(app: &AppHandle, ask: &Ask) -> Result<Answer, String> {
    let (settings, overlays) = (app.state::<Settings>(), app.state::<Overlays>());
    let answer = overlays.modes().save(&settings, ask, clock, IN_FORCE, |news| tell_all(app, news, "settings"))?;
    overlays.logger()(json!({ "kind": "modes", "asked": ask.now.len(), "why": answer.why, "saved": answer.saved.is.len(), "rev": answer.saved.rev }));
    Ok(answer)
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
    use crate::settings::Timing;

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
            self.modes.change(&self.store.settings, wish, || NOW + at * MINUTE, |changed| self.told.borrow_mut().push(changed))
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
                        modes.change(settings, Wish::Mode(mode), || NOW, |changed| told.lock().unwrap().push(changed.now)).unwrap();
                    }
                });
            }
        });
        let told = told.into_inner().unwrap();
        assert_eq!(told.last(), Some(&screen.modes.at(settings, NOW)));
        assert_eq!(told.iter().map(|told| told.rev).collect::<Vec<_>>(), (1..=told.len() as u64).collect::<Vec<_>>());
    }

    // ---------- what is changed about the modes ----------

    fn texts(list: &[(&str, Option<&str>)]) -> Writes {
        list.iter().map(|(key, value)| (key.to_string(), value.map(str::to_owned))).collect()
    }

    /// The key `key` was `was` and is to be `now`.
    fn one(key: &str, was: Option<&str>, now: Option<&str>) -> Ask {
        Ask { was: texts(&[(key, was)]), now: texts(&[(key, now)]), ..Ask::default() }
    }

    impl Screen {
        /// What the page gets for `ask`. What was told of it is the same, and it was told only if something changed.
        #[track_caller]
        fn saves(&self, ask: &Ask) -> Answer {
            let (before, mut told) = (self.store.settings.for_page().1, Vec::new());
            let answer = self.modes.save(&self.store.settings, ask, || NOW, true, |news| {
                let News::Saved(saved) = news else { panic!("{news:?}") };
                told.push(saved.clone());
            }).unwrap();
            let now = self.store.settings.for_page().1;
            assert_eq!(answer.saved, now, "the answer says what is saved");
            assert_eq!(told, if now == before { vec![] } else { vec![now.clone()] }, "and everybody hears the same, if it is new");
            assert_eq!(now.rev, before.rev + u64::from(now.is != before.is));
            assert!(answer.ok || now == before, "nothing changed by a refusal");
            answer
        }
    }

    #[test]
    fn two_pages_change_what_they_see_and_neither_writes_over_the_other() {
        let screen = Screen::new("two-pages");
        let why = |ask: Ask| {
            let Answer { ok, why, .. } = screen.saves(&ask);
            assert_eq!(ok, why.is_none());
            why
        };
        // Different keys, both worked out from nothing: both stay.
        assert_eq!(why(one("modes.ambient", None, Some("1"))), None);
        assert_eq!(why(one("modes.of.bit", None, Some("1"))), None);
        // The same one: the second sees in the answer what it didn't know.
        assert_eq!(why(one("modes.ambient", Some("1"), Some("2"))), None);
        let late = screen.saves(&one("modes.ambient", Some("1"), Some("3")));
        assert_eq!((late.ok, late.why, late.saved.is["modes.ambient"].as_str()), (false, Some(Why::Conflict), "2"));
        for outdated in [one("modes.of.bit", None, Some("2")), one("modes.wild", Some("1"), None), one("modes.ambient", Some("1"), Some("2"))] {
            assert_eq!(why(outdated), Some(Why::Conflict));
        }
        // All or nothing.
        let both = Ask { was: texts(&[("modes.of.bit", Some("1")), ("modes.ambient", Some("1"))]), now: texts(&[("modes.of.bit", Some("2")), ("modes.ambient", Some("2"))]), ..Ask::default() };
        assert_eq!(why(both), Some(Why::Conflict));
        assert_eq!(screen.store.settings.get("modes.of.bit").as_deref(), Some("1"));
        // With the page's number: refused after any change since, and nothing else.
        let rev = screen.store.settings.for_page().1.rev;
        for (known, refusal) in [(rev - 1, Some(Why::Conflict)), (rev + 1, Some(Why::Conflict)), (rev, None), (rev, Some(Why::Conflict))] {
            assert_eq!(why(Ask { rev: Some(known), ..one("modes.lively", None, Some("1")) }), refusal, "{known}");
        }
        // Nothing to change is no change.
        assert_eq!(why(one("modes.ambient", Some("2"), Some("2"))), None);
        assert_eq!(why(Ask::default()), None);
        // Gone again.
        assert_eq!(why(one("modes.ambient", Some("2"), None)), None);
        assert_eq!(screen.store.settings.get("modes.ambient"), None);
    }

    #[test]
    fn what_a_page_only_read_is_compared_and_never_written() {
        let screen = Screen::new("only-read");
        let settings = &screen.store.settings;
        settings.set("activity", "calm").unwrap();
        settings.set(KEY, r#"{"mode":"ambient"}"#).unwrap();
        let ask = |activity: Option<&str>| Ask {
            was: texts(&[("activity", activity), (KEY, Some(r#"{"mode":"ambient"}"#)), ("weather", None), ("modes.taken", None)]),
            now: texts(&[("modes.taken", Some("1"))]), rev: Some(0), of: None,
        };
        assert_eq!(screen.saves(&ask(None)).why, Some(Why::Conflict));
        assert_eq!(screen.saves(&ask(Some("lively"))).why, Some(Why::Conflict));
        assert!(screen.saves(&ask(Some("calm"))).ok);
        assert_eq!([settings.get("activity").unwrap(), settings.get(KEY).unwrap()], ["calm", r#"{"mode":"ambient"}"#]);
    }

    #[test]
    fn what_this_version_cannot_read_stays_as_it_is() {
        let screen = Screen::new("unreadable");
        let strange = [("modes.ambient", "{ half a fi"), ("modes.dreamy", r#"{"on":{"glow":true}}"#), ("modes.of.nobody", "[1e400]"), ("modes.own-1", "")];
        for (key, text) in strange {
            screen.store.settings.set(key, text).unwrap();
        }
        assert!(screen.saves(&one("modes.wild", None, Some(r#"{"on":{"fights":false},"later":5}"#))).ok);
        let answer = screen.saves(&one("modes.ambient", Some("{ half a fi"), Some("{}")));
        let is: Vec<_> = answer.saved.is.iter().map(|(key, text)| (key.as_str(), text.as_str())).collect();
        assert_eq!(is, [("modes.ambient", "{}"), strange[1], strange[2], strange[3], ("modes.wild", r#"{"on":{"fights":false},"later":5}"#)]);
    }

    #[test]
    fn what_cannot_be_saved_is_refused_with_the_reason() {
        let screen = Screen::new("refused");
        let settings = &screen.store.settings;
        assert!(screen.saves(&one("modes.ambient", None, Some("1"))).ok);
        assert_eq!(screen.saves(&one("modes.wild", None, Some(&"x".repeat(MAX_VALUE + 1)))).why, Some(Why::Full));
        crate::settings::block_writes(&screen.store.dir, true);
        let failed = screen.saves(&one("modes.ambient", Some("1"), Some("2")));
        assert_eq!((failed.ok, failed.why), (false, Some(Why::Failed)));
        crate::settings::block_writes(&screen.store.dir, false);
        assert!(screen.saves(&one("modes.ambient", Some("1"), Some("2"))).ok, "it was never anything else");
        // What no page of ours asks for: no answer at all.
        for (ask, why) in [
            (one("activity", None, Some("calm")), "another setting"),
            (one(KEY, None, Some("{}")), "the screen's mode"),
            (one("mode.bit", None, Some("still")), "a companion's own mode"),
            (one(&format!("modes.of.{}", "x".repeat(200)), None, Some("{}")), "a key nobody could save"),
            (Ask { was: texts(&[("x".repeat(200).as_str(), None)]), ..Ask::default() }, "nor could it have been one before"),
            (Ask { now: texts(&[("modes.wild", Some("{}"))]), ..Ask::default() }, "without what it was"),
        ] {
            let before = settings.values();
            assert!(screen.modes.save(settings, &ask, || NOW, true, |_| panic!("told")).is_err(), "{why}");
            assert_eq!(settings.values(), before, "{why}");
        }
    }

    #[test]
    fn what_is_too_large_is_refused_before_it_has_to_wait_for_its_turn() {
        let screen = Screen::new("too-large");
        let (modes, settings) = (&screen.modes, &screen.store.settings);
        assert!(screen.saves(&one("modes.ambient", None, Some("1"))).ok);
        let keys = |count: usize| (0..count).map(|n| (format!("modes.of.{n}"), None)).collect::<Writes>();
        let long = |more: usize| "x".repeat(MAX_VALUE + more);
        let too_large = [
            Ask { was: keys(MAX_KEYS + 1), ..Ask::default() },
            Ask { was: keys(MAX_KEYS + 1), now: keys(MAX_KEYS + 1), ..Ask::default() },
            one("modes.ambient", Some(&long(1)), Some("2")),
            one("modes.ambient", Some("1"), Some(&long(1))),
        ];
        for ask in &too_large {
            let (sent, answered) = std::sync::mpsc::channel();
            std::thread::scope(|scope| {
                modes.in_turn(|| {
                    scope.spawn(move || sent.send(modes.save(settings, ask, || NOW, true, |_| panic!("told")).unwrap()).unwrap());
                    let answer = answered.recv_timeout(std::time::Duration::from_secs(10)).expect("it waits for its turn");
                    assert_eq!((answer.ok, answer.why, answer.saved), (false, Some(Why::Full), settings.for_page().1));
                });
            });
        }
        // As much as there can be is looked at.
        assert_eq!(screen.saves(&Ask { was: keys(MAX_KEYS), now: keys(MAX_KEYS), ..Ask::default() }).why, None);
        assert_eq!(screen.saves(&one("modes.ambient", Some(&long(0)), Some("2"))).why, Some(Why::Conflict));
        assert!(screen.saves(&one("modes.ambient", Some("1"), Some(&long(0)))).ok);
    }

    #[test]
    fn of_two_changes_at_once_both_stay_or_one_hears_of_the_other() {
        for round in 0..20 {
            let screen = Screen::new(&format!("race-{round}"));
            assert!(screen.saves(&one("modes.all", None, Some("0"))).ok);
            let (modes, settings, begin) = (&screen.modes, &screen.store.settings, &std::sync::Barrier::new(2));
            // Both worked out from the same: `keys` are what each of them changes.
            let race = |keys: [&'static str; 2], was: Option<&'static str>| {
                std::thread::scope(|scope| {
                    let each = [(keys[0], "a"), (keys[1], "b")].map(|(key, text)| {
                        scope.spawn(move || {
                            begin.wait();
                            modes.save(settings, &one(key, was, Some(text)), || NOW, true, |_| {}).unwrap()
                        })
                    });
                    each.map(|one| one.join().unwrap())
                })
            };
            let both = race(["modes.of.bit", "modes.of.clippy"], None);
            assert!(both.iter().all(|answer| answer.ok), "{both:?}");
            assert_eq!((settings.get("modes.of.bit").as_deref(), settings.get("modes.of.clippy").as_deref()), (Some("a"), Some("b")));
            let [a, b] = race(["modes.all", "modes.all"], Some("0"));
            let (first, late, text) = if a.ok { (a, b, "a") } else { (b, a, "b") };
            assert_eq!((first.ok, late.ok, late.why), (true, false, Some(Why::Conflict)));
            assert_eq!(late.saved, first.saved, "what it was refused by");
            assert_eq!((late.saved.is["modes.all"].as_str(), late.saved.rev), (text, 4));
            assert_eq!(settings.for_page().1, late.saved);
        }
    }

    #[test]
    fn in_a_run_that_saves_nothing_a_change_counts_and_the_answer_says_so() {
        let screen = Screen::new("readonly");
        screen.store.settings.close();
        let newer = r#"{ "version": 2 }"#;
        std::fs::create_dir_all(&screen.store.dir).unwrap();
        std::fs::write(screen.store.dir.join(crate::settings::FILE), newer).unwrap();
        let screen = Screen { store: Store { dir: screen.store.dir.clone(), settings: Settings::open(&screen.store.dir, Timing::default(), Arc::new(|_| {})).settings }, ..Screen::new("readonly-2") };
        let answer = screen.saves(&one("modes.ambient", None, Some("1")));
        assert_eq!((answer.ok, answer.why, answer.saved.rev), (true, Some(Why::Readonly), 1));
        assert_eq!(screen.saves(&one("modes.ambient", None, Some("2"))).why, Some(Why::Conflict));
        assert_eq!(screen.saves(&one("modes.ambient", Some("1"), Some("1"))).why, None, "nothing that could be lost");
        assert_eq!(std::fs::read_to_string(screen.store.dir.join(crate::settings::FILE)).unwrap(), newer);
    }

    #[test]
    fn the_page_gets_the_answer_as_one_flat_object() {
        let screen = Screen::new("answer");
        let answer = screen.saves(&one("modes.ambient", None, Some("{}")));
        assert_eq!(serde_json::to_value(&answer).unwrap(), json!({ "ok": true, "why": null, "is": { "modes.ambient": "{}" }, "rev": 1 }));
        for (why, word) in [(Why::Conflict, "conflict"), (Why::Full, "full"), (Why::Readonly, "readonly"), (Why::Failed, "failed")] {
            assert_eq!(json!(why), json!(word));
        }
        let panel = Panel::default();
        let heard = panel.listen();
        panel.modes_saved(&answer.saved);
        assert_eq!(heard.lock().unwrap()[0], json!({ "type": "modes", "is": { "modes.ambient": "{}" }, "rev": 1 }));
    }

    #[test]
    fn many_changes_at_once_are_told_in_their_order_and_none_is_lost() {
        let screen = Screen::new("save-at-once");
        let (settings, told) = (&screen.store.settings, Mutex::new(Vec::new()));
        const ROUNDS: usize = 20;
        std::thread::scope(|scope| {
            for who in ["a", "b", "c"] {
                let (modes, told) = (&screen.modes, &told);
                scope.spawn(move || {
                    let mut is = settings.for_page().1.is;
                    for _ in 0..ROUNDS {
                        // As a page does it: after a refusal once more, on what is there now.
                        loop {
                            let was = is.get("modes.all").cloned();
                            let now = was.clone().unwrap_or_default() + who;
                            let answer = modes.save(settings, &one("modes.all", was.as_deref(), Some(&now)), || NOW, true, |news| {
                                let News::Saved(saved) = news else { panic!("{news:?}") };
                                told.lock().unwrap().push(saved.clone());
                            }).unwrap();
                            is = answer.saved.is;
                            if answer.ok {
                                break;
                            }
                            assert_eq!(answer.why, Some(Why::Conflict));
                        }
                    }
                });
            }
        });
        let (told, last) = (told.into_inner().unwrap(), settings.for_page().1);
        assert_eq!(told.iter().map(|told| told.rev).collect::<Vec<_>>(), (1..=3 * ROUNDS as u64).collect::<Vec<_>>());
        assert_eq!(told.last(), Some(&last));
        for who in ["a", "b", "c"] {
            assert_eq!(last.is["modes.all"].matches(who).count(), ROUNDS, "{who}");
        }
    }

    impl Screen {
        /// What Wild does changes, for a page that says it is about the mode `of`, `at` so many minutes: the answer, and what was told,
        /// in its order (None: what is saved for the modes).
        fn tries_out(&self, of: Option<&str>, now: &str, at: u64) -> (Answer, Vec<Option<Changed>>) {
            self.tries_out_by(of, now, || NOW + at * MINUTE, true)
        }
        fn tries_out_by(&self, of: Option<&str>, now: &str, clock: impl Fn() -> u64, in_force: bool) -> (Answer, Vec<Option<Changed>>) {
            let was = self.store.settings.get("modes.wild");
            let ask = Ask { of: of.map(str::to_owned), ..one("modes.wild", was.as_deref(), Some(now)) };
            let mut told = Vec::new();
            let answer = self.modes.save(&self.store.settings, &ask, clock, in_force, |news| {
                told.push(match news {
                    News::Mode(changed) => Some(changed),
                    News::Saved(_) => None,
                });
            });
            (answer.unwrap(), told)
        }
        fn now(&self, at: u64) -> Told {
            self.modes.at(&self.store.settings, NOW + at * MINUTE)
        }
    }

    #[test]
    fn a_change_of_what_wild_does_starts_its_time_anew_in_the_same_write() {
        let screen = Screen::new("anew");
        screen.does(Wish::Mode(Mode::Relaxed), 0, true);
        assert_eq!(screen.tries_out(Some("wild"), "1", 1).1, [None], "another mode counts");
        assert_eq!(screen.now(1).state, plain(Mode::Relaxed));
        screen.does(Wish::Mode(Mode::Wild), 10, true);
        for (of, text, at, ends, why) in [
            (None, "2", 12, 40, "it isn't about a mode"),
            (Some("ambient"), "3", 13, 40, "it is about another one"),
            (Some("wild"), "3", 14, 40, "nothing is another"),
            (Some("wild"), "4", 15, 45, "five minutes later"),
            (Some("wild"), "5", 44, 74, "in its last minute"),
        ] {
            let (rev, is) = (screen.now(at).rev, screen.store.settings.get("modes.wild"));
            let (answer, told) = screen.tries_out(of, text, at);
            let (now, began) = (screen.now(at), ends == at + 30);
            assert!(answer.ok && answer.why.is_none(), "{why}");
            assert_eq!(now, Told { state: wild(Some(NOW + ends * MINUTE), Mode::Relaxed), rev: rev + u64::from(began) }, "{why}");
            let expected = match (is.as_deref() == Some(text), began) {
                (true, _) => vec![],
                (false, false) => vec![None],
                (false, true) => vec![None, Some(Changed { now, gently: false })],
            };
            assert_eq!(told, expected, "{why}");
            if began {
                // (The file, right after the answer.)
                let file = std::fs::read_to_string(screen.store.dir.join(crate::settings::FILE)).unwrap();
                let values = &serde_json::from_str::<Value>(&file).unwrap()["values"];
                assert_eq!((values["modes.wild"].as_str(), values[KEY].as_str()), (Some(text), screen.store.settings.get(KEY).as_deref()));
            }
        }
        // Refused, or not written: its time goes on.
        let outdated = Ask { of: Some("wild".into()), ..one("modes.wild", Some("1"), Some("6")) };
        assert_eq!(screen.modes.save(&screen.store.settings, &outdated, || NOW + 50 * MINUTE, true, |_| panic!("told")).unwrap().why, Some(Why::Conflict));
        crate::settings::block_writes(&screen.store.dir, true);
        let (answer, told) = screen.tries_out(Some("wild"), "6", 50);
        assert_eq!((answer.why, told), (Some(Why::Failed), vec![]));
        crate::settings::block_writes(&screen.store.dir, false);
        assert_eq!(screen.now(50).state, wild(Some(NOW + 74 * MINUTE), Mode::Relaxed));
        // One that stays has no time.
        screen.does(Wish::Stay(true), 60, true);
        assert_eq!(screen.tries_out(Some("wild"), "7", 61).1, [None]);
        assert_eq!(screen.now(61).state, wild(None, Mode::Relaxed));
    }

    #[test]
    fn wild_that_ran_out_before_the_change_had_its_turn_stays_over() {
        let screen = Screen::new("over-first");
        let settings = &screen.store.settings;
        screen.does(Wish::Mode(Mode::Relaxed), 0, true);
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        settings.flush().unwrap();
        // Nobody has noticed yet, and nothing can be written just now.
        crate::settings::block_writes(&screen.store.dir, true);
        let (answer, told) = screen.tries_out(Some("wild"), "1", 30);
        assert_eq!(answer.why, Some(Why::Failed));
        assert_eq!(told, [Some(Changed { now: Told { state: plain(Mode::Relaxed), rev: 3 }, gently: true })]);
        // The clock is put back into its half an hour.
        assert_eq!(screen.now(10), Told { state: plain(Mode::Relaxed), rev: 3 });
        crate::settings::block_writes(&screen.store.dir, false);
        let (answer, told) = screen.tries_out(Some("wild"), "1", 10);
        assert!(answer.ok && told == [None], "the change counts, and Wild doesn't come back");
        assert_eq!(screen.now(10), Told { state: plain(Mode::Relaxed), rev: 3 });
        // Nor at the next start.
        let again = Settings::open(&screen.store.dir, Timing::default(), Arc::new(|_| {})).settings;
        assert_eq!((again.get(KEY), again.get("modes.wild").as_deref()), (settings.get(KEY), Some("1")));
        assert_eq!(count(again.get(KEY).as_deref(), NOW + 10 * MINUTE), plain(Mode::Relaxed));
    }

    #[test]
    fn wild_that_runs_out_while_a_change_waits_for_the_disk_is_over_and_not_begun_anew() {
        let screen = Screen::new("over-meanwhile");
        screen.does(Wish::Mode(Mode::Relaxed), 0, true);
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        // Its turn comes in Wild's last minute. Then somebody else writes the file for two.
        let reads = std::cell::Cell::new(0);
        let clock = || {
            reads.set(reads.get() + 1);
            NOW + if reads.get() == 1 { 29 * MINUTE } else { 31 * MINUTE }
        };
        let (answer, told) = screen.tries_out_by(Some("wild"), "1", clock, true);
        assert!(answer.ok && screen.store.settings.get("modes.wild").as_deref() == Some("1"));
        let now = Told { state: plain(Mode::Relaxed), rev: 3 };
        assert_eq!(told, [None, Some(Changed { now, gently: true })]);
        assert_eq!(screen.now(10), now, "also by a clock that is put back");
    }

    #[test]
    fn a_change_leaves_wilds_time_alone_where_none_of_it_is_in_force() {
        let screen = Screen::new("not-in-force");
        screen.does(Wish::Mode(Mode::Relaxed), 0, true);
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        let (answer, told) = screen.tries_out_by(Some("wild"), "1", || NOW + 10 * MINUTE, false);
        assert!(answer.ok && screen.store.settings.get("modes.wild").as_deref() == Some("1"));
        assert_eq!(told, [None], "the text is saved, and that is all");
        assert_eq!(screen.now(10), Told { state: wild(Some(NOW + 30 * MINUTE), Mode::Relaxed), rev: 2 });
    }

    #[test]
    fn the_look_once_a_second_never_waits_for_somebody_who_saves() {
        let screen = Screen::new("look");
        screen.does(Wish::Mode(Mode::Relaxed), 0, true);
        screen.does(Wish::Mode(Mode::Wild), 0, true);
        let (modes, settings, told) = (&screen.modes, &screen.store.settings, Mutex::new(Vec::new()));
        let look = |at: u64| modes.look(settings, || NOW + at * MINUTE, |changed| told.lock().unwrap().push(changed));
        let (sent, looked) = std::sync::mpsc::channel();
        std::thread::scope(|scope| {
            modes.in_turn(|| {
                scope.spawn(move || sent.send(look(30)).unwrap());
                assert_eq!(looked.recv_timeout(std::time::Duration::from_secs(10)), Ok(false), "it isn't its turn, and it goes on");
            });
        });
        assert_eq!(screen.now(0).state.mode, Mode::Wild, "nothing was done");
        // A second later. And one that looks while Wild has time left ends nothing.
        assert!(look(29) && told.lock().unwrap().is_empty());
        assert!(look(30) && look(31));
        let now = Told { state: plain(Mode::Relaxed), rev: 3 };
        assert_eq!(*told.lock().unwrap(), [Changed { now, gently: true }]);
        assert_eq!(screen.now(0), now);
    }

    #[test]
    fn a_change_goes_by_the_time_at_which_its_turn_comes() {
        let screen = Screen::new("turn");
        let (modes, settings, time) = (&screen.modes, &screen.store.settings, AtomicU64::new(NOW));
        std::thread::scope(|scope| {
            modes.in_turn(|| {
                scope.spawn(|| modes.change(settings, Wish::Mode(Mode::Wild), || time.load(Ordering::SeqCst), |_| {}).unwrap());
                std::thread::sleep(std::time::Duration::from_millis(50));
                time.store(NOW + 5 * MINUTE, Ordering::SeqCst);
            });
        });
        assert_eq!(screen.now(5).state.until, Some(NOW + 35 * MINUTE));
    }

    #[test]
    fn the_switches_of_a_mode_are_read_only_where_they_can_be() {
        for (text, is) in [
            (None, None),
            (Some(r#"{"on":{"snow":true}}"#), Some(true)),
            (Some(r#"{"on":{"snow":false,"fights":true},"its":{"size":3}}"#), Some(false)),
            (Some(r#"{"on":{"fights":true}}"#), None),
            (Some(r#"{"on":{"snow":"rarely"}}"#), None),
            (Some(r#"{"on":[]}"#), None),
            (Some(r#"{"snow":true}"#), None),
            (Some("[]"), None),
            (Some("{ half a fi"), None),
        ] {
            let saved: Values = text.map(|text| ("modes.ambient".to_string(), text.to_string())).into_iter().collect();
            assert_eq!(switched(&saved, Mode::Ambient, "snow"), is, "{text:?}");
            assert_eq!(switched(&saved, Mode::Wild, "snow"), None);
        }
        for (key, in_force, counts) in [(TAKEN, true, true), (TAKEN, false, false), ("modes.ambient", true, false)] {
            assert_eq!(taken(&Values::from([(key.to_string(), "1".to_string())]), in_force), counts, "{key}");
        }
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
