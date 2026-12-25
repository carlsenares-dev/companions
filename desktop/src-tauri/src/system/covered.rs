//! What lies over the lines of a web page. A page tells of its parts and where they are, never that one hides another: a
//! queue over a player's page, a header over what scrolled under it, a dialog. The panel itself may not be told of at
//! all. So the page is asked what is at a few points just inside the lines companions are offered (`Cover::next`), and
//! what it answers (`Cover::hear`) says how much of each line shows (`Cover::mark`). The same on every system; each
//! system's page reader only does the asking.
//!
//! **A browser answers late.** It says at once what it takes from its parts' frames, or what it found last when that is
//! there too, and looks meanwhile; what it finds only the next question gets, and only the one it was asked last. So one
//! point is asked at a time (`Question`), again with every pass of the finder until its answer has held long enough
//! (`Cover::enough`), and nobody waits in between. How late the browser is shows where an answer changes while it is asked.
//!
//! Few calls: the places' lines only, three points of each and a few more where one of them is covered, kept until the
//! page changes. Nothing tells of a panel that opens or closes, so one line after the other is asked for again (`ROUND`),
//! and all of them at once when one answer is another than before. A line somebody is on is asked for more often, and at
//! once when they arrive.

use std::collections::{HashMap, VecDeque};
use std::time::{Duration, Instant};

use super::spots::{line_of, Line, Part, Side, INSET};
use super::{Rect, Spot};

/// How often the line somebody is on is asked for.
const SAT_ON: Duration = Duration::from_millis(250);
/// How long a place stays under whoever is on it once something covers it (a menu, a hover button) or a read misses it.
pub const STAYS: Duration = Duration::from_secs(2);
/// After the page changed a line is asked for again, but not sooner than this after the last time.
const AGAIN: Duration = Duration::from_secs(5);
/// One line is asked for again so long after the last question, whether something changed or not.
const ROUND: Duration = Duration::from_millis(500);
/// A question is asked again after this: with the finder's next pass.
const LOOK: Duration = Duration::from_millis(45);
/// How late a browser answers as long as that isn't known, and after how many answers it is.
const LATE: Duration = Duration::from_millis(160);
const KNOWN: usize = 3;
/// So far below a top (above a bottom) the point lies, in desktop units.
const INSIDE: i32 = 3;
/// What ends this close to a line has that line too: a picture's caption, a link laid over a whole card.
const SAME: i32 = 3;
/// Points closer than this to each other are one; where a line goes under something is found to this.
const CLOSE: i32 = 12;
const FINE: i32 = 48;
/// Where to ask, and for which line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Point {
    pub x: i32,
    pub y: i32,
    line: Line,
}

/// What a page says is at a point.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Answer {
    /// The part it is, or the nearest that holds it.
    pub part: usize,
    /// Its own frame.
    pub rect: Rect,
}

/// What is known of one line.
#[derive(Debug)]
struct Known {
    x1: i32,
    x2: i32,
    y: i32,
    /// The part's frame.
    of: Rect,
    /// Where it was asked for, and whether something covers it there; from left to right.
    points: Vec<(i32, bool)>,
    asked: Option<Instant>,
    again: Again,
    /// Somebody is on it: when it was asked for them last, and whether it showed then or before.
    under: Option<(Instant, bool)>,
}

/// Whether a line is to be asked for again.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Again {
    No,
    /// In time (`AGAIN`): the page changed since.
    InTime,
    /// At once, so many times: something came or went over the page.
    Now(u8),
}

/// The point that is asked just now.
#[derive(Clone, Copy, Debug)]
struct Question {
    point: Point,
    /// It is first asked for a spot beside the line: what is there isn't what is on the line, so the answer changes when
    /// the browser has found that, and shows how late it is.
    beside: Option<i32>,
    /// When the point itself was asked first, and when it was asked last (or the spot beside it).
    since: Option<Instant>,
    looked: Option<Instant>,
    /// What was said last: covered or not (None: nothing about this point); how late it was when that changed.
    said: Option<Option<bool>>,
    changed: Option<Duration>,
    /// Asked for once before, with nothing else since: what is said is no guess.
    old: bool,
}

impl Known {
    /// The next point to ask for: its middle, its ends, then between two that differ.
    fn wants(&self, inset: i32) -> Option<i32> {
        let (a, b) = (self.x1 + inset, self.x2 - inset);
        let known = |x: i32| self.points.iter().any(|(p, _)| (p - x).abs() < CLOSE);
        [(a + b) / 2, a, b].into_iter().find(|&x| !known(x)).or_else(|| {
            let mixed = self.points.windows(2).find(|w| w[0].1 != w[1].1 && w[1].0 - w[0].0 > FINE)?;
            Some((mixed[0].0 + mixed[1].0) / 2)
        })
    }

    /// The part of it that shows, if not all of it does: the longest stretch without a covered point. As far as is
    /// known: what was seen only in its middle is as long as what was seen of it.
    fn shows(&self) -> Option<(i32, i32)> {
        if self.points.iter().all(|(_, covered)| !covered) {
            return None;
        }
        let n = self.points.len();
        let runs = self.points.split(|(_, covered)| *covered).filter(|r| !r.is_empty());
        let ends = runs.map(|r| {
            let from = if r[0] == self.points[0] { self.x1 } else { r[0].0 };
            let to = if r[r.len() - 1] == self.points[n - 1] { self.x2 } else { r[r.len() - 1].0 };
            (from, to)
        });
        Some(ends.max_by_key(|(from, to)| to - from).unwrap_or((self.x1, self.x1)))
    }

    /// Whether something came or went since: a point known says otherwise, or those on both sides do. Then the rest of the
    /// line is asked for anew.
    fn belies(&self, x: i32, covered: bool) -> bool {
        let at = self.points.partition_point(|(p, _)| *p < x);
        let beside = || Some((self.points.get(at.checked_sub(1)?)?.1, self.points.get(at)?.1));
        self.points.iter().any(|(p, c)| (p - x).abs() < CLOSE && *c != covered) || beside() == Some((!covered, !covered))
    }

    fn put(&mut self, x: i32, covered: bool) {
        self.points.retain(|(p, _)| (p - x).abs() >= CLOSE);
        let at = self.points.partition_point(|(p, _)| *p < x);
        self.points.insert(at, (x, covered));
    }
}

/// All lines were asked for anew, because one wasn't as before.
#[derive(Clone, Copy, Debug)]
struct Swept {
    at: Instant,
    /// Whether that one had been covered.
    covered: bool,
    /// Whether another one wasn't as before either.
    more: bool,
}

/// What is known of the lines of one page.
#[derive(Debug, Default)]
pub struct Cover {
    lines: HashMap<Line, Known>,
    /// Places that are gone but for whoever is on them, since when.
    gone: HashMap<String, Instant>,
    /// The question that is open, and the last one that isn't any more.
    open: Option<Question>,
    last: Option<Question>,
    /// How late the last few answers came that changed while they were asked for.
    late: VecDeque<Duration>,
    /// When a question was answered last.
    heard: Option<Instant>,
    swept: Option<Swept>,
    /// How many lines the round asked for: each time another of a line's points.
    rounds: usize,
    /// An answer says something came or went over the page: it is to be read again. Whoever does takes it.
    pub stirred: bool,
    /// How many times slower everything goes (on battery; 0 as 1).
    pub slower: u32,
}

/// Whether somebody (one of the boxes) is on this place, and where.
fn on(s: &Spot, bodies: &[Rect]) -> Option<i32> {
    let b = bodies.iter().find(|b| b.left < s.x2 && b.right > s.x1 && b.top < s.y && b.bottom >= s.y - 2)?;
    Some((b.left.max(s.x1) + b.right.min(s.x2)) / 2)
}

/// Whether what is at a point just inside a part's line covers it there: something that is neither in the part nor ends on
/// the same line (then a line is there all the same). None: an answer that isn't at the point (what an app said about
/// another one, its menu bar while it is hidden) says nothing, no answer doesn't either.
fn over(parts: &[Part], i: usize, y: i32, point: &Point, answer: Option<Answer>) -> Option<bool> {
    let a = answer.filter(|a| (a.rect.left..=a.rect.right).contains(&point.x) && (a.rect.top..=a.rect.bottom).contains(&point.y))?;
    let mut at = Some(a.part);
    let mut steps = 0;
    while let Some(k) = at.filter(|k| *k < parts.len() && steps <= parts.len()) {
        if k == i {
            return Some(false);
        }
        (at, steps) = (parts[k].parent, steps + 1);
    }
    let its = if point.line.1 == Side::Top { a.rect.top } else { a.rect.bottom };
    Some((its - y).abs() > SAME)
}

impl Cover {
    /// The page was read again. What is known of a line stays while its part is where it was; `changed`: something else
    /// on the page isn't, so each is asked for again in time.
    pub fn read(&mut self, parts: &[Part], changed: bool) {
        let at: HashMap<u64, Rect> = parts.iter().map(|p| (p.id, p.rect)).collect();
        self.lines.retain(|line, k| at.get(&line.0) == Some(&k.of));
        for k in self.lines.values_mut() {
            if changed {
                k.again = k.again.max(Again::InTime);
            }
        }
    }

    /// Its window moved, and the page with it.
    pub fn shift(&mut self, dx: i32, dy: i32) {
        let moved = |r: Rect| Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy);
        for k in self.lines.values_mut() {
            (k.x1, k.x2, k.y, k.of) = (k.x1 + dx, k.x2 + dx, k.y + dy, moved(k.of));
            k.points.iter_mut().for_each(|p| p.0 += dx);
        }
        (self.open, self.last) = (None, None);
    }

    /// Whether a point is being asked: then the next pass is to come soon.
    pub fn asking(&self) -> bool {
        self.open.is_some()
    }

    /// How late the last answers came that changed while they were asked for: the latest of them (the live checks tell it).
    #[cfg(test)]
    pub fn lateness(&self) -> Option<Duration> {
        self.late.iter().max().copied()
    }

    fn times(&self, d: Duration) -> Duration {
        d * self.slower.max(1)
    }

    /// How long an answer has to be the same, from when the point was asked first: until the browser has surely found it.
    fn enough(&self, q: &Question) -> Duration {
        let known = if self.late.len() < KNOWN { None } else { self.late.iter().max().copied() };
        // (What was asked beside the line first and never changed: either both are the same, or it is later than before.)
        known.filter(|_| q.beside.is_none() || q.changed.is_some()).unwrap_or(LATE) + LOOK / 2
    }

    /// Where to ask now: the open question again, else where somebody is or just arrived, then what something may have
    /// come or gone over, then of each place (the first ones first) what isn't known of its line, then what may have
    /// changed, then the round. None: nothing for now (`asking`: the open question has time until the next pass).
    pub fn next(&mut self, parts: &[Part], places: &[Spot], bodies: &[Rect], unit: f64, now: Instant) -> Option<Point> {
        let index: HashMap<u64, usize> = parts.iter().enumerate().filter(|(_, p)| p.shown()).map(|(i, p)| (p.id, i)).collect();
        let (mut order, mut sat) = (Vec::new(), HashMap::new());
        for s in places {
            let Some((line, i)) = line_of(&s.id).and_then(|l| Some((l, *index.get(&l.0)?))) else { continue };
            let k = self.lines.entry(line).or_insert_with(|| Known { x1: s.x1, x2: s.x2, y: s.y, of: parts[i].rect, points: Vec::new(), asked: None, again: Again::No, under: None });
            (k.x1, k.x2) = (k.x1.min(s.x1), k.x2.max(s.x2));
            order.push(line);
            if let Some(x) = on(s, bodies) {
                sat.entry(line).or_insert(x);
            }
        }
        for (_, k) in self.lines.iter_mut().filter(|(line, k)| k.under.is_some() && !sat.contains_key(line)) {
            k.under = None;
        }
        self.open = self.open.filter(|q| index.contains_key(&q.point.line.0) && self.lines.contains_key(&q.point.line));
        let arrived = sat.iter().filter(|(l, _)| self.lines[l].under.is_none()).map(|(l, x)| (*l, *x)).min_by_key(|(l, _)| (l.0, l.1 == Side::Bottom));
        if let Some(q) = self.open.filter(|q| arrived.is_none() || sat.contains_key(&q.point.line)) {
            let due = q.looked.is_none_or(|t| now.duration_since(t) >= self.times(LOOK));
            return due.then_some(Point { y: q.beside.filter(|_| q.looked.is_none()).unwrap_or(q.point.y), ..q.point });
        }
        let inset = (2.0 * INSET * unit).round() as i32;
        let (line, x, round) = arrived.map(|(l, x)| (l, x, false)).or_else(|| self.wants(&index, &order, &sat, inset, now))?;
        let (k, p) = (&self.lines[&line], parts[*index.get(&line.0)?].rect);
        // (A thin line has nothing far inside.)
        let (y, outside) = if line.1 == Side::Top { ((k.y + INSIDE).min((k.y + p.bottom) / 2).max(k.y), k.y - INSIDE) } else { ((k.y - INSIDE).max((p.top + k.y) / 2), k.y + INSIDE) };
        let point = Point { x, y, line };
        let same = self.last.filter(|q| q.point == point && q.since.is_some());
        let beside = (same.is_none() && (round || self.late.len() < KNOWN)).then_some(outside);
        self.open = Some(same.map_or(Question { point, beside, since: None, looked: None, said: None, changed: None, old: false }, |q| Question { beside: None, changed: None, old: true, ..q }));
        Some(Point { y: beside.unwrap_or(y), ..point })
    }

    /// The next line to ask for, where, and whether it is only its turn in the round.
    fn wants(&mut self, index: &HashMap<u64, usize>, order: &[Line], sat: &HashMap<Line, i32>, inset: i32, now: Instant) -> Option<(Line, i32, bool)> {
        let since = |t: Option<Instant>, d: Duration| t.is_none_or(|t| now.duration_since(t) >= self.times(d));
        let longest_ago = |(line, k): &(&Line, &Known)| (k.asked, line.0, line.1 == Side::Bottom);
        // (Only of parts that are still there, and of lines that were asked for at all.)
        let known = || self.lines.iter().filter(|(line, k)| index.contains_key(&line.0) && !k.points.is_empty());
        let middle = |(line, k): (&Line, &Known)| (*line, k.points[k.points.len() / 2].0, false);
        let sat = sat.iter().filter(|(l, _)| since(self.lines[l].under.map(|(t, _)| t), SAT_ON)).min_by_key(|(l, _)| (self.lines[l].asked, l.0, l.1 == Side::Bottom));
        if let Some((line, x)) = sat {
            return Some((*line, *x, false));
        }
        // Those that were like the one that isn't any more first: they will have come or gone with it.
        let likely = |k: &Known| self.swept.is_some_and(|s| k.points[k.points.len() / 2].1 == s.covered);
        let swept = known().filter_map(|(line, k)| if let Again::Now(n) = k.again { Some(((u8::MAX - n, !likely(k), k.asked, line.0, line.1 == Side::Bottom), (line, k))) } else { None });
        if let Some((_, one)) = swept.min_by_key(|(key, _)| *key) {
            return Some(middle(one));
        }
        if let Some(new) = order.iter().filter_map(|l| Some((*l, self.lines[l].wants(inset)?, false))).min_by_key(|(l, ..)| self.lines[l].points.len()) {
            return Some(new);
        }
        if let Some(one) = known().filter(|(_, k)| k.again == Again::InTime && since(k.asked, AGAIN)).min_by_key(longest_ago) {
            return Some(middle(one));
        }
        // The round, each time far from the last line: what covers one often covers those around it.
        self.heard.filter(|t| since(Some(*t), ROUND))?;
        let mut all: Vec<(&Line, &Known)> = known().collect();
        all.sort_by_key(|(line, k)| (k.y, k.x1, line.0, line.1 == Side::Bottom));
        let (line, k) = all.get(self.rounds * stride(all.len()) % all.len().max(1))?;
        let one = (**line, k.points[self.rounds / all.len() % k.points.len()].0, true);
        self.rounds = self.rounds.wrapping_add(1);
        Some(one)
    }

    /// What the page says now is at the point `next` gave. None: nothing that was read, or no answer. Whether that changes
    /// what shows; most of the time it doesn't yet (`Question`).
    pub fn hear(&mut self, parts: &[Part], bodies: &[Rect], answer: Option<Answer>, now: Instant) -> bool {
        let Some(mut q) = self.open.take() else { return false };
        let point = q.point;
        let (Some(i), Some(y)) = (parts.iter().position(|p| p.id == point.line.0), self.lines.get(&point.line).map(|k| k.y)) else { return false };
        // (What is beside the line, and the first answer for the point: a guess, or what was found for another one.)
        let beside = q.beside.is_some() && q.looked.is_none();
        q.looked = Some(now);
        if beside {
            self.open = Some(q);
            return false;
        }
        let says = over(parts, i, y, &point, answer);
        let took = now.duration_since(*q.since.get_or_insert(now));
        if q.said != Some(says) {
            // That it shows after something else was there is no guess: the browser has found it.
            let found = says == Some(false) && q.said == Some(Some(true));
            q.changed = q.said.map(|_| took).filter(|_| !q.old).or(q.changed);
            q.said = Some(says);
            if !found {
                self.open = Some(q);
                return false;
            }
        } else if took < self.enough(&q) {
            self.open = Some(q);
            return false;
        }
        if let Some(late) = q.changed {
            self.late.push_back(late);
            if self.late.len() > KNOWN + 2 {
                self.late.pop_front();
            }
        }
        (self.last, self.heard) = (Some(q), Some(now));
        self.settle(&point, says, bodies, now)
    }

    /// The answer for a point stands.
    fn settle(&mut self, point: &Point, says: Option<bool>, bodies: &[Rect], now: Instant) -> bool {
        let Some(k) = self.lines.get_mut(&point.line) else { return false };
        // Nothing said: as it was, else it is taken to show.
        let covered = says.or_else(|| k.points.iter().find(|(x, _)| (x - point.x).abs() < CLOSE).map(|p| p.1)).unwrap_or(false);
        let was = k.shows();
        let turned = k.belies(point.x, covered);
        if turned {
            k.points.clear();
        }
        k.put(point.x, covered);
        let swept = matches!(k.again, Again::Now(_));
        k.again = match k.again {
            Again::Now(n) if n > 1 && !turned => Again::Now(n - 1),
            _ => Again::No,
        };
        k.asked = Some(now);
        if bodies.iter().any(|b| b.left <= point.x && b.right >= point.x && b.top < k.y && b.bottom >= k.y - 2) {
            k.under = Some((now, !covered || k.under.is_some_and(|(_, seen)| seen)));
        }
        let changed = k.shows() != was;
        if !turned {
            return changed;
        }
        if swept {
            self.swept.iter_mut().for_each(|s| s.more = true);
            return changed;
        }
        // What hides this one now, or did before, may lie over the others too: they are asked for at once, and whichever
        // says as before then once more, after the others. (In time only, when that was in vain just now: a page may have
        // something that comes and goes over one line all the time.)
        let vain = self.swept.is_some_and(|s| now.duration_since(s.at) < if s.more { AGAIN / 5 } else { AGAIN });
        if !vain {
            (self.swept, self.stirred) = (Some(Swept { at: now, covered: !covered, more: false }), true);
        }
        for (_, k) in self.lines.iter_mut().filter(|(line, _)| **line != point.line) {
            k.again = if vain { k.again.max(Again::InTime) } else { Again::Now(2) };
        }
        changed
    }

    /// Tells the page's parts how much of their lines shows.
    pub fn mark(&self, parts: &mut [Part]) {
        for p in parts.iter_mut() {
            let of = |side: Side| self.lines.get(&(p.id, side)).and_then(Known::shows);
            (p.shows.top, p.shows.bottom) = (of(Side::Top), of(Side::Bottom));
        }
    }

    /// Keeps the places somebody is on for a moment (`STAYS`) when they aren't among the new ones: a menu opened over
    /// them, or one read missed them. By hand, so nobody else goes there. Not for who only just came down on a line that
    /// is covered: they leave at once. Whether any place stays like that now (then the caller asks again soon).
    pub fn keep(&mut self, was: &[Spot], places: &mut Vec<Spot>, bodies: &[Rect], now: Instant) -> bool {
        let mut gone = HashMap::new();
        for s in was {
            let Some(x) = on(s, bodies) else { continue };
            if places.iter().any(|p| p.id == s.id || ((p.y - s.y).abs() <= 2 && p.x1 <= x && p.x2 >= x)) {
                continue;
            }
            let known = line_of(&s.id).and_then(|l| self.lines.get(&l));
            if known.is_some_and(|k| k.shows().is_some() && !k.under.is_some_and(|(_, seen)| seen)) {
                continue;
            }
            let since = self.gone.get(&s.id).copied().unwrap_or(now);
            if now.duration_since(since) < STAYS {
                gone.insert(s.id.clone(), since);
                places.push(Spot { by_hand: true, weight: 0.0, ..s.clone() });
            }
        }
        self.gone = gone;
        !self.gone.is_empty()
    }
}

/// How many lines on the next one of the round is, of so many: each comes once, and never one beside the last.
fn stride(n: usize) -> usize {
    let common = |mut a: usize, mut b: usize| {
        while b > 0 {
            (a, b) = (b, a % b);
        }
        a
    };
    ((n * 5).div_ceil(13)..=n).find(|&k| k > 0 && common(k, n) == 1).unwrap_or(1)
}

/// How Chromium answers what is at a point, for the tests: at once, from its parts' frames or with what it found last,
/// where that is at the point too. What it finds comes later, in the order of the questions.
#[cfg(test)]
pub mod browser {
    use super::*;

    #[derive(Default)]
    pub struct Browser {
        /// How late what it finds comes.
        pub late: Duration,
        found: Option<Answer>,
        coming: VecDeque<(Instant, Option<Answer>)>,
        pub asked: usize,
    }

    impl Browser {
        pub fn new(late: Duration) -> Browser {
            Browser { late, ..Browser::default() }
        }

        /// `is`: what really is there; `guess`: what its parts' frames tell.
        pub fn at(&mut self, (x, y): (i32, i32), is: Option<Answer>, guess: impl FnOnce() -> Option<Answer>, now: Instant) -> Option<Answer> {
            while let Some((_, found)) = self.coming.front().filter(|(t, _)| *t <= now) {
                self.found = *found;
                self.coming.pop_front();
            }
            self.asked += 1;
            self.coming.push_back((now + self.late, is));
            self.found.filter(|a| a.rect.left <= x && x < a.rect.right && a.rect.top <= y && y < a.rect.bottom).or_else(guess)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::spots::{window_spots, Find, Measure, Role, Shows};
    use super::browser::Browser;
    use super::*;

    const VIEW: Rect = Rect::new(0, 0, 1000, 800);
    const UNIT: f64 = 1.0;

    /// A page from (role, parent, frame); ids are the indices.
    fn page(parts: &[(Role, Option<usize>, [i32; 4])]) -> Vec<Part> {
        let part = |(i, (role, parent, [l, t, r, b])): (usize, &(Role, Option<usize>, [i32; 4]))| Part {
            role: *role,
            rect: Rect::new(*l, *t, *r, *b),
            parent: *parent,
            hidden: false,
            password: false,
            search: false,
            text: false,
            id: i as u64,
            page: true,
            shows: Shows::default(),
        };
        parts.iter().enumerate().map(part).collect()
    }

    /// Two pictures one under the other, 300 wide.
    fn pictures() -> Vec<Part> {
        page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Image, Some(0), [100, 200, 400, 300]), (Role::Image, Some(0), [100, 500, 400, 700])])
    }

    /// The page as the finder has it: read, asked and measured pass by pass, 100 ms apart, or 50 while it is asked.
    struct Finder {
        parts: Vec<Part>,
        cover: Cover,
        places: Vec<Spot>,
        bodies: Vec<Rect>,
        /// A panel over the page that it doesn't tell of.
        panel: Option<Rect>,
        browser: Browser,
        now: Instant,
    }

    impl Finder {
        fn new(parts: Vec<Part>) -> Finder {
            let mut f = Finder { parts, cover: Cover::default(), places: Vec::new(), bodies: Vec::new(), panel: None, browser: Browser::new(Duration::from_millis(5)), now: Instant::now() };
            f.measure();
            f
        }

        fn measure(&mut self) {
            let find = Find { fields: true, edges: true, by_hand: true };
            let now = window_spots(&self.parts, &VIEW, Measure { unit: UNIT, size: 3.0 }, ("app", "App"), find);
            let was = std::mem::replace(&mut self.places, now);
            self.cover.keep(&was, &mut self.places, &self.bodies, self.now);
        }

        /// The part at a point: the page itself where the panel is, if that is looked at, else the last one there.
        fn at(&self, x: i32, y: i32, looked: bool) -> Option<Answer> {
            let inside = |r: &Rect| r.left <= x && x < r.right && r.top <= y && y < r.bottom;
            let part = if looked && self.panel.is_some_and(|r| inside(&r)) { 0 } else { self.parts.iter().rposition(|p| inside(&p.rect))? };
            Some(Answer { part, rect: self.parts[part].rect })
        }

        fn passes(&mut self, ms: u64) {
            let until = self.now + Duration::from_millis(ms);
            while self.now < until {
                self.now += Duration::from_millis(if self.cover.asking() { 50 } else { 100 });
                while let Some(p) = self.cover.next(&self.parts, &self.places, &self.bodies, UNIT, self.now) {
                    let (is, guess) = (self.at(p.x, p.y, true), self.at(p.x, p.y, false));
                    let answer = self.browser.at((p.x, p.y), is, || guess, self.now);
                    self.cover.hear(&self.parts, &self.bodies, answer, self.now);
                }
                self.cover.mark(&mut self.parts);
                self.measure();
            }
        }

        fn read_again(&mut self, changed: bool) {
            self.cover.read(&self.parts, changed);
            self.cover.mark(&mut self.parts);
            self.measure();
        }

        /// The places on the line at `y`: from, to, and whether by hand.
        fn on(&self, y: i32) -> Vec<(i32, i32, bool)> {
            self.places.iter().filter(|s| s.y == y).map(|s| (s.x1, s.x2, s.by_hand)).collect()
        }
    }

    /// Somebody standing on the second picture's top.
    const ON_IT: Rect = Rect::new(200, 460, 240, 500);

    #[test]
    fn put_down_under_a_panel_that_just_opened_nobody_stays_and_the_line_is_back_once_it_closes() {
        let mut f = Finder::new(pictures());
        f.passes(2000);
        assert_eq!(f.on(500), [(104, 396, false)]);
        // It opens, and nothing tells: the places are still there a moment later, when somebody is let go on one.
        f.panel = Some(VIEW);
        f.passes(100);
        assert_eq!(f.on(500), [(104, 396, false)]);
        f.bodies = vec![ON_IT];
        f.passes(250);
        assert_eq!(f.on(500), [], "asked at once, and gone as soon as the answer stands");
        f.bodies.clear();
        // Read as changed: the other lines too, in time.
        f.read_again(true);
        f.passes(6000);
        assert!(f.places.is_empty(), "{:?}", f.places);
        f.panel = None;
        f.read_again(true);
        f.passes(6000);
        assert_eq!((f.on(200), f.on(500)), (vec![(104, 396, false)], vec![(104, 396, false)]));
    }

    /// A panel opens and closes, and nothing tells: its lines go and come back with the round, without the page being read.
    #[test]
    fn a_panel_nothing_tells_of_is_found_by_the_round_and_all_its_lines_with_it() {
        let mut f = Finder::new(pictures());
        f.passes(2000);
        assert_eq!(f.places.iter().filter(|s| !s.by_hand).count(), 2, "{:?}", f.places);
        f.cover.stirred = false;
        f.panel = Some(VIEW);
        f.passes(2000);
        assert!(f.places.is_empty() && f.cover.stirred, "{:?}", f.places);
        f.cover.stirred = false;
        // Closed at once: not looked at all over again within the moment, then it is.
        f.panel = None;
        f.passes(7000);
        assert_eq!(f.places.iter().filter(|s| !s.by_hand).count(), 2, "{:?}", f.places);
        assert!(f.cover.stirred);
    }

    #[test]
    fn who_sits_on_a_line_keeps_it_while_a_menu_is_over_it_for_a_moment_and_nobody_else_gets_it() {
        let mut f = Finder::new(pictures());
        f.bodies = vec![ON_IT];
        f.passes(2000);
        // A menu, closed again after a second.
        f.panel = Some(Rect::new(50, 450, 600, 650));
        f.passes(500);
        assert_eq!(f.on(500), [(104, 396, true)], "by hand: theirs only");
        f.passes(500);
        f.panel = None;
        f.passes(500);
        assert_eq!(f.on(500), [(104, 396, false)]);
        // Something that stays: they leave after two seconds, as when a window closes.
        f.panel = Some(Rect::new(50, 450, 600, 650));
        f.passes(1800);
        assert_eq!(f.on(500), [(104, 396, true)]);
        f.passes(700);
        assert_eq!(f.on(500), []);
    }

    #[test]
    fn a_line_isnt_gone_for_who_is_on_it_because_one_read_misses_it() {
        let mut f = Finder::new(pictures());
        f.bodies = vec![ON_IT];
        f.passes(1000);
        let missed = f.parts.pop().unwrap();
        f.read_again(true);
        f.passes(1000);
        assert_eq!(f.on(500), [(104, 396, true)]);
        f.parts.push(missed);
        f.read_again(true);
        assert_eq!(f.on(500), [(104, 396, false)]);
        f.parts.pop();
        f.read_again(true);
        f.passes(2100);
        assert_eq!(f.on(500), []);
    }

    #[test]
    fn a_line_partly_under_a_panel_is_as_long_as_what_shows() {
        let wide = page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Image, Some(0), [0, 300, 1000, 700])]);
        let mut f = Finder::new(wide);
        f.panel = Some(Rect::new(0, 200, 330, 800));
        f.passes(3000);
        let [(x1, x2, _)] = f.on(300)[..] else { panic!("{:?}", f.on(300)) };
        assert!((330..=330 + FINE).contains(&x1) && x2 == 996, "{x1} to {x2}");
        // Covered at both ends: what shows in the middle.
        f.panel = None;
        f.read_again(true);
        let wide = f.parts.clone();
        let ends = [Rect::new(0, 200, 330, 800), Rect::new(700, 200, 1000, 800)];
        let mut cover = Cover::default();
        for _ in 0..200 {
            f.now += LOOK;
            while let Some(p) = cover.next(&wide, &f.places, &[], UNIT, f.now) {
                let part = if ends.iter().any(|r| (r.left..r.right).contains(&p.x)) { 0 } else { 1 };
                cover.hear(&wide, &[], Some(Answer { part, rect: wide[part].rect }), f.now);
            }
        }
        let mut marked = wide.clone();
        cover.mark(&mut marked);
        let (x1, x2) = marked[1].shows.top.unwrap();
        assert!((330..=330 + FINE).contains(&x1) && (700 - FINE..=700).contains(&x2), "{x1} to {x2}");
    }

    #[test]
    fn what_ends_on_the_same_line_or_isnt_the_pages_covers_nothing() {
        let parts = page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Container, Some(0), [100, 200, 400, 500]),
            (Role::Image, Some(1), [100, 200, 400, 400]),
            (Role::Label, Some(2), [120, 202, 300, 230]),
            (Role::Control, Some(1), [100, 201, 400, 500]), // a link laid over the whole card
            (Role::Container, Some(0), [0, 150, 1000, 420]), // another thing over it
        ]);
        let point = Point { x: 250, y: 203, line: (2, Side::Top) };
        let covers = |part: usize| over(&parts, 2, 200, &point, Some(Answer { part, rect: parts[part].rect }));
        assert_eq!((covers(2), covers(3)), (Some(false), Some(false)), "itself, and what is in it");
        assert_eq!((covers(4), covers(1)), (Some(false), Some(false)), "a line is there all the same");
        assert_eq!((covers(5), covers(0)), (Some(true), Some(true)), "another part; what holds both, for a panel nothing tells of");
        // Another window (ours, while the pointer is on a companion): no answer. Nor is one for another point.
        assert_eq!(over(&parts, 2, 200, &point, None), None);
        assert_eq!(over(&parts, 2, 200, &point, Some(Answer { part: 5, rect: Rect::new(0, 700, 1000, 800) })), None);
    }

    /// Six pictures under each other and a bar with a button along the bottom, which no panel covers: 14 lines.
    fn long_page() -> Vec<Part> {
        let mut parts = vec![(Role::Document, None, [0, 0, 1000, 800])];
        parts.extend((0..6).map(|i| (Role::Image, Some(0), [100, 60 + 110 * i, 400, 120 + 110 * i])));
        parts.extend([(Role::Container, Some(0), [0, 720, 1000, 800]), (Role::Image, Some(7), [30, 730, 90, 790])]);
        page(&parts)
    }

    /// However late the browser finds what is at a point, a panel's lines go and come back together, and those beside it stay.
    #[test]
    fn a_browser_that_answers_late_isnt_taken_at_its_first_word() {
        for (late, most) in [(5, 2200), (50, 2700), (150, 5200)] {
            let mut f = Finder::new(long_page());
            f.browser.late = Duration::from_millis(late);
            let all = f.places.len();
            let bar = |f: &Finder| f.places.iter().filter(|s| s.y >= 720).count();
            let (beside, hidden) = (bar(&f), all - bar(&f));
            assert!(hidden == 12 && beside >= 2, "{:?}", f.places);
            f.passes(20_000);
            assert_eq!(f.places.len(), all, "{late} ms late: nothing lies over it");
            for (panel, there) in [(Some(Rect::new(0, 0, 1000, 720)), 0), (None, hidden), (Some(Rect::new(0, 0, 1000, 720)), 0)] {
                f.panel = panel;
                let mut after = 0;
                while f.places.len() != there + beside && after < 30_000 {
                    f.passes(50);
                    after += 50;
                    assert_eq!(bar(&f), beside, "{late} ms late: nothing covers the bar");
                }
                assert!(after <= most, "{late} ms late: right only after {after} ms");
                f.passes(6000);
                assert_eq!(f.places.len(), there + beside, "{late} ms late: and it stays so");
            }
        }
    }

    /// A line that was noted but never asked for, and whose place is gone, doesn't keep the others from being asked.
    #[test]
    fn a_line_nobody_asked_for_before_it_went_holds_up_no_other() {
        // A header that stays, with words of the page behind it: its bottom is a line only as long as they are there.
        let header = [(Role::Document, None, [0, 0, 1000, 800]), (Role::Container, Some(0), [0, 0, 1000, 60]), (Role::Label, Some(1), [20, 20, 200, 40])];
        let with = |more: &[(Role, Option<usize>, [i32; 4])]| page(&[&header[..], more].concat());
        let mut f = Finder::new(with(&[(Role::Label, Some(0), [300, 30, 500, 55]), (Role::Image, Some(0), [100, 200, 400, 300])]));
        assert_eq!(f.on(60).len(), 1, "{:?}", f.places);
        f.passes(100);
        assert!(f.cover.lines[&(1, Side::Bottom)].points.is_empty(), "noted, and its turn hasn't come");
        // Scrolled on: nothing lies behind the header any more, and it has no place.
        f.parts = with(&[(Role::Image, Some(0), [100, 300, 400, 400]), (Role::Image, Some(0), [100, 500, 400, 700])]);
        f.read_again(true);
        f.passes(6000);
        assert!(f.on(60).is_empty() && f.on(300).len() == 1);
        f.panel = Some(VIEW);
        f.passes(3000);
        assert!(f.places.is_empty(), "{:?}", f.places);
    }

    #[test]
    fn a_page_is_asked_little_once_its_lines_are_known() {
        let mut f = Finder::new(pictures());
        f.passes(3000);
        // Three points each of the two pictures' tops and bottoms, each asked for three or four times.
        assert!(f.cover.lines.values().all(|k| k.points.len() == 3));
        let asked = |f: &mut Finder, ms: u64| {
            let was = f.browser.asked;
            f.passes(ms);
            f.browser.asked - was
        };
        // The round alone from then on: a line every half a second or so, on battery every second.
        let still = asked(&mut f, 60_000);
        assert!((200..=400).contains(&still), "{still} times in a minute");
        f.cover.slower = 2;
        let battery = asked(&mut f, 60_000);
        assert!(battery * 10 <= still * 6, "{battery} times in a minute on battery");
        f.cover.slower = 1;
        assert!(!f.cover.stirred);
        // Read as changed: each line once more, and not before a while is over.
        f.read_again(true);
        assert!(f.cover.lines.values().all(|k| k.again == Again::InTime));
        f.passes(8000);
        assert!(f.cover.lines.values().all(|k| k.again == Again::No));
        // What moved is another line.
        for p in f.parts.iter_mut() {
            p.rect = Rect::new(p.rect.left, p.rect.top + 40, p.rect.right, p.rect.bottom + 40);
        }
        f.cover.read(&f.parts, true);
        assert!(f.cover.lines.is_empty());
    }

    #[test]
    fn the_round_comes_to_each_line_once_and_never_to_the_next_one() {
        for n in 1..60 {
            let went: Vec<usize> = (0..n).map(|k| k * stride(n) % n).collect();
            let mut each = went.clone();
            each.sort();
            assert_eq!(each, (0..n).collect::<Vec<_>>());
            assert!(n < 5 || n == 6 || went.windows(2).all(|w| w[0].abs_diff(w[1]) > 1), "{n}: {went:?}");
        }
    }
}
