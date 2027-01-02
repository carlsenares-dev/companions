//! Who goes where over hours, on made-up desks: monitors come and go, pages load, hide, and answer late, wrongly or never, and a person
//! carries somebody elsewhere. After every second everybody has to be on one page and on no other, and nobody may set off who shouldn't.
//! The clock is a pretend one.

use std::collections::{BTreeMap, BTreeSet};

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
}

#[derive(Debug, Default)]
struct Page {
    shows: BTreeSet<String>,
    walks: Vec<Walk>,
    /// It loads until then, and shows nobody.
    loads: Option<Instant>,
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
    pages: BTreeMap<String, Page>,
    hidden: BTreeSet<String>,
    paused: bool,
    held: Option<String>,
    letters: Vec<Letter>,
    manners: Manners,
    /// The questions that count, by who was asked.
    open: BTreeMap<String, Question>,
    /// The monitors that took part the last time, and since when.
    took_part: Vec<Monitor>,
    changed: Instant,
    /// Who set off, when, and whether it was to make room.
    left: Vec<(Instant, String, bool)>,
    crossings: usize,
}

impl Desk {
    fn new(seed: u64, all: Vec<Monitor>, manners: Manners) -> Desk {
        let now = Instant::now();
        let mut rng = Rng::new(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let cast = Cast::new(&[], &[], WANDER_EVERY, now, &mut rng);
        let pages = all.iter().map(|m| (m.id.clone(), Page::default())).collect();
        Desk {
            rng, now, cast, all, pages, hidden: BTreeSet::new(), paused: false, held: None, letters: Vec::new(), manners, open: BTreeMap::new(),
            took_part: Vec::new(), changed: now, left: Vec::new(), crossings: 0,
        }
    }

    fn with(seed: u64, all: Vec<Monitor>, many: usize) -> Desk {
        let mut desk = Desk::new(seed, all, WILLING);
        (0..many).for_each(|i| desk.joins(&format!("c{i}")));
        desk
    }

    fn ready(&self, monitor: &str) -> bool {
        !self.paused && !self.hidden.contains(monitor) && self.pages.get(monitor).is_some_and(|p| p.loads.is_none())
    }

    fn part(&self) -> Vec<Monitor> {
        self.all.iter().filter(|m| self.ready(&m.id)).cloned().collect()
    }

    /// Where a newcomer can go: where somebody can be seen, else where nothing hides them, else the primary.
    fn places(&self) -> Vec<Monitor> {
        let mut out = self.part();
        if out.is_empty() {
            out = self.all.iter().filter(|m| !self.hidden.contains(&m.id)).cloned().collect();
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
        if let Some(page) = self.pages.get_mut(&monitor).filter(|p| p.loads.is_none()) {
            page.shows.insert(id.to_string());
        }
    }

    fn taken_off(&mut self, id: &str) {
        let Some(m) = self.cast.remove(id) else { return };
        self.stops(&m.monitor, id);
        if let Some(page) = self.pages.get_mut(&m.monitor) {
            page.shows.remove(id);
        }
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
        let late = if self.rng.unit() < 0.1 { 30.0 } else { 1.5 };
        let at = self.now + secs(late * self.rng.unit());
        self.letters.push(Letter { at, question, gone });
    }

    /// A page is made anew: what it was doing is gone, and later it has who the app says.
    fn loads(&mut self, monitor: &str, time: Duration) {
        self.cast.calls_off(monitor);
        self.pages.insert(monitor.to_string(), Page { loads: Some(self.now + time), ..Page::default() });
    }

    fn plugs(&mut self, all: Vec<Monitor>) {
        self.all = all;
        let there: Vec<String> = self.all.iter().map(|m| m.id.clone()).collect();
        self.pages.retain(|id, _| there.contains(id));
        for id in &there {
            if !self.pages.contains_key(id) {
                let time = secs(3.0 + 7.0 * self.rng.unit());
                self.loads(id, time);
            }
        }
        let places = self.places();
        let there: Vec<&str> = there.iter().map(String::as_str).collect();
        for id in self.cast.rehome(&there, &refs(&places), self.now) {
            self.shows(&id);
        }
    }

    fn hides(&mut self, monitor: &str) {
        self.hidden.insert(monitor.to_string());
        self.cast.calls_off(monitor);
    }

    fn pauses(&mut self, on: bool) {
        self.paused = on;
        for m in self.all.iter().filter(|_| on) {
            self.cast.calls_off(&m.id);
        }
    }

    fn carried(&mut self, id: &str, to: &str) {
        let from = self.cast.get(id).unwrap().monitor.clone();
        if !self.ready(&from) || !self.ready(to) || !self.pages[&from].shows.contains(id) {
            return;
        }
        self.stops(&from, id);
        if from != to {
            self.pages.get_mut(&from).unwrap().shows.remove(id);
            self.pages.get_mut(to).unwrap().shows.insert(id.to_string());
            self.cast.get_mut(id).unwrap().moves_to(to.to_string(), self.now);
        }
        self.cast.put(id, self.now);
    }

    /// One of all the things that can happen.
    fn something(&mut self, desk: &[Monitor], next: &mut usize) {
        let what = below(&mut self.rng, 13);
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
            (3, _) => self.hidden.clear(),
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
                let m = self.cast.get_mut(&id).unwrap();
                m.failed = Some(Failure { text: "oops".into(), last: false });
                let on = m.monitor.clone();
                self.stops(&on, &id);
            }
            (11, Some(id)) => self.cast.get_mut(&id).unwrap().failed = None,
            (12, Some(id)) => {
                let on = self.cast.get(&id).unwrap().monitor.clone();
                self.stops(&on, &id);
                self.held = Some(id);
            }
            _ => self.held = None,
        }
    }

    // ---------- a second ----------

    fn second(&mut self) {
        self.closes_questions();
        self.now += SECOND;
        let now = self.now;
        let mut done = Vec::new();
        for (id, page) in self.pages.iter_mut() {
            if page.loads.take_if(|at| *at <= now).is_some() {
                page.shows = self.cast.on(id).into_iter().collect();
            }
            if self.paused || self.hidden.contains(id) {
                page.walks.iter_mut().for_each(|w| w.until += SECOND);
                continue;
            }
            let (over, others): (Vec<Walk>, Vec<Walk>) = std::mem::take(&mut page.walks).into_iter().partition(|w| w.until <= now);
            page.walks = others;
            for walk in over.iter().filter(|w| !w.breaks) {
                page.shows.remove(&walk.question.id);
            }
            done.extend(over);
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
        if self.all.len() < 2 {
            self.cast.rests();
        } else {
            let held = self.held.clone();
            if let Some(id) = self.cast.asks(&refs(&part), now, &mut self.rng, |id| held.as_deref() == Some(id)) {
                self.asked(&part, &id);
            }
        }
        self.closes_questions();
        self.everybody_is_somewhere();
    }

    /// A question is over when whoever was asked isn't there any more, its page can't show it, or nobody answered for long.
    fn closes_questions(&mut self) {
        let mut open = std::mem::take(&mut self.open);
        open.retain(|id, q| {
            self.cast.get(id).is_some_and(|m| m.monitor == q.from) && self.ready(&q.from) && self.now - q.at <= ANSWER_WITHIN
        });
        self.open = open;
    }

    fn asked(&mut self, part: &[Monitor], id: &str) {
        let now = self.now;
        let m = self.cast.get(id).unwrap().clone();
        let asked = m.leaving.clone().unwrap();
        // Whoever can't or shouldn't go isn't asked, and never two at once.
        assert!(self.left.last().is_none_or(|(at, ..)| now >= *at + APART), "{id} sets off right after another one");
        assert!(now >= self.changed + SETTLES, "{id} sets off right after the monitors changed");
        assert!(m.failed.is_none() && self.held.as_deref() != Some(id), "{id} can't go");
        assert!(m.put_at.is_none_or(|at| now >= at + PUT_FOR), "{id} was put there");
        assert!(m.monitor != asked.to && self.ready(&m.monitor) && self.ready(&asked.to), "{id} can't go from {} to {}", m.monitor, asked.to);
        let makes_room = |m: &Member| m.leaving.as_ref().is_some_and(|l| l.room);
        assert!(self.cast.members.iter().filter(|m| makes_room(m)).count() <= 1, "{id} isn't the only one that is to make room");
        let question = Question { id: id.into(), from: m.monitor, to: asked.to, side: asked.side, number: asked.question, at: now };
        assert!(self.open.insert(id.into(), question.clone()).is_none(), "{id} is asked already");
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

        // What its page does with it.
        let page = &self.pages[&question.from];
        let walking = page.walks.iter().any(|w| w.question.id == id);
        let free = !walking && page.shows.contains(id);
        if walking && self.rng.unit() < 0.5 {
            return;
        }
        let silent = self.rng.unit() < self.manners.silent;
        if !free || (!silent && self.rng.unit() >= self.manners.yes) {
            self.writes(question, false);
            return;
        }
        let long = if silent { 100.0 + 400.0 * self.rng.unit() } else { 0.0 };
        let until = now + secs(long + 5.0 + 35.0 * self.rng.unit());
        let breaks = self.rng.unit() < self.manners.breaks;
        self.pages.get_mut(&question.from).unwrap().walks.push(Walk { question, until, breaks });
    }

    fn answered(&mut self, Letter { question, gone, .. }: Letter) {
        let Question { id, from, to, side, number, .. } = question;
        if !self.pages.contains_key(&from) {
            return; // (that monitor is gone)
        }
        let counts = self.open.get(&id).is_some_and(|open| open.number == number);
        let there = self.cast.get(&id).is_some_and(|m| m.monitor == from);
        let over = counts && self.ready(&to);
        let wanted = (gone && there).then(|| if over { (to.clone(), side.opposite()) } else { (from.clone(), side) });
        let part = self.part();
        let outcome = self.cast.answers(&id, &from, Answer { question: number, side, gone }, &refs(&part), self.now);
        let comes = match outcome {
            Outcome::Comes { monitor, side } => Some((monitor, side)),
            Outcome::Old | Outcome::Stays => None,
        };
        assert_eq!(comes, wanted, "where {id} comes in");
        if counts {
            self.open.remove(&id);
        }
        if let Some((monitor, _)) = comes {
            self.crossings += usize::from(monitor != from);
            self.pages.get_mut(&monitor).unwrap().shows.insert(id);
        }
    }

    fn everybody_is_somewhere(&self) {
        for m in &self.cast.members {
            let on: Vec<&String> = self.pages.iter().filter(|(_, p)| p.shows.contains(&m.id)).map(|(id, _)| id).collect();
            match on.as_slice() {
                [] => {
                    let loads = self.pages.get(&m.monitor).is_some_and(|p| p.loads.is_some());
                    assert!(loads || self.letters.iter().any(|l| l.gone && l.question.id == m.id), "{} is lost", m.id);
                }
                [one] => assert_eq!(*one, &m.monitor, "{} is somewhere else than the app says", m.id),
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

/// A while in which everything happens, then nothing any more until nobody has to make room.
fn a_desk_for_a_while(seed: u64) {
    let mut rng = Rng::new(seed.wrapping_mul(0xD134_2543_DE82_EF95));
    let desk = some_desk(&mut rng);
    let most = if rng.unit() < 0.1 { 50 } else { 12 };
    let mut many = 1 + below(&mut rng, most);
    let yes = [0.0, 0.3, 0.6, 1.0][below(&mut rng, 4)];
    let silent = if rng.unit() < 0.3 { 0.4 } else { 0.0 };
    let breaks = if rng.unit() < 0.3 { 0.1 } else { 0.0 };
    let mut d = Desk::new(seed, desk.clone(), Manners { yes, silent, breaks });
    (0..=many).for_each(|i| d.joins(&format!("c{i}")));
    for _ in 0..800 {
        if rng.unit() < 0.025 {
            d.something(&desk, &mut many);
        }
        d.second();
    }

    d.pauses(false);
    d.hidden.clear();
    d.held = None;
    d.plugs(desk);
    d.manners = Manners { yes: yes.max(0.5), silent: 0.0, breaks: 0.0 };
    for m in d.cast.members.iter_mut() {
        (m.failed, m.put_at) = (None, None);
    }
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
                for seed in (1..=DESKS).filter(|seed| seed % workers == worker) {
                    let run = std::panic::catch_unwind(|| a_desk_for_a_while(seed));
                    if let Err(cause) = run {
                        eprintln!("desk {seed}");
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
