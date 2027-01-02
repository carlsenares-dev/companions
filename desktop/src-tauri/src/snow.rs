//! Whether it can snow on the screen, and snow for once.
//!
//! When it snows, and all there is to see of it, is the pages' (runtime/weather.js). The app has to know one thing of it: whether there can be
//! snowballs to throw. Only their owner asks when the person last worked, and on a system that can't tell that afterwards somebody
//! has to look all the time (`overlay::watch_input`). `can_be` says so, going by everything that is saved and the clock. It is
//! asked again whenever something it goes by changes, and once a second, since Wild and a shower end by themselves (`follow`).
//!
//! Each mode has a switch for snow of its own. Somebody may want it to snow once all the same (`snow_now`). Then the switch stays
//! off, and beside the shower's time (`weather.started`) it is saved that this one counts, and in which mode (`ONCE`). That is over
//! when its snow has melted, when somebody stops it or asks for another one, and when the screen is in another mode: it is taken out
//! then (`tidy`), so a mode that comes back doesn't bring it back. Where what is saved for the modes isn't in force, nobody here
//! reads it, and one that a later version left stays as it is.

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::modes::{self, Mode, Modes};
use crate::overlay::Overlays;
use crate::panel::Panel;
use crate::settings::{Settings, Values, Writes};

/// The weather's settings (runtime/weather.js): whether it snows, the same in Ambient, and whether there are snowballs.
const KIND: &str = "weather";
const CALM: &str = "weather.calm";
const BALLS: &str = "weather.balls";
/// When the last shower began that somebody asked for, and when somebody stopped the snow: `start` or `start:end`, in ms since 1970.
const STARTED: &str = "weather.started";
/// The shower that counts although Snow is off: `{"started":1798600000000,"mode":"ambient"}`, the time as it is in `STARTED`. Only
/// the app writes it.
pub const ONCE: &str = "weather.once";

/// The modes it snows in until somebody chooses (`snow` in engine/mode-rules.js).
const GIVEN: [Mode; 3] = [Mode::Relaxed, Mode::Lively, Mode::Wild];
/// How long a shower lasts that somebody asked for, how long its snow lies and how long that melts, in minutes (engine/weather/snow-times.js).
const SHOWER: [u64; 3] = [5, 45, 10];
const MINUTE: u64 = 60 * 1000;

pub fn is_about(key: &str) -> bool {
    key == KIND || key.starts_with("weather.")
}

/// Whether there can be snowballs to throw at `now`. `in_force`: whether what is saved for the modes counts (`modes::IN_FORCE`).
pub fn can_be(saved: &Values, now: u64, in_force: bool) -> bool {
    let is = |key: &str, word: &str| saved.get(key).is_some_and(|value| value == word);
    if is(BALLS, "false") {
        return false;
    }
    if !modes::taken(saved, in_force) {
        // By the settings from before, whatever mode the screen is in: the modes bring snow of their own where nobody chose.
        return !is(KIND, "off") || is(CALM, "snow");
    }
    is_on(saved, mode(saved, now)) || is_for_once(saved, now, in_force)
}

fn mode(saved: &Values, now: u64) -> Mode {
    modes::count(saved.get(modes::KEY).map(String::as_str), now).mode
}

/// Snow's switch in that mode.
fn is_on(saved: &Values, mode: Mode) -> bool {
    modes::switched(saved, mode, "snow").unwrap_or_else(|| GIVEN.contains(&mode))
}

/// When the last shower began, and when the snow was stopped; 0 for never.
fn times(saved: &Values) -> (f64, f64) {
    let text = saved.get(STARTED).map_or("", String::as_str);
    let (start, end) = text.split_once(':').unwrap_or((text, "0"));
    let time = |text: &str| text.parse::<f64>().ok().filter(|ms| ms.is_finite() && *ms >= 0.0);
    time(start).zip(time(end)).unwrap_or_default()
}

/// Whether it snows, or lies there, only because somebody wanted it once in the mode that counts.
fn is_for_once(saved: &Values, now: u64, in_force: bool) -> bool {
    let Some(once) = saved.get(ONCE).and_then(|text| serde_json::from_str::<Value>(text).ok()) else { return false };
    let (mode, (started, ended)) = (mode(saved, now), times(saved));
    let lasts = SHOWER.iter().sum::<u64>() * MINUTE;
    modes::taken(saved, in_force)
        && !is_on(saved, mode)
        && once.get("mode").and_then(Value::as_str) == Some(mode.name())
        && once.get("started").and_then(Value::as_f64) == Some(started)
        && started > ended
        // (Further ahead than a moment: the clock was put back meanwhile.)
        && started <= (now + MINUTE) as f64
        && (now as f64) < started + lasts as f64
}

/// Takes out what is saved of a shower for once that is over, and tells it. In the modes' turn (`Modes::in_turn`), so it is gone
/// before the screen can be in that mode again.
fn tidy(settings: &Settings, now: u64, in_force: bool, tell: impl FnOnce(&str, &str)) {
    if settings.look(|saved| is_left(saved, now, in_force)) {
        settings.remove(ONCE);
        tell(ONCE, "");
    }
}

fn is_left(saved: &Values, now: u64, in_force: bool) -> bool {
    in_force && saved.contains_key(ONCE) && !is_for_once(saved, now, in_force)
}

/// The same, once a second. It never waits for its turn, which somebody can have who waits for the disk: then the next look does it.
fn look(settings: &Settings, modes: &Modes, clock: impl Fn() -> u64, in_force: bool, tell: impl FnOnce(&str, &str)) {
    if settings.look(|saved| is_left(saved, clock(), in_force)) {
        modes.in_turn_if_free(|| tidy(settings, clock(), in_force, tell));
    }
}

/// Lets it snow from now on, in the mode that counts: for once where Snow is off in it. What is written is told key by key, the
/// shower's time last, so nobody has that before what goes with it. False, and nothing is written, as long as the settings from
/// before the modes count: then a page asks for a shower itself.
fn ask(settings: &Settings, modes: &Modes, clock: impl FnOnce() -> u64, in_force: bool, mut tell: impl FnMut(&str, &str)) -> Result<bool, String> {
    modes.in_turn(|| {
        let (saved, now) = (settings.values(), clock());
        if !modes::taken(&saved, in_force) {
            return Ok(false);
        }
        let (_, ended) = times(&saved);
        // (Stopped at a time to come: the clock was put back, and that stop says nothing any more, as in runtime/weather.js.)
        let ended = if ended <= (now + 1000) as f64 { ended as u64 } else { 0 };
        let (started, mode) = (now.max(ended + 1), mode(&saved, now));
        let mut writes = Vec::new();
        if !is_on(&saved, mode) {
            writes.push((ONCE, json!({ "started": started, "mode": mode }).to_string()));
        }
        writes.push((STARTED, if ended == 0 { started.to_string() } else { format!("{started}:{ended}") }));
        let together: Writes = writes.iter().map(|(key, value)| (key.to_string(), Some(value.clone()))).collect();
        settings.set_all(&together).map_err(|e| e.to_string())?;
        for (key, value) in &writes {
            tell(key, value);
        }
        Ok(true)
    })
}

// ---------- in the app ----------

/// The app itself changed a setting: every page hears it (no page is called "").
fn tell_all(app: &AppHandle, key: &str, value: &str) {
    app.state::<Overlays>().stored("", key, value);
    app.state::<Panel>().stored("", key, value);
}

/// The overlays look for what has to do with snowballs only while there can be some. What is saved is read under their lock: of two
/// changes at once the later one's answer stays.
pub fn follow(app: &AppHandle) {
    let Some(settings) = app.try_state::<Settings>() else { return };
    app.state::<Overlays>().snow_can_be(|| settings.look(|saved| can_be(saved, modes::clock(), modes::IN_FORCE)));
}

/// The screen is in another mode, or what the modes do changed. Under the modes' turn.
pub fn modes_changed(app: &AppHandle) {
    let Some(settings) = app.try_state::<Settings>() else { return };
    tidy(&settings, modes::clock(), modes::IN_FORCE, |key, value| tell_all(app, key, value));
    follow(app);
}

/// Once a second: what is over by now.
pub fn tick(app: &AppHandle) {
    let Some(settings) = app.try_state::<Settings>() else { return };
    look(&settings, app.state::<Overlays>().modes(), modes::clock, modes::IN_FORCE, |key, value| tell_all(app, key, value));
    follow(app);
}

/// "Snow now", whatever the switch says in the mode that counts. True if it snows from now on.
#[tauri::command]
pub async fn snow_now(window: WebviewWindow) -> Result<bool, String> {
    crate::panel::check(&window)?;
    let app = window.app_handle();
    let done = ask(&app.state::<Settings>(), app.state::<Overlays>().modes(), modes::clock, modes::IN_FORCE, |key, value| tell_all(app, key, value));
    follow(app);
    done
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::path::PathBuf;
    use std::sync::Arc;

    use super::*;
    use crate::modes::{Wish, TAKEN};
    use crate::settings::{Timing, MAX_KEYS};

    /// Any day at noon.
    const NOW: u64 = 1_800_000_000_000;

    fn values(list: &[(&str, &str)]) -> Values {
        list.iter().map(|(key, value)| (key.to_string(), value.to_string())).collect()
    }
    fn screen_in(mode: Mode) -> (&'static str, String) {
        (modes::KEY, json!({ "mode": mode }).to_string())
    }

    #[test]
    fn before_the_modes_count_the_older_settings_say_it_for_all_of_them() {
        for (older, can) in [
            (vec![], true),
            (vec![(KIND, "snow")], true),
            (vec![(KIND, "off")], false),
            (vec![(KIND, "off"), (CALM, "snow")], true),
            (vec![(KIND, "off"), (CALM, "")], false),
            (vec![(KIND, "off"), (CALM, "off")], false),
            (vec![(CALM, "off")], true),
            (vec![(KIND, "hail")], true),
            (vec![(BALLS, "false")], false),
            (vec![(BALLS, "true")], true),
            (vec![(KIND, "off"), (CALM, "snow"), (BALLS, "false")], false),
        ] {
            for mode in Mode::ALL {
                let mut saved = values(&older);
                saved.extend([screen_in(mode)].map(|(key, value)| (key.to_string(), value)));
                // Whatever is saved for the modes says the contrary, and for once it is to snow.
                let switch = json!({ "on": { "snow": !can } }).to_string();
                saved.extend([(format!("modes.{}", mode.name()), switch), (STARTED.to_string(), NOW.to_string())]);
                saved.insert(ONCE.into(), json!({ "started": NOW, "mode": mode }).to_string());
                assert_eq!(can_be(&saved, NOW, true), can, "{older:?} in {mode:?}, nothing taken over");
                saved.insert(TAKEN.into(), "1".into());
                assert_eq!(can_be(&saved, NOW, false), can, "{older:?} in {mode:?}, not in force");
            }
        }
    }

    #[test]
    fn then_each_mode_goes_by_its_own_switch() {
        for mode in Mode::ALL {
            let given = mode != Mode::Ambient;
            let can = |text: Option<&str>, older: &[(&str, &str)]| {
                let mut saved = values(older);
                saved.extend([(modes::KEY.to_string(), screen_in(mode).1), (TAKEN.to_string(), "1".to_string())]);
                saved.extend(text.map(|text| (format!("modes.{}", mode.name()), text.to_string())));
                can_be(&saved, NOW, true)
            };
            assert_eq!(can(None, &[]), given, "{mode:?}");
            for (text, on) in [(r#"{"on":{"snow":true}}"#, true), (r#"{"on":{"snow":false}}"#, false), (r#"{"on":{"fights":false}}"#, given), ("{ half a fi", given)] {
                assert_eq!(can(Some(text), &[]), on, "{mode:?} {text}");
                for older in [&[(KIND, "off"), (CALM, "off")], &[(KIND, "snow"), (CALM, "snow")]] {
                    assert_eq!(can(Some(text), older), on, "{mode:?} {text}, whatever there was before");
                }
                assert!(!can(Some(text), &[(BALLS, "false")]), "nobody throws any, in every mode");
            }
        }
    }

    #[test]
    fn when_wild_ends_the_switch_of_the_next_mode_counts() {
        let end = NOW + 10 * MINUTE;
        let saved = values(&[(TAKEN, "1"), (modes::KEY, &json!({ "mode": "wild", "until": end, "back": "ambient" }).to_string())]);
        assert!(can_be(&saved, end - 1, true) && !can_be(&saved, end, true));
    }

    #[test]
    fn a_shower_for_once_counts_in_its_mode_until_its_snow_has_melted() {
        let counts = |change: &[(&str, &str)], now: u64| {
            let mut saved = values(&[(TAKEN, "1"), (modes::KEY, r#"{"mode":"ambient"}"#), (STARTED, &NOW.to_string())]);
            saved.insert(ONCE.into(), json!({ "started": NOW, "mode": "ambient" }).to_string());
            saved.extend(values(change));
            let once = is_for_once(&saved, now, true);
            assert!(!is_for_once(&saved, now, false) && !is_left(&saved, now, false), "not in force: nobody reads it");
            assert_eq!(is_left(&saved, now, true), !once);
            (once, can_be(&saved, now, true))
        };
        let (yes, no) = ((true, true), (false, false));
        for (minutes, is) in [(0, yes), (4, yes), (50, yes), (59, yes), (60, no), (600, no)] {
            assert_eq!(counts(&[], NOW + minutes * MINUTE), is, "{minutes} minutes later");
        }
        // The clock was put back a little, and by more.
        assert_eq!((counts(&[], NOW - 1000), counts(&[], NOW - 2 * MINUTE)), (yes, no));
        let times = |start: u64, end: u64| format!("{start}:{end}");
        for (key, value, is, why) in [
            (STARTED, times(NOW, NOW - 5), yes, "an earlier snow was stopped"),
            (STARTED, times(NOW, NOW + 5), no, "this one was"),
            (STARTED, times(NOW, NOW), no, "in the same moment"),
            (STARTED, (NOW + 1).to_string(), no, "another one was asked for"),
            (STARTED, String::new(), no, "none was"),
            (STARTED, "soon".into(), no, "no time"),
            (ONCE, json!({ "started": NOW, "mode": "relaxed" }).to_string(), no, "for another mode"),
            (ONCE, json!({ "started": NOW }).to_string(), no, "for none"),
            (ONCE, json!({ "started": NOW.to_string(), "mode": "ambient" }).to_string(), no, "no number"),
            (ONCE, "{ half a fi".into(), no, "not to be read"),
            (ONCE, String::new(), no, "nothing"),
            (modes::KEY, json!({ "mode": "lively" }).to_string(), (false, true), "another mode, with snow of its own"),
            (BALLS, "false".into(), (true, false), "without snowballs"),
            ("modes.ambient", json!({ "on": { "snow": true } }).to_string(), (false, true), "it is switched on by now"),
            ("modes.ambient", json!({ "on": { "snow": false } }).to_string(), yes, "it is switched off"),
        ] {
            assert_eq!(counts(&[(key, &value)], NOW + MINUTE), is, "{why}");
        }
    }

    /// Settings in a folder of their own, the modes, and what was told.
    struct Screen {
        dir: PathBuf,
        settings: Settings,
        modes: Modes,
        told: RefCell<Vec<(String, String)>>,
    }

    impl Screen {
        fn new(name: &str, mode: Mode) -> Screen {
            let dir = std::env::temp_dir().join(format!("companions-snow-test-{}-{name}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            let settings = Settings::open(&dir, Timing::default(), Arc::new(|_| {})).settings;
            let (key, text) = screen_in(mode);
            settings.set(key, &text).unwrap();
            settings.set(TAKEN, "1").unwrap();
            Screen { dir, settings, modes: Modes::default(), told: RefCell::default() }
        }
        fn tell(&self, key: &str, value: &str) {
            self.told.borrow_mut().push((key.into(), value.into()));
        }
        /// What was told since the last time.
        fn hears(&self) -> Vec<(String, String)> {
            self.told.take()
        }
        fn asks(&self, now: u64, in_force: bool) -> Result<bool, String> {
            ask(&self.settings, &self.modes, || now, in_force, |key, value| self.tell(key, value))
        }
        fn goes_to(&self, mode: Mode, now: u64) {
            self.modes.change(&self.settings, Wish::Mode(mode), || now, |_| tidy(&self.settings, now, true, |key, value| self.tell(key, value))).unwrap();
        }
        fn can_be(&self, now: u64) -> bool {
            self.settings.look(|saved| can_be(saved, now, true))
        }
    }

    impl Drop for Screen {
        fn drop(&mut self) {
            self.settings.close();
            let _ = std::fs::remove_dir_all(&self.dir);
        }
    }

    fn once(started: u64, mode: Mode) -> (String, String) {
        (ONCE.into(), json!({ "started": started, "mode": mode }).to_string())
    }
    fn begins(text: impl ToString) -> (String, String) {
        (STARTED.into(), text.to_string())
    }

    #[test]
    fn asked_for_while_snow_is_off_it_is_for_once_until_the_mode_is_left() {
        let screen = Screen::new("once", Mode::Ambient);
        assert!(!screen.can_be(NOW));
        assert_eq!(screen.asks(NOW, true), Ok(true));
        let both = vec![once(NOW, Mode::Ambient), begins(NOW)];
        assert_eq!(screen.hears(), both, "the time comes last");
        for (key, value) in &both {
            assert_eq!(screen.settings.get(key).as_ref(), Some(value));
        }
        assert!(screen.can_be(NOW) && screen.settings.get("modes.ambient").is_none(), "the switch stays as it is");
        // Nothing of it is over yet.
        tidy(&screen.settings, NOW + 59 * MINUTE, true, |_, _| panic!("told"));
        screen.goes_to(Mode::Lively, NOW + MINUTE);
        assert_eq!(screen.hears(), [(ONCE.to_string(), String::new())]);
        assert_eq!(screen.settings.get(ONCE), None);
        screen.goes_to(Mode::Ambient, NOW + 2 * MINUTE);
        assert!(!screen.can_be(NOW + 2 * MINUTE) && screen.hears().is_empty(), "it doesn't come back with its mode");
        // Once more, and nobody does anything about it.
        screen.asks(NOW + 3 * MINUTE, true).unwrap();
        screen.hears();
        tidy(&screen.settings, NOW + 63 * MINUTE, true, |key, value| screen.tell(key, value));
        assert_eq!((screen.hears().len(), screen.settings.get(ONCE)), (1, None));
    }

    #[test]
    fn where_snow_is_on_only_a_shower_begins() {
        let screen = Screen::new("on", Mode::Relaxed);
        assert_eq!(screen.asks(NOW, true), Ok(true));
        assert_eq!(screen.hears(), [begins(NOW)]);
        assert_eq!(screen.settings.get(ONCE), None, "who switches snow off ends it then");
    }

    #[test]
    fn a_stop_from_before_stays_saved_and_this_shower_is_after_it() {
        let screen = Screen::new("stopped", Mode::Ambient);
        for (before, started, text) in [
            (format!("{}:{}", NOW - 500, NOW - 100), NOW, format!("{NOW}:{}", NOW - 100)),
            (format!("{}:{NOW}", NOW - 500), NOW + 1, format!("{}:{NOW}", NOW + 1)),
            (format!("{}:{}", NOW - 500, NOW + 500), NOW + 501, format!("{}:{}", NOW + 501, NOW + 500)),
            (format!("{}:{}", NOW - 500, NOW + 5000), NOW, NOW.to_string()),
            ("soon".into(), NOW, NOW.to_string()),
        ] {
            screen.settings.set(STARTED, &before).unwrap();
            assert_eq!(screen.asks(NOW, true), Ok(true));
            assert_eq!(screen.hears(), [once(started, Mode::Ambient), begins(text)], "{before}");
            assert!(screen.can_be(NOW), "{before}");
        }
    }

    #[test]
    fn nothing_is_written_while_the_older_settings_count_or_where_there_is_no_room() {
        let screen = Screen::new("nothing", Mode::Ambient);
        let before = screen.settings.values();
        assert_eq!(screen.asks(NOW, false), Ok(false));
        assert_eq!(screen.settings.values(), before);
        screen.settings.remove(TAKEN);
        assert_eq!(screen.asks(NOW, true), Ok(false));
        screen.settings.set(TAKEN, "1").unwrap();
        for n in screen.settings.values().len()..MAX_KEYS - 1 {
            screen.settings.set(&format!("other.{n}"), "1").unwrap();
        }
        let before = screen.settings.values();
        assert!(screen.asks(NOW, true).is_err(), "there is room for one of the two");
        assert_eq!(screen.settings.values(), before);
        assert!(screen.hears().is_empty());
    }

    #[test]
    fn what_a_later_version_left_stays_untouched_where_none_of_it_is_in_force() {
        let screen = Screen::new("left", Mode::Ambient);
        screen.asks(NOW, true).unwrap();
        screen.hears();
        let before = screen.settings.values();
        // Its mode goes, and its time, and there are no settings of the modes' own.
        for mode in [Mode::Ambient, Mode::Lively] {
            let (key, text) = screen_in(mode);
            screen.settings.set(key, &text).unwrap();
            for now in [NOW, NOW + 600 * MINUTE] {
                tidy(&screen.settings, now, false, |_, _| panic!("told"));
                look(&screen.settings, &screen.modes, || now, false, |_, _| panic!("told"));
            }
        }
        for key in [ONCE, STARTED] {
            assert_eq!(screen.settings.get(key).as_ref(), before.get(key), "{key}");
        }
        // In force, but not taken over: it is over like any other that doesn't count.
        screen.settings.remove(TAKEN);
        look(&screen.settings, &screen.modes, || NOW, true, |key, value| screen.tell(key, value));
        assert_eq!(screen.hears(), [(ONCE.to_string(), String::new())]);
        assert!(screen.settings.get(ONCE).is_none() && screen.settings.get(STARTED).is_some());
    }

    #[test]
    fn whatever_ends_it_takes_it_out_and_it_does_not_come_back() {
        let on = json!({ "on": { "snow": true } }).to_string();
        // What somebody saves meanwhile, and when it is looked at next.
        let ends: [(&str, Option<(&str, String)>, u64); 5] = [
            ("its snow has melted", None, NOW + 60 * MINUTE),
            ("it was stopped", Some((STARTED, format!("{NOW}:{}", NOW + MINUTE))), NOW + MINUTE),
            ("a page asked for another shower", Some((STARTED, (NOW + MINUTE).to_string())), NOW + MINUTE),
            ("Snow is switched on", Some(("modes.ambient", on)), NOW + MINUTE),
            ("the clock was put back", None, NOW - 2 * MINUTE),
        ];
        for (n, (why, saved, now)) in ends.into_iter().enumerate() {
            let screen = Screen::new(&format!("ends-{n}"), Mode::Ambient);
            screen.asks(NOW, true).unwrap();
            screen.hears();
            look(&screen.settings, &screen.modes, || NOW, true, |_, _| panic!("told before {why}"));
            if let Some((key, text)) = &saved {
                screen.settings.set(key, text).unwrap();
            }
            look(&screen.settings, &screen.modes, || now, true, |key, value| screen.tell(key, value));
            assert_eq!(screen.hears(), [(ONCE.to_string(), String::new())], "{why}");
            assert_eq!(screen.settings.get(ONCE), None, "{why}");
            // By the time it had, and in its mode once more.
            screen.goes_to(Mode::Relaxed, NOW);
            screen.goes_to(Mode::Ambient, NOW);
            assert!(!screen.settings.look(|saved| is_for_once(saved, NOW, true)) && screen.hears().is_empty(), "{why}");
        }
    }

    #[test]
    fn both_parts_of_it_are_in_the_same_file_and_count_after_a_restart() {
        let screen = Screen::new("restart", Mode::Ambient);
        screen.asks(NOW, true).unwrap();
        screen.settings.flush().unwrap();
        let again = Settings::open(&screen.dir, Timing::default(), Arc::new(|_| {})).settings;
        assert!(again.look(|saved| is_for_once(saved, NOW + MINUTE, true) && can_be(saved, NOW + MINUTE, true)));
        assert!(again.look(|saved| !is_left(saved, NOW + MINUTE, true) && is_left(saved, NOW + 60 * MINUTE, true)));
        again.close();
    }

    #[test]
    fn the_look_once_a_second_leaves_it_for_the_next_while_somebody_saves() {
        let screen = Screen::new("look", Mode::Ambient);
        screen.asks(NOW, true).unwrap();
        let (modes, settings, told) = (&screen.modes, &screen.settings, std::sync::Mutex::new(Vec::new()));
        let looks = || look(settings, modes, || NOW + 60 * MINUTE, true, |key, _| told.lock().unwrap().push(key.to_string()));
        let (sent, looked) = std::sync::mpsc::channel();
        std::thread::scope(|scope| {
            modes.in_turn(|| {
                scope.spawn(move || {
                    looks();
                    sent.send(()).unwrap();
                });
                assert_eq!(looked.recv_timeout(std::time::Duration::from_secs(10)), Ok(()), "it goes on");
            });
        });
        assert!(settings.get(ONCE).is_some() && told.lock().unwrap().is_empty());
        looks();
        assert_eq!((settings.get(ONCE), told.into_inner().unwrap()), (None, vec![ONCE.to_string()]));
    }

    #[test]
    fn only_the_weathers_settings_are_about_it() {
        for key in [KIND, CALM, BALLS, STARTED, ONCE, "weather.often"] {
            assert!(is_about(key), "{key}");
        }
        for key in ["weathered", "mode", "modes.ambient", "desktop.size"] {
            assert!(!is_about(key), "{key}");
        }
    }
}
