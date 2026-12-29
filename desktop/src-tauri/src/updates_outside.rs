//! What `updates.rs` and `starts.rs` promise, tested with a made-up feed, clock and installer.

use crate::starts::*;
use crate::updates::*;
use std::collections::{HashSet, VecDeque};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, UNIX_EPOCH};

const WATCHDOG: Duration = Duration::from_secs(5);

fn release(version: u32, revision: u32) -> Offer {
    Offer {
        version: format!("{version}.0.0"),
        signature: format!("signed {version}.{revision}"),
    }
}

fn offered(offer: &Offer) -> Feed<Offer> {
    Feed::Offers(offer.clone(), offer.clone())
}

fn moment() -> Moment {
    Moment {
        steady: Duration::from_secs(86_400),
        day: UNIX_EPOCH + Duration::from_secs(1_800_000_000),
    }
}

#[derive(Clone, Debug)]
enum Event {
    Asking(Duration),
    Answered(Moment, Feed<Offer>),
    Downloading(Offer),
    Downloaded(Offer, Option<Vec<u8>>),
    Installed {
        at: Moment,
        offer: Offer,
        bytes: Vec<u8>,
        when: When,
        password: bool,
        worked: bool,
    },
    Shown(Shown),
}

struct Pause {
    entered: mpsc::Sender<()>,
    resume: mpsc::Receiver<()>,
}

impl Pause {
    fn new() -> (Self, mpsc::Receiver<()>, mpsc::Sender<()>) {
        let (entered, watching) = mpsc::channel();
        let (resume, waiting) = mpsc::channel();
        (
            Self {
                entered,
                resume: waiting,
            },
            watching,
            resume,
        )
    }

    fn wait(self) {
        self.entered.send(()).unwrap();
        self.resume.recv_timeout(WATCHDOG * 2).unwrap();
    }
}

#[derive(Clone)]
struct World(Arc<Mutex<State>>);

struct State {
    now: Moment,
    feed: Feed<Offer>,
    script: VecDeque<(Duration, Feed<Offer>)>,
    download_fails: bool,
    install_fails: bool,
    password: bool,
    replaceable: bool,
    download_pause: Option<Pause>,
    ask_pause: Option<Pause>,
    next_download: u64,
    events: Vec<Event>,
}

impl World {
    fn new(feed: Feed<Offer>) -> Self {
        Self(Arc::new(Mutex::new(State {
            now: moment(),
            feed,
            script: VecDeque::new(),
            download_fails: false,
            install_fails: false,
            password: false,
            replaceable: true,
            download_pause: None,
            ask_pause: None,
            next_download: 0,
            events: Vec::new(),
        })))
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap()
    }

    fn advance(&self, steady: Duration, day: Duration) {
        let mut state = self.state();
        state.now.steady += steady;
        state.now.day += day;
    }

    fn events(&self) -> Vec<Event> {
        self.state().events.clone()
    }
}

impl Outside for World {
    type Update = Offer;

    fn now(&self) -> Moment {
        self.state().now
    }

    fn ask(&self, limit: Duration) -> Feed<Offer> {
        let (pause, delay, reply) = {
            let mut state = self.state();
            state.events.push(Event::Asking(limit));
            let fallback = (Duration::ZERO, state.feed.clone());
            let (delay, reply) = state.script.pop_front().unwrap_or(fallback);
            (state.ask_pause.take(), delay, reply)
        };
        if let Some(pause) = pause {
            pause.wait();
        }
        self.advance(delay.min(limit), delay.min(limit));
        let reply = if delay > limit { Feed::Unknown } else { reply };
        let mut state = self.state();
        let at = state.now;
        state.events.push(Event::Answered(at, reply.clone()));
        reply
    }

    fn download(&self, update: &Offer, _limit: Duration) -> Option<Vec<u8>> {
        let pause = {
            let mut state = self.state();
            state.events.push(Event::Downloading(update.clone()));
            state.download_pause.take()
        };
        if let Some(pause) = pause {
            pause.wait();
        }
        let mut state = self.state();
        state.next_download += 1;
        // The extra bytes let us tell two downloads of the same offer apart.
        let bytes = (!state.download_fails).then(|| {
            let mut bytes = state.next_download.to_le_bytes().to_vec();
            bytes.extend_from_slice(update.signature.as_bytes());
            bytes
        });
        state
            .events
            .push(Event::Downloaded(update.clone(), bytes.clone()));
        bytes
    }

    fn may_replace(&self, _offer: &Offer) -> bool {
        self.state().replaceable
    }

    fn needs_password(&self) -> bool {
        self.state().password
    }

    fn saved(&self, _: When) -> bool {
        true
    }

    fn finish_panel(&self) -> bool {
        true
    }

    fn install(&self, update: &Offer, bytes: &[u8], when: When) -> Installed {
        let mut state = self.state();
        let worked = !state.install_fails && (!state.password || when == When::Tray);
        let at = state.now;
        let password = state.password;
        state.events.push(Event::Installed {
            at,
            offer: update.clone(),
            bytes: bytes.to_vec(),
            when,
            password,
            worked,
        });
        if worked { Installed::Done } else { Installed::Failed }
    }

    fn show(&self, shown: Shown) {
        self.state().events.push(Event::Shown(shown));
    }
}

fn recent(then: Moment, now: Moment) -> bool {
    matches!(now.steady.checked_sub(then.steady), Some(age) if age < FRESH)
        && matches!(now.day.duration_since(then.day), Ok(age) if age < FRESH)
}

fn check_log(events: &[Event], context: &str) {
    let mut latest = None;
    let mut downloads = Vec::new();
    let mut used = HashSet::new();
    let mut asking = false;
    let mut downloading = None;
    for event in events {
        match event {
            Event::Asking(_) => {
                assert!(!asking && downloading.is_none(), "{context}: {event:?}");
                asking = true;
            }
            Event::Answered(at, reply) => {
                assert!(asking, "{context}: answer without a question");
                asking = false;
                match reply {
                    Feed::Offers(offer, _) => latest = Some((*at, offer)),
                    Feed::Nothing | Feed::Incompatible(_) => latest = None,
                    Feed::Unknown => {}
                }
            }
            Event::Downloading(offer) => {
                assert!(!asking && downloading.is_none(), "{context}: {event:?}");
                downloading = Some(offer);
            }
            Event::Downloaded(offer, bytes) => {
                assert_eq!(downloading.take(), Some(offer), "{context}");
                if let Some(bytes) = bytes {
                    downloads.push((offer, bytes));
                }
            }
            Event::Installed {
                at,
                offer,
                bytes,
                when,
                password,
                worked,
            } => {
                assert!(!asking && downloading.is_none(), "{context}: {event:?}");
                assert!(
                    matches!(latest, Some((then, named)) if named == offer && recent(then, *at)),
                    "{context}: installed {offer:?} at {at:?} after {latest:?}"
                );
                assert!(downloads.contains(&(offer, bytes)), "{context}: {event:?}");
                assert!(!password || *when == When::Tray, "{context}: {event:?}");
                // A failed attempt can leave the downloaded update ready for another click.
                assert!(!used.contains(bytes), "{context}: reused installed bytes");
                if *worked {
                    used.insert(bytes);
                }
            }
            Event::Shown(_) => {}
        }
    }
    assert!(
        !asking && downloading.is_none(),
        "{context}: unfinished work"
    );
}

fn check_tray(updates: &Updates<World>, events: &[Event], context: &str) {
    let shown = events.iter().rev().find_map(|event| match event {
        Event::Shown(shown) => Some(shown),
        _ => None,
    });
    let expected = updates.waiting().map_or(Shown::Nothing, Shown::Waits);
    assert_eq!(shown.unwrap_or(&Shown::Nothing), &expected, "{context}");
}

fn no_install(events: &[Event]) {
    assert!(
        !events
            .iter()
            .any(|event| matches!(event, Event::Installed { .. })),
        "{events:?}"
    );
}

fn check_quit(events: &[Event]) {
    let mut asks = 0;
    for event in events {
        match event {
            Event::Asking(limit) => {
                asks += 1;
                assert!(*limit <= ASK_AT_QUIT, "{events:?}");
            }
            Event::Downloading(_) => panic!("Quit started a download: {events:?}"),
            Event::Installed { when, .. } => assert_eq!(*when, When::Quit),
            _ => {}
        }
    }
    assert!(asks <= 1, "{events:?}");
}

#[test]
fn only_quit_leaves_the_app_closed_after_install() {
    assert!(!When::Quit.starts_again());
    for when in [When::Quiet, When::Tray, When::Repair] {
        assert!(when.starts_again(), "{when:?}");
    }
}

#[test]
fn freshness_needs_both_clocks_and_excludes_the_deadline() {
    let then = moment();
    // (Windows' clock goes in steps of 100 ns: less is no time at all there.)
    const STEP: Duration = Duration::from_micros(1);
    let just_before = FRESH - STEP;
    assert!(is_fresh(then, then));
    assert!(is_fresh(
        then,
        Moment {
            steady: then.steady + just_before,
            day: then.day + just_before,
        }
    ));
    for (steady, day) in [
        (then.steady + FRESH, then.day),
        (then.steady, then.day + FRESH),
        (then.steady - STEP, then.day),
        (then.steady, then.day - STEP),
    ] {
        assert!(!is_fresh(then, Moment { steady, day }));
    }
}

#[test]
fn offline_keeps_a_download_but_withdrawal_clears_it() {
    let a = release(2, 0);
    let world = World::new(Feed::Unknown);
    world
        .state()
        .script
        .push_back((Duration::ZERO, offered(&a)));
    let updates = Updates::new(world.clone());
    assert_eq!(updates.look(), Look::Ready);
    world.advance(Duration::ZERO, FRESH);
    assert_eq!(updates.look(), Look::Failed);
    updates.install_quietly();
    assert_eq!(updates.waiting(), Some(a.version));
    check_tray(&updates, &world.events(), "offline");
    no_install(&world.events());
    world.state().feed = Feed::Nothing;
    assert_eq!(updates.look(), Look::Newest);
    assert_eq!(updates.waiting(), None);
    updates.install_quietly();
    no_install(&world.events());
    check_tray(&updates, &world.events(), "withdrawn");
}

#[test]
fn tray_installs_the_new_signature_under_the_same_version() {
    let a = release(2, 0);
    let b = release(2, 1);
    let world = World::new(offered(&a));
    let updates = Updates::new(world.clone());
    assert_eq!(updates.look(), Look::Ready);
    world.advance(FRESH, FRESH);
    world.state().feed = offered(&b);
    updates.install_from_tray();
    let events = world.events();
    assert!(
        events.iter().any(|event| matches!(
            event, Event::Installed { offer, when: When::Tray, worked: true, .. } if offer == &b
        )),
        "{events:?}"
    );
    check_log(&events, "different signature");
    check_tray(&updates, &events, "different signature");
}

#[test]
fn password_is_offered_in_the_tray_and_a_failed_install_can_be_retried() {
    let a = release(2, 0);
    let world = World::new(offered(&a));
    let updates = Updates::new(world.clone());
    world.state().password = true;
    assert_eq!(updates.look(), Look::Ready);
    assert!(!updates.installs_alone());
    updates.install_quietly();
    no_install(&world.events());
    world.state().install_fails = true;
    updates.install_from_tray();
    assert_eq!(updates.waiting(), Some(a.version.clone()));
    check_tray(&updates, &world.events(), "password declined");
    world.state().install_fails = false;
    updates.install_from_tray();
    let events = world.events();
    assert_eq!(
        events
            .iter()
            .filter_map(|event| match event {
                Event::Installed {
                    when: When::Tray,
                    worked,
                    ..
                } => Some(*worked),
                _ => None,
            })
            .collect::<Vec<_>>(),
        [false, true]
    );
    assert_eq!(
        events
            .iter()
            .filter(|event| matches!(event, Event::Downloading(_)))
            .count(),
        1
    );
    check_log(&events, "password retry");
    check_tray(&updates, &events, "password accepted");
}

#[test]
fn quit_only_installs_the_waiting_offer_after_a_bounded_check() {
    let a = release(2, 0);
    for (reply, delay, password, should_install) in [
        (offered(&a), Duration::ZERO, false, true),
        (offered(&release(3, 0)), Duration::ZERO, false, false),
        (offered(&release(2, 1)), Duration::ZERO, false, false),
        (Feed::Nothing, Duration::ZERO, false, false),
        (Feed::Incompatible(Incompatible::System), Duration::ZERO, false, false),
        (Feed::Incompatible(Incompatible::Computer), Duration::ZERO, false, false),
        (Feed::Unknown, Duration::ZERO, false, false),
        (offered(&a), ASK_AT_QUIT * 2, false, false),
        (offered(&a), Duration::ZERO, true, false),
    ] {
        let world = World::new(offered(&a));
        let updates = Updates::new(world.clone());
        assert_eq!(updates.look(), Look::Ready);
        world.advance(FRESH, FRESH);
        world.state().password = password;
        world.state().script.push_back((delay, reply.clone()));
        world.state().feed = reply;
        let before = world.events().len();
        updates.ask_for_quit();
        updates.ask_for_quit();
        updates.install_at_quit();
        let events = world.events();
        let quitting = &events[before..];
        check_quit(quitting);
        assert_eq!(
            quitting
                .iter()
                .filter(|event| matches!(
                    event,
                    Event::Installed {
                        when: When::Quit,
                        worked: true,
                        ..
                    }
                ))
                .count(),
            usize::from(should_install),
            "{quitting:?}"
        );
        if !should_install {
            no_install(quitting);
        }
        check_log(&events, "Quit");
    }
}

#[test]
fn approval_for_quit_expires_while_the_app_is_asleep() {
    let a = release(2, 0);
    let world = World::new(offered(&a));
    let updates = Updates::new(world.clone());
    assert_eq!(updates.look(), Look::Ready);
    world.advance(FRESH, FRESH);
    let before = world.events().len();
    updates.ask_for_quit();
    world.advance(Duration::ZERO, FRESH);
    updates.install_at_quit();
    let events = world.events();
    check_quit(&events[before..]);
    no_install(&events[before..]);
}

struct Random(u64);

impl Random {
    fn pick(&mut self, count: u64) -> u64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.0 >> 32) % count
    }
}

#[test]
fn two_thousand_update_histories() {
    let mut random = Random(0x7110_2026_d3c2_5eed);
    for sequence in 0..2_000 {
        let mut version = 2;
        let mut revision = 0;
        let mut offer = release(version, revision);
        let mut world = World::new(offered(&offer));
        let mut updates = Updates::new(world.clone());
        for step in 0..30 {
            let context = format!("sequence {sequence}, step {step}");
            let before = world.state().events.len();
            let waiting = updates.waiting();
            let action = random.pick(21);
            match action {
                0 => world.advance(FRESH, FRESH),
                1 => world.advance(Duration::ZERO, FRESH + Duration::from_secs(86_400)),
                2 => world.advance(FRESH, Duration::ZERO),
                3 => world.state().now.day -= Duration::from_secs(7),
                4 => {
                    version += 1;
                    revision = 0;
                    offer = release(version, revision);
                    world.state().feed = offered(&offer);
                }
                5 => {
                    revision += 1;
                    offer = release(version, revision);
                    world.state().feed = offered(&offer);
                }
                6 => world.state().feed = Feed::Unknown,
                7 => world.state().feed = Feed::Nothing,
                8 => world.state().feed = offered(&offer),
                9 | 10 | 11 => {
                    updates.look();
                }
                12 | 13 => updates.install_quietly(),
                14 | 15 => updates.install_from_tray(),
                16 => {
                    updates.ask_for_quit();
                    updates.ask_for_quit();
                    updates.install_at_quit();
                }
                17 => world.state().password = true,
                18 => world.state().password = false,
                19 => {
                    let mut state = world.state();
                    state.install_fails = !state.install_fails;
                }
                _ => {
                    let mut state = world.state();
                    state.download_fails = !state.download_fails;
                }
            }
            let events = world.events();
            let step_events = &events[before..];
            check_log(&events, &context);
            // (After Quit there is no tray any more.)
            if action != 16 {
                check_tray(&updates, &events, &context);
            }
            if step_events
                .iter()
                .any(|event| matches!(event, Event::Answered(_, Feed::Unknown)))
                && !step_events.iter().any(|event| {
                    matches!(
                        event,
                        Event::Answered(_, Feed::Nothing | Feed::Incompatible(_) | Feed::Offers(..))
                    )
                })
            {
                no_install(step_events);
                assert_eq!(updates.waiting(), waiting, "{context}: offline");
            }
            if action == 16 {
                check_quit(step_events);
                // A later click belongs to the next start once Quit has run.
                let next_world = {
                    let state = world.state();
                    let next_world = World::new(state.feed.clone());
                    {
                        let mut next = next_world.state();
                        next.now = state.now;
                        next.password = state.password;
                        next.download_fails = state.download_fails;
                        next.install_fails = state.install_fails;
                    }
                    next_world
                };
                world = next_world;
                updates = Updates::new(world.clone());
            }
        }
    }
}

#[test]
fn quiet_rechecks_after_the_clock_is_set_back() {
    let a = release(2, 0);
    let b = release(3, 0);
    let world = World::new(offered(&a));
    let updates = Updates::new(world.clone());
    assert_eq!(updates.look(), Look::Ready);
    assert!(updates.is_fresh());
    world.state().now.day -= Duration::from_secs(86_400);
    assert!(!updates.is_fresh());
    world.state().feed = offered(&b);
    // It doesn't ask by itself: what isn't fresh is looked at again first (`next_step` in updater.rs).
    updates.install_quietly();
    no_install(&world.events());
    assert_eq!(updates.look(), Look::Ready);
    updates.install_quietly();
    let events = world.events();
    assert!(
        events.iter().any(|event| matches!(
            event, Event::Installed { offer, when: When::Quiet, worked: true, .. } if offer == &b
        )),
        "{events:?}"
    );
    check_log(&events, "clock set back");
}

#[test]
fn a_copy_that_cannot_be_replaced_neither_downloads_nor_installs() {
    let world = World::new(offered(&release(2, 0)));
    world.state().replaceable = false;
    let updates = Updates::new(world.clone());
    updates.look();
    updates.install_quietly();
    updates.install_from_tray();
    updates.ask_for_quit();
    updates.install_at_quit();
    let events = world.events();
    assert!(!events
        .iter()
        .any(|event| matches!(event, Event::Downloading(_))));
    no_install(&events);
}

#[test]
fn a_background_look_drops_the_old_download_when_the_newer_release_is_incompatible() {
    for reason in [Incompatible::System, Incompatible::Computer] {
        let world = World::new(offered(&release(2, 0)));
        let updates = Updates::new(world.clone());
        assert_eq!(updates.look(), Look::Ready);
        let before = world.events().len();
        world.state().feed = Feed::Incompatible(reason);
        assert_eq!(updates.look(), Look::Newest);
        assert_eq!(updates.waiting(), None);
        let events = world.events();
        assert!(matches!(
            &events[before..],
            [Event::Asking(_), Event::Answered(_, Feed::Incompatible(_)), Event::Shown(Shown::Nothing)]
        ), "{events:?}");
        check_log(&events, "incompatible release");
        check_tray(&updates, &events, "incompatible release");
    }
}

#[test]
fn a_settings_check_can_cancel_even_a_fresh_download() {
    for reply in [
        Feed::Nothing,
        Feed::Incompatible(Incompatible::System),
        Feed::Incompatible(Incompatible::Computer),
        offered(&release(3, 0)),
        offered(&release(2, 1)),
    ] {
        for when in [When::Quit, When::Quiet, When::Tray] {
            let world = World::new(offered(&release(2, 0)));
            let updates = Updates::new(world.clone());
            assert_eq!(updates.look(), Look::Ready);
            assert!(updates.is_fresh());
            world.state().feed = reply.clone();
            updates.check();
            match when {
                When::Quit => {
                    updates.ask_for_quit();
                    updates.install_at_quit();
                }
                When::Quiet => updates.install_quietly(),
                When::Tray => updates.install_from_tray(),
                When::Repair => unreachable!(),
            }
            no_install(&world.events());
            assert_eq!(updates.waiting(), None);
            check_tray(&updates, &world.events(), "withdrawn in settings");
        }
    }
}

#[test]
fn quit_does_not_race_a_pending_settings_check_or_wait_for_it() {
    let world = World::new(offered(&release(2, 0)));
    let updates = Arc::new(Updates::new(world.clone()));
    assert_eq!(updates.look(), Look::Ready);
    let (pause, entered, resume) = Pause::new();
    world.state().feed = Feed::Nothing;
    world.state().ask_pause = Some(pause);
    let checking = {
        let updates = updates.clone();
        thread::spawn(move || updates.check())
    };
    entered.recv_timeout(WATCHDOG).unwrap();
    updates.ask_for_quit();
    updates.install_at_quit();
    resume.send(()).unwrap();
    assert_eq!(checking.join().unwrap(), Found::Newest);
    no_install(&world.events());
}

#[test]
fn a_late_offer_or_download_cannot_undo_a_withdrawal() {
    for downloading in [false, true] {
        let world = World::new(offered(&release(2, 0)));
        let updates = Arc::new(Updates::new(world.clone()));
        let (pause, entered, resume) = Pause::new();
        if downloading {
            world.state().download_pause = Some(pause);
        } else {
            world.state().ask_pause = Some(pause);
        }
        let looking = {
            let updates = updates.clone();
            thread::spawn(move || updates.look())
        };
        entered.recv_timeout(WATCHDOG).unwrap();
        world.state().feed = Feed::Nothing;
        assert_eq!(updates.check(), Found::Newest);
        resume.send(()).unwrap();
        looking.join().unwrap();
        updates.install_at_quit();
        no_install(&world.events());
        assert_eq!(updates.waiting(), None);
        check_tray(&updates, &world.events(), "late offer");
    }
}

#[test]
fn a_late_settings_answer_cannot_withdraw_a_newer_offer() {
    let world = World::new(Feed::Nothing);
    let updates = Arc::new(Updates::new(world.clone()));
    let (pause, entered, resume) = Pause::new();
    world.state().ask_pause = Some(pause);
    let checking = {
        let updates = updates.clone();
        thread::spawn(move || updates.check())
    };
    entered.recv_timeout(WATCHDOG).unwrap();
    world.state().feed = offered(&release(3, 0));
    assert_eq!(updates.look(), Look::Ready);
    resume.send(()).unwrap();
    checking.join().unwrap();
    assert_eq!(updates.check(), Found::Newer, "the older answer isn't cached");
    assert_eq!(updates.waiting().as_deref(), Some("3.0.0"));
}

#[test]
fn quit_returns_while_a_download_is_still_blocked() {
    let a = release(2, 0);
    let world = World::new(offered(&a));
    let (pause, entered, resume) = Pause::new();
    world.state().download_pause = Some(pause);
    let updates = Arc::new(Updates::new(world.clone()));
    let looking = {
        let updates = updates.clone();
        thread::spawn(move || updates.look())
    };
    entered.recv_timeout(WATCHDOG).unwrap();
    let before = world.events().len();
    let (done, returned) = mpsc::channel();
    let quitting = thread::spawn(move || {
        updates.install_at_quit();
        done.send(()).unwrap();
    });
    let returned_while_blocked = returned.recv_timeout(Duration::from_millis(750));
    let during_quit = world.events();
    resume.send(()).unwrap();
    looking.join().unwrap();
    quitting.join().unwrap();
    assert!(returned_while_blocked.is_ok(), "Quit waited for a download");
    check_quit(&during_quit[before..]);
    no_install(&during_quit[before..]);
    check_log(&world.events(), "Quit during download");
}

#[test]
fn tray_click_during_a_look_cannot_install_the_superseded_download() {
    let a = release(2, 0);
    let b = release(3, 0);
    let world = World::new(offered(&a));
    let updates = Arc::new(Updates::new(world.clone()));
    assert_eq!(updates.look(), Look::Ready);
    world.advance(FRESH, FRESH);
    world.state().feed = offered(&b);
    let (pause, entered, resume) = Pause::new();
    world.state().ask_pause = Some(pause);
    let looking = {
        let updates = updates.clone();
        thread::spawn(move || updates.look())
    };
    entered.recv_timeout(WATCHDOG).unwrap();
    let (started, clicking) = mpsc::channel();
    let (done, returned) = mpsc::channel();
    let click = {
        let updates = updates.clone();
        thread::spawn(move || {
            started.send(()).unwrap();
            updates.install_from_tray();
            done.send(()).unwrap();
        })
    };
    clicking.recv_timeout(WATCHDOG).unwrap();
    // The click may wait its turn or return while a look holds the work.
    let _ = returned.recv_timeout(Duration::from_millis(100));
    resume.send(()).unwrap();
    looking.join().unwrap();
    click.join().unwrap();
    let events = world.events();
    assert!(
        events.iter().all(|event| match event {
            Event::Installed { offer, when, .. } => offer == &b && *when == When::Tray,
            _ => true,
        }),
        "{events:?}"
    );
    check_log(&events, "tray click during look");
    check_tray(&updates, &events, "tray click during look");
}

struct Scratch(PathBuf);

impl Scratch {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        loop {
            let path = std::env::temp_dir().join(format!(
                "companions-starts-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path),
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(error) => panic!("creating {path:?}: {error}"),
            }
        }
    }

    fn crash(&self, before: u32) {
        let starts = Starts::begin(&self.0);
        assert_eq!(starts.bad_before(), before);
        assert_eq!(starts.needs_repair(), before >= 2);
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn starts_count_once_and_clear_can_be_undone() {
    let dir = Scratch::new();
    let count = dir.0.join(FILE);
    let settings = dir.0.join("settings.json");
    fs::write(&settings, b"settings may be broken").unwrap();
    dir.crash(0);
    assert!(count.is_file());
    dir.crash(1);
    let third = Starts::begin(&dir.0);
    assert_eq!(third.bad_before(), 2);
    assert!(third.needs_repair());
    let before_clear = fs::read(&count).unwrap();
    assert!(third.clear());
    assert!(third.clear());
    assert!(!count.exists());
    third.restore();
    assert_eq!(fs::read(&count).unwrap(), before_clear);
    let fourth = Starts::begin(&dir.0);
    assert_eq!(fourth.bad_before(), 3);
    assert!(fourth.clear());
    dir.crash(0);
    assert_eq!(fs::read(settings).unwrap(), b"settings may be broken");
}

#[test]
fn bad_counts_and_paths_allow_a_normal_start() {
    for contents in [
        b"not json".as_slice(),
        br#"{ "unfinished": 9999999999999999999999999999999999999999 }"#,
        br#"{ "unfinished": -3 }"#,
        br#"{ "unfinished": "2" }"#,
        br#"{ "something_else": 20 }"#,
        &[0xff, 0xfe, 0xfd],
    ] {
        let dir = Scratch::new();
        fs::write(dir.0.join(FILE), contents).unwrap();
        assert!(!Starts::begin(&dir.0).needs_repair(), "{contents:?}");
    }
    let dir = Scratch::new();
    let count = dir.0.join(FILE);
    fs::create_dir(&count).unwrap();
    fs::write(count.join("keep"), b"unreadable as a file").unwrap();
    assert!(!Starts::begin(&dir.0).needs_repair());
    assert_eq!(
        fs::read(count.join("keep")).unwrap(),
        b"unreadable as a file"
    );

    // A file in place of the settings folder also fails when the tests run as root.
    let blocked = dir.0.join("blocked");
    fs::write(&blocked, b"keep").unwrap();
    for _ in 0..4 {
        assert!(!Starts::begin(&blocked).needs_repair());
    }
    assert_eq!(fs::read(blocked).unwrap(), b"keep");
}

#[cfg(unix)]
#[test]
fn a_readable_crash_count_in_an_unwritable_folder_allows_a_normal_start() {
    use std::os::unix::fs::PermissionsExt;

    let dir = Scratch::new();
    dir.crash(0);
    dir.crash(1);
    let count = dir.0.join(FILE);
    let before = fs::read(&count).unwrap();
    let count_permissions = fs::metadata(&count).unwrap().permissions();
    let dir_permissions = fs::metadata(&dir.0).unwrap().permissions();
    fs::set_permissions(&count, fs::Permissions::from_mode(0o400)).unwrap();
    fs::set_permissions(&dir.0, fs::Permissions::from_mode(0o500)).unwrap();
    let can_write = fs::write(dir.0.join("probe"), b"").is_ok();
    let start = (!can_write).then(|| Starts::begin(&dir.0));
    fs::set_permissions(&dir.0, dir_permissions).unwrap();
    fs::set_permissions(&count, count_permissions).unwrap();
    if let Some(start) = start {
        assert!(!start.needs_repair());
        assert_eq!(fs::read(&count).unwrap(), before);
    }
}

/// As the app starts (`updater::repair`): whether the start ended in a repair.
fn start(updates: &Updates<World>, starts: &Starts) -> bool {
    starts.needs_repair() && updates.repair(starts)
}

fn needing_repair(dir: &Scratch) -> Starts {
    dir.crash(0);
    dir.crash(1);
    let starts = Starts::begin(&dir.0);
    assert!(starts.needs_repair());
    starts
}

#[test]
fn repair_does_no_work_before_two_bad_starts() {
    let dir = Scratch::new();
    let world = World::new(offered(&release(2, 0)));
    let updates = Updates::new(world.clone());
    let before = world.events().len();
    for _ in 0..2 {
        assert!(!start(&updates, &Starts::begin(&dir.0)));
    }
    let events = world.events();
    assert!(
        events[before..]
            .iter()
            .all(|event| matches!(event, Event::Shown(_))),
        "{events:?}"
    );
}

#[test]
fn repair_outcomes() {
    let a = release(2, 0);
    for (feed, delay, download_fails, password, install_fails, attempts, success) in [
        (Feed::Nothing, Duration::ZERO, false, false, false, 0, false),
        (Feed::Unknown, Duration::ZERO, false, false, false, 0, false),
        (
            offered(&a),
            Duration::from_secs(60),
            false,
            false,
            false,
            0,
            false,
        ),
        (offered(&a), Duration::ZERO, true, false, false, 0, false),
        (offered(&a), Duration::ZERO, false, true, false, 0, false),
        (offered(&a), Duration::ZERO, false, false, true, 1, false),
        (offered(&a), Duration::ZERO, false, false, false, 1, true),
    ] {
        let dir = Scratch::new();
        let starts = needing_repair(&dir);
        let world = World::new(Feed::Unknown);
        {
            let mut state = world.state();
            state.script.push_back((delay, feed));
            state.download_fails = download_fails;
            state.password = password;
            state.install_fails = install_fails;
        }
        let updates = Updates::new(world.clone());
        assert_eq!(updates.repair(&starts), success, "{:?}", world.events());
        let events = world.events();
        assert!(events.iter().any(|event| matches!(event, Event::Asking(_))));
        for event in &events {
            if let Event::Asking(limit) = event {
                assert!(*limit <= Duration::from_secs(25), "{events:?}");
            }
        }
        assert_eq!(
            events
                .iter()
                .filter_map(|event| match event {
                    Event::Installed { when, worked, .. } => Some((*when, *worked)),
                    _ => None,
                })
                .collect::<Vec<_>>(),
            vec![(When::Repair, success); attempts],
            "{events:?}"
        );
        if password {
            assert_eq!(updates.waiting(), Some(a.version.clone()));
            check_tray(&updates, &events, "repair needs password");
        }
        check_log(&events, "repair");
    }
}

#[test]
fn repair_that_cannot_change_the_app_never_restarts_it() {
    let dir = Scratch::new();
    let world = World::new(offered(&release(2, 0)));
    world.state().install_fails = true;
    for before in 0..32 {
        let starts = Starts::begin(&dir.0);
        assert_eq!(starts.bad_before(), before);
        assert!(!Updates::new(world.clone()).repair(&starts));
    }
    let events = world.events();
    assert!(events.iter().any(|event| matches!(
        event,
        Event::Installed {
            when: When::Repair,
            worked: false,
            ..
        }
    )));
    check_log(&events, "repeated starts");
}

#[test]
fn a_successful_repair_lets_the_next_start_run_without_another_repair() {
    let dir = Scratch::new();
    let world = World::new(offered(&release(2, 0)));
    let starts = needing_repair(&dir);
    assert!(Updates::new(world.clone()).repair(&starts));
    let before = world.events().len();
    for _ in 0..32 {
        let starts = Starts::begin(&dir.0);
        assert!(!start(&Updates::new(world.clone()), &starts));
        assert!(starts.clear());
    }
    let events = world.events();
    assert!(
        events[before..]
            .iter()
            .all(|event| matches!(event, Event::Shown(_))),
        "{events:?}"
    );
}
