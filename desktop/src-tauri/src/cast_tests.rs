//! Who goes where over hours, on made-up desks: monitors come and go, pages load, hide, and answer late, twice, after they were replaced or
//! never, and a person carries somebody elsewhere. After every second everybody has to be on one page and on no other, and there once: a page
//! that is told again to let somebody in would show it. And nobody may set off who shouldn't. The clock is a pretend one.
//!
//! Each desk is played once more, and there anything that is said between the app and a page can be lost or come late, and a page can be silent
//! for a while and go on. That can be wrong for a moment. But once all that was under way is over, and each page has had two signs of life
//! answered, everybody has to be on the page that the app names, and on no other (`Desk::comes_to_rest`).

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use super::*;
use crate::geometry::Rect;

const SECOND: Duration = Duration::from_secs(1);
const MINUTE: u64 = 60;
const HOUR: u64 = 60 * MINUTE;

fn secs(s: f64) -> Duration {
    Duration::from_secs_f64(s)
}

fn screen(id: &str, primary: bool, (left, top): (i32, i32), (w, h): (i32, i32), scale: f64) -> Monitor {
    let bounds = Rect::new(left, top, left + w, top + h);
    Monitor { id: id.into(), primary, bounds, work: bounds, scale, dpr: scale, cutouts: Vec::new() }
}

/// So many equal monitors side by side, the primary on the left.
fn row(many: i32) -> Vec<Monitor> {
    (0..many).map(|i| screen(&format!("s{i}"), i == 0, (1920 * i, 0), (1920, 1080), 1.0)).collect()
}

fn refs(monitors: &[Monitor]) -> Vec<&Monitor> {
    monitors.iter().collect()
}

fn below(rng: &mut Rng, n: usize) -> usize {
    (rng.unit() * n as f64) as usize
}

/// Two to four monitors of any kind, each put at an edge or a corner of another one, or a little way off.
fn some_desk(rng: &mut Rng) -> Vec<Monitor> {
    let sizes = [(1920, 1080), (2560, 1440), (1080, 1920), (3840, 2160), (1512, 982), (1280, 800), (5120, 1440)];
    let many = 2 + below(rng, 3);
    let mut out: Vec<Monitor> = Vec::new();
    while out.len() < many {
        let (w, h) = sizes[below(rng, sizes.len())];
        let scale = [1.0, 1.0, 1.25, 1.5, 2.0][below(rng, 5)];
        let mut at = (0, 0);
        if !out.is_empty() {
            let b = out[below(rng, out.len())].bounds;
            let (side, place) = (below(rng, 6), rng.unit());
            let along = |from: i32, edge: i32, len: i32| from - len + (place * f64::from(edge + len)) as i32;
            at = match side {
                0 => (b.right, along(b.top, b.height(), h)),
                1 => (b.left - w, along(b.top, b.height(), h)),
                2 => (along(b.left, b.width(), w), b.top - h),
                3 => (along(b.left, b.width(), w), b.bottom),
                4 => (b.right, b.bottom),
                _ => (b.right + 300, b.top - 200),
            };
        }
        let next = screen(&format!("s{}", out.len()), out.is_empty(), at, (w, h), scale);
        if out.iter().all(|m| m.bounds.intersect(&next.bounds).is_none()) {
            out.push(next);
        }
    }
    ordered(out)
}

/// What the test itself remembers of a question.
#[derive(Clone, Debug)]
struct Question {
    id: String,
    from: String,
    /// The number of the page that was asked.
    page: u64,
    to: String,
    side: Side,
    number: u64,
    at: Instant,
}

/// Somebody is on its way to the edge until then. It `breaks` off at the end, or it is gone.
#[derive(Debug)]
struct Walk {
    question: Question,
    until: Instant,
    breaks: bool,
}

#[derive(Debug)]
struct Letter {
    at: Instant,
    question: Question,
    gone: bool,
    /// The same one comes once more.
    again: bool,
}

/// What a page is told. (In the hand one comes and goes as in any other way.)
#[derive(Clone, Debug)]
enum Event {
    Shows(String),
    LetsGo(String),
    Asks(Question),
    /// It runs, in that stretch between two pauses, or (None) it is paused.
    Runs(Option<u64>),
}

/// One thing that is another way on a page than the app says.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Wrong {
    Missing(String),
    There(String),
    Walks(u64),
    Runs(Option<u64>),
}

/// The app's answer to a sign of life, as `overlay::transfer::Truth`.
#[derive(Clone, Debug)]
struct Truth {
    cast: Vec<String>,
    trip: Option<u64>,
    runs: Option<u64>,
}

#[derive(Debug, Default)]
struct Page {
    number: u64,
    /// Everybody it was told to show, as often as it was told.
    shows: Vec<String>,
    walks: Vec<Walk>,
    /// It loads until then, and shows nobody.
    loads: Option<Instant>,
    /// It is silent from then until then, and nothing happens on it.
    hangs: Option<(Instant, Instant)>,
    runs: Option<u64>,
    /// What is on its way to it, in its order.
    mail: VecDeque<(Instant, Event)>,
    /// What waits until a companion has loaded, each with the stretch in which it came.
    queue: VecDeque<(Event, Option<u64>)>,
    busy: Option<Instant>,
    /// What was wrong at its last sign of life, and the answer to that one.
    wrong: BTreeSet<Wrong>,
    last: Option<Truth>,
}

impl Page {
    fn has(&self, id: &str) -> bool {
        self.shows.iter().any(|x| x == id)
    }

    fn lets_go(&mut self, id: &str) {
        if let Some(i) = self.shows.iter().position(|x| x == id) {
            self.shows.remove(i);
        }
    }

    fn live(&self) -> bool {
        self.loads.is_none() && self.hangs.is_none()
    }

    /// Nothing is under way to it or on it.
    fn rests(&self) -> bool {
        self.live() && self.busy.is_none() && self.mail.is_empty() && self.queue.is_empty() && self.walks.is_empty()
    }
}

/// How often one that is asked goes at all, doesn't answer for minutes, and turns around at the edge.
#[derive(Clone, Copy, Debug)]
struct Manners {
    yes: f64,
    silent: f64,
    breaks: f64,
}

const WILLING: Manners = Manners { yes: 0.6, silent: 0.0, breaks: 0.0 };

struct Desk {
    rng: Rng,
    now: Instant,
    cast: Cast,
    all: Vec<Monitor>,
    /// Those the system lists now. Their windows come and go a little later (`plugs`).
    listed: Vec<Monitor>,
    pages: BTreeMap<String, Page>,
    /// How many pages there were.
    loaded: u64,
    hidden: BTreeSet<String>,
    paused: bool,
    held: Option<String>,
    letters: Vec<Letter>,
    manners: Manners,
    /// Anything that is said can be lost or come late.
    lossy: bool,
    /// Everybody has to be somewhere after every second.
    strict: bool,
    /// Nobody is asked to go anywhere.
    still: bool,
    /// The stretch each page is in, or the next one it runs in.
    stretches: BTreeMap<String, u64>,
    given_up: BTreeSet<String>,
    /// The questions that wait for an answer, by who was asked.
    open: BTreeMap<String, Question>,
    /// The monitors that took part the last time, and since when, without a pause.
    took_part: Vec<Monitor>,
    changed: Instant,
    /// When the last one came in over an edge, of those that nothing called off.
    arrived: Option<Instant>,
    /// Who set off, when, and whether it was to make room.
    left: Vec<(Instant, String, bool)>,
    crossings: usize,
}

impl Desk {
    fn new(seed: u64, all: Vec<Monitor>, manners: Manners) -> Desk {
        let now = Instant::now();
        let mut rng = Rng::new(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let cast = Cast::new(&[], &[], WANDER_EVERY, now, &mut rng);
        let pages = all.iter().map(|m| (m.id.clone(), Page { runs: Some(0), ..Page::default() })).collect();
        Desk {
            rng, now, cast, listed: all.clone(), all, pages, loaded: 0, hidden: BTreeSet::new(), paused: false, held: None, letters: Vec::new(),
            manners, lossy: false, strict: true, still: false, stretches: BTreeMap::new(), given_up: BTreeSet::new(), open: BTreeMap::new(),
            took_part: Vec::new(), changed: now, arrived: None, left: Vec::new(), crossings: 0,
        }
    }

    fn with(seed: u64, all: Vec<Monitor>, many: usize) -> Desk {
        let mut desk = Desk::new(seed, all, WILLING);
        (0..many).for_each(|i| desk.joins(&format!("c{i}")));
        desk
    }

    fn ready(&self, monitor: &str) -> bool {
        let listed = self.listed.iter().any(|m| m.id == monitor);
        listed && self.stretch(monitor).is_some() && self.pages.get(monitor).is_some_and(Page::live)
    }

    /// The stretch that page is to run in, if it isn't to be paused.
    fn stretch(&self, monitor: &str) -> Option<u64> {
        let paused = self.paused || self.hidden.contains(monitor);
        (!paused).then(|| self.stretches.get(monitor).copied().unwrap_or_default())
    }

    fn part(&self) -> Vec<Monitor> {
        self.all.iter().filter(|m| self.ready(&m.id)).cloned().collect()
    }

    /// Where a newcomer can go: where somebody can be seen, else where nothing hides them, else the primary.
    fn places(&self) -> Vec<Monitor> {
        let mut out = self.part();
        if out.is_empty() {
            out = self.all.iter().filter(|m| !self.hidden.contains(&m.id) && !self.given_up.contains(&m.id)).cloned().collect();
        }
        if out.is_empty() {
            out.extend(self.all.first().cloned());
        }
        out
    }

    fn counts(&self) -> Vec<usize> {
        self.all.iter().map(|m| self.cast.on(&m.id).len()).collect()
    }

    // ---------- what happens there ----------

    fn joins(&mut self, id: &str) {
        let places = self.places();
        let to = self.cast.fairest(&refs(&places)).unwrap();
        self.cast.add(id, &to, self.now, &mut self.rng);
        self.shows(id);
    }

    fn shows(&mut self, id: &str) {
        let monitor = self.cast.get(id).unwrap().monitor.clone();
        self.tells(&monitor, Event::Shows(id.into()));
    }

    /// A page hears it at once, unless something else is still on its way there or things get lost here.
    fn tells(&mut self, monitor: &str, event: Event) {
        let (lossy, now) = (self.lossy, self.now);
        let Some(page) = self.pages.get_mut(monitor).filter(|p| p.loads.is_none()) else { return };
        if !lossy && page.live() && page.busy.is_none() && page.mail.is_empty() && page.queue.is_empty() {
            let during = page.runs;
            self.hears(monitor, event, during);
        } else if !lossy || self.rng.unit() >= 0.15 {
            let late = if lossy { secs(4.0 * self.rng.unit() * self.rng.unit()) } else { Duration::ZERO };
            let after = page.mail.back().map_or(now, |(at, _)| *at);
            page.mail.push_back(((now + late).max(after), event));
        }
    }

    /// It is that event's turn. `during`: the stretch in which it came.
    fn hears(&mut self, monitor: &str, event: Event, during: Option<u64>) {
        let strict = self.strict;
        let Some(page) = self.pages.get_mut(monitor) else { return };
        match event {
            Event::Shows(id) => {
                if strict || !page.has(&id) {
                    page.shows.push(id);
                }
            }
            Event::LetsGo(id) => {
                page.lets_go(&id);
                self.stops(monitor, &id);
            }
            Event::Asks(question) => {
                let goes_on = during.is_some() && page.runs == during;
                self.is_asked(monitor, question, goes_on);
            }
            Event::Runs(stretch) => {
                page.runs = stretch;
                let walks: Vec<String> = page.walks.iter().map(|w| w.question.id.clone()).collect();
                for id in walks {
                    self.stops(monitor, &id);
                }
            }
        }
    }

    fn taken_off(&mut self, id: &str) {
        let Some(m) = self.cast.remove(id) else { return };
        self.open.remove(id);
        self.tells(&m.monitor, Event::LetsGo(id.into()));
    }

    /// Something comes between before it is at the edge: its page says that it stayed.
    fn stops(&mut self, monitor: &str, id: &str) {
        let Some(page) = self.pages.get_mut(monitor) else { return };
        let (stopped, others): (Vec<Walk>, Vec<Walk>) = std::mem::take(&mut page.walks).into_iter().partition(|w| w.question.id == id);
        page.walks = others;
        for walk in stopped {
            self.writes(walk.question, false);
        }
    }

    fn writes(&mut self, question: Question, gone: bool) {
        let late = if self.lossy && self.rng.unit() < 0.1 { 30.0 } else { 0.9 };
        let at = self.now + secs(late * self.rng.unit());
        if self.rng.unit() < 0.1 {
            let later = if self.rng.unit() < 0.5 { 20.0 } else { 1500.0 };
            let at = at + secs(later * self.rng.unit());
            self.letters.push(Letter { at, question: question.clone(), gone, again: true });
        }
        if !self.lossy || self.rng.unit() >= 0.15 {
            self.letters.push(Letter { at, question, gone, again: false });
        }
    }

    /// A page is made anew: what it was doing is gone, and later it has who the app says.
    fn loads(&mut self, monitor: &str, time: Duration) {
        self.cast.starts_over(monitor);
        self.open.retain(|_, q| q.from != monitor);
        self.given_up.remove(monitor);
        self.loaded += 1;
        self.pages.insert(monitor.to_string(), Page { number: self.loaded, loads: Some(self.now + time), ..Page::default() });
    }

    /// It hasn't said anything for long: nobody waits for it.
    fn gives_up(&mut self, monitor: &str) {
        self.cast.starts_over(monitor);
        self.open.retain(|_, q| q.from != monitor);
        self.given_up.insert(monitor.to_string());
        self.rehomes();
    }

    /// Whoever is on no monitor that is there goes to another one.
    fn rehomes(&mut self) {
        let none_is_up = self.all.iter().all(|m| self.given_up.contains(&m.id));
        let there: Vec<String> = self.all.iter().map(|m| m.id.clone()).filter(|id| none_is_up || !self.given_up.contains(id)).collect();
        let there: Vec<&str> = there.iter().map(String::as_str).collect();
        let places = self.places();
        for id in self.cast.rehome(&there, &refs(&places), self.now) {
            self.open.remove(&id);
            self.shows(&id);
        }
    }

    fn plugs(&mut self, all: Vec<Monitor>) {
        self.listed = all.clone();
        self.all = all;
        let there: Vec<String> = self.all.iter().map(|m| m.id.clone()).collect();
        self.pages.retain(|id, _| there.contains(id));
        self.given_up.retain(|id| there.contains(id));
        for id in &there {
            if !self.pages.contains_key(id) {
                let time = secs(3.0 + 7.0 * self.rng.unit());
                self.loads(id, time);
            }
        }
        self.rehomes();
    }

    /// Each page that is to be paused now and wasn't, or the other way round, is told. Nobody goes away from a paused one any more.
    /// (As in `overlay::Shared::sync_pause`.)
    fn switches(&mut self, switch: impl FnOnce(&mut Desk)) {
        let there: Vec<String> = self.all.iter().map(|m| m.id.clone()).collect();
        let ran: Vec<bool> = there.iter().map(|id| self.stretch(id).is_some()).collect();
        switch(self);
        for (id, ran) in there.iter().zip(ran) {
            if self.stretch(id).is_some() == ran {
                continue;
            }
            if ran {
                *self.stretches.entry(id.clone()).or_default() += 1;
                self.cast.calls_off(id);
                self.changed = self.now;
                self.open.retain(|_, q| q.from != *id);
            }
            let runs = self.stretch(id);
            self.tells(id, Event::Runs(runs));
        }
    }

    fn hides(&mut self, monitor: &str) {
        self.switches(|d| {
            d.hidden.insert(monitor.to_string());
        });
    }

    fn pauses(&mut self, on: bool) {
        self.switches(|d| d.paused = on);
    }

    fn unhides(&mut self) {
        self.switches(|d| d.hidden.clear());
    }

    fn carried(&mut self, id: &str, to: &str) {
        let from = self.cast.get(id).unwrap().monitor.clone();
        if !self.ready(&from) || !self.ready(to) || !self.pages[&from].has(id) {
            return;
        }
        self.stops(&from, id);
        if from != to {
            self.open.remove(id);
            self.cast.get_mut(id).unwrap().moves_to(to.to_string(), self.now);
            self.tells(&from, Event::LetsGo(id.into()));
            self.tells(to, Event::Shows(id.into()));
        }
        self.cast.put(id, self.now);
    }

    /// One of all the things that can happen.
    fn something(&mut self, desk: &[Monitor], next: &mut usize) {
        let what = below(&mut self.rng, if self.lossy { 18 } else { 16 });
        let monitor = self.all[below(&mut self.rng, self.all.len())].id.clone();
        let who = self.cast.ids();
        let who = self.rng.pick(&(0..who.len()).collect::<Vec<_>>()).map(|i| who[i].clone());
        match (what, who) {
            (0, _) if self.all.len() > 1 => {
                let rest = self.all.iter().filter(|m| m.id != monitor).cloned().collect();
                self.plugs(rest);
            }
            (1, _) => self.plugs(desk.to_vec()),
            (2, _) => self.hides(&monitor),
            (3, _) => self.unhides(),
            (4, _) => self.pauses(true),
            (5, _) => self.pauses(false),
            (6, _) => {
                *next += 1;
                self.joins(&format!("c{next}"));
            }
            (7, Some(id)) if self.cast.members.len() > 1 => self.taken_off(&id),
            (8, _) if self.ready(&monitor) => {
                let time = secs(2.0 + 4.0 * self.rng.unit());
                self.loads(&monitor, time);
            }
            (9, Some(id)) => self.carried(&id, &monitor),
            (10, Some(id)) => {
                // It stops with an error, and its page says so.
                let on = self.cast.get(&id).unwrap().monitor.clone();
                if !self.pages[&on].live() || !self.pages[&on].has(&id) {
                    return;
                }
                self.stops(&on, &id);
                self.pages.get_mut(&on).unwrap().lets_go(&id);
                if !self.lossy || self.rng.unit() < 0.5 {
                    self.cast.get_mut(&id).unwrap().failed = Some(Failure { text: "oops".into(), last: false });
                }
            }
            (11, Some(id)) => self.tries_again(&id),
            (12, Some(id)) => {
                let on = self.cast.get(&id).unwrap().monitor.clone();
                self.stops(&on, &id);
                self.held = Some(id);
            }
            // Over again within the same second.
            (13, _) => {
                self.pauses(true);
                self.pauses(false);
            }
            // The list is another one, or empty, before any window comes or goes.
            (14, _) => self.listed.retain(|m| m.id != monitor),
            (15, _) => self.listed.clear(),
            (16 | 17, _) if self.pages[&monitor].live() => {
                let until = self.now + secs(60.0 * self.rng.unit());
                self.pages.get_mut(&monitor).unwrap().hangs = Some((self.now, until));
            }
            _ => self.held = None,
        }
    }

    fn tries_again(&mut self, id: &str) {
        if self.cast.get_mut(id).unwrap().failed.take().is_some() {
            self.shows(id);
        }
    }

    // ---------- a second ----------

    fn second(&mut self) {
        self.now += SECOND;
        let now = self.now;
        let mut done = Vec::new();
        let (mut attached, mut silent) = (Vec::new(), Vec::new());
        for (id, page) in self.pages.iter_mut() {
            if page.loads.take_if(|at| *at <= now).is_some() {
                attached.push(id.clone());
            }
            if let Some((since, until)) = page.hangs {
                if until <= now {
                    page.hangs = None;
                    self.given_up.remove(id);
                } else if now - since >= 30 * SECOND && !self.given_up.contains(id) {
                    silent.push(id.clone());
                }
            }
            if page.runs.is_none() || !page.live() {
                page.walks.iter_mut().for_each(|w| w.until += SECOND);
                continue;
            }
            let (over, others): (Vec<Walk>, Vec<Walk>) = std::mem::take(&mut page.walks).into_iter().partition(|w| w.until <= now);
            page.walks = others;
            for walk in over.iter().filter(|w| !w.breaks) {
                page.lets_go(&walk.question.id);
                let counts = self.open.get(&walk.question.id).is_some_and(|q| q.number == walk.question.number);
                assert!(!counts || self.arrived.is_none_or(|at| now >= at + APART), "{} leaves right after another one", walk.question.id);
            }
            done.extend(over);
        }
        for id in attached {
            let (shows, runs) = (self.cast.on(&id), self.stretch(&id));
            self.cast.members.iter_mut().filter(|m| m.monitor == id).for_each(|m| m.failed = None);
            let page = self.pages.get_mut(&id).unwrap();
            (page.shows, page.runs) = (shows, runs);
        }
        for id in silent {
            self.gives_up(&id);
        }
        for walk in done {
            self.writes(walk.question, !walk.breaks);
        }
        let (mut come, later): (Vec<Letter>, Vec<Letter>) = std::mem::take(&mut self.letters).into_iter().partition(|l| l.at <= now);
        self.letters = later;
        come.sort_by_key(|l| l.at);
        for letter in come {
            self.answered(letter);
        }

        // (As in `overlay::transfer::wander`.)
        let part = if self.all.len() < 2 { Vec::new() } else { self.part() };
        if part != self.took_part {
            self.took_part = part.clone();
            self.changed = now;
        }
        self.cast.forgets(now);
        self.open.retain(|_, q| now - q.at <= ANSWER_WITHIN);
        if self.all.len() < 2 {
            self.cast.rests();
        } else if !self.still {
            let held = self.held.clone();
            if let Some(id) = self.cast.asks(&refs(&part), now, &mut self.rng, |id| held.as_deref() == Some(id)) {
                self.asked(&part, &id);
            }
        }
        let there: Vec<String> = self.pages.keys().cloned().collect();
        for id in &there {
            self.gets_its_mail(id);
            self.gives_a_sign_of_life(id);
        }
        if self.strict {
            self.everybody_is_somewhere();
        }
    }

    /// What has come for it. A pause never waits for its turn, and everything else does while a companion loads.
    fn gets_its_mail(&mut self, monitor: &str) {
        let now = self.now;
        while let Some(page) = self.pages.get_mut(monitor).filter(|p| p.live()) {
            if page.mail.front().is_none_or(|(at, _)| *at > now) {
                break;
            }
            let Some((_, event)) = page.mail.pop_front() else { break };
            let during = page.runs;
            match event {
                Event::Runs(_) => self.hears(monitor, event, during),
                _ => page.queue.push_back((event, during)),
            }
        }
        while let Some(page) = self.pages.get_mut(monitor).filter(|p| p.live()) {
            if page.busy.is_some_and(|until| until > now) {
                break;
            }
            page.busy = None;
            let Some((event, during)) = page.queue.pop_front() else { break };
            if self.lossy && matches!(event, Event::Shows(_)) && self.rng.unit() < 0.2 {
                // Its design loads first, and all that comes after it waits.
                page.busy = Some(now + secs(6.0 * self.rng.unit()));
            }
            self.hears(monitor, event, during);
        }
    }

    /// Once a second, whatever it does: it compares what it has with the answer, and sets right what was another way the last time, too
    /// (desktop/app/agree.js).
    fn gives_a_sign_of_life(&mut self, monitor: &str) {
        let truth = Truth { cast: self.cast.seen_on(monitor), trip: self.cast.question_on(monitor), runs: self.stretch(monitor) };
        let luck = if self.lossy { self.rng.unit() } else { 1.0 };
        let Some(page) = self.pages.get_mut(monitor).filter(|p| p.live()) else { return };
        // The answer is lost, or it is one from before.
        let answer = match luck {
            l if l < 0.15 => return,
            l if l < 0.25 => page.last.clone().unwrap_or_else(|| truth.clone()),
            _ => truth.clone(),
        };
        page.last = Some(truth);
        let walks = page.walks.iter().map(|w| w.question.number).filter(|n| Some(*n) != answer.trip);
        let mut wrong: BTreeSet<Wrong> = walks.map(Wrong::Walks).collect();
        if page.runs != answer.runs {
            wrong.insert(Wrong::Runs(answer.runs));
        }
        if page.busy.is_none() && page.queue.is_empty() {
            wrong.extend(answer.cast.iter().filter(|id| !page.has(id)).cloned().map(Wrong::Missing));
            wrong.extend(page.shows.iter().filter(|id| !answer.cast.contains(id)).cloned().map(Wrong::There));
        }
        let twice: Vec<Wrong> = wrong.intersection(&page.wrong).cloned().collect();
        page.wrong = wrong.difference(&page.wrong).cloned().collect();
        for what in twice {
            let during = self.pages[monitor].runs;
            match what {
                Wrong::Missing(id) => self.hears(monitor, Event::Shows(id), during),
                Wrong::There(id) => self.hears(monitor, Event::LetsGo(id), during),
                Wrong::Runs(runs) => self.hears(monitor, Event::Runs(runs), during),
                Wrong::Walks(number) => {
                    let who = self.pages[monitor].walks.iter().find(|w| w.question.number == number).map(|w| w.question.id.clone());
                    who.iter().for_each(|id| self.stops(monitor, id));
                }
            }
        }
    }

    /// Nobody is asked any more and nothing gets lost, until all that was under way is over and each page has had two signs of life answered
    /// since. Then everybody is on the page that the app names, once, and on no other.
    fn comes_to_rest(&mut self) {
        let lossy = std::mem::replace(&mut self.lossy, false);
        self.still = true;
        let (mut rested, mut waited) = (0, 0);
        while rested < 2 {
            self.second();
            let counts = |l: &Letter| self.open.get(&l.question.id).is_some_and(|q| q.number == l.question.number);
            let rests = self.pages.values().all(Page::rests) && !self.letters.iter().any(counts);
            rested = if rests { rested + 1 } else { 0 };
            waited += 1;
            assert!(waited < 30 * MINUTE, "it never comes to rest");
        }
        for (id, page) in &self.pages {
            let (mut has, mut belongs) = (page.shows.clone(), self.cast.seen_on(id));
            has.sort();
            belongs.sort();
            assert_eq!(has, belongs, "on the page of {id}, and by the app's list");
            assert_eq!(page.runs, self.stretch(id), "whether the page of {id} runs");
        }
        self.still = false;
        self.lossy = lossy;
    }

    fn asked(&mut self, part: &[Monitor], id: &str) {
        let now = self.now;
        let m = self.cast.get(id).unwrap().clone();
        let asked = m.leaving.clone().unwrap();
        let to = asked.to;
        // Whoever can't or shouldn't go isn't asked, and nobody while another one is on its way.
        assert!(self.left.last().is_none_or(|(at, ..)| now >= *at + APART), "{id} sets off right after another one");
        assert!(now >= self.changed + SETTLES, "{id} sets off right after the monitors changed");
        assert!(m.failed.is_none() && self.held.as_deref() != Some(id), "{id} can't go");
        assert!(m.put_at.is_none_or(|at| now >= at + PUT_FOR), "{id} was put there");
        assert!(m.monitor != to && self.ready(&m.monitor) && self.ready(&to), "{id} can't go from {} to {to}", m.monitor);
        assert!(self.open.is_empty(), "{id} isn't the only one that goes: {:?}", self.open);
        let page = self.pages[&m.monitor].number;
        let question = Question { id: id.into(), from: m.monitor, page, to, side: asked.side, number: asked.question, at: now };
        self.open.insert(id.into(), question.clone());
        self.left.push((now, id.into(), asked.room));

        // Where everybody will be, by what the pages were asked.
        let at = |place: &str| part.iter().position(|s| s.id == place);
        let mut will: Vec<usize> = vec![0; part.len()];
        for m in &self.cast.members {
            if let Some(i) = self.open.get(&m.id).and_then(|q| at(&q.to)).or_else(|| at(&m.monitor)) {
                will[i] += 1;
            }
        }
        let goal = targets(&refs(part), will.iter().sum());
        if asked.room {
            let from = at(&question.from).unwrap();
            assert!(will[from] > 0 || goal[from] == 0, "{id} leaves nobody behind: {will:?} for {goal:?}");
        } else {
            assert!(will.iter().zip(&goal).all(|(w, g)| w.abs_diff(*g) <= 1), "{id} goes where there are enough: {will:?} for {goal:?}");
        }

        let from = question.from.clone();
        self.tells(&from, Event::Asks(question));
    }

    /// What its page does with the question. `goes_on`: no pause came since it has it.
    fn is_asked(&mut self, monitor: &str, question: Question, goes_on: bool) {
        let (now, page) = (self.now, &self.pages[monitor]);
        let free = goes_on && page.has(&question.id) && !page.walks.iter().any(|w| w.question.id == question.id);
        let silent = self.rng.unit() < self.manners.silent;
        if !free || (!silent && self.rng.unit() >= self.manners.yes) {
            self.writes(question, false);
            return;
        }
        let long = if silent { 100.0 + 400.0 * self.rng.unit() } else { 0.0 };
        let until = now + secs(long + 5.0 + 35.0 * self.rng.unit());
        let breaks = self.rng.unit() < self.manners.breaks;
        self.pages.get_mut(monitor).unwrap().walks.push(Walk { question, until, breaks });
    }

    fn answered(&mut self, Letter { question, gone, .. }: Letter) {
        let Question { id, from, page, to, side, number, .. } = question;
        let Some(there) = self.pages.get(&from) else { return }; // (that monitor is gone)
        let replaced = there.number != page;
        // (Who was called off and is gone all the same is back with its page's next signs of life.)
        let open = !replaced && self.open.get(&id).is_some_and(|open| open.number == number && self.now - open.at <= ANSWER_WITHIN);
        let wanted = (open && gone).then(|| if self.ready(&to) { (to, side.opposite()) } else { (from.clone(), side) });
        // (As in `overlay::transfer::wandered`.)
        let part = self.part();
        let outcome = if replaced { Outcome::Old } else { self.cast.answers(&id, &from, Answer { question: number, gone }, &refs(&part), self.now) };
        let comes = match outcome {
            Outcome::Comes { monitor, side } => Some((monitor, side)),
            Outcome::Old | Outcome::Stays => None,
        };
        assert_eq!(comes, wanted, "where {id} comes in");
        if open {
            self.open.remove(&id);
        }
        if let Some((monitor, _)) = comes {
            self.arrived = Some(self.now);
            self.crossings += usize::from(monitor != from);
            self.tells(&monitor, Event::Shows(id));
        }
    }

    /// Whether its page let it go and says so in a letter that counts.
    fn says_so(&self, id: &str) -> bool {
        let Some(open) = self.open.get(id) else { return false };
        self.letters.iter().any(|l| l.gone && !l.again && l.question.id == id && l.question.number == open.number)
    }

    fn everybody_is_somewhere(&self) {
        for m in &self.cast.members {
            let times = |p: &Page| p.shows.iter().filter(|id| **id == m.id).count();
            let on: Vec<(&String, usize)> = self.pages.iter().map(|(id, p)| (id, times(p))).filter(|(_, times)| *times > 0).collect();
            match on.as_slice() {
                [] => {
                    // (Called off, and gone all the same: its page has just seen that.)
                    let back = |p: &Page| p.loads.is_some() || p.wrong.contains(&Wrong::Missing(m.id.clone()));
                    let soon = m.failed.is_some() || self.pages.get(&m.monitor).is_some_and(back);
                    assert!(soon || self.says_so(&m.id), "{} is lost", m.id);
                }
                [(one, 1)] => assert_eq!(*one, &m.monitor, "{} is somewhere else than the app says", m.id),
                more => panic!("{} is on {more:?}", m.id),
            }
        }
        for id in self.pages.values().flat_map(|p| &p.shows) {
            assert!(self.cast.get(id).is_some(), "{id} isn't on screen any more");
        }
    }

    /// Whether somebody is still to make room.
    fn uneven(&self) -> bool {
        let part = self.part();
        let counts = self.cast.counts(&refs(&part));
        patience(&counts, &targets(&refs(&part), counts.iter().sum())).is_some()
    }

    fn runs(&mut self, seconds: u64) {
        (0..seconds).for_each(|_| self.second());
    }
}

/// A while in which everything happens, then nothing any more until nobody has to make room. `lossy`: see above.
fn a_desk_for_a_while(seed: u64, lossy: bool) {
    let mut rng = Rng::new(seed.wrapping_mul(0xD134_2543_DE82_EF95));
    let desk = some_desk(&mut rng);
    let most = if rng.unit() < 0.1 { 50 } else { 12 };
    let mut many = 1 + below(&mut rng, most);
    let yes = [0.0, 0.3, 0.6, 1.0][below(&mut rng, 4)];
    let silent = if rng.unit() < 0.3 { 0.4 } else { 0.0 };
    let breaks = if rng.unit() < 0.3 { 0.1 } else { 0.0 };
    let mut d = Desk::new(seed, desk.clone(), Manners { yes, silent, breaks });
    (d.lossy, d.strict) = (lossy, !lossy);
    (0..=many).for_each(|i| d.joins(&format!("c{i}")));
    for _ in 0..800 {
        if rng.unit() < 0.025 {
            d.something(&desk, &mut many);
        }
        // The windows follow the list.
        if d.listed != d.all && rng.unit() < 0.3 {
            let list = if d.listed.is_empty() { d.all.clone() } else { d.listed.clone() };
            d.plugs(list);
        }
        d.second();
        if lossy && rng.unit() < 0.005 {
            d.comes_to_rest();
        }
    }

    d.pauses(false);
    d.unhides();
    d.held = None;
    d.plugs(desk);
    d.manners = Manners { yes: yes.max(0.5), silent: 0.0, breaks: 0.0 };
    for id in d.cast.ids() {
        d.tries_again(&id);
        d.cast.get_mut(&id).unwrap().put_at = None;
    }
    d.comes_to_rest();
    (d.lossy, d.strict) = (false, true);
    // One goes at a time, and some say no again and again.
    let longest = 30 * MINUTE + 2 * MINUTE * d.cast.members.len() as u64;
    let (mut quiet, mut uneven) = (0, 0);
    while quiet < 10 * MINUTE || uneven > 0 {
        d.second();
        quiet += 1;
        uneven = if d.uneven() { uneven + 1 } else { 0 };
        assert!(uneven <= longest, "still uneven after {uneven} s: {:?}", d.counts());
    }
}

#[test]
fn whatever_happens_nobody_is_lost_and_in_the_end_there_is_somebody_everywhere() {
    const DESKS: u64 = 2000;
    let workers = std::thread::available_parallelism().map_or(2, |n| n.get() as u64).min(4);
    std::thread::scope(|scope| {
        for worker in 0..workers {
            scope.spawn(move || {
                let desks = (1..=DESKS).filter(|seed| seed % workers == worker).flat_map(|seed| [(seed, false), (seed, true)]);
                for (seed, lossy) in desks {
                    let run = std::panic::catch_unwind(|| a_desk_for_a_while(seed, lossy));
                    if let Err(cause) = run {
                        eprintln!("desk {seed}, lossy: {lossy}");
                        std::panic::resume_unwind(cause);
                    }
                }
            });
        }
    });
}

#[test]
fn ten_of_them_are_on_all_screens_all_day() {
    for all in [row(2), row(3)] {
        let mut d = Desk::with(5, all, 10);
        for second in 0..24 * HOUR {
            d.second();
            assert!(d.counts().iter().all(|&n| n > 0), "after {second} s: {:?}", d.counts());
        }
        assert!(d.crossings > 24 * 5, "they get about: {}", d.crossings);
    }
}

#[test]
fn a_single_one_goes_over_and_comes_back() {
    let mut d = Desk::with(5, row(2), 1);
    let (mut before, mut went) = (d.counts(), [0, 0]);
    for _ in 0..24 * HOUR {
        d.second();
        let now = d.counts();
        if now != before {
            went[usize::from(now[1] == 1)] += 1;
            before = now;
        }
    }
    assert!(went[0] > 5 && went[1] > 5, "{went:?}");
    assert!(d.left.iter().all(|(.., room)| !room), "nobody sends it");
}

#[test]
fn monitors_that_come_fill_up_one_by_one() {
    for (many, all, within) in [(2, 2, 15 * MINUTE), (10, 2, 25 * MINUTE), (10, 3, 30 * MINUTE), (20, 3, 45 * MINUTE)] {
        let mut d = Desk::with(7, row(1), many);
        d.runs(30 * MINUTE);
        d.plugs(row(all));
        let goal = targets(&refs(&row(all)), many);
        let spread = |counts: &[usize]| counts.iter().zip(&goal).all(|(c, g)| *c > 0 && c.abs_diff(*g) <= 1);
        let mut took = 0;
        while !spread(&d.counts()) {
            d.second();
            took += 1;
            assert!(took <= within, "{many} on {all} after {took} s: {:?}", d.counts());
        }
        assert!(took > 20, "{many} on {all} after only {took} s");
    }
}

#[test]
fn after_an_hours_pause_they_dont_all_set_off() {
    let mut d = Desk::with(5, row(2), 50);
    d.runs(30 * MINUTE);
    d.pauses(true);
    d.runs(HOUR);
    d.pauses(false);
    let before = d.left.len();
    d.runs(20);
    assert_eq!(d.left.len(), before, "nobody at once");
    d.runs(40);
    assert!(d.left.len() <= before + 2, "{:?}", &d.left[before..]);
}

#[test]
fn who_was_put_somewhere_stays_there_for_an_hour() {
    let mut d = Desk::with(5, row(2), 8);
    let (id, to) = (d.cast.on("s0")[0].clone(), "s1");
    d.runs(30);
    d.carried(&id, to);
    let (at, before) = (d.now, d.left.len());
    d.runs(HOUR - 1);
    assert_eq!(d.cast.get(&id).unwrap().monitor, to);
    assert!(d.left.len() > before && d.left[before..].iter().all(|(_, who, _)| *who != id), "others go");
    d.runs(3 * HOUR);
    assert!(d.left.iter().any(|(t, who, _)| *who == id && *t >= at + PUT_FOR), "and then it goes again too");
}
