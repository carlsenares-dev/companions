//! What the app promises about the screen's mode (desktop/README.md, The modes): which one counts at a given time, what becomes of it when
//! somebody chooses, lets Wild stay or its half an hour is over, two choices at once, and what the activity levels from before turn into.
//! The clock is the tests' own.

use crate::{
    made::Made,
    modes::{self, Changed, Mode, Modes, State, Wish},
    settings::{Rejected, Settings, Timing, MAX_KEYS, MAX_VALUE},
};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Barrier, Mutex,
    },
    time::{Duration, UNIX_EPOCH},
};

const SECOND: u64 = 1000;
const MINUTE: u64 = 60 * SECOND;
const HOUR: u64 = 60 * MINUTE;
const YEAR: u64 = 365 * 24 * HOUR;
/// How long Wild lasts, and the furthest ahead its end can be.
const WILD_LASTS: u64 = 30 * MINUTE;
const FURTHEST: u64 = 31 * MINUTE;
/// The time at which most of this happens.
const T: u64 = 1_800_000_000_000;
const PLAIN: [Mode; 3] = [Mode::Ambient, Mode::Relaxed, Mode::Lively];
const NOBODY_CHOSE: State = State { mode: Mode::Lively, until: None, back: None, chosen: false };

fn plain(mode: Mode) -> State {
    State { mode, until: None, back: None, chosen: true }
}
fn wild(until: Option<u64>, back: Mode) -> State {
    State { mode: Mode::Wild, until, back: Some(back), chosen: true }
}
fn count(text: impl ToString, now: u64) -> State {
    modes::count(Some(&text.to_string()), now)
}

/// What the pages heard: the state, its number, and whether everybody may finish.
type Heard = (State, u64, bool);

/// The app's settings in a folder of their own, and everything that was told about the mode.
struct Screen {
    root: PathBuf,
    settings: Settings,
    modes: Modes,
    heard: Mutex<Vec<Heard>>,
}

impl Screen {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let root = std::env::temp_dir().join(format!("companions-modes-outside-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        // (Nothing is written to the disk by itself while a test runs.)
        let never = Duration::from_secs(3600);
        let settings = Settings::open(&root, Timing { quiet: never, at_most: never, retry: never }, Arc::new(|_| {})).settings;
        Self { root, settings, modes: Modes::default(), heard: Mutex::default() }
    }

    /// With these settings from before.
    fn with(values: &[(&str, &str)]) -> Self {
        let screen = Self::new();
        for (key, value) in values {
            screen.settings.set(key, value).unwrap();
        }
        screen
    }

    /// With this text saved as the mode.
    fn saved(text: impl ToString) -> Self {
        Self::with(&[("mode", text.to_string().as_str())])
    }

    fn text(&self) -> Option<String> {
        self.settings.get("mode")
    }
    fn json(&self) -> Value {
        serde_json::from_str(&self.text().expect("a mode is saved")).expect("what is saved is JSON")
    }
    fn counts(&self, now: u64) -> State {
        modes::count(self.text().as_deref(), now)
    }
    /// The number of the last change.
    fn rev(&self) -> u64 {
        self.modes.now(&self.settings).rev
    }

    fn wish(&self, wish: Wish, now: u64) -> Result<(State, u64), String> {
        let tell = |changed: Changed| self.heard.lock().unwrap().push((changed.now.state, changed.now.rev, changed.gently));
        self.modes.change(&self.settings, wish, || now, tell).map(|told| (told.state, told.rev))
    }

    /// Something is asked for and not refused: what the pages heard of it, or none if nothing has changed.
    fn takes(&self, wish: Wish, now: u64) -> Option<Heard> {
        let before = self.heard.lock().unwrap().len();
        let (state, rev) = self.wish(wish, now).unwrap_or_else(|why| panic!("refused: {why}"));
        assert_eq!((state, rev), (self.counts(now), self.rev()), "the answer is what counts now, with its number");
        let heard = self.heard.lock().unwrap();
        assert!(heard.len() <= before + 1, "one change is told once");
        let last = heard.get(before).copied();
        if let Some((told, number, _)) = last {
            assert_eq!((told, number), (state, rev), "the pages hear what the answer says");
        }
        last
    }

    /// Something is asked for and refused: nothing is another anywhere, and nobody hears of it.
    fn refuses(&self, wish: Wish, now: u64) {
        let state = || (self.text(), self.rev(), self.heard.lock().unwrap().len());
        let before = state();
        assert!(self.wish(wish, now).is_err(), "it has to be refused");
        assert_eq!(state(), before);
    }

    /// The app looks whether Wild is over: what the pages heard then.
    fn looks(&self, now: u64) -> Option<(State, bool)> {
        let before = self.heard.lock().unwrap().len();
        let _ = self.wish(Wish::Over, now);
        let heard = self.heard.lock().unwrap();
        assert!(heard.len() <= before + 1, "one end is told once");
        heard.get(before).map(|&(state, _, gently)| (state, gently))
    }
}

impl Drop for Screen {
    fn drop(&mut self) {
        self.settings.close();
        let _ = fs::remove_dir_all(&self.root);
    }
}

// ---------- the names ----------

#[test]
fn the_keys_and_words_are_those_that_older_and_newer_apps_have_in_common() {
    assert_eq!([modes::KEY, modes::BEGUN, modes::OWN], ["mode", "desktop.modesBegun", "mode."]);
    let names: Vec<_> = Mode::ALL.iter().map(|mode| mode.name()).collect();
    assert_eq!(names, ["ambient", "relaxed", "lively", "wild"]);
    for mode in Mode::ALL.iter() {
        assert_eq!(Mode::named(mode.name()).as_ref(), Some(mode));
    }
    for word in ["", "still", "Wild", " wild", "normal", "background"] {
        assert_eq!(Mode::named(word), None, "{word:?}");
    }
}

#[test]
fn a_page_can_write_neither_the_mode_nor_the_marker_but_a_companions_own_mode() {
    let screen = Screen::new();
    for key in ["mode", "desktop.modesBegun"] {
        assert_eq!(screen.settings.set_from_page(key, "1"), Err(Rejected::NativeOnly), "{key}");
        assert_eq!(screen.settings.get(key), None);
    }
    assert_eq!(screen.settings.set_from_page("mode.bit", "ambient"), Ok(true));
}

// ---------- which mode counts ----------

#[test]
fn with_nothing_saved_it_is_lively_and_nobody_has_chosen() {
    for now in [0, T, u64::MAX] {
        assert_eq!(modes::count(None, now), NOBODY_CHOSE);
    }
}

#[test]
fn a_saved_mode_counts_at_any_time_and_an_end_that_is_there_without_wild_means_nothing() {
    for mode in PLAIN {
        for now in [0, T, T + YEAR] {
            assert_eq!(count(json!({ "mode": mode.name() }), now), plain(mode));
            assert_eq!(count(json!({ "mode": mode.name(), "until": T + MINUTE, "back": "ambient" }), now), plain(mode));
        }
    }
}

#[test]
fn a_text_that_cannot_be_read_or_a_mode_nobody_here_knows_is_lively_and_was_chosen() {
    let unreadable = ["", " ", "wild", "\"wild\"", "null", "42", "true", "[]", "[\"wild\"]", "{", "{}", "{\"mode\":\"wild\"", "{\"mode\":}", "\u{0}"];
    let unknown = [json!({ "mode": "dreamy" }), json!({ "mode": "Wild" }), json!({ "mode": "still" }), json!({ "mode": "" }), json!({ "mode": 3 }), json!({ "mode": null }),
        json!({ "mode": ["wild"] }), json!({ "back": "ambient" }), json!({ "mode": "dreamy", "until": T + MINUTE, "back": "ambient" })];
    for text in unreadable.map(String::from).into_iter().chain(unknown.iter().map(Value::to_string)) {
        assert_eq!(count(&text, T), plain(Mode::Lively), "{text}");
    }
}

#[test]
fn wild_is_there_until_the_very_millisecond_it_ends() {
    for back in PLAIN {
        let text = json!({ "mode": "wild", "until": T, "back": back.name() });
        for now in [T - WILD_LASTS, T - MINUTE, T - 1] {
            assert_eq!(count(&text, now), wild(Some(T), back), "{} ms before", T - now);
        }
        for now in [T, T + 1, T + HOUR, T + YEAR, u64::MAX] {
            assert_eq!(count(&text, now), plain(back), "{} ms after", now - T);
        }
    }
}

#[test]
fn an_end_more_than_31_minutes_ahead_is_a_clock_that_was_put_back_and_wild_is_over() {
    for back in PLAIN {
        let text = json!({ "mode": "wild", "until": T, "back": back.name() });
        for now in [T - FURTHEST + 1, T - FURTHEST] {
            assert_eq!(count(&text, now), wild(Some(T), back), "{} ms ahead", T - now);
        }
        for now in [T - FURTHEST - 1, T - HOUR, T - YEAR, 0] {
            assert_eq!(count(&text, now), plain(back), "{} ms ahead", T - now);
        }
    }
    assert_eq!(count(json!({ "mode": "wild", "until": u64::MAX, "back": "ambient" }), 0), plain(Mode::Ambient));
}

#[test]
fn an_end_that_is_no_number_is_over() {
    for until in [json!("soon"), json!(""), json!((T + MINUTE).to_string()), json!(true), json!([T + MINUTE]), json!({ "at": T + MINUTE })] {
        assert_eq!(count(json!({ "mode": "wild", "until": until, "back": "relaxed" }), T), plain(Mode::Relaxed), "{until}");
    }
    // Numbers no clock shows are long over, or much too far ahead.
    for until in ["-1", "0", "0.5", "1e300", "123456789012345678901234567890"] {
        assert_eq!(count(format!(r#"{{"mode":"wild","until":{until},"back":"relaxed"}}"#), T), plain(Mode::Relaxed), "{until}");
    }
}

#[test]
fn wild_without_an_end_stays() {
    let text = json!({ "mode": "wild", "back": "relaxed" });
    for now in [0, T, T + YEAR, u64::MAX] {
        assert_eq!(count(&text, now), wild(None, Mode::Relaxed));
    }
    let bare = count(json!({ "mode": "wild" }), T);
    assert_eq!((bare.mode, bare.until, bare.chosen), (Mode::Wild, None, true));
}

#[test]
fn wild_gives_way_to_lively_where_it_is_not_said_or_not_known_what_comes_after_it() {
    let missing = json!({ "mode": "wild", "until": T });
    let odd = [json!("wild"), json!("dreamy"), json!("still"), json!("Ambient"), json!(""), json!(null), json!(2), json!(["ambient"])];
    for text in odd.map(|back| json!({ "mode": "wild", "until": T, "back": back })).iter().chain([&missing]) {
        assert_eq!(count(text, T), plain(Mode::Lively), "{text}");
        let still_on = count(text, T - 1);
        assert_eq!((still_on.mode, still_on.until), (Mode::Wild, Some(T)), "{text}");
        assert_ne!(still_on.back, Some(Mode::Wild), "nobody is told that Wild comes after Wild: {text}");
    }
}

#[test]
fn the_minutes_that_are_left_are_rounded_up_and_never_fewer_than_one() {
    for (left, minutes) in [(WILD_LASTS, 30), (WILD_LASTS - 1, 30), (29 * MINUTE + 1, 30), (29 * MINUTE, 29), (2 * MINUTE, 2), (MINUTE + 1, 2), (MINUTE, 1), (MINUTE - 1, 1), (1, 1), (0, 1)] {
        assert_eq!(modes::minutes(T + left, T), minutes, "{left} ms");
    }
    assert_eq!(modes::minutes(T, T + HOUR), 1, "an end nobody has noticed yet");
}

// ---------- choosing ----------

#[test]
fn a_first_choice_of_the_mode_that_counts_already_is_a_change_and_the_second_is_none() {
    let screen = Screen::new();
    let first = screen.rev();
    assert_eq!(screen.modes.now(&screen.settings).state, NOBODY_CHOSE);
    let (state, rev, gently) = screen.takes(Wish::Mode(Mode::Lively), T).expect("the pages hear that somebody has chosen");
    assert_eq!((state, gently), (plain(Mode::Lively), false));
    assert!(rev > first);
    assert_eq!(screen.json()["mode"], "lively");
    assert_eq!(screen.takes(Wish::Mode(Mode::Lively), T + 1), None);
    assert_eq!(screen.rev(), rev);
    assert_eq!(screen.modes.now(&screen.settings).state, plain(Mode::Lively));
}

#[test]
fn wild_chosen_from_any_mode_lasts_half_an_hour_and_then_gives_way_to_that_mode_gently() {
    for before in [None, Some(Mode::Ambient), Some(Mode::Relaxed), Some(Mode::Lively)] {
        let screen = Screen::new();
        if let Some(mode) = before {
            screen.takes(Wish::Mode(mode), T - HOUR);
        }
        let back = before.unwrap_or(Mode::Lively);
        let (state, rev, gently) = screen.takes(Wish::Mode(Mode::Wild), T).expect("a change");
        assert_eq!((state, gently), (wild(Some(T + WILD_LASTS), back), false));
        assert_eq!(screen.json(), json!({ "mode": "wild", "until": T + WILD_LASTS, "back": back.name() }));
        for now in [T, T + MINUTE, T + WILD_LASTS - 1] {
            assert_eq!(screen.looks(now), None, "{} ms before the end", T + WILD_LASTS - now);
        }
        assert_eq!(screen.rev(), rev);
        // Whoever chose Wild has chosen: that stays.
        assert_eq!(screen.looks(T + WILD_LASTS), Some((plain(back), true)));
        assert!(screen.rev() > rev);
        assert_eq!(screen.json(), json!({ "mode": back.name() }), "saved as a plain mode");
        assert_eq!(screen.looks(T + WILD_LASTS + 1), None, "it ends once");
    }
}

#[test]
fn wild_chosen_again_does_not_start_its_time_again() {
    let screen = Screen::new();
    screen.takes(Wish::Mode(Mode::Relaxed), T);
    screen.takes(Wish::Mode(Mode::Wild), T);
    for now in [T, T + 10 * MINUTE, T + WILD_LASTS - 1] {
        assert_eq!(screen.takes(Wish::Mode(Mode::Wild), now), None);
        assert_eq!(screen.counts(now), wild(Some(T + WILD_LASTS), Mode::Relaxed));
    }
    assert_eq!(screen.looks(T + WILD_LASTS), Some((plain(Mode::Relaxed), true)));
}

#[test]
fn another_mode_chosen_while_wild_counts_ends_it_and_nothing_of_it_is_left() {
    for stays in [false, true] {
        for mode in PLAIN {
            let screen = Screen::new();
            screen.takes(Wish::Mode(Mode::Ambient), T);
            screen.takes(Wish::Mode(Mode::Wild), T);
            if stays {
                screen.takes(Wish::Stay(true), T);
            }
            let (state, _, gently) = screen.takes(Wish::Mode(mode), T + MINUTE).expect("a change");
            assert_eq!((state, gently), (plain(mode), false), "a person chose it");
            assert_eq!(screen.json(), json!({ "mode": mode.name() }));
            assert_eq!(screen.looks(T + HOUR), None, "no old end comes later");
        }
    }
}

#[test]
fn every_change_has_a_higher_number_than_the_one_before() {
    let screen = Screen::new();
    let mut last = screen.rev();
    for (n, wish) in [Wish::Mode(Mode::Lively), Wish::Mode(Mode::Wild), Wish::Stay(true), Wish::Stay(false), Wish::Mode(Mode::Ambient), Wish::Mode(Mode::Relaxed)].into_iter().enumerate() {
        let (_, rev, _) = screen.takes(wish, T + n as u64 * MINUTE).expect("a change");
        assert!(rev > last, "the change {n}: {rev} after {last}");
        last = rev;
    }
}

// ---------- staying ----------

#[test]
fn wild_that_stays_has_no_end_and_still_knows_what_came_before() {
    let screen = Screen::new();
    screen.takes(Wish::Mode(Mode::Ambient), T);
    screen.takes(Wish::Mode(Mode::Wild), T);
    let (state, _, gently) = screen.takes(Wish::Stay(true), T + MINUTE).expect("a change");
    assert_eq!((state, gently), (wild(None, Mode::Ambient), false));
    assert_eq!(screen.json(), json!({ "mode": "wild", "back": "ambient" }));
    for now in [T + WILD_LASTS, T + YEAR, T - YEAR] {
        assert_eq!(screen.looks(now), None);
        assert_eq!(screen.takes(Wish::Mode(Mode::Wild), now), None, "Wild again gives it no end");
        assert_eq!(screen.takes(Wish::Stay(true), now), None);
    }
    // Switched off a year later: half an hour from then on.
    let off = T + YEAR;
    let (state, _, gently) = screen.takes(Wish::Stay(false), off).expect("a change");
    assert_eq!((state, gently), (wild(Some(off + WILD_LASTS), Mode::Ambient), false));
    assert_eq!(screen.looks(off + WILD_LASTS - 1), None);
    assert_eq!(screen.looks(off + WILD_LASTS), Some((plain(Mode::Ambient), true)));
}

#[test]
fn wild_that_stays_and_does_not_know_what_came_before_gives_way_to_lively() {
    for text in [json!({ "mode": "wild" }), json!({ "mode": "wild", "back": "wild" }), json!({ "mode": "wild", "back": "dreamy" })] {
        let screen = Screen::saved(&text);
        screen.takes(Wish::Stay(false), T).expect("a change");
        assert_eq!(screen.looks(T + WILD_LASTS), Some((plain(Mode::Lively), true)), "{text}");
    }
}

#[test]
fn staying_is_refused_while_there_is_no_wild() {
    let ended = json!({ "mode": "wild", "until": T, "back": "relaxed" }).to_string();
    let plain = PLAIN.map(|mode| json!({ "mode": mode.name() }).to_string());
    for on in [true, false] {
        Screen::new().refuses(Wish::Stay(on), T);
        for text in plain.iter().chain([&ended]) {
            Screen::saved(text).refuses(Wish::Stay(on), T);
        }
    }
}

// ---------- the clock ----------

#[test]
fn a_computer_that_slept_through_the_end_is_back_at_the_first_look() {
    for asleep in [WILD_LASTS, WILD_LASTS + 1, 8 * HOUR, YEAR] {
        let screen = Screen::new();
        screen.takes(Wish::Mode(Mode::Relaxed), T);
        screen.takes(Wish::Mode(Mode::Wild), T);
        assert_eq!(screen.looks(T + asleep), Some((plain(Mode::Relaxed), true)));
    }
}

#[test]
fn a_clock_put_back_ends_wild_only_once_its_end_is_more_than_31_minutes_ahead() {
    let screen = Screen::new();
    screen.takes(Wish::Mode(Mode::Ambient), T);
    screen.takes(Wish::Mode(Mode::Wild), T);
    assert_eq!(screen.looks(T - MINUTE), None);
    assert_eq!(screen.counts(T - MINUTE), wild(Some(T + WILD_LASTS), Mode::Ambient));
    assert_eq!(screen.looks(T - MINUTE - 1), Some((plain(Mode::Ambient), true)));
    // Put right again, it doesn't come back.
    assert_eq!(screen.looks(T + MINUTE), None);
    assert_eq!(screen.counts(T + MINUTE), plain(Mode::Ambient));
}

#[test]
fn wild_chosen_after_an_end_nobody_noticed_begins_anew_and_knows_the_mode_before_it() {
    let screen = Screen::new();
    screen.takes(Wish::Mode(Mode::Relaxed), T);
    screen.takes(Wish::Mode(Mode::Wild), T);
    let (state, _, gently) = screen.takes(Wish::Mode(Mode::Wild), T + HOUR).expect("the time begins again");
    assert_eq!((state, gently), (wild(Some(T + HOUR + WILD_LASTS), Mode::Relaxed), false));
}

#[test]
fn whatever_is_chosen_after_an_end_nobody_noticed_the_pages_have_heard_of_what_is_saved() {
    for chosen in PLAIN {
        let screen = Screen::new();
        screen.takes(Wish::Mode(Mode::Relaxed), T);
        screen.takes(Wish::Mode(Mode::Wild), T);
        screen.takes(Wish::Mode(chosen), T + HOUR);
        screen.looks(T + HOUR + SECOND);
        let &(state, rev, _) = screen.heard.lock().unwrap().last().unwrap();
        assert_eq!((state, rev), (plain(chosen), screen.rev()), "no page is left in Wild");
        assert_eq!(screen.json(), json!({ "mode": chosen.name() }));
    }
}

#[test]
fn looking_changes_nothing_where_there_is_no_wild_whatever_is_saved() {
    let texts = ["{\"mode\":\"relaxed\"}", "{\"mode\":\"dreamy\",\"until\":5,\"back\":\"ambient\"}", "{\"mode\":\"wild\"}", "not json", ""];
    for text in texts {
        let screen = Screen::saved(text);
        let state = screen.modes.now(&screen.settings).state;
        assert_eq!(state, count(text, T));
        assert_eq!(screen.looks(T), None, "{text}");
        assert_eq!(screen.text().as_deref(), Some(text), "it stays as it is until somebody chooses");
    }
    let screen = Screen::new();
    assert_eq!(screen.looks(T), None);
    assert_eq!(screen.text(), None);
}

// ---------- what is saved ----------

#[test]
fn a_choice_takes_the_place_of_a_text_nobody_could_use_also_when_lively_counted_already() {
    for text in ["not json", "", "[]", "{\"mode\":\"dreamy\"}", "{\"mode\":7}"] {
        for mode in PLAIN {
            let screen = Screen::saved(text);
            screen.takes(Wish::Mode(mode), T);
            assert_eq!(screen.json()["mode"], mode.name(), "{text}");
            assert_eq!(screen.counts(T), plain(mode));
        }
    }
}

#[test]
fn fields_it_does_not_know_are_kept_through_every_change() {
    for first in ["relaxed", "dreamy"] {
        let more = json!({ "own": { "name": "Evening", "pace": [1, 2.5, null] }, "since": "today" });
        let mut text = more.clone();
        text["mode"] = json!(first);
        let screen = Screen::saved(&text);
        let kept = |what: &str| {
            let now = screen.json();
            assert_eq!([&now["own"], &now["since"]], [&more["own"], &more["since"]], "{what}");
        };
        screen.takes(Wish::Mode(Mode::Wild), T);
        kept("Wild");
        screen.takes(Wish::Stay(true), T);
        kept("it stays");
        screen.takes(Wish::Stay(false), T);
        kept("it does not");
        screen.looks(T + WILD_LASTS).expect("it ends");
        kept("the end");
        screen.takes(Wish::Mode(Mode::Ambient), T + HOUR);
        kept("another one");
        let mut last = more.clone();
        last["mode"] = json!("ambient");
        assert_eq!(screen.json(), last, "and nothing else is left");
    }
}

/// So many other settings that there is room for `room` more.
fn fill(settings: &Settings, room: usize) {
    for n in settings.values().len()..MAX_KEYS - room {
        settings.set(&format!("other.{n}"), "1").unwrap();
    }
}

#[test]
fn a_choice_that_cannot_be_saved_because_there_are_too_many_settings_changes_nothing() {
    let screen = Screen::new();
    fill(&screen.settings, 0);
    for mode in [Mode::Lively, Mode::Ambient, Mode::Wild] {
        screen.refuses(Wish::Mode(mode), T);
        assert_eq!(screen.modes.now(&screen.settings).state, NOBODY_CHOSE);
    }
    // One that is saved already can always be another.
    let screen = Screen::saved(json!({ "mode": "ambient" }));
    fill(&screen.settings, 0);
    screen.takes(Wish::Mode(Mode::Wild), T).expect("a change");
    assert_eq!(screen.looks(T + WILD_LASTS), Some((plain(Mode::Ambient), true)));
}

#[test]
fn a_choice_that_cannot_be_saved_because_the_text_gets_too_long_changes_nothing() {
    let bare = json!({ "mode": "lively", "note": "" }).to_string().len();
    let screen = Screen::saved(json!({ "mode": "lively", "note": "x".repeat(MAX_VALUE - bare) }));
    assert_eq!(screen.text().unwrap().len(), MAX_VALUE);
    screen.refuses(Wish::Mode(Mode::Wild), T);
    assert_eq!(screen.modes.now(&screen.settings).state, plain(Mode::Lively));
}

// ---------- two at once ----------

static TRAY: [fn() -> Wish; 4] = [|| Wish::Mode(Mode::Wild), || Wish::Mode(Mode::Ambient), || Wish::Mode(Mode::Lively), || Wish::Stay(true)];
static WINDOW: [fn() -> Wish; 5] = [|| Wish::Mode(Mode::Relaxed), || Wish::Mode(Mode::Wild), || Wish::Stay(true), || Wish::Stay(false), || Wish::Mode(Mode::Ambient)];

#[test]
fn of_two_who_choose_at_once_the_last_that_was_told_is_what_is_saved_and_has_the_highest_number() {
    for _ in 0..25 {
        let screen = Screen::new();
        let (first, start, answers) = (screen.rev(), Barrier::new(2), Mutex::new(Vec::new()));
        std::thread::scope(|scope| {
            for wishes in [&TRAY[..], &WINDOW[..]] {
                let (screen, start, answers) = (&screen, &start, &answers);
                scope.spawn(move || {
                    start.wait();
                    for n in 0..30 {
                        // (To stay is refused when the other one has just ended Wild.)
                        if let Ok(answer) = screen.wish(wishes[n % wishes.len()](), T) {
                            answers.lock().unwrap().push(answer);
                        }
                    }
                });
            }
        });
        let heard = screen.heard.lock().unwrap().clone();
        assert!(heard.windows(2).all(|two| two[0].1 < two[1].1), "told in the order of their numbers, each number once: {heard:?}");
        let &(state, rev, _) = heard.last().unwrap();
        assert_eq!((state, rev), (screen.counts(T), screen.rev()));
        for (state, rev) in answers.into_inner().unwrap() {
            match heard.iter().find(|told| told.1 == rev) {
                Some(told) => assert_eq!(told.0, state, "the answer {rev} says what was told under that number"),
                None => assert_eq!(rev, first, "an answer from before the first change"),
            }
        }
    }
}

// ---------- the activity levels from before ----------

/// Every word that was a level, and what the mode is then.
const LEVELS: [(&str, Mode); 5] = [("lively", Mode::Lively), ("normal", Mode::Lively), ("calm", Mode::Relaxed), ("chill", Mode::Ambient), ("background", Mode::Ambient)];
/// Those that were none.
const NO_LEVELS: [&str; 7] = ["", "null", "wild", "ambient", "Calm", " calm", "sleepy"];

fn own(activity: Value) -> String {
    json!({ "skin": "gold", "activity": activity, "does": { "think": false } }).to_string()
}

#[test]
fn the_screens_old_level_becomes_its_mode_and_no_level_becomes_nothing() {
    for (word, mode) in LEVELS {
        let screen = Screen::with(&[("activity", word)]);
        assert_eq!(modes::begin(&screen.settings), Ok(()));
        assert_eq!(screen.counts(T), plain(mode), "{word}");
        assert_eq!(screen.json(), json!({ "mode": mode.name() }));
    }
    // (Still was never a level of the screen.)
    for word in NO_LEVELS.into_iter().chain(["still"]) {
        let screen = Screen::with(&[("activity", word)]);
        assert_eq!(modes::begin(&screen.settings), Ok(()));
        assert_eq!(screen.text(), None, "{word:?}");
        assert_eq!(screen.counts(T), NOBODY_CHOSE);
    }
}

#[test]
fn a_companions_old_level_becomes_its_own_mode_and_no_level_becomes_nothing() {
    let mut old: Vec<(String, String, Option<&str>)> = Vec::new();
    for (word, mode) in LEVELS {
        old.push((format!("is-{word}"), own(json!(word)), Some(mode.name())));
    }
    old.push(("is-still".into(), own(json!("still")), Some("still")));
    old.push(("my-000000000001".into(), own(json!("calm")), Some("relaxed")));
    for (n, word) in NO_LEVELS.into_iter().enumerate() {
        old.push((format!("none-{n}"), own(json!(word)), None));
    }
    for (n, odd) in [json!(null), json!(1), json!(true), json!(["calm"]), json!({ "level": "calm" })].into_iter().enumerate() {
        old.push((format!("odd-{n}"), own(odd), None));
    }
    for (n, text) in ["", "calm", "\"calm\"", "null", "[]", "{", "{}", "{\"skin\":\"gold\"}", "{\"activity\":\"calm\"", "[{\"activity\":\"calm\"}]"].into_iter().enumerate() {
        old.push((format!("text-{n}"), text.into(), None));
    }
    let screen = Screen::new();
    for (id, text, _) in &old {
        screen.settings.set(&format!("companion.{id}"), text).unwrap();
    }
    assert_eq!(modes::begin(&screen.settings), Ok(()));
    for (id, text, mode) in &old {
        assert_eq!(screen.settings.get(&format!("mode.{id}")).as_deref(), *mode, "{id}: {text}");
    }
    assert_eq!(screen.text(), None, "a companion's level is not the screen's");
}

/// The settings without those that are new with the modes.
fn from_before(settings: &Settings) -> BTreeMap<String, String> {
    settings.values().into_iter().filter(|(key, _)| key != "mode" && key != "desktop.modesBegun" && !key.starts_with("mode.")).collect()
}

#[test]
fn the_old_settings_stay_to_the_letter() {
    let spaced = "{ \"activity\" : \"calm\",  \"later\": 1.50 }";
    let screen = Screen::with(&[("activity", "chill"), ("together", "never"), ("companion.bit", spaced), ("companion.cat", "{broken"), ("language", "de")]);
    let before = screen.settings.values();
    assert_eq!(modes::begin(&screen.settings), Ok(()));
    assert_eq!(from_before(&screen.settings), before);
    assert_eq!(screen.settings.get("mode.bit").as_deref(), Some("relaxed"));
}

#[test]
fn what_somebody_has_chosen_already_wins_over_the_old_level() {
    for text in ["{\"mode\":\"ambient\"}", "{\"mode\":\"dreamy\"}", "{\"mode\":\"wild\",\"back\":\"relaxed\"}", "not json"] {
        let screen = Screen::with(&[("activity", "calm"), ("mode", text)]);
        assert_eq!(modes::begin(&screen.settings), Ok(()));
        assert_eq!(screen.text().as_deref(), Some(text));
    }
    let own_ones = [("bit", "lively"), ("cat", "still"), ("fox", ""), ("owl", "dreamy")];
    let screen = Screen::new();
    for (id, mode) in own_ones {
        screen.settings.set(&format!("companion.{id}"), &own(json!("chill"))).unwrap();
        screen.settings.set(&format!("mode.{id}"), mode).unwrap();
    }
    assert_eq!(modes::begin(&screen.settings), Ok(()));
    for (id, mode) in own_ones {
        assert_eq!(screen.settings.get(&format!("mode.{id}")).as_deref(), Some(mode), "{id}");
    }
}

#[test]
fn it_looks_once_also_when_there_was_nothing_and_an_older_app_changed_the_levels_meanwhile() {
    let nothing: &[(&str, &str)] = &[];
    for old in [nothing, &[("activity", "calm"), ("companion.bit", "{\"activity\":\"still\"}")][..]] {
        let screen = Screen::with(old);
        assert_eq!(modes::begin(&screen.settings), Ok(()));
        assert!(screen.settings.get("desktop.modesBegun").is_some(), "it has looked, whatever it found");
        // An older app, and then this one again.
        screen.settings.set("activity", "background").unwrap();
        for id in ["bit", "cat"] {
            screen.settings.set(&format!("companion.{id}"), &own(json!("chill"))).unwrap();
        }
        let before = screen.settings.values();
        assert_eq!(modes::begin(&screen.settings), Ok(()));
        assert_eq!(screen.settings.values(), before);
    }
}

#[test]
fn where_saving_fails_half_way_the_next_start_does_all_of_it() {
    let old = [("activity", "calm"), ("companion.bit", "{\"activity\":\"still\"}"), ("companion.cat", "{\"activity\":\"chill\"}")];
    let converted = |screen: &Screen| ["mode.bit", "mode.cat"].map(|key| screen.settings.get(key));
    let all = ["still", "ambient"].map(|mode| Some(mode.to_string()));
    // Four are new: the screen's, one for each of the two, and the marker.
    for room in 0..4 {
        for chooses in [false, true] {
            let screen = Screen::with(&old);
            fill(&screen.settings, room);
            assert_eq!(modes::begin(&screen.settings), Err(Rejected::Full), "room for {room}");
            assert_eq!(screen.settings.get("desktop.modesBegun"), None, "room for {room}: it says that it isn't done");
            for (key, value) in old {
                assert_eq!(screen.settings.get(key).as_deref(), Some(value));
            }
            for n in 0..20 {
                screen.settings.remove(&format!("other.{}", old.len() + n));
            }
            if chooses {
                screen.takes(Wish::Mode(Mode::Lively), T);
            }
            assert_eq!(modes::begin(&screen.settings), Ok(()));
            assert_eq!(screen.counts(T), plain(if chooses { Mode::Lively } else { Mode::Relaxed }), "room for {room}");
            assert_eq!(converted(&screen), all, "room for {room}");
            assert!(screen.settings.get("desktop.modesBegun").is_some());
        }
    }
    let screen = Screen::with(&old);
    fill(&screen.settings, 4);
    assert_eq!(modes::begin(&screen.settings), Ok(()), "just enough room");
}

// ---------- a companion that is deleted ----------

#[test]
fn a_deleted_companions_own_mode_stays_until_the_companion_is_gone_for_good() {
    const DAY: Duration = Duration::from_secs(86_400);
    let (screen, id) = (Screen::new(), "my-000000000001");
    let clock = Arc::new(Mutex::new(UNIX_EPOCH + 20_000 * DAY));
    let start = || {
        let clock = Arc::clone(&clock);
        Made::open_by(&screen.root, Arc::new(|_| {}), Arc::new(move || *clock.lock().unwrap()))
    };
    let made = start();
    let text = r#"{ "format": "companion", "version": 1, "design": { "name": "Pebble" } }"#;
    let rev = made.save(id, text, made.now(id).rev, |_| {}).unwrap().rev;
    made.delete(id, rev, |_| {}).unwrap();
    for one in [id, "bit"] {
        screen.settings.set(&format!("mode.{one}"), "still").unwrap();
    }
    let mut there = Vec::new();
    for _ in 0..6 {
        *clock.lock().unwrap() += 8 * DAY;
        start().clear_settings(&screen.settings);
        there.push(screen.settings.get(&format!("mode.{id}")).is_some());
    }
    assert_eq!((there[0], there[5]), (true, false), "{there:?}");
    assert_eq!(screen.settings.get("mode.bit").as_deref(), Some("still"), "nobody else's goes");
}
