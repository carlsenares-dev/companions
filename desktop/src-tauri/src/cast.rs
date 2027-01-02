//! Who is on screen and on which monitor: the cast. Native code decides who is on screen and where
//! every companion is; each monitor's overlay runtime only shows the ones on its monitor, and the
//! settings window shows this list as its membership. They are spread over all monitors by the room
//! there is (`screens.rs`): dealt that way at the start, and from then on a free one goes to a
//! neighbouring monitor now and then, or because there is more room (`Cast::asks`). Who is on
//! screen is saved in the settings (`SAVED_KEY`), where they are is not. Plain logic without
//! windows, so the placement rules are tested here.

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::screens::{fairest, hop, neighbours, patience, routes, targets, Hop, Route};
use crate::system::Monitor;

/// The companions on screen when nothing else is asked for: Bit, the app's face.
pub const DEFAULT_CAST: &[&str] = &["bit"];

/// The settings key that keeps who is on screen: a JSON list of ids, in order.
pub const SAVED_KEY: &str = "desktop.cast";

/// How long a companion stays on one monitor before it may wander off, on average.
pub const WANDER_EVERY: Duration = Duration::from_secs(15 * 60);

// The other waits. They get shorter with `Cast::wander_every` (`Cast::scaled`).
/// Nobody else sets off for this long after one was asked, whatever for, nor after it is over there.
const APART: Duration = Duration::from_secs(8);
/// Nobody sets off for this long after the monitors that take part changed: one came or went, or everything was paused.
const SETTLES: Duration = Duration::from_secs(20);
/// One that was asked to make room said no: the next one is asked after this, and all of them once more after that.
const AFTER_A_NO: Duration = Duration::from_secs(10);
const AFTER_ALL: Duration = Duration::from_secs(60);
/// Whoever a person put somewhere isn't asked to go for this long.
const PUT_FOR: Duration = Duration::from_secs(60 * 60);

/// Whoever isn't gone this long after the question doesn't go any more.
const ANSWER_WITHIN: Duration = Duration::from_secs(180);

/// An edge of a monitor.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    Top,
    Bottom,
}

impl Side {
    pub fn opposite(self) -> Side {
        match self {
            Side::Left => Side::Right,
            Side::Right => Side::Left,
            Side::Top => Side::Bottom,
            Side::Bottom => Side::Top,
        }
    }
}

#[derive(Clone, Debug)]
pub struct Member {
    pub id: String,
    /// `Monitor::id` of the monitor it is on.
    pub monitor: String,
    /// Since when.
    pub since: Instant,
    /// When it may wander to another monitor next.
    pub next_wander: Instant,
    /// It was asked to go to another monitor and its page hasn't answered yet.
    pub leaving: Option<Leaving>,
    /// When a person put it where it is.
    pub put_at: Option<Instant>,
    /// The monitor it had to leave because that was gone: it is the first to go back.
    pub was_on: Option<String>,
    /// The page that has it reported that it stopped with an error (`overlay::failed`): it is off the
    /// screen there until it is tried again, though nobody took it off.
    pub failed: Option<Failure>,
}

/// What one was asked. Only one at a time is on its way to another monitor.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Leaving {
    /// The side of its monitor it goes over.
    pub side: Side,
    /// The monitor it goes to.
    pub to: String,
    /// The number of the question: no two have the same. Its answer counts, once, and no other one. Called off, the question is gone:
    /// the page hears that with its next signs of life (`overlay::transfer::Truth`).
    pub question: u64,
    /// It is to make room (`Cast::makes_room`), not on a trip of its own.
    pub room: bool,
    pub at: Instant,
}

/// What a page answers: whether it is `gone`, or stayed.
#[derive(Clone, Copy, Debug)]
pub struct Answer {
    pub question: u64,
    pub gone: bool,
}

/// What comes of an answer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Outcome {
    /// Nobody waits for that answer (any more): nothing comes of it.
    Old,
    Stays,
    /// It comes in there, over that side.
    Comes { monitor: String, side: Side },
}

/// Why one stopped: the error in words, for the log, and whether it was the `last` time: its page
/// then doesn't put it on screen again before the next start.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Failure {
    pub text: String,
    pub last: bool,
}

impl Member {
    /// It is on another monitor now, where the page there shows it anew.
    pub fn moves_to(&mut self, monitor: String, now: Instant) {
        self.monitor = monitor;
        self.since = now;
        self.leaving = None;
        self.put_at = None;
        self.was_on = None;
        self.failed = None;
    }

    /// Whether it can be asked to go somewhere else. `put_for`: how long it stays where a person put it.
    fn may_go(&self, now: Instant, put_for: Duration) -> bool {
        self.leaving.is_none() && self.failed.is_none() && self.put_at.is_none_or(|at| now >= at + put_for)
    }
}

/// A small random number source (xorshift); wandering needs no better.
pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Rng {
        Rng(seed | 1)
    }
    pub fn from_clock() -> Rng {
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(1, |d| d.as_nanos() as u64);
        Rng::new(nanos ^ 0x9E37_79B9_7F4A_7C15)
    }
    /// A number in 0..1.
    pub fn unit(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
    /// About `mean`, give or take a third.
    pub fn around(&mut self, mean: Duration) -> Duration {
        mean.mul_f64(0.67 + 0.66 * self.unit())
    }
    /// The first wait of somebody whose others are about `mean`: from a fifteenth to four thirds of that (1 to 20 minutes), so that
    /// those who begin together don't all go at once.
    fn first(&mut self, mean: Duration) -> Duration {
        mean.mul_f64((1.0 + 19.0 * self.unit()) / 15.0)
    }
    pub fn pick<T: Copy>(&mut self, items: &[T]) -> Option<T> {
        if items.is_empty() {
            return None;
        }
        Some(items[((self.unit() * items.len() as f64) as usize).min(items.len() - 1)])
    }
}

/// Monitors in overlay order: the primary first, then left to right, top to bottom.
pub fn ordered(mut monitors: Vec<Monitor>) -> Vec<Monitor> {
    monitors.sort_by_key(|m| (!m.primary, m.bounds.left, m.bounds.top));
    monitors
}

pub struct Cast {
    pub members: Vec<Member>,
    pub wander_every: Duration,
    /// How many questions were asked (`Leaving::question`).
    questions: u64,
    pace: Pace,
}

/// What `Cast::asks` keeps in mind from one second to the next.
#[derive(Debug, Default)]
struct Pace {
    /// The monitors that took part the last time, and until when nobody sets off because others did before.
    seen: Vec<Monitor>,
    settles: Option<Instant>,
    /// Nobody sets off before that, since somebody just did.
    calm: Option<Instant>,
    /// Since when somebody is to make room, and by how much this wait is longer than others.
    uneven: Option<(Instant, f64)>,
    /// Who said no to that, and when the next one is asked.
    refused: Vec<String>,
    again: Option<Instant>,
}

impl Pace {
    /// It is as it should be, or begins anew: nobody has to make room.
    fn even(&mut self) {
        self.uneven = None;
        self.refused.clear();
        self.again = None;
    }
}

impl Cast {
    /// Everyone in `lists` (one list per monitor in `ordered` order; more lists than monitors
    /// put the rest on the primary). An id listed twice is kept once, where it was first listed.
    /// Without monitors they all wait for their place (`rehome`).
    pub fn new(lists: &[Vec<String>], monitors: &[Monitor], wander_every: Duration, now: Instant, rng: &mut Rng) -> Cast {
        let primary = monitors.first().map(|m| m.id.clone()).unwrap_or_default();
        let mut cast = Cast { members: Vec::new(), wander_every, questions: 0, pace: Pace::default() };
        for (i, list) in lists.iter().enumerate() {
            let monitor = monitors.get(i).map_or(primary.clone(), |m| m.id.clone());
            for id in list {
                cast.add(id, &monitor, now, rng);
            }
        }
        cast
    }

    pub fn ids(&self) -> Vec<String> {
        self.members.iter().map(|m| m.id.clone()).collect()
    }

    pub fn on(&self, monitor: &str) -> Vec<String> {
        self.members.iter().filter(|m| m.monitor == monitor).map(|m| m.id.clone()).collect()
    }

    /// Who is to be seen there: all of those but who stopped with an error.
    pub fn seen_on(&self, monitor: &str) -> Vec<String> {
        self.members.iter().filter(|m| m.monitor == monitor && m.failed.is_none()).map(|m| m.id.clone()).collect()
    }

    /// The number of the question that is open there. (Only one is anywhere.)
    pub fn question_on(&self, monitor: &str) -> Option<u64> {
        self.members.iter().filter(|m| m.monitor == monitor).find_map(|m| m.leaving.as_ref()).map(|asked| asked.question)
    }

    pub fn get(&self, id: &str) -> Option<&Member> {
        self.members.iter().find(|m| m.id == id)
    }

    pub fn get_mut(&mut self, id: &str) -> Option<&mut Member> {
        self.members.iter_mut().find(|m| m.id == id)
    }

    /// Puts `id` on screen on `monitor`; false when it is on screen already.
    pub fn add(&mut self, id: &str, monitor: &str, now: Instant, rng: &mut Rng) -> bool {
        if self.get(id).is_some() {
            return false;
        }
        let next_wander = now + rng.first(self.wander_every);
        self.members.push(Member {
            id: id.to_string(), monitor: monitor.to_string(), since: now, next_wander, leaving: None, put_at: None, was_on: None, failed: None,
        });
        true
    }

    /// Takes `id` off screen; returns where it was, if it was on screen.
    pub fn remove(&mut self, id: &str) -> Option<Member> {
        let i = self.members.iter().position(|m| m.id == id)?;
        Some(self.members.remove(i))
    }

    /// Where a Show me plays (`panel::show_me`): on the monitor of the companion `id`, else on its
    /// partner's (`with`), else on the monitor `visits` (both come as visitors there). A partner on screen on
    /// another monitor than that comes over to it: `partner_from` is the monitor it leaves.
    pub fn show_place(&self, id: &str, with: Option<&str>, visits: &str) -> ShowPlace {
        let partner = with.and_then(|w| self.get(w));
        let monitor = self.get(id).or(partner).map_or_else(|| visits.to_string(), |m| m.monitor.clone());
        let partner_from = partner.filter(|p| p.monitor != monitor).map(|p| p.monitor.clone());
        ShowPlace { monitor, partner_from }
    }

    /// How many are on each of `screens`. Who is on the way counts where it goes, as long as that is one of them.
    fn counts(&self, screens: &[&Monitor]) -> Vec<usize> {
        let place = |id: &str| screens.iter().position(|s| s.id == id);
        let mut out = vec![0; screens.len()];
        for m in &self.members {
            if let Some(i) = m.leaving.as_ref().and_then(|l| place(&l.to)).or_else(|| place(&m.monitor)) {
                out[i] += 1;
            }
        }
        out
    }

    /// The one of `screens` where one more goes (`screens::fairest`).
    pub fn fairest(&self, screens: &[&Monitor]) -> Option<String> {
        fairest(screens, &self.counts(screens)).map(|i| screens[i].id.clone())
    }

    /// Members that are on none of the monitors `there` (theirs is gone, or they have none yet) move to
    /// `screens`, one after the other to where it is their turn. Returns who moved. With no screens
    /// nobody moves (they wait for one).
    pub fn rehome(&mut self, there: &[&str], screens: &[&Monitor], now: Instant) -> Vec<String> {
        let gone = |m: &Member| !there.contains(&m.monitor.as_str());
        // (Where they were going doesn't count any more.)
        self.members.iter_mut().filter(|m| gone(m)).for_each(|m| m.leaving = None);
        let mut moved = Vec::new();
        for i in 0..self.members.len() {
            if !gone(&self.members[i]) {
                continue;
            }
            let Some(to) = self.fairest(screens) else { break };
            let m = &mut self.members[i];
            let from = std::mem::take(&mut m.monitor);
            m.moves_to(to, now);
            m.was_on = (!from.is_empty()).then_some(from);
            moved.push(m.id.clone());
        }
        moved
    }

    /// A person put it where it is now.
    pub fn put(&mut self, id: &str, now: Instant) {
        if let Some(m) = self.get_mut(id) {
            m.put_at = Some(now);
            m.was_on = None;
        }
    }

    /// That monitor is paused: nobody goes away from it any more, and nobody anywhere sets off for a while, however short the pause is.
    pub fn calls_off(&mut self, monitor: &str) {
        self.starts_over(monitor);
        self.rests();
    }

    /// What the page of that monitor was asked doesn't count any more, since it is gone or gives no sign of life: everybody is still there.
    pub fn starts_over(&mut self, monitor: &str) {
        for m in self.members.iter_mut().filter(|m| m.monitor == monitor) {
            m.leaving = None;
        }
    }

    /// Who was asked and isn't gone by now doesn't go any more: as if it had said no.
    pub fn forgets(&mut self, now: Instant) {
        for i in 0..self.members.len() {
            let too_late = |asked: &mut Leaving| now.saturating_duration_since(asked.at) > ANSWER_WITHIN;
            let Some(asked) = self.members[i].leaving.take_if(too_late) else { continue };
            if asked.room {
                self.refuses(i, now);
            }
        }
    }

    /// Nobody can go anywhere now. When that is over, it is as if the monitors were others.
    pub fn rests(&mut self) {
        self.pace.seen.clear();
    }

    /// Who is asked now to go to another monitor, if anybody (what it is asked is in its `leaving`). Call it once a second. `screens` are
    /// the monitors that take part, in overlay order; `held` says who is in the person's hand.
    ///
    /// Somebody is asked because there is more room elsewhere, or because its own time has come. Nobody as long as another one is on its way,
    /// nor within `APART` after it was asked or is over there, nor for a while after the monitors changed or were paused: whoever's time
    /// came in that while gets another one, so that they don't all go at once.
    pub fn asks(&mut self, screens: &[&Monitor], now: Instant, rng: &mut Rng, held: impl Fn(&str) -> bool) -> Option<String> {
        if !same_screens(&self.pace.seen, screens) {
            self.pace.seen = screens.iter().map(|&m| m.clone()).collect();
            self.pace.settles = Some(now + self.scaled(SETTLES));
            self.pace.even();
        }
        if self.pace.settles.is_some_and(|until| now < until) {
            let every = self.wander_every;
            for m in self.members.iter_mut().filter(|m| now >= m.next_wander) {
                m.next_wander = now + rng.first(every);
            }
            return None;
        }
        if screens.len() < 2 || self.pace.calm.is_some_and(|until| now < until) || self.members.iter().any(|m| m.leaving.is_some()) {
            return None;
        }
        let (counts, routes) = (self.counts(screens), routes(screens));
        let goal = targets(screens, counts.iter().sum());
        let (who, side, to, room) = match self.makes_room(screens, (&counts, &goal), &routes, now, rng, &held) {
            Some((who, side, to)) => (who, side, to, true),
            None => self.wanders(screens, (&counts, &goal), &routes, now, rng, &held).map(|(who, side, to)| (who, side, to, false))?,
        };
        self.questions += 1;
        self.pace.calm = Some(now + self.scaled(APART));
        let (question, next_wander) = (self.questions, now + rng.around(self.wander_every));
        let m = &mut self.members[who];
        m.next_wander = next_wander;
        m.leaving = Some(Leaving { side, to: screens[to].id.clone(), question, room, at: now });
        Some(m.id.clone())
    }

    /// Somebody goes where there is more room, if it has been uneven for long enough (`screens::patience`). Who came from that monitor
    /// when it went goes first, then whoever has been where it is the longest. One that says no is left alone: somebody else is
    /// asked, and all of them once more a while later.
    fn makes_room(
        &mut self,
        screens: &[&Monitor],
        (counts, goal): (&[usize], &[usize]),
        routes: &[Route],
        now: Instant,
        rng: &mut Rng,
        held: &impl Fn(&str) -> bool,
    ) -> Option<(usize, Side, usize)> {
        let Some(wait) = patience(counts, goal) else {
            self.pace.even();
            return None;
        };
        let (since, longer) = *self.pace.uneven.get_or_insert_with(|| (now, rng.around(Duration::from_secs(1)).as_secs_f64()));
        if now < since + self.scaled(wait).mul_f64(longer) || self.pace.again.is_some_and(|at| now < at) {
            return None;
        }
        let put_for = self.scaled(PUT_FOR);
        let free = |m: &Member, on: &str| m.monitor == on && m.may_go(now, put_for) && !held(&m.id) && !self.pace.refused.contains(&m.id);
        let can: Vec<bool> = screens.iter().map(|s| self.members.iter().any(|m| free(m, &s.id))).collect();
        if let Some(Hop { from, side, next, to }) = hop(counts, goal, routes, &can) {
            let (from, to) = (&screens[from].id, &screens[to].id);
            let who = self.members.iter().enumerate()
                .filter(|&(_, m)| free(m, from))
                .min_by_key(|&(_, m)| (m.was_on.as_ref() != Some(to), m.since))
                .map(|(i, _)| i);
            return who.map(|who| (who, side, next));
        }
        if !self.pace.refused.is_empty() {
            self.pace.refused.clear();
            self.pace.again = Some(now + self.scaled(AFTER_ALL));
        }
        None
    }

    /// The next one to wander off, if anyone's time has come: to a neighbour, as long as no screen has two more or two fewer than
    /// belong there then. One that can't go now tries again a while later.
    fn wanders(
        &mut self,
        screens: &[&Monitor],
        (counts, goal): (&[usize], &[usize]),
        routes: &[Route],
        now: Instant,
        rng: &mut Rng,
        held: &impl Fn(&str) -> bool,
    ) -> Option<(usize, Side, usize)> {
        let (every, put_for) = (self.wander_every, self.scaled(PUT_FOR));
        for (who, m) in self.members.iter_mut().enumerate() {
            if now < m.next_wander {
                continue;
            }
            m.next_wander = now + rng.around(every);
            let Some(from) = screens.iter().position(|s| s.id == m.monitor) else { continue };
            if !m.may_go(now, put_for) || held(&m.id) {
                continue;
            }
            let fits = |to: usize| (0..counts.len()).all(|i| (counts[i] + usize::from(i == to)).abs_diff(goal[i] + usize::from(i == from)) <= 1);
            let open: Vec<(usize, Side)> = neighbours(routes, from).into_iter().filter(|&(to, _)| fits(to)).collect();
            if let Some((to, side)) = rng.pick(&open) {
                return Some((who, side, to));
            }
        }
        None
    }

    /// The page of `monitor` answers for `id`. Gone over the edge, it comes in on the monitor it was asked to go to, if that is one of `screens`
    /// now. Else it comes back in where it went out. Nothing at all comes of an answer to another question than the one that is open: it came
    /// late, or twice, or that was called off. Who is gone all the same is back with that page's next signs of life.
    pub fn answers(&mut self, id: &str, monitor: &str, Answer { question, gone }: Answer, screens: &[&Monitor], now: Instant) -> Outcome {
        self.forgets(now);
        let Some(i) = self.members.iter().position(|m| m.id == id && m.monitor == monitor) else { return Outcome::Old };
        let Some(asked) = self.members[i].leaving.take_if(|l| l.question == question) else { return Outcome::Old };
        if !gone {
            if asked.room {
                self.refuses(i, now);
            }
            return Outcome::Stays;
        }
        self.pace.calm = Some(now + self.scaled(APART));
        let to = asked.to;
        if screens.iter().all(|s| s.id != to) {
            return Outcome::Comes { monitor: monitor.to_string(), side: asked.side };
        }
        if asked.room {
            // The next wait counts from when this one set out.
            let longer = self.pace.uneven.map_or(1.0, |(_, longer)| longer);
            self.pace.even();
            self.pace.uneven = Some((asked.at, longer));
        }
        self.members[i].moves_to(to.clone(), now);
        Outcome::Comes { monitor: to, side: asked.side.opposite() }
    }

    fn refuses(&mut self, i: usize, now: Instant) {
        self.pace.refused.push(self.members[i].id.clone());
        self.pace.again = Some(now + self.scaled(AFTER_A_NO));
    }

    /// `COMPANIONS_DEBUG_WANDER` makes the other waits shorter in the same proportion.
    fn scaled(&self, wait: Duration) -> Duration {
        wait.mul_f64(self.wander_every.as_secs_f64() / WANDER_EVERY.as_secs_f64())
    }
}

fn same_screens(before: &[Monitor], now: &[&Monitor]) -> bool {
    before.len() == now.len()
        && before.iter().zip(now).all(|(a, b)| a.id == b.id && a.primary == b.primary && a.bounds == b.bounds && a.scale == b.scale)
}

/// Where a Show me plays (`Cast::show_place`).
#[derive(Debug, PartialEq, Eq)]
pub struct ShowPlace {
    /// The monitor whose overlay plays it.
    pub monitor: String,
    /// The monitor its partner leaves to come over, when that is another one.
    pub partner_from: Option<String>,
}

/// Who is on screen, as the settings keep it (under `SAVED_KEY`).
pub fn saved(ids: &[String]) -> String {
    serde_json::to_string(ids).unwrap_or_else(|_| "[]".into())
}

/// The list to save now that `on_screen` are on screen, from the one saved before: everyone keeps
/// their place, new ones come at the end, and who was taken off goes. An id that isn't `known` stays
/// in its place, though it isn't on screen: a made companion whose file is damaged or missing today
/// is on screen again once it is back. Only `removed`, whom the person took away just now, goes
/// whether it is known or not.
///
/// With nobody on screen and such ids left, a `null` ends the list: the person emptied the screen
/// (`restore`).
pub fn saved_after(before: Option<&str>, on_screen: &[String], removed: Option<&str>, known: impl Fn(&str) -> bool) -> String {
    let mut ids: Vec<String> = Vec::new();
    for id in listed(before).into_iter().chain(on_screen.iter().cloned()) {
        let stays = on_screen.contains(&id) || (removed != Some(id.as_str()) && !known(&id));
        if stays && !ids.contains(&id) {
            ids.push(id);
        }
    }
    if on_screen.is_empty() && !ids.is_empty() {
        let list: Vec<Option<&String>> = ids.iter().map(Some).chain([None]).collect();
        return serde_json::to_string(&list).unwrap_or_else(|_| "[]".into());
    }
    saved(&ids)
}

/// The ids in a saved list, in their order.
fn listed(saved: Option<&str>) -> Vec<String> {
    let list = saved.and_then(|text| serde_json::from_str::<Vec<serde_json::Value>>(text).ok()).unwrap_or_default();
    list.iter().filter_map(|v| v.as_str()).map(String::from).collect()
}

/// Where in a saved list `id` is, to give it that place again later (`saved_with`).
pub fn place(saved: Option<&str>, id: &str) -> Option<usize> {
    listed(saved).iter().position(|x| x == id)
}

/// A saved list with `id` at `place`, or at the end of a list that has become shorter.
pub fn saved_with(before: Option<&str>, id: &str, place: usize) -> String {
    let mut ids = listed(before);
    ids.retain(|x| x != id);
    ids.insert(place.min(ids.len()), id.to_string());
    saved(&ids)
}

/// Who is on screen at start, from the saved list (`saved`): the default cast when nothing
/// was saved or it can't be read; ids listed twice are kept once, and ids that aren't companions
/// (any more), or can't be on screen, are skipped (`known`; the saved list keeps
/// them: `saved_after`). With none of them left it is the default cast again, but an empty list, or
/// one that ends with `null`, stays empty: everyone was taken off screen.
pub fn restore(saved: Option<&str>, known: impl Fn(&str) -> bool) -> Vec<String> {
    let default = || DEFAULT_CAST.iter().map(|id| id.to_string()).collect::<Vec<_>>();
    let Some(list) = saved.and_then(|text| serde_json::from_str::<Vec<serde_json::Value>>(text).ok()) else {
        return default();
    };
    let mut ids: Vec<String> = Vec::new();
    for id in list.iter().filter_map(|v| v.as_str()) {
        if known(id) && !ids.iter().any(|x| x == id) {
            ids.push(id.to_string());
        }
    }
    if ids.is_empty() && !list.is_empty() && !list.iter().any(|v| v.is_null()) {
        return default();
    }
    ids
}

/// Where along the edge it comes in (0..1 of the target's width, for the top and bottom; the
/// floor decides the height for the sides): from the point it left, in desktop coordinates.
pub fn entry_at(target: &Monitor, side: Side, x: i32) -> f64 {
    match side {
        Side::Top | Side::Bottom => {
            let b = target.bounds;
            (f64::from(x - b.left) / f64::from(b.width().max(1))).clamp(0.1, 0.9)
        }
        Side::Left | Side::Right => 0.5,
    }
}

#[cfg(test)]
#[path = "cast_tests.rs"]
mod over_hours;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::Rect;

    const PRIMARY: &str = r"\\.\DISPLAY5";
    const LAPTOP: &str = r"\\.\DISPLAY1";

    fn monitor(id: &str, primary: bool, bounds: Rect, scale: f64) -> Monitor {
        Monitor { id: id.into(), primary, bounds, work: bounds, scale, dpr: scale, cutouts: Vec::new() }
    }

    /// A desk with two monitors: a 100 % primary, a 125 % laptop to its left and a little lower.
    fn desk() -> Vec<Monitor> {
        ordered(vec![
            monitor(LAPTOP, false, Rect::new(-1920, 120, 0, 1200), 1.25),
            monitor(PRIMARY, true, Rect::new(0, 0, 1920, 1080), 1.0),
        ])
    }

    fn refs(monitors: &[Monitor]) -> Vec<&Monitor> {
        monitors.iter().collect()
    }

    fn lists(spec: &str) -> Vec<Vec<String>> {
        spec.split(';').map(|l| l.split(',').filter(|s| !s.is_empty()).map(String::from).collect()).collect()
    }

    fn cast(spec: &str, monitors: &[Monitor]) -> Cast {
        Cast::new(&lists(spec), monitors, WANDER_EVERY, Instant::now(), &mut Rng::new(7))
    }

    /// `restore` with the list of all companions there are, or without one: then none is filtered.
    fn restore(saved: Option<&str>, known: Option<&[String]>) -> Vec<String> {
        super::restore(saved, |id| known.is_none_or(|list| list.iter().any(|x| x == id)))
    }

    fn sorted(mut v: Vec<String>) -> Vec<String> {
        v.sort();
        v
    }

    #[test]
    fn the_primary_comes_first() {
        let m = desk();
        assert_eq!(m[0].id, PRIMARY);
        assert_eq!(m[1].id, LAPTOP);
    }

    #[test]
    fn everyone_starts_where_listed_and_extra_lists_go_to_the_primary() {
        let m = desk();
        let c = cast("clawd,chrome;terminal;explorer", &m);
        assert_eq!(c.on(PRIMARY), ["clawd", "chrome", "explorer"]);
        assert_eq!(c.on(LAPTOP), ["terminal"]);
        // Listed twice: kept once, where it came first.
        let c = cast("clawd;clawd,chrome", &m);
        assert_eq!(c.ids(), ["clawd", "chrome"]);
        assert_eq!(c.get("clawd").unwrap().monitor, PRIMARY);
        // The default: Bit on the primary.
        let default: Vec<Vec<String>> = vec![DEFAULT_CAST.iter().map(|s| s.to_string()).collect()];
        let c = Cast::new(&default, &m, WANDER_EVERY, Instant::now(), &mut Rng::new(1));
        assert_eq!(c.on(PRIMARY), ["bit"]);
    }

    #[test]
    fn companions_come_and_go_and_who_is_on_screen_is_saved_and_restored() {
        let m = desk();
        let mut rng = Rng::new(5);
        let now = Instant::now();
        let mut c = cast("clawd;terminal", &m);
        assert!(c.add("chrome", PRIMARY, now, &mut rng));
        assert!(!c.add("terminal", PRIMARY, now, &mut rng), "already on screen (on the laptop)");
        assert_eq!(c.get("terminal").unwrap().monitor, LAPTOP, "and stays where it is");
        assert!(c.get("chrome").unwrap().next_wander > now);
        assert_eq!(c.remove("terminal").map(|t| t.monitor).as_deref(), Some(LAPTOP));
        assert!(c.remove("terminal").is_none());
        assert_eq!(saved(&c.ids()), r#"["clawd","chrome"]"#);

        // Restored at start: the same list.
        let known: Vec<String> = ["clawd", "chrome", "terminal"].iter().map(|s| s.to_string()).collect();
        let ids = restore(Some(&saved(&c.ids())), Some(&known));
        assert_eq!(ids, ["clawd", "chrome"]);
        assert_eq!(Cast::new(&[ids], &m, WANDER_EVERY, now, &mut rng).ids(), ["clawd", "chrome"]);

        // Nothing saved, or something unreadable: the default.
        assert_eq!(restore(None, Some(&known)), DEFAULT_CAST);
        assert_eq!(restore(Some("{oops"), Some(&known)), DEFAULT_CAST);
        assert_eq!(restore(Some(r#"{"clawd":1}"#), None), DEFAULT_CAST);
        // Everyone off stays off.
        assert!(restore(Some("[]"), Some(&known)).is_empty());
        // Companions that are gone, duplicates and junk entries are dropped.
        assert_eq!(restore(Some(r#"["gone","terminal",3,"terminal",null,"clawd"]"#), Some(&known)), ["terminal", "clawd"]);
        // None of them left: the default, as if nothing was saved.
        assert_eq!(restore(Some(r#"["gone","lost"]"#), Some(&known)), DEFAULT_CAST);
        // Without the list of companions, every id is kept.
        assert_eq!(restore(Some(r#"["gone","clawd"]"#), None), ["gone", "clawd"]);
    }

    #[test]
    fn an_id_that_is_not_known_today_keeps_its_place_in_the_saved_list() {
        let known: Vec<String> = ["bit", "clawd", "duck"].iter().map(|s| s.to_string()).collect();
        let is_known = |id: &str| known.iter().any(|x| x == id);
        let ids = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let saved_before = r#"["bit","my-lost","clawd"]"#;
        let start = restore(Some(saved_before), Some(&known));
        assert_eq!(start, ["bit", "clawd"], "it is skipped on screen");

        // Someone comes: the lost one stays where it was, the new one is last.
        let after = saved_after(Some(saved_before), &ids(&["bit", "clawd", "duck"]), None, is_known);
        assert_eq!(after, r#"["bit","my-lost","clawd","duck"]"#);
        // Someone is taken off: gone from the list, the lost one stays.
        let after = saved_after(Some(&after), &ids(&["clawd", "duck"]), Some("bit"), is_known);
        assert_eq!(after, r#"["my-lost","clawd","duck"]"#);
        // Known again at a later start: back on screen, in its place.
        let more: Vec<String> = known.iter().cloned().chain(["my-lost".to_string()]).collect();
        assert_eq!(restore(Some(&after), Some(&more)), ["my-lost", "clawd", "duck"]);
        // Taken away itself (a deleted one isn't known any more): gone.
        assert_eq!(saved_after(Some(&after), &ids(&["clawd", "duck"]), Some("my-lost"), is_known), r#"["clawd","duck"]"#);

        // Listed twice, and junk: each id once, the junk goes.
        assert_eq!(saved_after(Some(r#"["my-lost",3,"my-lost","bit","bit"]"#), &ids(&["bit"]), None, is_known), r#"["my-lost","bit"]"#);
        // Nothing saved yet, or something unreadable: who is on screen.
        assert_eq!(saved_after(None, &ids(&["bit", "duck"]), None, is_known), r#"["bit","duck"]"#);
        assert_eq!(saved_after(Some("{oops"), &ids(&["bit"]), None, is_known), r#"["bit"]"#);
        assert_eq!(saved_after(Some(r#"["bit"]"#), &[], Some("bit"), is_known), "[]");
    }

    #[test]
    fn a_list_of_only_unknown_ids_shows_the_default_until_the_person_empties_the_screen() {
        let known: Vec<String> = ["bit", "duck"].iter().map(|s| s.to_string()).collect();
        let is_known = |id: &str| known.iter().any(|x| x == id);
        let only_lost = r#"["my-lost","my-gone"]"#;
        assert_eq!(restore(Some(only_lost), Some(&known)), DEFAULT_CAST);
        // Bit is on screen now; with the next change it joins the list, which keeps the lost ones.
        let after = saved_after(Some(only_lost), &["bit".to_string(), "duck".to_string()], None, is_known);
        assert_eq!(after, r#"["my-lost","my-gone","bit","duck"]"#);

        // Bit taken off instead: nobody, and that holds at the next start, but the lost ones stay.
        let emptied = saved_after(Some(only_lost), &[], Some("bit"), is_known);
        assert_eq!(emptied, r#"["my-lost","my-gone",null]"#);
        assert!(restore(Some(&emptied), Some(&known)).is_empty());
        let more: Vec<String> = known.iter().cloned().chain(["my-gone".to_string()]).collect();
        assert_eq!(restore(Some(&emptied), Some(&more)), ["my-gone"], "one that is back shows");
        // Someone comes again: an ordinary list.
        assert_eq!(saved_after(Some(&emptied), &["duck".to_string()], None, is_known), r#"["my-lost","my-gone","duck"]"#);
    }

    #[test]
    fn one_that_was_deleted_gets_its_place_back() {
        let before = r#"["bit","my-a","my-lost","duck"]"#;
        assert_eq!(place(Some(before), "my-a"), Some(1));
        assert_eq!(place(Some(before), "clawd"), None);
        assert_eq!(place(None, "my-a"), None);
        assert_eq!(saved_with(Some(r#"["bit","my-lost","duck"]"#), "my-a", 1), before);
        // The list became shorter, or is gone: at its end. It is never in there twice.
        assert_eq!(saved_with(Some(r#"["bit",null]"#), "my-a", 3), r#"["bit","my-a"]"#);
        assert_eq!(saved_with(None, "my-a", 3), r#"["my-a"]"#);
        assert_eq!(saved_with(Some(r#"["my-a","bit"]"#), "my-a", 1), r#"["bit","my-a"]"#);
    }

    #[test]
    fn everybody_is_dealt_over_the_monitors_at_the_start_and_who_comes_later_moves_nobody() {
        let (m, now, mut rng) = (desk(), Instant::now(), Rng::new(5));
        let there = [PRIMARY, LAPTOP];
        let mut c = Cast::new(&lists("a,b,c,d,e"), &[], WANDER_EVERY, now, &mut rng);
        assert!(there.iter().all(|id| c.on(id).is_empty()), "they wait for their place");
        assert_eq!(c.rehome(&there, &refs(&m), now).len(), 5);
        assert_eq!(c.on(PRIMARY), ["a", "c", "e"]);
        assert_eq!(c.on(LAPTOP), ["b", "d"]);
        assert!(c.members.iter().all(|m| m.was_on.is_none()));
        // The same on two starts in a row, and the next one goes where one is missing.
        let mut again = Cast::new(&lists("a,b,c,d,e"), &[], WANDER_EVERY, now, &mut rng);
        again.rehome(&there, &refs(&m), now);
        assert_eq!(again.on(PRIMARY), c.on(PRIMARY));
        for (id, want) in [("f", LAPTOP), ("g", PRIMARY), ("h", LAPTOP), ("i", PRIMARY)] {
            let to = c.fairest(&refs(&m)).unwrap();
            assert_eq!(to, want, "{id}");
            assert!(c.add(id, &to, now, &mut rng));
        }
        assert_eq!((c.on(PRIMARY).len(), c.on(LAPTOP).len()), (5, 4), "the primary has more room");
        c.remove("b");
        assert_eq!(c.fairest(&refs(&m)).as_deref(), Some(LAPTOP));
        assert_eq!(c.fairest(&refs(&m)[1..]).as_deref(), Some(LAPTOP), "the primary doesn't take part now");
        // Who is on the way counts where it goes.
        let mut c = cast("a,b;c", &m);
        let leaving = Leaving { side: Side::Left, to: LAPTOP.into(), question: 1, room: false, at: now };
        c.get_mut("a").unwrap().leaving = Some(leaving);
        assert_eq!(c.counts(&refs(&m)), [1, 2]);
        assert_eq!(c.counts(&refs(&m)[..1]), [2], "as long as that takes part");
        c.calls_off(PRIMARY);
        assert_eq!(c.counts(&refs(&m)), [2, 1], "and nothing calls it off");
    }

    #[test]
    fn unplugging_a_monitor_moves_its_companions_and_loses_nobody() {
        let (m, now) = (desk(), Instant::now());
        let mut c = cast("clawd,chrome;terminal,explorer", &m);
        // The primary is unplugged: the laptop becomes the primary at the origin.
        let after = [monitor(LAPTOP, true, Rect::new(0, 0, 1920, 1080), 1.25)];
        let moved = c.rehome(&[LAPTOP], &refs(&after), now);
        assert_eq!(sorted(moved), ["chrome", "clawd"]);
        assert_eq!(sorted(c.on(LAPTOP)), ["chrome", "clawd", "explorer", "terminal"]);
        assert_eq!(c.members.len(), 4);
        // Plugged in again: nobody moves at once (they go over later).
        assert!(c.rehome(&[PRIMARY, LAPTOP], &refs(&m), now).is_empty());
        // No monitors for a moment (all off): everyone waits where they were.
        assert!(c.rehome(&[], &[], now).is_empty());
        assert_eq!(c.on(LAPTOP).len(), 4);
    }

    #[test]
    fn who_was_on_a_monitor_that_goes_is_dealt_over_the_others() {
        let (now, at) = (Instant::now(), |id: &str, left: i32| monitor(id, id == "A", Rect::new(left, 0, left + 1920, 1080), 1.0));
        let m = [at("A", 0), at("B", 1920), at("C", 3840)];
        let mut c = cast("a,b;c,d;e,f,g", &m);
        // One of them was about to go over to the one that goes, one was about to leave it.
        let leaving = |to: &str| Some(Leaving { side: Side::Right, to: to.into(), question: 1, room: false, at: now });
        c.get_mut("d").unwrap().leaving = leaving("C");
        c.get_mut("e").unwrap().leaving = leaving("B");
        assert_eq!(c.rehome(&["A", "B"], &refs(&m[..2]), now), ["e", "f", "g"]);
        assert_eq!((c.on("A"), c.on("B")), (lists("a,b,e,g")[0].clone(), lists("c,d,f")[0].clone()));
        assert!(c.get("e").unwrap().leaving.is_none() && c.get("d").unwrap().leaving.is_some());
        assert!(["e", "f", "g"].iter().all(|id| c.get(id).unwrap().was_on.as_deref() == Some("C")));
    }

    /// Everybody's own time is far off, and the monitors have been there for a while.
    fn settled(spec: &str, screens: &[&Monitor], monitors: &[Monitor], rng: &mut Rng) -> (Cast, Instant) {
        let (mut c, start) = (cast(spec, monitors), Instant::now());
        c.members.iter_mut().for_each(|m| m.next_wander = start + Duration::from_secs(86400));
        assert!(c.asks(screens, start, rng, |_| false).is_none());
        (c, start + SETTLES)
    }

    /// Asks once a second from `at` on; who is asked first, and after how long.
    fn first_asked(c: &mut Cast, screens: &[&Monitor], at: Instant, rng: &mut Rng) -> (String, Duration) {
        (0..3600).map(Duration::from_secs).find_map(|after| c.asks(screens, at + after, rng, |_| false).map(|id| (id, after))).unwrap()
    }

    #[test]
    fn wandering_waits_its_turn_and_needs_somewhere_to_go() {
        let m = desk();
        let (screens, mut rng) = (refs(&m), Rng::new(3));
        let (mut c, start) = (cast("clawd", &m), Instant::now());
        let (soon, late) = (start + Duration::from_secs(55), start + Duration::from_secs(20 * 60 + 5));
        assert!(c.get("clawd").unwrap().next_wander > soon && c.get("clawd").unwrap().next_wander < late);
        let due = |c: &mut Cast, at: Instant| c.members.iter_mut().for_each(|m| m.next_wander = at);

        // The monitors were just looked at for the first time: whose time comes now gets another one.
        due(&mut c, start);
        assert!(c.asks(&screens, start, &mut rng, |_| false).is_none());
        assert!(c.get("clawd").unwrap().next_wander > soon);
        let now = start + SETTLES;
        assert!(c.asks(&screens, now, &mut rng, |_| false).is_none(), "not yet");
        due(&mut c, now);
        assert_eq!(c.asks(&screens, now, &mut rng, |_| false).as_deref(), Some("clawd"));
        let asked = Leaving { side: Side::Left, to: LAPTOP.into(), question: 1, room: false, at: now };
        let clawd = c.get("clawd").unwrap();
        assert!(clawd.leaving.as_ref() == Some(&asked) && clawd.next_wander > now);

        // Not asked again while it's still deciding, nor while it is stopped by an error, in the hand or was put there.
        let later = now + Duration::from_secs(100);
        let asks = |c: &mut Cast, screens: &[&Monitor], held: bool, rng: &mut Rng| {
            due(c, later);
            c.asks(screens, later, rng, |_| held).is_some()
        };
        assert!(!asks(&mut c, &screens, false, &mut rng));
        c.starts_over(PRIMARY);
        c.get_mut("clawd").unwrap().failed = Some(Failure { text: "oops".into(), last: false });
        assert!(!asks(&mut c, &screens, false, &mut rng));
        assert!(c.get("clawd").unwrap().next_wander > later, "and has another time");
        c.get_mut("clawd").unwrap().failed = None;
        assert!(!asks(&mut c, &screens, true, &mut rng));
        c.put("clawd", now);
        assert!(!asks(&mut c, &screens, false, &mut rng));
        c.get_mut("clawd").unwrap().put_at = None;
        assert!(asks(&mut c, &screens, false, &mut rng));
        // One monitor: nowhere to go, also after it was the only one for a while.
        c.starts_over(PRIMARY);
        due(&mut c, later);
        for after in [0, 60] {
            assert!(c.asks(&screens[..1], later + Duration::from_secs(after), &mut rng, |_| false).is_none());
        }
    }

    #[test]
    fn two_never_set_off_together_and_nobody_goes_where_there_are_enough() {
        let m = [monitor("A", true, Rect::new(0, 0, 1920, 1080), 1.0), monitor("B", false, Rect::new(1920, 0, 3840, 1080), 1.0)];
        let (screens, mut rng) = (refs(&m), Rng::new(3));
        let (mut c, now) = settled("a,b,c;d,e,f", &screens, &m, &mut rng);
        for id in ["a", "b", "d"] {
            c.get_mut(id).unwrap().next_wander = now;
        }
        assert_eq!(c.asks(&screens, now, &mut rng, |_| false).as_deref(), Some("a"));
        // Not as long as that one is on its way, nor right after it is over there.
        let there = now + Duration::from_secs(60);
        assert!((0..=60).all(|s| c.asks(&screens, now + Duration::from_secs(s), &mut rng, |_| false).is_none()));
        assert_eq!(c.answers("a", "A", Answer { question: 1, gone: true }, &screens, there), Outcome::Comes { monitor: "B".into(), side: Side::Left });
        assert!(c.asks(&screens, there + Duration::from_secs(7), &mut rng, |_| false).is_none());
        // Two on A and four on B now: one more there would be too many, one from there is fine.
        assert_eq!(c.asks(&screens, there + APART, &mut rng, |_| false).as_deref(), Some("d"));
        assert!(c.get("b").unwrap().leaving.is_none() && c.get("b").unwrap().next_wander > there + APART);
    }

    #[test]
    fn a_trip_of_its_own_waits_for_the_one_that_makes_room() {
        let at = |id: &str, left: i32| monitor(id, id == "A", Rect::new(left, 0, left + 1920, 1080), 1.0);
        let m = [at("A", 0), at("B", 1920), at("C", 3840)];
        let (screens, mut rng) = (refs(&m), Rng::new(3));
        // Two, nobody and one: somebody goes from A to B. That C's one has its time meanwhile would leave nobody there.
        let (mut c, start) = settled("a,b;;c", &screens, &m, &mut rng);
        let (id, after) = first_asked(&mut c, &screens, start, &mut rng);
        let question = c.get(&id).unwrap().leaving.clone().unwrap();
        assert!(question.room && c.get(&id).unwrap().monitor == "A" && question.to == "B");
        let asked = start + after;
        c.get_mut("c").unwrap().next_wander = asked;
        assert!((0..=60).all(|s| c.asks(&screens, asked + Duration::from_secs(s), &mut rng, |_| false).is_none()));
        // Once it is over there, and a little later.
        let there = asked + Duration::from_secs(60);
        c.answers(&id, "A", Answer { question: question.question, gone: true }, &screens, there);
        assert_eq!(["A", "B", "C"].map(|on| c.on(on).len()), [1, 1, 1]);
        assert!(c.asks(&screens, there + Duration::from_secs(7), &mut rng, |_| false).is_none());
        assert_eq!(c.asks(&screens, there + APART, &mut rng, |_| false).as_deref(), Some("c"));
    }

    #[test]
    fn somebody_makes_room_and_who_was_there_before_goes_first() {
        let m = [monitor("A", true, Rect::new(0, 0, 1920, 1080), 1.0), monitor("B", false, Rect::new(1920, 0, 3840, 1080), 1.0)];
        let (screens, mut rng) = (refs(&m), Rng::new(3));
        let (mut c, at) = settled("a,b,c,d;", &screens, &m, &mut rng);
        c.get_mut("c").unwrap().was_on = Some("B".into());
        for id in ["a", "c", "d"] {
            c.get_mut(id).unwrap().since = at;
        }
        let (id, after) = first_asked(&mut c, &screens, at, &mut rng);
        assert_eq!(id, "c");
        assert!((40..=80).contains(&after.as_secs()), "nobody on a monitor for {after:?}");
        let asked = c.get("c").unwrap().leaving.clone().unwrap();
        assert!(asked.room && asked.to == "B" && asked.side == Side::Right);
        // Nobody else as long as it is on its way.
        let mut now = at + after;
        for _ in 0..120 {
            now += Duration::from_secs(1);
            assert!(c.asks(&screens, now, &mut rng, |_| false).is_none());
        }
        // It stays: whoever has been there the longest is next, then the others, and all of them once more a while later.
        let mut who = Vec::new();
        for _ in 0..5 {
            let asked = c.members.iter().find(|m| m.leaving.is_some()).unwrap();
            let (id, no) = (asked.id.clone(), Answer { question: asked.leaving.as_ref().unwrap().question, gone: false });
            assert_eq!(c.answers(&id, "A", no, &screens, now), Outcome::Stays);
            let (next, after) = first_asked(&mut c, &screens, now, &mut rng);
            who.push((next, after.as_secs()));
            now += after;
        }
        let who: Vec<(&str, u64)> = who.iter().map(|(id, after)| (id.as_str(), *after)).collect();
        assert_eq!(who, [("b", 10), ("a", 10), ("d", 10), ("c", 70), ("b", 10)]);
        // Even: nobody has to go.
        let (mut c, at) = settled("a,b;c,d", &screens, &m, &mut rng);
        assert!((0..3600).all(|s| c.asks(&screens, at + Duration::from_secs(s), &mut rng, |_| false).is_none()));
    }

    #[test]
    fn an_answer_counts_for_its_own_question_only_and_nobody_gets_lost() {
        let (m, now) = (desk(), Instant::now());
        let screens = refs(&m);
        let asked = |room: bool| {
            let mut c = cast("clawd,chrome", &m);
            c.get_mut("clawd").unwrap().leaving = Some(Leaving { side: Side::Left, to: LAPTOP.into(), question: 7, room, at: now });
            c
        };
        let gone = |question: u64| Answer { question, gone: true };
        let stayed = |question: u64| Answer { question, gone: false };
        let there = Outcome::Comes { monitor: LAPTOP.into(), side: Side::Right };
        let back = Outcome::Comes { monitor: PRIMARY.into(), side: Side::Left };

        let mut c = asked(false);
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens, now), there);
        let clawd = c.get("clawd").unwrap();
        assert!(clawd.monitor == LAPTOP && clawd.leaving.is_none());
        // The page it left says it again: it is somewhere else by now.
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens, now), Outcome::Old);
        assert_eq!(c.get("clawd").unwrap().monitor, LAPTOP);

        // About an earlier question: nothing comes of it, and the new one stays open.
        let mut c = asked(false);
        for answer in [gone(6), stayed(6)] {
            assert_eq!(c.answers("clawd", PRIMARY, answer, &screens, now), Outcome::Old);
        }
        assert_eq!(c.get("clawd").unwrap().leaving.as_ref().unwrap().question, 7);
        // Its page loaded anew: it is on there.
        c.starts_over(PRIMARY);
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens, now), Outcome::Old);
        // Called off by a pause: that question is gone, and whatever its page still says of it changes nothing.
        let mut c = asked(false);
        assert_eq!((c.question_on(PRIMARY), c.question_on(LAPTOP)), (Some(7), None));
        c.calls_off(PRIMARY);
        assert_eq!(c.question_on(PRIMARY), None);
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens, now), Outcome::Old);
        assert_eq!(c.seen_on(PRIMARY), ["clawd", "chrome"], "and it belongs where it was");
        // The same since nobody answered for minutes, whether the second in which that is noticed comes first or the answer does.
        let (in_time, late) = (now + ANSWER_WITHIN, now + ANSWER_WITHIN + Duration::from_millis(1));
        for answer in [gone(7), stayed(7)] {
            for noticed in [true, false] {
                let mut c = asked(true);
                c.forgets(in_time);
                assert_eq!(c.question_on(PRIMARY), Some(7));
                if noticed {
                    c.forgets(late);
                    assert_eq!(c.question_on(PRIMARY), None);
                }
                assert_eq!(c.answers("clawd", PRIMARY, answer, &screens, late), Outcome::Old);
                assert_eq!(c.get("clawd").unwrap().monitor, PRIMARY);
                assert_eq!(c.pace.refused, ["clawd"], "that was a no, and only one");
            }
        }
        assert_eq!(asked(true).answers("clawd", PRIMARY, gone(7), &screens, in_time), there, "the last moment counts");
        // The monitor it was going to doesn't take part any more.
        let mut c = asked(false);
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens[..1], now), back);
        assert!(c.get("clawd").unwrap().leaving.is_none());
        // It stayed, and it was taken off.
        assert_eq!(asked(false).answers("clawd", PRIMARY, stayed(7), &screens, now), Outcome::Stays);
        let mut c = asked(false);
        c.remove("clawd");
        assert_eq!(c.answers("clawd", PRIMARY, gone(7), &screens, now), Outcome::Old);
    }

    #[test]
    fn the_other_waits_get_shorter_with_the_wandering() {
        let m = desk();
        let quick = Cast::new(&[], &m, Duration::from_secs(60), Instant::now(), &mut Rng::new(1));
        assert_eq!(quick.scaled(PUT_FOR), Duration::from_secs(240));
        assert_eq!(cast("", &m).scaled(APART), APART);
    }

    #[test]
    fn entering_from_above_or_below_keeps_the_place_along_the_edge() {
        let target = monitor("B", false, Rect::new(200, -1440, 2760, 0), 1.5);
        assert!((entry_at(&target, Side::Bottom, 200 + 1280) - 0.5).abs() < 1e-9);
        assert_eq!(entry_at(&target, Side::Bottom, -5000), 0.1);
        assert_eq!(entry_at(&target, Side::Top, 99999), 0.9);
        assert_eq!(entry_at(&target, Side::Left, 0), 0.5);
    }

    #[test]
    fn a_show_me_plays_where_the_companion_is_and_its_partner_comes_over() {
        let m = desk();
        let c = cast("clawd,chrome;terminal", &m);
        let place = |id, with| c.show_place(id, with, PRIMARY);
        assert_eq!(place("terminal", None), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "on its own monitor");
        assert_eq!(place("terminal", Some("ferris")), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "a partner off screen visits there");
        assert_eq!(place("terminal", Some("clawd")), ShowPlace { monitor: LAPTOP.into(), partner_from: Some(PRIMARY.into()) }, "one on another monitor comes over");
        assert_eq!(place("clawd", Some("chrome")), ShowPlace { monitor: PRIMARY.into(), partner_from: None }, "both here");
        assert_eq!(place("zeus", Some("terminal")), ShowPlace { monitor: LAPTOP.into(), partner_from: None }, "a visitor goes where its partner is");
        assert_eq!(place("zeus", None), ShowPlace { monitor: PRIMARY.into(), partner_from: None }, "else it visits the primary");
    }

    #[test]
    fn the_random_numbers_stay_in_range() {
        let mut rng = Rng::new(42);
        for _ in 0..10_000 {
            let u = rng.unit();
            assert!((0.0..1.0).contains(&u));
            let d = rng.around(Duration::from_secs(90));
            assert!(d >= Duration::from_secs(60) && d <= Duration::from_secs(120));
        }
        assert_eq!(rng.pick::<u8>(&[]), None);
        assert_eq!(rng.pick(&[5]), Some(5));
    }
}
