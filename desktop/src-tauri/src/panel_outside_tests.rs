//! What the README promises for closing the settings window and for Quit, in the orders in which a person, a slow disk or a
//! page that hangs can bring them. The clock is a pretend one, and `App` does with each answer what the app does.

use super::{Close, Held, Panel, PanelEvent};
use serde_json::Value;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::ipc::{Channel, InvokeResponseBody};

/// How long the app waits for its page, and all that a Quit may take for what is still being written, in ms.
const LIMIT: u64 = 3000;
const TO_SAVE: u64 = 3800;
const SECOND: u64 = 1000;
const MINUTE: u64 = 60 * SECOND;

#[test]
fn stalled_seen_icons_leave_workers_for_companion_saves() {
    use std::sync::mpsc::channel;
    use tauri::async_runtime::{block_on, spawn, spawn_blocking};

    let wait = Duration::from_secs(5);
    let (started, calls) = channel();
    let mut lookups = Vec::new();
    for _ in 0..4 {
        let started = started.clone();
        let (release, stalled) = channel();
        let task = spawn(async move {
            let caller = std::thread::current().id();
            super::seen_icon(move || {
                started.send(std::thread::current().id() != caller).unwrap();
                stalled.recv_timeout(wait).unwrap();
            }).await
        });
        lookups.push((release, task));
    }
    for _ in 0..4 {
        assert!(calls.recv_timeout(wait).unwrap(), "the system lookup ran on an async worker");
    }
    let (done, answers) = channel();
    let saving = spawn(async move {
        let extra = super::seen_icon(|| -> () { panic!("too many system calls started") }).await;
        assert!(extra.is_err());
        spawn_blocking(move || {
            let dir = crate::starts::tests::Folder::new("save-during-icons");
            let made = crate::made::Made::open(&dir.0, Arc::new(|_| {}));
            let file = r#"{"format":"companion","version":1,"design":{"name":"Pen"}}"#;
            let saved = made.save("my-000000000001", file, 0, |_| {});
            done.send(saved.is_ok()).unwrap();
        }).await.unwrap();
    });
    let saved = answers.recv_timeout(wait);
    for (release, task) in lookups {
        let _ = release.send(());
        block_on(task).unwrap().unwrap();
    }
    block_on(saving).unwrap();
    assert_eq!(saved, Ok(true));
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Window {
    None,
    Open,
    /// It is off the screen, and not taken down yet.
    Going,
}

struct App {
    panel: Panel,
    /// An hour ahead of the real clock: so the end of a Quit that is under way is far from that of one nobody asked for.
    start: Instant,
    now: u64,
    page: Arc<Mutex<Vec<Value>>>,
    /// When the wait for a ticket is over.
    limits: Vec<(u64, u64)>,
    window: Window,
    ended: bool,
}

impl App {
    /// Without a window.
    fn new() -> App {
        App {
            panel: Panel::default(),
            start: Instant::now() + Duration::from_secs(3600),
            now: 0,
            page: Arc::default(),
            limits: Vec::new(),
            window: Window::None,
            ended: false,
        }
    }

    fn with_window() -> App {
        let mut app = App::new();
        app.page_comes();
        app
    }

    /// A window whose page stayed open for `held`, with its words there since now.
    fn that_said(held: Held) -> App {
        let mut app = App::with_window();
        match held {
            Held::Closing => app.close(),
            Held::Quit => app.quit(),
        };
        assert_eq!(app.answer(true), Some(held));
        app
    }

    fn at(&self, ms: u64) -> Instant {
        self.start + Duration::from_millis(ms)
    }

    /// The page of a new window, or of the same one, loaded again.
    fn page_comes(&mut self) {
        let heard: Arc<Mutex<Vec<Value>>> = Arc::default();
        let hears = heard.clone();
        let events = Channel::<PanelEvent>::new(move |body| {
            if let InvokeResponseBody::Json(text) = body {
                hears.lock().unwrap().push(serde_json::from_str(&text).unwrap());
            }
            Ok(())
        });
        self.page = heard;
        assert!(self.panel.attached(events).is_some(), "a page whose window is there");
        self.window = Window::Open;
    }

    /// The questions this page heard: ticket, and how long it may take.
    fn questions(&self) -> Vec<(u64, u64)> {
        let heard = self.page.lock().unwrap();
        heard.iter().filter(|event| event["type"] == "closing").map(|event| (event["ticket"].as_u64().unwrap(), event["wait"].as_u64().unwrap())).collect()
    }

    fn ticket(&self) -> u64 {
        self.questions().last().expect("the page was asked").0
    }

    fn quit(&mut self) -> Close {
        let what = self.panel.ask_to_quit(self.at(self.now));
        match what {
            Close::Now => self.ended = true,
            Close::Asked(ticket) => self.limits.push((self.now + LIMIT, ticket)),
            Close::Waiting => {}
        }
        what
    }

    fn close(&mut self) -> Close {
        let what = self.panel.ask_to_close();
        match what {
            Close::Now => self.window = Window::Going,
            Close::Asked(ticket) => self.limits.push((self.now + LIMIT, ticket)),
            Close::Waiting => {}
        }
        what
    }

    /// The page answers what it was asked last.
    fn answer(&mut self, stay: bool) -> Option<Held> {
        self.answer_to(self.ticket(), stay)
    }

    fn answer_to(&mut self, ticket: u64, stay: bool) -> Option<Held> {
        if stay {
            if let Some(held) = self.panel.keeps(ticket, self.at(self.now)) {
                return Some(held);
            }
        } else {
            self.panel.all_saved(ticket);
        }
        self.goes(ticket);
        None
    }

    fn goes(&mut self, ticket: u64) {
        if !self.ended && self.panel.may_go(ticket) {
            if self.quitting() {
                self.ended = true;
            } else {
                self.window = Window::Going;
            }
        }
    }

    /// Time passes, and with it the wait for whatever the page didn't answer.
    fn after(&mut self, ms: u64) -> &mut App {
        let until = self.now + ms;
        while let Some(next) = (0..self.limits.len()).filter(|&i| self.limits[i].0 <= until).min_by_key(|&i| self.limits[i].0) {
            let (over, ticket) = self.limits.remove(next);
            self.now = over;
            self.goes(ticket);
        }
        self.now = until;
        self
    }

    /// Whether a Quit is under way.
    fn quitting(&self) -> bool {
        self.panel.quit_by() > Instant::now() + Duration::from_secs(60)
    }

    /// The window is gone for good. True when it opens again.
    fn taken_down(&mut self) -> bool {
        assert_eq!(self.window, Window::Going);
        self.window = Window::None;
        self.panel.closed()
    }

    /// The app runs on as if nobody had asked, with its window open.
    #[track_caller]
    fn runs_on(&self) {
        assert!(!self.ended, "the app is still there");
        assert!(!self.quitting(), "nothing of a Quit is left");
        assert_eq!(self.window, Window::Open, "and so is its window");
    }
}

fn asked(what: &Close) -> bool {
    matches!(what, Close::Asked(_))
}

// ---------- one Quit ----------

#[test]
fn without_a_page_a_quit_waits_for_nothing() {
    let mut app = App::new();
    assert_eq!(app.quit(), Close::Now);
    // Its window is there, its page isn't yet or not any more.
    let mut app = App::with_window();
    app.close();
    app.answer(false);
    assert_eq!((app.window, app.quit()), (Window::Going, Close::Now));
}

#[test]
fn with_nothing_unsaved_the_first_quit_ends_the_app() {
    let mut app = App::with_window();
    assert!(asked(&app.quit()));
    assert_eq!(app.questions().iter().map(|one| one.1).collect::<Vec<_>>(), [1500], "slow isn't unsaved: it may take longer than for closing");
    app.after(1400);
    assert!(!app.ended, "something slow is on its way");
    assert_eq!(app.answer(false), None);
    assert!(app.ended);
    assert_eq!(app.panel.quit_by(), app.at(TO_SAVE), "what is written then has the rest of the time since Quit was asked for");
}

#[test]
fn a_closing_window_gives_its_page_less_time_than_a_quit() {
    let mut app = App::with_window();
    app.close();
    assert_eq!(app.questions().iter().map(|one| one.1).collect::<Vec<_>>(), [700]);
}

#[test]
fn a_quit_that_is_held_leaves_nothing_behind() {
    let mut app = App::with_window();
    app.quit();
    app.after(1500);
    let ticket = app.ticket();
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
    assert!(app.panel.still_says(ticket));
    // The time it had is over later, and nothing comes of that. Nor of the same answer once more.
    app.after(10 * SECOND);
    app.runs_on();
    assert_eq!(app.answer_to(ticket, true), None);
    app.runs_on();
    assert!(app.panel.still_says(ticket));
    assert_eq!(app.questions().len(), 1, "the page isn't asked again by itself");
}

#[test]
fn a_page_that_never_answers_holds_no_quit() {
    let mut app = App::with_window();
    app.quit();
    app.after(LIMIT - 1);
    assert!(!app.ended);
    app.after(1);
    assert!(app.ended);
    assert!(app.panel.quit_by() >= app.at(LIMIT) + Duration::from_millis(500), "there is time left to save the rest");
}

// ---------- a second one ----------

#[test]
fn the_second_quit_ends_the_app_whatever_the_page_does() {
    for since in [1001, 5 * SECOND, 59 * SECOND] {
        for answers in [Some(true), Some(false), None] {
            let mut app = App::that_said(Held::Quit);
            app.after(since);
            assert!(asked(&app.quit()), "what was typed since is still sent");
            let by = app.at(app.now + TO_SAVE);
            assert_eq!(app.panel.quit_by(), by, "its time counts from the Quit that ends the app");
            match answers {
                Some(stay) => assert_eq!(app.after(300).answer(stay), None),
                None => assert!(app.after(LIMIT).ended),
            }
            assert!(app.ended, "{since} ms after the words, the page answers {answers:?}");
            assert_eq!(app.panel.quit_by(), by);
        }
    }
}

#[test]
fn a_second_quit_while_the_page_still_has_not_answered_ends_the_app_at_once() {
    let mut app = App::with_window();
    app.quit();
    for ms in [30, 400, 520] {
        app.after(ms);
        assert_eq!(app.quit(), Close::Waiting, "still the same one after {} ms", app.now);
    }
    app.after(60);
    assert_eq!(app.quit(), Close::Now);
}

#[test]
fn a_double_press_is_one_quit_before_and_after_the_words() {
    // Between question and answer.
    let mut app = App::with_window();
    app.quit();
    assert_eq!(app.after(150).quit(), Close::Waiting);
    app.after(100);
    let ticket = app.ticket();
    assert_eq!(app.answer(true), Some(Held::Quit), "the answer still counts");
    app.runs_on();
    // The words came quickly.
    assert_eq!(app.after(100).quit(), Close::Waiting);
    app.runs_on();
    assert!(app.panel.still_says(ticket), "and they are still on their way to the front");
    // They came late: more than a second after the first press, and nobody can have read them yet.
    let mut app = App::with_window();
    app.quit();
    app.after(1500).answer(true);
    assert_eq!(app.after(500).quit(), Close::Waiting);
    app.runs_on();
    app.after(501).quit();
    assert_eq!(app.answer(true), None);
    assert!(app.ended);
}

#[test]
fn a_held_key_gets_through_in_the_end() {
    // How long the page takes; None: it never answers. And when the key counts as a second Quit.
    for (takes, counts) in [(Some(90), 1090), (Some(600), 1600), (None, 1000)] {
        for every in [30, 80, 900] {
            let mut app = App::with_window();
            app.quit();
            let mut answered = false;
            while app.now < 10 * SECOND {
                if let Some(takes) = takes.filter(|&ms| !answered && app.now + every >= ms) {
                    let rest = takes - app.now;
                    app.after(rest);
                    assert_eq!(app.answer(true), Some(Held::Quit));
                    answered = true;
                    app.after(every - rest);
                } else {
                    app.after(every);
                }
                let what = app.quit();
                if app.now >= counts {
                    assert_ne!(what, Close::Waiting, "{} ms, a press every {every} ms, answered after {takes:?}", app.now);
                    break;
                }
                assert_eq!(what, Close::Waiting, "{} ms, a press every {every} ms, answered after {takes:?}", app.now);
            }
            if !app.ended {
                assert_eq!(app.answer(true), None);
            }
            assert!(app.ended);
        }
    }
}

/// README: another Quit "counts from a second after the first one, and from a second after the words came", also once the page
/// has said that everything is saved. Asked anew within that second it would name what was refused again, with a new second,
/// and so on.
#[test]
fn pressed_again_and_again_a_quit_gets_through_also_when_the_page_takes_back_what_it_said() {
    // Something was refused: the page says so, looks a quarter of a second later, finds nothing under way any more and tells the
    // app. Asked again within a second of its words it names the same once more, since nobody can have read them.
    let mut stuck = Vec::new();
    for every in [80, 400, 900] {
        let mut app = App::with_window();
        app.quit();
        let mut ticket = app.ticket();
        assert_eq!(app.answer(true), Some(Held::Quit));
        let mut said = app.now;
        while !app.ended && app.now < 10 * SECOND {
            app.after(10);
            if app.now == said + 250 {
                app.answer_to(ticket, false);
            }
            if app.now % every == 0 && asked(&app.quit()) {
                ticket = app.ticket();
                let stay = app.now - said < SECOND;
                if app.answer(stay).is_some() {
                    said = app.now;
                }
            }
        }
        if !app.ended {
            stuck.push(every);
        }
    }
    assert!(stuck.is_empty(), "after ten seconds with a press every {stuck:?} ms the app is still there");
}

// ---------- closing and Quit ----------

#[test]
fn quit_while_the_window_closes_is_a_question_of_its_own() {
    for after in [0, 10, 690, 2900] {
        for late in [None, Some(true), Some(false)] {
            for answers in [Some(true), Some(false), None] {
                let mut app = App::with_window();
                app.close();
                let first = app.ticket();
                app.after(after);
                assert!(asked(&app.quit()));
                let asked_at = app.now;
                assert_eq!(app.questions().last().unwrap().1, 1500);
                assert_ne!(app.ticket(), first);
                // What the page says to the first question comes too late.
                if let Some(stay) = late {
                    assert_eq!(app.answer_to(first, stay), None);
                }
                // So does the end of the time it had for that.
                app.after(2000);
                assert!(!app.ended && app.window == Window::Open && app.quitting(), "asked after {after} ms, {late:?} to the first question");
                match answers {
                    Some(true) => {
                        assert_eq!(app.answer(true), Some(Held::Quit));
                        app.runs_on();
                    }
                    Some(false) => assert!(app.answer(false).is_none() && app.ended),
                    None => {
                        app.after(asked_at + LIMIT - app.now - 1);
                        assert!(!app.ended);
                        assert!(app.after(1).ended);
                    }
                }
            }
        }
    }
}

#[test]
fn quit_right_after_closings_words_is_held_as_well() {
    let mut app = App::that_said(Held::Closing);
    let first = app.ticket();
    assert!(asked(&app.after(500).quit()));
    assert!(!app.panel.still_says(first), "that is said anew");
    app.after(200);
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
    // From then on as after any Quit that was held.
    assert_eq!(app.after(900).quit(), Close::Waiting);
    app.after(200).quit();
    assert_eq!(app.answer(true), None);
    assert!(app.ended);
}

#[test]
fn quit_right_after_closings_words_is_held_also_when_the_page_takes_its_time() {
    // Nobody has had time to read them when Quit is asked for. That the answer comes later doesn't change that.
    let mut app = App::that_said(Held::Closing);
    app.after(500).quit();
    app.after(1500);
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
}

#[test]
fn what_closing_said_counts_for_a_quit_from_a_second_until_a_minute_after() {
    for (since, held) in [(1100, None), (30 * SECOND, None), (59 * SECOND, None), (61 * SECOND, Some(Held::Quit))] {
        let mut app = App::that_said(Held::Closing);
        assert!(asked(&app.after(since).quit()));
        assert_eq!(app.answer(true), held, "{since} ms after the words");
        assert_eq!(app.ended, held.is_none());
    }
}

#[test]
fn closed_while_a_quit_waits_nothing_more_happens() {
    for stay in [true, false] {
        let mut app = App::with_window();
        app.quit();
        app.after(100);
        assert_eq!(app.close(), Close::Waiting);
        assert_eq!(app.questions().len(), 1);
        app.after(100);
        assert_eq!(app.answer(stay), stay.then_some(Held::Quit));
        assert_eq!(app.ended, !stay);
        if stay {
            app.runs_on();
        }
    }
    let mut app = App::with_window();
    app.quit();
    app.after(LIMIT - 1).close();
    assert!(app.after(1).ended, "closing gives a page that hangs no more time");
}

#[test]
fn closed_after_a_held_quit_only_the_window_goes() {
    for since in [50, 1100, 61 * SECOND] {
        for answers in [Some(true), Some(false), None] {
            let mut app = App::that_said(Held::Quit);
            assert!(asked(&app.after(since).close()), "what was typed since is still sent");
            assert_eq!(app.questions().last().unwrap().1, 700);
            assert!(!app.quitting());
            match answers {
                Some(stay) => assert_eq!(app.answer(stay), None, "it stayed once"),
                None => assert_eq!(app.after(LIMIT).window, Window::Going),
            }
            assert!(!app.ended && !app.quitting());
            assert_eq!(app.window, Window::Going, "{since} ms after the words, the page answers {answers:?}");
            assert!(!app.taken_down(), "and doesn't come back");
            app.after(10 * SECOND);
            assert!(!app.ended);
            assert_eq!(app.quit(), Close::Now, "without a window nothing holds Quit");
        }
    }
}

#[test]
fn a_second_quit_while_the_window_closes_ends_the_app() {
    // Whatever held it open before.
    for held in [Held::Quit, Held::Closing] {
        for stay in [true, false] {
            let mut app = App::that_said(held);
            app.after(5 * SECOND).close();
            let first = app.ticket();
            assert!(asked(&app.after(100).quit()));
            assert_eq!(app.answer_to(first, stay), None);
            assert!(!app.ended && app.window == Window::Open, "that was for the other question");
            assert_eq!(app.answer(stay), None);
            assert!(app.ended, "after {held:?}, the page answers {stay}");
        }
    }
}

// ---------- the window is asked for meanwhile ----------

#[test]
fn opening_the_window_does_not_take_back_a_quit() {
    for closed_first in [false, true] {
        for stay in [true, false] {
            let mut app = App::with_window();
            if closed_first {
                app.close();
                app.after(50);
            }
            app.quit();
            app.after(100);
            assert!(!app.panel.stays());
            assert!(app.quitting());
            assert_eq!(app.answer(stay), stay.then_some(Held::Quit));
            assert_eq!(app.ended, !stay);
            if stay {
                app.runs_on();
                assert!(app.panel.stays(), "it is a window like any other again");
                // It is there, so whoever asked for it has it: closed later, it stays closed.
                app.after(5 * SECOND).close();
                app.answer(true);
                assert!(!app.panel.opens_again());
                assert!(!app.taken_down());
            }
        }
    }
}

#[test]
fn a_window_that_was_asked_for_only_while_a_quit_waited_does_not_open_again() {
    // As above, but nobody asks for it once more after the Quit was held.
    let mut app = App::with_window();
    app.quit();
    assert!(!app.after(100).panel.stays());
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.after(5 * SECOND).close();
    assert_eq!(app.answer(true), None);
    assert!(!app.panel.opens_again());
    assert!(!app.taken_down());
}

#[test]
fn a_close_that_was_taken_back_leaves_quit_as_it_was() {
    let mut app = App::with_window();
    app.close();
    let first = app.ticket();
    assert!(app.after(100).panel.stays());
    assert!(asked(&app.after(100).quit()));
    assert_eq!(app.answer_to(first, false), None);
    assert!(!app.ended);
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
}

#[test]
fn opened_again_after_a_held_quit_the_window_has_said_nothing_yet() {
    let mut app = App::that_said(Held::Quit);
    let first = app.ticket();
    app.after(2 * SECOND).close();
    app.answer(true);
    app.taken_down();
    app.after(2 * SECOND).page_comes();
    assert!(!app.panel.still_says(first));
    assert!(asked(&app.after(SECOND).quit()));
    let second = app.ticket();
    assert_ne!(second, first);
    // The page of the old window has nothing to say here.
    for stay in [true, false] {
        assert_eq!(app.answer_to(first, stay), None);
        assert!(!app.ended && app.quitting());
    }
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
    app.answer_to(first, false);
    assert!(app.panel.still_says(second));
    app.after(1100).quit();
    assert_eq!(app.answer(true), None);
    assert!(app.ended, "nothing was saved: this is the second one");
}

// ---------- a page that is loaded again ----------

#[test]
fn a_page_that_is_loaded_again_while_a_quit_waits_is_asked_again() {
    for answers in [Some(true), Some(false), None] {
        let mut app = App::with_window();
        app.quit();
        app.after(800).page_comes();
        assert_eq!(app.questions().iter().map(|one| one.1).collect::<Vec<_>>(), [1500], "once, and with a Quit's time");
        assert!(!app.ended && app.quitting());
        match answers {
            Some(stay) => {
                assert_eq!(app.after(400).answer(stay), stay.then_some(Held::Quit));
                assert_eq!(app.ended, !stay);
                if stay {
                    app.after(10 * SECOND).runs_on();
                }
            }
            None => assert!(app.after(LIMIT).ended, "it hangs, too: that still holds no Quit"),
        }
    }
}

#[test]
fn a_page_that_is_loaded_again_while_its_window_closes_is_asked_again() {
    for (stay, window) in [(true, Window::Open), (false, Window::Going)] {
        let mut app = App::with_window();
        app.close();
        app.after(300).page_comes();
        assert_eq!(app.questions().iter().map(|one| one.1).collect::<Vec<_>>(), [700]);
        assert_eq!(app.after(300).answer(stay), stay.then_some(Held::Closing));
        assert_eq!(app.window, window);
        assert!(!app.ended);
    }
}

#[test]
fn a_page_that_is_loaded_again_has_said_nothing_and_hears_nothing_old() {
    for held in [Held::Quit, Held::Closing] {
        let mut app = App::that_said(held);
        let first = app.ticket();
        app.after(5 * SECOND).page_comes();
        assert!(app.questions().is_empty(), "nobody waits for an answer");
        assert!(!app.panel.still_says(first));
        app.after(5 * SECOND).quit();
        assert_eq!(app.answer(true), Some(Held::Quit), "after {held:?}");
        app.runs_on();
    }
}

// ---------- saved meanwhile, and a minute later ----------

#[test]
fn once_everything_was_saved_the_next_quit_can_be_held_again() {
    let mut app = App::that_said(Held::Quit);
    let first = app.ticket();
    app.after(400).answer_to(first, false);
    app.runs_on();
    // New changes, and they can't be saved.
    app.after(5 * SECOND).quit();
    assert_eq!(app.answer(true), Some(Held::Quit));
    app.runs_on();
    // That the first ones were saved is old by now.
    app.after(SECOND).answer_to(first, false);
    app.after(SECOND).quit();
    assert_eq!(app.answer(true), None);
    assert!(app.ended);

    let mut app = App::that_said(Held::Quit);
    app.after(400).answer(false);
    app.after(5 * SECOND).quit();
    app.answer(false);
    assert!(app.ended, "nothing new: it goes");

    let mut app = App::that_said(Held::Quit);
    app.after(400).answer(false);
    app.after(5 * SECOND).close();
    assert_eq!(app.answer(true), Some(Held::Closing), "closing can be held again, too");
}

#[test]
fn saved_only_while_the_second_quit_waits_it_still_ends_the_app() {
    let mut app = App::that_said(Held::Quit);
    let first = app.ticket();
    app.after(5 * SECOND).quit();
    assert_eq!(app.answer_to(first, false), None);
    assert!(!app.ended, "that isn't the answer to this one");
    assert_eq!(app.answer(true), None);
    assert!(app.ended);
}

#[test]
fn a_minute_later_a_quit_is_held_once_more() {
    let mut app = App::that_said(Held::Quit);
    for round in 0..3 {
        app.after(MINUTE + 500);
        assert!(asked(&app.quit()));
        assert_eq!(app.answer(true), Some(Held::Quit), "round {round}");
        app.runs_on();
    }
    app.after(MINUTE - 500).quit();
    assert_eq!(app.answer(true), None);
    assert!(app.ended);
}

#[test]
fn a_second_quit_just_inside_the_minute_ends_the_app_also_when_the_page_answers_after_it() {
    let mut app = App::that_said(Held::Quit);
    app.after(MINUTE - 500).quit();
    app.after(1400);
    assert_eq!(app.answer(true), None);
    assert!(app.ended);
}

// ---------- in any order ----------

/// Made-up chance, the same every time.
struct Dice(u64);

impl Dice {
    fn roll(&mut self, sides: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 16) % sides
    }

    fn one_of<T: Copy>(&mut self, all: &[T]) -> T {
        all[self.roll(all.len() as u64) as usize]
    }
}

/// Whether the page can hold it by saying that something isn't saved.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Holds {
    Yes,
    No,
    /// The rules don't say.
    Open,
}

/// What the page was asked and hasn't answered.
#[derive(Clone, Copy, Debug)]
struct Question {
    ticket: u64,
    at: u64,
    quit: bool,
    holds: Holds,
}

/// The rules, on their own: what was asked, and what was said and still counts.
#[derive(Default)]
struct Rules {
    question: Option<Question>,
    /// When what is there was said, for which ticket, and for a Quit when that was asked for.
    said: Option<(u64, u64, Option<u64>)>,
    /// When something was said that has been saved since, and whether it was for a Quit.
    saved: Option<(u64, bool)>,
    /// A Quit was held at that time whose words a page loaded again doesn't know any more.
    before: Option<u64>,
}

/// What a Quit should do now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Next {
    Ends,
    Nothing,
    Asks(Holds),
    /// Another press right after a Quit whose words don't count any more, or while the second one waits.
    Either(Holds),
}

impl Rules {
    fn quit(&self, now: u64) -> Next {
        if let Some(question) = self.question.filter(|one| one.quit) {
            return match (question.holds, now - question.at < SECOND) {
                (Holds::No, _) => Next::Either(Holds::No),
                (_, true) => Next::Nothing,
                (_, false) => Next::Ends,
            };
        }
        match self.said {
            Some((said, _, Some(quit))) if now - said < SECOND || now - quit < SECOND => Next::Nothing,
            Some((said, _, None)) if now - said < SECOND => Next::Asks(Holds::Yes),
            Some((said, ..)) if now - said < MINUTE => Next::Asks(Holds::No),
            _ if self.saved.is_some_and(|(at, quit)| quit && now - at < SECOND) => Next::Nothing,
            _ if self.before.is_some_and(|at| now - at < SECOND) => Next::Either(Holds::Yes),
            _ => Next::Asks(Holds::Yes),
        }
    }

    /// What was said is of no account any more.
    fn forget(&mut self) {
        let saved = self.saved.take().filter(|one| one.1).map(|one| one.0);
        self.before = self.said.take().and_then(|(at, _, quit)| quit.map(|_| at)).or(saved).or(self.before);
    }

    /// The window goes, and nothing is left of what it said.
    fn gone(&mut self) {
        (self.said, self.saved) = (None, None);
    }
}

#[test]
fn in_any_order_the_second_quit_ends_the_app_and_the_first_never_loses_anything() {
    let mut dice = Dice(0x5eed_c0de_2718_2818);
    // How often: a Quit was held, a second one ended the app although something wasn't saved, a page never answered a Quit,
    // closing was held, a page was loaded again while it was asked.
    let mut seen = [0; 5];
    let (mut app, mut rules, mut unsaved, mut log) = (App::with_window(), Rules::default(), false, Vec::<String>::new());
    for step in 0..40_000 {
        if app.ended {
            (app, rules, unsaved, log) = (App::with_window(), Rules::default(), false, Vec::new());
        }
        let was = (app.window, app.ended);
        let mut note = |text: String, app: &App| log.push(format!("{:>7} ms  {text}", app.now));
        macro_rules! check {
            ($is:expr, $($what:tt)+) => {
                assert!($is, "step {step}: {}\n{}", format!($($what)+), log.join("\n"))
            };
        }
        match dice.roll(100) {
            // Time passes: a moment, a second, more than a minute.
            0..=29 => {
                let ms = match dice.roll(10) {
                    0..=4 => 1 + dice.roll(400),
                    5..=7 => 300 + dice.roll(1500),
                    8 => 2000 + dice.roll(20_000),
                    _ => 55_000 + dice.roll(10_000),
                };
                note(format!("{ms} ms pass"), &app);
                app.after(ms);
                match rules.question {
                    Some(question) if app.now >= question.at + LIMIT => {
                        rules.question = None;
                        if question.quit {
                            check!(app.ended, "a page that never answers holds no Quit");
                            seen[2] += 1;
                        } else {
                            check!(app.window == Window::Going && !app.ended, "a page that never answers keeps no window, and the app runs on");
                            rules.gone();
                        }
                    }
                    _ => check!((app.window, app.ended) == was, "time alone changes nothing: {:?} {}", app.window, app.ended),
                }
            }
            30..=49 => {
                let next = if app.window == Window::Open { rules.quit(app.now) } else { Next::Ends };
                let what = app.quit();
                note(format!("Quit: {what:?}, by the rules {next:?}"), &app);
                match (next, &what) {
                    (Next::Ends | Next::Either(Holds::No), Close::Now) | (Next::Nothing | Next::Either(_), Close::Waiting) => {}
                    (Next::Asks(holds) | Next::Either(holds), Close::Asked(ticket)) => {
                        check!(app.questions().last() == Some(&(*ticket, 1500)), "the page hears of it");
                        rules.question = Some(Question { ticket: *ticket, at: app.now, quit: true, holds });
                    }
                    _ => check!(false, "a Quit should be {next:?} and was {what:?}"),
                }
            }
            50..=61 => {
                if app.window == Window::None {
                    continue;
                }
                let what = app.close();
                note(format!("closed: {what:?}"), &app);
                match (was.0, rules.question, &what) {
                    (Window::Open, None, Close::Asked(ticket)) => {
                        check!(app.questions().last() == Some(&(*ticket, 700)), "the page hears of it");
                        let holds = if rules.said.is_some() { Holds::No } else { Holds::Yes };
                        rules.question = Some(Question { ticket: *ticket, at: app.now, quit: false, holds });
                    }
                    (Window::Open, Some(_), Close::Waiting) => {}
                    (Window::Going, _, Close::Now) => {}
                    _ => check!(false, "closing was {what:?}"),
                }
            }
            // The page answers, and says what is true.
            62..=77 => {
                let Some(question) = rules.question else { continue };
                let held = app.answer_to(question.ticket, unsaved);
                note(format!("the page answers {}, unsaved: {unsaved}: {held:?}", question.ticket), &app);
                let should = if question.quit { Held::Quit } else { Held::Closing };
                rules.question = None;
                if held.is_some() {
                    check!(unsaved && question.holds != Holds::No && held == Some(should), "{question:?} was held as {held:?}");
                    rules.said = Some((app.now, question.ticket, question.quit.then_some(question.at)));
                    rules.saved = None;
                    check!(!app.ended && !app.quitting() && app.window == Window::Open, "it all goes on");
                    check!(app.panel.still_says(question.ticket), "and the words are there");
                    seen[if question.quit { 0 } else { 3 }] += 1;
                } else {
                    check!(!unsaved || question.holds != Holds::Yes, "{question:?} goes without a word about what isn't saved");
                    if question.quit {
                        check!(app.ended, "{question:?} ends the app");
                        seen[1] += usize::from(unsaved);
                    } else {
                        check!(app.window == Window::Going && !app.ended && !app.quitting(), "only the window goes");
                        rules.gone();
                    }
                }
            }
            // An answer to something else than what is asked now. (Not that all is saved, to the last question when closing was
            // taken back: that is news, and what was said before that doesn't count any more.)
            78..=81 => {
                let last = app.questions().last().map_or(9, |one| one.0);
                let (ticket, stay) = (1 + dice.roll(last + 1), dice.roll(2) == 0);
                if rules.question.is_some_and(|one| one.ticket == ticket) || (ticket == last && !stay) {
                    continue;
                }
                let held = app.answer_to(ticket, stay);
                note(format!("an old answer, {ticket}, stay: {stay}: {held:?}"), &app);
                check!(held.is_none() && (app.window, app.ended) == was, "an old answer changes nothing");
            }
            82..=86 => {
                unsaved = true;
                note("something can't be saved".into(), &app);
            }
            // The app hears of it when the window stayed open for that, and nothing is asked meanwhile: with the ticket of the
            // last question, which is another one than that of the words when closing was taken back since.
            87..=90 => {
                unsaved = false;
                note("everything is saved".into(), &app);
                if let (Some((_, ticket, _)), None) = (rules.said, rules.question) {
                    check!(app.answer(false).is_none() && (app.window, app.ended) == was, "that ends nothing");
                    check!(!app.panel.still_says(ticket), "and what was said isn't true any more");
                    rules.saved = rules.said.take().map(|(at, _, quit)| (at, quit.is_some()));
                }
            }
            91..=93 => {
                if app.window != Window::Open {
                    continue;
                }
                app.page_comes();
                note("the page is loaded again".into(), &app);
                rules.forget();
                if let Some(question) = &mut rules.question {
                    let wait = if question.quit { 1500 } else { 700 };
                    let questions = app.questions();
                    check!(questions.len() == 1 && questions[0].1 == wait, "it is asked again: {questions:?}");
                    question.ticket = questions[0].0;
                    if question.holds == Holds::No {
                        question.holds = Holds::Open;
                    }
                    seen[4] += 1;
                } else {
                    check!(app.questions().is_empty(), "nobody waits for an answer");
                }
            }
            // Settings… in the tray, or the window is gone in the end.
            _ => match app.window {
                Window::Open => {
                    let stays = app.panel.stays();
                    note(format!("the window is asked for: {stays}"), &app);
                    check!(stays != rules.question.is_some_and(|one| one.quit), "it stays, unless the app is to quit");
                    if stays {
                        rules.question = None;
                    }
                }
                Window::Going => {
                    let again = dice.one_of(&[true, false]);
                    note(format!("it is taken down, asked for again: {again}"), &app);
                    if again {
                        check!(!app.panel.stays(), "too late");
                    }
                    check!(app.taken_down() == again, "it opens again only when somebody asked for it");
                    if again {
                        app.page_comes();
                    }
                }
                Window::None => {
                    note("it is opened".into(), &app);
                    app.page_comes();
                }
            },
        }
        if !app.ended {
            let quits = rules.question.filter(|one| one.quit);
            check!(app.quitting() == quits.is_some(), "a Quit is under way only while the page is asked: {quits:?}");
            check!(quits.is_none_or(|one| app.panel.quit_by() == app.at(one.at + TO_SAVE)), "its time counts from when it was asked for");
        }
    }
    assert!(seen.iter().all(|&times| times >= 50), "every kind of end was there often enough: {seen:?}");
}
