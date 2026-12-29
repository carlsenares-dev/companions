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
//! and all of them at once when one answer is another than before. That takes seconds, so meanwhile nobody goes to the others
//! on their own (`Known::doubt`). A line somebody is on is asked for more often, and at once when they arrive.
//!
//! **Only an answer makes a line sure.** Nobody goes to one on their own before the page said that it shows there: not to a
//! new one, and not where the page says nothing at all about the point (nothing there, something that isn't at the point,
//! an error). Whoever is on such a line stays.

use std::collections::{HashMap, HashSet, VecDeque};
use std::time::{Duration, Instant};

use super::spots::{line_of, Allowance, Covered, Line, Part, Role, Side, INSET, MIN_SPAN, SMALLEST};
use super::{Hold, Rect, Spot, SpotKind};

/// How often the line somebody is on is asked for.
const SAT_ON: Duration = Duration::from_millis(500);
/// How long a place stays under whoever is on it once something covers it (a menu, a hover button) or a read misses it.
pub const STAYS: Duration = Duration::from_secs(2);
/// After the page changed a line is asked for again, but not sooner than this after the last time.
const AGAIN: Duration = Duration::from_secs(5);
/// One line is asked for again so long after the last question that wasn't for somebody on one, whether something changed or not.
const ROUND: Duration = Duration::from_millis(500);
/// Questions about lines that are new or may have changed: so many at once (a page opens, a panel comes and goes a few
/// times), and so many a second in the long run, about as many as the round has. A page that keeps changing by itself costs
/// no more than twice what one does that is still.
const CHANGES: (f64, f64) = (300.0, 1.5);
/// Something that came or went leaves all lines in doubt until they were asked for: so many times one after the other, and so
/// many a second in the long run. On a page where something comes and goes all the time they aren't most of the time.
const DOUBTS: (f64, f64) = (6.0, 1.0 / 30.0);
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
/// Those somebody is on share so many questions a second, and after so many of theirs in a row another line has its turn.
const SHARE: Duration = Duration::from_millis(100);
const IN_A_ROW: usize = 3;
/// What is this near to a part tells whether a panel lies over both (`witnesses`).
const NEAR: f64 = 80.0;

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
    /// The frame of what is there.
    pub rect: Rect,
    /// That is the part itself, not something in it that the page didn't tell of.
    pub named: bool,
}

impl Answer {
    /// The part itself, where the page told of it.
    #[cfg(any(target_os = "macos", test))]
    pub fn of(parts: &[Part], part: usize) -> Answer {
        Answer { part, rect: parts[part].rect, named: true }
    }
}

/// What is known of one line.
#[derive(Debug)]
struct Known {
    x1: i32,
    x2: i32,
    y: i32,
    /// The part's frame.
    of: Rect,
    /// Where it was asked for, from left to right.
    points: Vec<Told>,
    asked: Option<Instant>,
    again: Again,
    /// Nobody knows whether it shows: it is new, something came or went over the page since, or the page says nothing about it
    /// any more. Its places stay for whoever is there, or on the way, or put there by a person, but nobody chooses one until it
    /// is known to show.
    doubt: bool,
    /// A point of it whose answer may be out of date: a new one beside it, the first of its kind, says the opposite.
    stale: Option<i32>,
    /// Somebody is on it: when it was asked for them last, and whether it showed then or before.
    under: Option<(Instant, bool)>,
}

/// What is known of one point of a line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Told {
    x: i32,
    /// What covers it there, from where to where: that thing's own frame, or only the point when that isn't known.
    over: Option<(i32, i32)>,
    /// Which part that is (its id), and the thing's own frame, when the page tells of it.
    by: Option<(u64, Rect)>,
    /// The page said nothing about it.
    silent: bool,
    /// It shows only as far as what is beside it tells (`Said::Likely`).
    guess: bool,
}

impl Told {
    /// Whether it is covered; None: nobody knows.
    fn covered(&self) -> Option<bool> {
        (!self.silent).then_some(self.over.is_some())
    }

    fn shows(&self) -> bool {
        self.covered() == Some(false)
    }
}

/// A stretch of a line without a point that is covered.
#[derive(Clone, Copy, Debug)]
struct Gap {
    x1: i32,
    x2: i32,
    /// Whether what covers the line begins at its left (its right) end; None: the line itself ends there.
    /// `Some(true)`: just there, by that thing's frame.
    left: Option<bool>,
    right: Option<bool>,
}

/// What an answer says of a line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Said {
    /// The part itself is there, or something in it.
    Itself,
    /// Something else is, and the line can be seen all the same.
    Shows,
    /// Something covers it, from where to where if its frame tells.
    Covered(Option<(i32, i32)>),
    /// Only what holds the part: something the page doesn't tell of lies over it, or the part takes no clicks.
    Holder,
    /// Only what holds it as well, but what is beside it is there: more likely the part takes no clicks.
    Likely,
}

impl Said {
    fn shows(self) -> bool {
        matches!(self, Said::Itself | Said::Shows)
    }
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
    attempts: u8,
    /// It is first asked for a spot beside the line: what is there isn't what is on the line, so the answer changes when
    /// the browser has found that, and shows how late it is.
    beside: Option<i32>,
    /// When the point itself was asked first, and when it was asked last (or the spot beside it).
    since: Option<Instant>,
    looked: Option<Instant>,
    /// What was said last: covered or not (None: nothing about this point); how late it was when that changed.
    said: Option<Option<Said>>,
    changed: Option<Duration>,
    /// Asked for once before, with nothing else since: what is said is no guess.
    old: bool,
    /// Asked for on the line. The point is another one when a part beside it is asked in its place (`witnesses`): which
    /// part that is, and whether it is the last one.
    x: i32,
    witness: Option<(u64, bool)>,
    why: Why,
}

/// Why a point is asked for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Why {
    /// Somebody is there.
    Sat,
    /// It wasn't known yet.
    New,
    /// Something may have come or gone.
    Again,
    /// It is only its turn.
    Round,
}

impl Question {
    /// Whether a part's witness is there itself: asked in its middle.
    fn of(parts: &[Part], witness: u64, last: bool, line: Line, x: i32, why: Why) -> Option<Question> {
        let r = parts.iter().find(|p| p.id == witness)?.rect;
        let point = Point { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, line };
        Some(Question { point, attempts: 0, beside: None, since: None, looked: None, said: None, changed: None, old: false, x, witness: Some((witness, last)), why })
    }
}

impl Known {
    /// Nothing said that it shows, at one point of it at least: what is beside it did.
    fn guess(&self) -> bool {
        self.points.iter().any(|p| p.shows() && p.guess)
    }

    fn point(&self, x: i32) -> Option<&Told> {
        self.points.iter().find(|p| (p.x - x).abs() < CLOSE)
    }

    /// The stretches between what covers it, from left to right, and the points in each that show.
    fn gaps(&self) -> Vec<(Gap, Vec<i32>)> {
        let mut covers: Vec<(i32, i32, bool, bool)> = self.points.iter().filter_map(|p| p.over.map(|(l, r)| (l, r, l < p.x, r > p.x))).collect();
        covers.sort_unstable();
        let mut out = vec![Gap { x1: self.x1, x2: self.x2, left: None, right: None }];
        for (l, r, by_left, by_right) in covers {
            let last = out.last_mut().unwrap();
            if r <= last.x1 {
                continue;
            }
            if l <= last.x1 {
                (last.x1, last.left) = (r, Some(by_right));
                continue;
            }
            (last.x2, last.right) = (l.min(self.x2), Some(by_left));
            out.push(Gap { x1: r, x2: self.x2, left: Some(by_right), right: None });
        }
        out.retain(|g| g.x2 > g.x1);
        out.into_iter().map(|g| (g, self.points.iter().filter(|p| p.shows() && p.x >= g.x1 && p.x <= g.x2).map(|p| p.x).collect())).collect()
    }

    /// The next point to ask for: its middle, its ends, then beside what covers a part of it, until it is known where a
    /// stretch as long as `need` shows. Three points of a line that nothing covers, or that something covers whose frame
    /// isn't known; one where that frame reaches from end to end.
    fn wants(&self, inset: i32, need: i32) -> Option<i32> {
        let (a, b) = (self.x1 + inset, self.x2 - inset);
        let new = |x: i32| self.point(x).is_none().then_some(x);
        if self.points.is_empty() {
            return Some((a + b) / 2);
        }
        let mut gaps = self.gaps();
        gaps.sort_by_key(|(g, _)| (g.x1 - g.x2, g.x1));
        gaps.into_iter().filter(|(g, _)| g.x2 - g.x1 >= need).find_map(|(g, shown)| {
            let ends = || g.left.is_none().then(|| new(a)).flatten().or_else(|| g.right.is_none().then(|| new(b)).flatten());
            let (Some(first), Some(last)) = (shown.first(), shown.last()) else {
                // (Between two that cover it: nothing more is asked when neither tells how far it goes.)
                return ends().or_else(|| if g.left == Some(true) || g.right == Some(true) { new((g.x1 + g.x2) / 2) } else { None });
            };
            let left = match g.left {
                Some(told) if first - g.x1 > FINE => told.then(|| new(g.x1 + CLOSE / 2)).flatten().or_else(|| new((g.x1 + first) / 2)),
                _ => None,
            };
            let right = match g.right {
                Some(told) if g.x2 - last > FINE => told.then(|| new(g.x2 - CLOSE / 2)).flatten().or_else(|| new((g.x2 + last) / 2)),
                _ => None,
            };
            ends().or(left).or(right)
        })
    }

    /// The stretches of it that are covered, as far as is known: what was seen only in its middle shows as far as nothing
    /// is known to cover it.
    fn covered(&self) -> Vec<(i32, i32)> {
        if self.points.iter().all(|p| p.over.is_none()) {
            return Vec::new();
        }
        let (mut out, mut from) = (Vec::new(), self.x1);
        for (g, shown) in self.gaps() {
            let (Some(&first), Some(&last)) = (shown.first(), shown.last()) else { continue };
            let end = |told: Option<bool>, end: i32, seen: i32| if told.is_none_or(|t| t && (end - seen).abs() <= FINE) { end } else { seen };
            let (x1, x2) = (end(g.left, g.x1, first), end(g.right, g.x2, last));
            if x1 > from {
                out.push((from, x1));
            }
            from = x2;
        }
        if from < self.x2 {
            out.push((from, self.x2));
        }
        out
    }

    /// Whether it is covered at `x`.
    fn hidden(&self, x: i32) -> bool {
        self.covered().iter().any(|&(a, b)| (a..=b).contains(&x))
    }

    /// The point that tells best whether something came or went over it: one that shows if any does, near its middle. Asked
    /// for the second time, one that is covered, if any is: what covers only a part of it may be gone. One the page says
    /// nothing about only if there is no other.
    fn tells(&self) -> Told {
        let (middle, covered) = ((self.x1 + self.x2) / 2, self.again == Again::Now(1));
        *self.points.iter().min_by_key(|p| (p.silent, p.over.is_some() != covered, (p.x - middle).abs())).unwrap()
    }

    /// Whether something came or went since: a point known says otherwise, also nothing any more, or those on both sides do.
    /// Then the rest of the line is asked for anew. (One that said nothing and does now is only news, unless nothing else
    /// was known of the line.)
    fn belies(&self, x: i32, covered: Option<bool>) -> bool {
        if let Some(p) = self.point(x).filter(|p| !p.silent || self.doubt) {
            return p.covered() != covered;
        }
        let Some(covered) = covered else { return false };
        let at = self.points.partition_point(|p| p.x < x);
        let beside = || Some((self.points.get(at.checked_sub(1)?)?.covered()?, self.points.get(at)?.covered()?));
        let under = self.points.iter().any(|p| p.over.is_some_and(|(l, r)| l < x && x < r));
        beside() == Some((!covered, !covered)) || (under && !covered)
    }

    fn put(&mut self, told: Told) {
        self.points.retain(|p| (p.x - told.x).abs() >= CLOSE);
        let at = self.points.partition_point(|p| p.x < told.x);
        self.points.insert(at, told);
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

/// What is known of the lines of one page. All `parts` it is given are that page's own, as they were read, none of the window's
/// around it (and not yet marked as a page's: `spots::join_page` does that).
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
    /// When a question was answered last, but for those about somebody's line: the round goes on beside them.
    heard: Option<Instant>,
    swept: Option<Swept>,
    /// How many questions there may be about what changed (`CHANGES`).
    changes: Allowance,
    /// How many times all lines may be in doubt (`DOUBTS`).
    doubts: Allowance,
    /// How many lines the round asked for: each time another of a line's points.
    rounds: usize,
    /// How many questions for somebody's line came one after the other.
    in_a_row: usize,
    /// How many there were in all: each time another of those who share a line.
    turns: usize,
    /// Desktop units per pixel, as `next` was told last.
    unit: f64,
    /// Parts that were there themselves where they were asked for, and those that take no clicks: what is at such a one is
    /// what holds it, as it is under a panel nothing tells of. A part beside it is asked in its place (`witnesses`).
    speak: HashSet<u64>,
    silent: HashSet<u64>,
    /// An answer says something came or went over the page: it is to be read again. Whoever does takes it.
    pub stirred: bool,
    /// How many times slower everything goes (on battery; 0 as 1).
    pub slower: u32,
}

/// Where on this place somebody (one of the boxes) is.
pub(super) fn sat_on<'a>(s: &'a Spot, bodies: &'a [Rect]) -> impl Iterator<Item = i32> + 'a {
    let on = bodies.iter().filter(|b| b.left < s.x2 && b.right > s.x1 && b.top < s.y && b.bottom >= s.y - 2);
    on.map(|b| (b.left.max(s.x1) + b.right.min(s.x2)) / 2)
}

/// What is at a point just inside a part's line says of it. An answer makes sure only of what it names: the part or something in
/// it, or another thing. That covers the line, but not when it ends on the same one (then a line is there all the same), nor
/// when it is a clear link laid over the whole of the part. What only holds the part tells nothing of it, however small it is or
/// wherever it ends: a panel nobody tells of answers with just that in Safari and on Windows. (Only a link or a button that holds
/// it is one thing with it.) Chrome tells such a panel's own frame: one that isn't around the part covers it so far.
/// None: an answer that isn't at the point (what an app said about another one, its menu bar while it is hidden) says nothing, no
/// answer doesn't either.
fn over(parts: &[Part], i: usize, y: i32, point: &Point, answer: Option<Answer>) -> Option<Said> {
    let a = answer.filter(|a| (a.rect.left..=a.rect.right).contains(&point.x) && (a.rect.top..=a.rect.bottom).contains(&point.y) && a.part < parts.len())?;
    if within(parts, a.part, i) {
        return Some(Said::Itself);
    }
    let its = if point.line.1 == Side::Top { a.rect.top } else { a.rect.bottom };
    let holds = within(parts, i, a.part);
    if (its - y).abs() <= SAME && !(holds && a.named) {
        return Some(Said::Shows);
    }
    let (of, part) = (parts[i].rect, &parts[a.part]);
    let area = |r: &Rect| r.width() as i64 * r.height() as i64;
    let link = matches!(part.role, Role::Control | Role::Button);
    let around = Rect::new(a.rect.left - SAME, a.rect.top - SAME, a.rect.right + SAME, a.rect.bottom + SAME).contains(&of);
    if holds && (link || a.named || around) {
        return Some(if link { Said::Shows } else { Said::Holder });
    }
    let page = parts.iter().find(|p| p.role == Role::Document).map_or(a.rect, |p| p.rect);
    let empty = || !parts.iter().any(|p| p.parent == Some(a.part) && p.shown() && p.rect.height() > SAME && p.rect.width() > SAME);
    if link && a.rect.contains(&of) && area(&a.rect) * 2 < area(&page) && empty() {
        return Some(Said::Shows);
    }
    Some(Said::Covered((a.rect.right > a.rect.left).then_some((a.rect.left, a.rect.right))))
}

/// What holds part `k`, from the inside out.
fn holders(parts: &[Part], k: usize) -> impl Iterator<Item = usize> + '_ {
    let up = move |k: &usize| parts.get(*k)?.parent.filter(|&h| h < parts.len());
    std::iter::successors(up(&k), up).take(parts.len())
}

/// Whether part `k` is `holder` or in it.
fn within(parts: &[Part], k: usize, holder: usize) -> bool {
    k == holder || holders(parts, k).any(|h| h == holder)
}

/// What holds part `k` and may show only a piece of it (a page that scrolls inside another one): the part reaches out of it, but
/// WebKit tells its whole frame. Not a smaller one: a link around a picture is often no taller than a line of text. Nor one
/// that lets through what it holds (`open`).
fn cut_by<'a>(parts: &'a [Part], open: &'a HashSet<usize>, k: usize) -> impl Iterator<Item = usize> + 'a {
    let (r, area) = (parts[k].rect, |r: Rect| r.width() as i64 * r.height() as i64);
    let inside = move |h: Rect| Rect::new(h.left - SAME, h.top - SAME, h.right + SAME, h.bottom + SAME).contains(&r);
    holders(parts, k).filter(move |&h| area(parts[h].rect) > area(r) && !inside(parts[h].rect) && !open.contains(&h))
}

/// The boxes that something in them shows wholly outside of: what they hold runs on beyond them (a box as high as the window,
/// scrolled away).
fn open(parts: &[Part]) -> HashSet<usize> {
    let shown = parts.iter().enumerate().filter(|(_, p)| p.shown() && p.rect.width() > 0 && p.rect.height() > 0);
    shown.flat_map(|(k, p)| holders(parts, k).filter(|&h| p.rect.intersect(&parts[h].rect).is_none())).collect()
}

/// Whether part `k` is cut off before it gets to this point.
fn cut_off(parts: &[Part], open: &HashSet<usize>, k: usize, x: i32, y: i32) -> bool {
    cut_by(parts, open, k).any(|h| !parts[h].rect.contains_point(x, y))
}

/// Which parts tell for one that only what holds it answers for whether a panel lies over it: the nearest things people read
/// or click beside it, above, below or on it, two of them in two directions (a panel that ends just between it and one of
/// them doesn't end between it and the other). Where a box cuts the part off, only what is in that box too: what lies beyond
/// its edge tells nothing about the part. And none whose own middle is cut off.
fn witnesses(parts: &[Part], i: usize, silent: &HashSet<u64>, x: i32, unit: f64) -> Vec<u64> {
    let of = parts[i].rect;
    let holds: HashSet<usize> = parts.iter().filter(|p| p.shown()).filter_map(|p| p.parent).collect();
    let page = parts.iter().find(|p| p.role == Role::Document).map(|p| p.rect);
    let open = open(parts);
    let cut = cut_by(parts, &open, i).next();
    let mut near: Vec<((i32, i32), u8, u64)> = Vec::new();
    for (k, p) in parts.iter().enumerate() {
        let r = p.rect;
        let thing = matches!(p.role, Role::Field | Role::Button | Role::Control | Role::Image | Role::Label);
        if !p.shown() || !thing || holds.contains(&k) || silent.contains(&p.id) || r.width() < 2 * CLOSE || r.height() < CLOSE - 2 || within(parts, k, i) || within(parts, i, k) {
            continue;
        }
        let (cx, cy) = ((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if page.is_some_and(|v| cx <= v.left || cx >= v.right || cy <= v.top || cy >= v.bottom) {
            continue;
        }
        let (aside, above) = ((of.left - r.right).max(r.left - of.right).max(0), (of.top - r.bottom).max(r.top - of.bottom).max(0));
        if aside.max(above) as f64 > NEAR * unit || cut.is_some_and(|h| !within(parts, k, h)) || cut_off(parts, &open, k, cx, cy) {
            continue;
        }
        let way = if aside == 0 && above == 0 { 0 } else if above >= aside { 1 + (r.top >= of.bottom) as u8 } else { 3 + (r.left >= of.right) as u8 };
        near.push(((aside + above, (cx - x).abs()), way, p.id));
    }
    near.sort_unstable();
    let Some(&(_, way, first)) = near.first() else { return Vec::new() };
    std::iter::once(first).chain(near.iter().find(|(_, w, _)| *w != way).map(|(.., id)| *id)).collect()
}

impl Cover {
    /// The page was read again. What is known of a line stays while its part is where it was; `changed`: something else
    /// on the page isn't, so each is asked for again in time.
    pub fn read(&mut self, parts: &[Part], changed: bool) {
        let at: HashMap<u64, Rect> = parts.iter().map(|p| (p.id, p.rect)).collect();
        #[cfg(test)]
        said::note(|| {
            let other: Vec<String> = self.lines.iter().filter(|(l, k)| at.get(&l.0) != Some(&k.of)).map(|(l, k)| format!("{:?} was {:?} is {:?}", l.1, k.of, at.get(&l.0))).collect();
            format!("read: {} parts, changed {changed}; of {} lines not as before {other:?}", parts.len(), self.lines.len())
        });
        self.lines.retain(|line, k| at.get(&line.0) == Some(&k.of));
        // (What was said last of a line that is another one now was said of the old one.)
        for q in [&mut self.open, &mut self.last] {
            *q = q.filter(|q| self.lines.contains_key(&q.point.line));
        }
        self.speak.retain(|id| at.contains_key(id));
        self.silent.retain(|id| at.contains_key(id));
        for k in self.lines.values_mut() {
            if changed {
                k.again = k.again.max(Again::InTime);
            }
        }
    }

    /// The page was scrolled: another part of it is to be known soon, whatever was asked before.
    pub fn scrolled(&mut self) {
        self.changes = Allowance::default();
    }

    /// The browser was asked what is at another point, for something else: what it finds for the open question is lost, so that
    /// one is asked anew.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn interrupted(&mut self) {
        (self.open, self.last) = (None, None);
    }

    /// Its window moved, and the page with it.
    pub fn shift(&mut self, parts: &mut [Part], dx: i32, dy: i32) {
        let moved = |r: Rect| Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy);
        for p in parts {
            p.rect = moved(p.rect);
            for (a, b) in p.covered.top.iter_mut().chain(&mut p.covered.bottom) {
                *a += dx;
                *b += dx;
            }
        }
        for k in self.lines.values_mut() {
            (k.x1, k.x2, k.y, k.of, k.stale) = (k.x1 + dx, k.x2 + dx, k.y + dy, moved(k.of), k.stale.map(|x| x + dx));
            for p in k.points.iter_mut() {
                (p.x, p.over, p.by) = (p.x + dx, p.over.map(|(a, b)| (a + dx, b + dx)), p.by.map(|(id, r)| (id, moved(r))));
            }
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
        let (mut order, mut sat) = (Vec::new(), HashMap::<Line, Vec<i32>>::new());
        for s in places {
            let Some((line, i)) = line_of(&s.id).and_then(|l| Some((l, *index.get(&l.0)?))) else { continue };
            // (A line that is only a guess is asked for once somebody is on it: there are many of them.)
            if s.kind == SpotKind::Guess && !self.lines.contains_key(&line) && sat_on(s, bodies).next().is_none() {
                continue;
            }
            let k = self.lines.entry(line).or_insert_with(|| Known { x1: s.x1, x2: s.x2, y: s.y, of: parts[i].rect, points: Vec::new(), asked: None, again: Again::No, doubt: true, stale: None, under: None });
            (k.x1, k.x2) = (k.x1.min(s.x1), k.x2.max(s.x2));
            order.push(line);
            sat_on(s, bodies).for_each(|x| sat.entry(line).or_default().push(x));
        }
        for (_, k) in self.lines.iter_mut().filter(|(line, k)| k.under.is_some() && !sat.contains_key(line)) {
            k.under = None;
        }
        self.open = self.open.filter(|q| index.contains_key(&q.point.line.0) && self.lines.contains_key(&q.point.line));
        self.unit = unit;
        let turn = self.turns;
        let sat: HashMap<Line, i32> = sat.into_iter().map(|(line, xs)| (line, xs[turn % xs.len()])).collect();
        let arrived = sat.iter().filter(|(l, _)| self.lines[l].under.is_none()).map(|(l, x)| (*l, *x)).min_by_key(|(l, _)| (l.0, l.1 == Side::Bottom));
        if let Some(q) = self.open.filter(|q| arrived.is_none() || sat.contains_key(&q.point.line)) {
            let due = q.looked.is_none_or(|t| now.duration_since(t) >= self.times(LOOK));
            return due.then_some(Point { y: q.beside.filter(|_| q.looked.is_none()).unwrap_or(q.point.y), ..q.point });
        }
        let (line, x, why) = arrived.map(|(l, x)| (l, x, Why::Sat)).or_else(|| self.wants(&index, &order, &sat, now))?;
        let i = *index.get(&line.0)?;
        if matches!(why, Why::New | Why::Again) {
            self.changes.spend();
        }
        let (k, p) = (&self.lines[&line], parts[i].rect);
        // (A thin line has nothing far inside.)
        let (y, outside) = if line.1 == Side::Top { ((k.y + INSIDE).min((k.y + p.bottom) / 2).max(k.y), k.y - INSIDE) } else { ((k.y - INSIDE).max((p.top + k.y) / 2), k.y + INSIDE) };
        // (For somebody's line that is asked for all the time. In the others' turn the part is asked itself, so that one is found out
        // that only lay behind something.)
        let told = if why == Why::Sat && self.silent.contains(&line.0) && !cut_off(parts, &open(parts), i, x, y) { witnesses(parts, i, &self.silent, x, unit).first().copied() } else { None };
        if let Some(q) = told.and_then(|w| Question::of(parts, w, true, line, x, why)) {
            self.open = Some(q);
            return Some(q.point);
        }
        let point = Point { x, y, line };
        let same = self.last.filter(|q| q.point == point && q.since.is_some() && q.witness.is_none());
        let beside = (same.is_none() && (why == Why::Round || self.late.len() < KNOWN)).then_some(outside);
        let q = Question { point, attempts: 0, beside, since: None, looked: None, said: None, changed: None, old: false, x, witness: None, why };
        self.open = Some(same.map_or(q, |was| Question { attempts: 0, changed: None, old: true, beside: None, why, ..was }));
        Some(Point { y: beside.unwrap_or(y), ..point })
    }

    /// The next line to ask for, where, and why. Those somebody is on take turns with each other and with all others.
    fn wants(&mut self, index: &HashMap<u64, usize>, order: &[Line], sat: &HashMap<Line, i32>, now: Instant) -> Option<(Line, i32, Why)> {
        let since = |t: Option<Instant>, d: Duration| t.is_none_or(|t| now.duration_since(t) >= self.times(d));
        let theirs = |l: &Line| self.lines[l].under.map(|(t, _)| t);
        let share = SAT_ON.max(SHARE * sat.len() as u32);
        let sitter = sat.iter().filter(|(l, _)| since(theirs(l), share)).min_by_key(|(l, _)| (theirs(l), l.0, l.1 == Side::Bottom)).map(|(l, x)| (*l, *x, Why::Sat));
        if sitter.is_some() && self.in_a_row < IN_A_ROW {
            return sitter;
        }
        self.others(index, order, sat, now).or(sitter)
    }

    fn others(&mut self, index: &HashMap<u64, usize>, order: &[Line], sat: &HashMap<Line, i32>, now: Instant) -> Option<(Line, i32, Why)> {
        let may = self.changes.left(CHANGES, self.slower, now);
        let since = |t: Option<Instant>, d: Duration| t.is_none_or(|t| now.duration_since(t) >= self.times(d));
        let longest_ago = |(line, k): &(&Line, &Known)| (k.asked, line.0, line.1 == Side::Bottom);
        // (Only of parts that are still there, and of lines that were asked for at all.)
        let known = || self.lines.iter().filter(|(line, k)| index.contains_key(&line.0) && !k.points.is_empty());
        let again = |(line, k): (&Line, &Known)| (*line, k.tells().x, Why::Again);
        // Is a part of it covered, or has something come or gone since it was asked for first?
        let stale = known().filter_map(|(line, k)| Some((k.stale?, longest_ago(&(line, k)), line))).min_by_key(|(_, key, _)| *key);
        if let Some((x, _, line)) = stale.filter(|_| may) {
            return Some((*line, x, Why::Again));
        }
        // Those that were like the one that isn't any more first: they will have come or gone with it.
        let likely = |k: &Known| self.swept.is_some_and(|s| k.tells().over.is_some() == s.covered);
        let swept = known().filter_map(|(line, k)| if let Again::Now(n) = k.again { Some(((u8::MAX - n, !likely(k), k.asked, line.0, line.1 == Side::Bottom), (line, k))) } else { None });
        if let Some((_, one)) = swept.min_by_key(|(key, _)| *key).filter(|_| may) {
            return Some(again(one));
        }
        // What isn't known yet, also of a line whose places are gone because something covers a part of it.
        let (inset, need) = ((2.0 * INSET * self.unit).round() as i32, (MIN_SPAN * SMALLEST * self.unit) as i32);
        let lines = order.iter().enumerate().map(|(n, l)| (*l, n)).chain(known().map(|(l, _)| (*l, usize::MAX)));
        let new = lines.filter_map(|(l, n)| Some(((!sat.contains_key(&l), self.lines[&l].points.len(), n, l.0, l.1 == Side::Bottom), (l, self.lines[&l].wants(inset, need)?))));
        if let Some((_, (line, x))) = new.min_by_key(|(key, _)| *key).filter(|_| may) {
            return Some((line, x, Why::New));
        }
        if let Some(one) = known().filter(|(_, k)| k.again == Again::InTime && since(k.asked, AGAIN)).min_by_key(longest_ago).filter(|_| may) {
            return Some(again(one));
        }
        // The round, each time far from the last line: what covers one often covers those around it.
        self.heard.filter(|t| since(Some(*t), ROUND))?;
        let mut all: Vec<(&Line, &Known)> = known().collect();
        all.sort_by_key(|(line, k)| (k.y, k.x1, line.0, line.1 == Side::Bottom));
        let (line, k) = all.get(self.rounds * stride(all.len()) % all.len().max(1))?;
        let one = (**line, k.points[self.rounds / all.len() % k.points.len()].x, Why::Round);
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
        let says = match q.witness.map(|(w, _)| parts.iter().position(|p| p.id == w)) {
            None => over(parts, i, y, &point, answer),
            Some(None) => return false,
            Some(Some(w)) => {
                let its = if point.line.1 == Side::Top { parts[w].rect.top } else { parts[w].rect.bottom };
                over(parts, w, its, &point, answer).map(|said| if said.shows() { Said::Itself } else { Said::Covered(None) })
            }
        };
        let took = now.duration_since(*q.since.get_or_insert(now));
        q.attempts += 1;
        // An answer still changing after twice the usual wait tells us
        // nothing. Keep the sitter and let the next line have its turn.
        if q.attempts >= 9 && q.said != Some(says) {
            self.last = None;
            if q.why != Why::Sat {
                self.heard = Some(now);
            }
            self.settle(&q, None, None, bodies, now);
            self.lines.get_mut(&point.line).unwrap().doubt = true;
            return true;
        }
        if q.said != Some(says) {
            // That it shows after something else was there is no guess: the browser has found it.
            let found = says.is_some_and(Said::shows) && q.said.flatten().is_some_and(|said| !said.shows());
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
            self.late.push_back(late.min(LATE * 2));
            if self.late.len() > KNOWN + 2 {
                self.late.pop_front();
            }
        }
        #[cfg(test)]
        said::note(|| {
            let which = answer.map(|a| format!("part {} {:?}", a.part, a.rect));
            format!("{:?}, part {i} {:?} at {}, {}: {}{} -> {says:?}", q.why, point.line.1, point.x, point.y, which.unwrap_or("nothing".into()), said::way())
        });
        self.last = Some(q);
        if q.why != Why::Sat {
            self.heard = Some(now);
        }
        let (line, mut says) = (point.line, says);
        match (q.witness, says) {
            (None, Some(Said::Itself)) => {
                self.speak.insert(line.0);
                self.silent.remove(&line.0);
            }
            // It never was there itself: is it covered, or does it take no clicks? What is beside it tells, unless it is cut off.
            (None, Some(Said::Holder)) => {
                let beside = if self.speak.contains(&line.0) || cut_off(parts, &open(parts), i, point.x, point.y) { Vec::new() } else { witnesses(parts, i, &self.silent, q.x, self.unit) };
                if let Some(first) = beside.first().and_then(|&w| Question::of(parts, w, beside.len() == 1, line, q.x, q.why)) {
                    self.open = Some(first);
                    return false;
                }
                says = Some(Said::Covered(None));
            }
            (Some((_, false)), Some(Said::Itself)) => {
                let beside = witnesses(parts, i, &self.silent, q.x, self.unit);
                if let Some(second) = beside.get(1).and_then(|&w| Question::of(parts, w, true, line, q.x, q.why)) {
                    self.open = Some(second);
                    return false;
                }
                says = Some(Said::Likely);
            }
            (Some((_, true)), Some(Said::Itself)) => {
                self.silent.insert(line.0);
                says = Some(Said::Likely);
            }
            _ => {}
        }
        let by = answer.filter(|_| matches!(says, Some(Said::Covered(Some(_))))).map(|a| (parts[a.part].id, a.rect));
        self.settle(&q, says, by, bodies, now)
    }

    /// The answer for a point stands. `by`: what covers it, if the page tells.
    fn settle(&mut self, q: &Question, says: Option<Said>, by: Option<(u64, Rect)>, bodies: &[Rect], now: Instant) -> bool {
        let (line, x) = (q.point.line, q.x);
        let Some(k) = self.lines.get_mut(&line) else { return false };
        (self.in_a_row, self.turns) = if q.why == Why::Sat { (self.in_a_row + 1, self.turns.wrapping_add(1)) } else { (0, self.turns) };
        let over = match says {
            None | Some(Said::Itself | Said::Shows | Said::Likely) => None,
            Some(Said::Covered(Some((l, r)))) => Some((l.min(x), r.max(x))),
            Some(Said::Covered(None) | Said::Holder) => Some((x, x)),
        };
        let told = Told { x, over, by, silent: says.is_none(), guess: says == Some(Said::Likely) };
        let (was, guessed, before) = (k.covered(), k.guess(), k.point(x).copied());
        // (What is asked for the first time belies nothing yet: what is known beside it may be out of date. Nor does a part that is
        // there itself after all, elsewhere on its line: that something covers it here was only taken for a part without clicks.)
        let wrong = before.is_some_and(|p| p.guess) && self.speak.contains(&line.0);
        let turned = q.why != Why::New && !wrong && k.belies(x, told.covered());
        let known = k.points.iter().filter(|p| !p.silent);
        let alone = q.why == Why::New && !told.silent && known.clone().all(|p| p.covered() != told.covered());
        k.stale = known.min_by_key(|p| (p.x - x).abs()).filter(|_| alone).map(|p| p.x);
        if turned {
            k.points.clear();
        }
        k.put(told);
        // (Is it known at one point, its guesses are asked for next: they may be known now, too.)
        if q.why != Why::Sat && !told.silent && !told.guess {
            k.stale = k.stale.or_else(|| k.points.iter().find(|p| p.guess).map(|p| p.x));
        }
        // (Asked for already since all of them are, and another answer now: that is something else again.)
        let swept = matches!(k.again, Again::Now(_)) && self.swept.is_none_or(|s| k.asked.is_none_or(|t| t <= s.at));
        k.again = match k.again {
            Again::Now(n) if n > 1 && !turned => Again::Now(n - 1),
            _ => Again::No,
        };
        k.asked = Some(now);
        // (Nothing said makes nothing sure. Where something was said before, it is another thing now that is there.)
        let doubted = k.doubt;
        k.doubt = told.silent && (doubted || turned);
        if bodies.iter().any(|b| b.left <= x && b.right >= x && b.top < k.y && b.bottom >= k.y - 2) {
            k.under = Some((now, told.shows() || k.under.is_some_and(|(_, seen)| seen)));
        }
        // (What covers it counts as well: a line hidden by a picture says less of what lies behind than one hidden by the panel.)
        let changed = k.covered() != was || k.guess() != guessed || k.doubt != doubted || by != before.and_then(|p| p.by);
        // (Where somebody is, they may be what says nothing: on Windows our own window is there while the pointer is on them.)
        let theirs = q.why == Why::Sat && (told.silent || before.is_some_and(|p| p.silent));
        if !turned || theirs {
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
            let covered = before.map_or(told.shows(), |p| p.over.is_some());
            (self.swept, self.stirred) = (Some(Swept { at: now, covered, more: false }), true);
        }
        let doubt = !vain && self.doubts.left(DOUBTS, self.slower, now);
        #[cfg(test)]
        said::note(|| format!("another answer than before ({before:?}): in vain just now {vain}, all in doubt {doubt}"));
        if doubt {
            self.doubts.spend();
        }
        for (_, k) in self.lines.iter_mut().filter(|(l, _)| **l != line) {
            k.again = if vain { k.again.max(Again::InTime) } else { Again::Now(2) };
            k.doubt |= doubt && k.points.iter().any(|p| p.over.is_none());
        }
        changed || doubt
    }

    /// Tells the page's parts what of them is covered.
    pub fn mark(&self, parts: &mut [Part]) {
        let behind = self.behind(parts);
        for (i, p) in parts.iter_mut().enumerate() {
            let of = |side: Side| self.lines.get(&(p.id, side)).map(Known::covered).unwrap_or_default();
            p.covered = Covered { top: of(Side::Top), bottom: of(Side::Bottom), whole: behind.contains(&i) };
        }
    }

    /// The parts that lie wholly behind something that covers a line. Only lines are asked for, so what else a panel hides
    /// (a heading, a word) goes by the panel's frame: all in it that comes before the panel in the page, or belongs to the same
    /// part of the page as that line. Not what holds the panel, and nothing with a line that shows.
    fn behind(&self, parts: &[Part]) -> HashSet<usize> {
        let index: HashMap<u64, usize> = parts.iter().enumerate().map(|(i, p)| (p.id, i)).collect();
        let shows: HashSet<u64> = self.lines.iter().filter(|(_, k)| k.points.iter().any(Told::shows)).map(|(l, _)| l.0).collect();
        // (So far up that the next one holds both.)
        let side = |k: usize, other: usize| holders(parts, k).take_while(|&h| !within(parts, other, h)).last().unwrap_or(k);
        let mut panels = HashSet::new();
        for (line, k) in &self.lines {
            let Some(&i) = index.get(&line.0) else { continue };
            for (id, r) in k.points.iter().filter_map(|p| p.by) {
                if let Some(&panel) = index.get(&id) {
                    panels.insert((side(i, panel), panel, side(panel, i), (r.left, r.top, r.right, r.bottom)));
                }
            }
        }
        let mut behind = HashSet::new();
        for (of, panel, from, (left, top, right, bottom)) in panels {
            let frame = Rect::new(left, top, right, bottom);
            let hides = |&(k, p): &(usize, &Part)| frame.contains(&p.rect) && (k < from || within(parts, k, of)) && !within(parts, panel, k) && !shows.contains(&p.id);
            behind.extend(parts.iter().enumerate().filter(hides).map(|(k, _)| k));
        }
        behind
    }

    /// What the places are to companions that choose one themselves: none on a line of the page (its `parts`) that is in
    /// doubt, and those on one that is a guess (`Known::guess`) only by hand. And keeps the places somebody is on for a moment (`STAYS`) when they aren't among the new ones: a menu opened
    /// over them, or one read missed them. For them alone (`Hold`), so nobody else goes there. Not for who only just came down
    /// on a line that is covered: they leave at once. Whether any place stays like that now (then the caller asks again soon).
    pub fn keep(&mut self, parts: &[Part], was: &[Spot], places: &mut Vec<Spot>, bodies: &[Rect], now: Instant) -> bool {
        let page: HashSet<u64> = parts.iter().filter(|p| p.shown()).map(|p| p.id).collect();
        let doubt = |s: &Spot| line_of(&s.id).is_some_and(|l| self.lines.get(&l).map_or(page.contains(&l.0), |k| k.doubt));
        for s in places.iter_mut().filter(|s| doubt(s)) {
            s.hold = Hold::Unsure;
        }
        let guess = |s: &Spot| line_of(&s.id).and_then(|l| self.lines.get(&l)).is_some_and(Known::guess);
        for s in places.iter_mut().filter(|s| guess(s)) {
            (s.by_hand, s.weight) = (true, 0.0);
        }
        let mut gone = HashMap::new();
        for s in was {
            let Some(x) = sat_on(s, bodies).next() else { continue };
            if places.iter().any(|p| p.id == s.id || ((p.y - s.y).abs() <= 2 && p.x1 <= x && p.x2 >= x)) {
                continue;
            }
            let known = line_of(&s.id).and_then(|l| self.lines.get(&l));
            if known.is_some_and(|k| k.hidden(x) && !k.under.is_some_and(|(_, seen)| seen)) {
                continue;
            }
            let since = self.gone.get(&s.id).copied().unwrap_or(now);
            if now.duration_since(since) < STAYS {
                gone.insert(s.id.clone(), since);
                places.push(Spot { hold: Hold::Leaving, ..s.clone() });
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

/// What the live checks print of the questions and what is made of their answers, from when a test asks for it (`start`).
#[cfg(test)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub mod said {
    use std::cell::RefCell;

    thread_local! {
        static SAID: RefCell<Option<Vec<String>>> = const { RefCell::new(None) };
        static PASSED: RefCell<Vec<String>> = const { RefCell::new(Vec::new()) };
    }

    pub fn start() {
        SAID.set(Some(Vec::new()));
    }

    pub fn take() -> Vec<String> {
        SAID.with_borrow_mut(|all| all.as_mut().map(std::mem::take).unwrap_or_default())
    }

    pub fn note(line: impl FnOnce() -> String) {
        SAID.with_borrow_mut(|all| {
            if let Some(all) = all {
                all.push(line());
            }
        });
    }

    /// What the finder came by from what lies at a point to something it knows: from the point on (None), one after the other.
    pub fn passed(what: Option<String>) {
        PASSED.with_borrow_mut(|all| match what {
            Some(what) => all.push(what),
            None => all.clear(),
        });
    }

    pub fn way() -> String {
        PASSED.with_borrow(|all| if all.is_empty() { String::new() } else { format!(", by {}", all.join(" < ")) })
    }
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
    use super::super::spots::{choose, join_page, window_spots, Find, Measure, Role, SpotRules};
    use super::super::follow::{self, Place, Told};
    use super::super::On;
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
            page: false,
            clipped: [false; 2],
            covered: Covered::default(),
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
        /// What is in the panel (or the panel itself), as far as an answer tells its frame, the part that is known to hold it,
        /// and the parts in it that the page does tell of.
        things: Vec<Rect>,
        under: usize,
        above: Vec<usize>,
        /// Where the page says nothing: it answers with something that is elsewhere, by its frame.
        mute: Option<Rect>,
        /// Parts that take no clicks: what is behind them answers.
        silent: Vec<usize>,
        browser: Browser,
        /// It looks first and answers then (WebKit's do).
        at_once: bool,
        now: Instant,
    }

    impl Finder {
        fn new(parts: Vec<Part>) -> Finder {
            let mut f = Finder { parts, cover: Cover::default(), places: Vec::new(), bodies: Vec::new(), panel: None, things: Vec::new(), under: 0, above: Vec::new(), mute: None, silent: Vec::new(), browser: Browser::new(Duration::from_millis(5)), at_once: false, now: Instant::now() };
            f.measure();
            f
        }

        fn measure(&mut self) {
            let find = Find { fields: true, edges: true, by_hand: true };
            let now = window_spots(&join_page(&[], &self.parts, 0), &VIEW, Measure { unit: UNIT, size: 3.0 }, ("app", "App"), find);
            let was = std::mem::replace(&mut self.places, now);
            self.cover.keep(&self.parts, &was, &mut self.places, &self.bodies, self.now);
        }

        /// The part at a point: what holds the panel where that is, if that is looked at, else the last one there.
        fn at(&self, x: i32, y: i32, looked: bool) -> Option<Answer> {
            let inside = |r: &Rect| r.left <= x && x < r.right && r.top <= y && y < r.bottom;
            if looked && self.mute.is_some_and(|r| inside(&r)) {
                return Some(Answer { part: 0, rect: Rect::new(5000, 0, 5180, 180), named: false });
            }
            if let Some(&part) = self.above.iter().find(|&&k| looked && inside(&self.parts[k].rect)) {
                return Some(Answer::of(&self.parts, part));
            }
            if let Some(thing) = self.things.iter().find(|r| looked && self.panel.is_some() && inside(r)) {
                return Some(Answer { part: self.under, rect: *thing, named: false });
            }
            let part = if looked && self.panel.is_some_and(|r| inside(&r)) { self.under } else { (0..self.parts.len()).rfind(|k| inside(&self.parts[*k].rect) && !self.silent.contains(k))? };
            Some(Answer::of(&self.parts, part))
        }

        fn passes(&mut self, ms: u64) {
            let until = self.now + Duration::from_millis(ms);
            while self.now < until {
                self.now += Duration::from_millis(if self.cover.asking() { 50 } else { 100 });
                while let Some(p) = self.cover.next(&self.parts, &self.places, &self.bodies, UNIT, self.now) {
                    let (is, guess) = (self.at(p.x, p.y, true), self.at(p.x, p.y, false));
                    let found = self.browser.at((p.x, p.y), is, || guess, self.now);
                    let answer = if self.at_once { is } else { found };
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

        /// Runs until it is noticed that something came or went, at most four seconds; whether it was.
        fn notices(&mut self) -> bool {
            self.cover.stirred = false;
            (0..80).any(|_| {
                self.passes(50);
                self.cover.stirred
            })
        }

        /// The places on the line at `y`: from, to, and whether nobody goes there on their own. Without those that are only a guess.
        fn on(&self, y: i32) -> Vec<(i32, i32, bool)> {
            self.sure().filter(|s| s.y == y).map(|s| (s.x1, s.x2, !s.free())).collect()
        }

        /// How many places companions choose themselves.
        fn free(&self) -> usize {
            self.places.iter().filter(|s| s.free()).count()
        }

        /// Those that are left of them all in the window, where "by hand" is switched on or off.
        fn kept(&self, by_hand: bool) -> Vec<Spot> {
            choose(self.places.iter().map(|s| Spot { on: On::Window(1), ..s.clone() }).collect(), &SpotRules::default().with_keep_free(!by_hand), &[])
        }

        fn sure(&self) -> impl Iterator<Item = &Spot> {
            self.places.iter().filter(|s| s.kind != SpotKind::Guess)
        }
    }

    #[test]
    fn alternating_panels_cannot_keep_another_sitter_waiting() {
        let mut f = Finder::new(pictures());
        f.bodies = vec![Rect::new(200, 160, 240, 200), ON_IT];
        let mut changes = 0;
        let mut checked = None;
        for n in 0..600 {
            f.now += Duration::from_millis(50);
            let Some(p) = f.cover.next(&f.parts, &f.places, &f.bodies, UNIT, f.now) else { continue };
            let rect = if p.line.0 == 1 {
                changes += 1;
                Rect::new(150, 100, 300 + 50 * (changes % 2), 250)
            } else {
                Rect::new(150, 400, 300, 550)
            };
            f.cover.hear(&f.parts, &f.bodies, Some(Answer { part: 0, rect, named: false }), f.now);
            if f.cover.lines[&(2, Side::Top)].hidden(220) {
                checked.get_or_insert(n);
            }
        }
        assert!(checked.is_some_and(|n| n < 30));
        assert!(f.cover.lines[&(1, Side::Top)].doubt);
    }

    #[test]
    fn a_drag_moves_the_panel_and_the_copies_used_to_rebuild_places() {
        let mut f = Finder::new(pictures());
        f.panel = Some(Rect::new(200, 150, 300, 240));
        f.things = vec![f.panel.unwrap()];
        f.passes(5000);
        let old = f.parts[1].covered.top.clone();
        assert!(!old.is_empty());
        f.cover.shift(&mut f.parts, 300, 20);
        let shifted: Vec<_> = old.iter().map(|(a, b)| (a+300, b+300)).collect();
        assert_eq!(f.parts[1].covered.top, shifted);
        f.cover.mark(&mut f.parts);
        assert_eq!(f.parts[1].covered.top, shifted);
        f.measure();
        f.bodies = vec![Rect::new(500, 480, 540, 520)];
        f.things.clear();
        f.panel = Some(Rect::new(350, 470, 900, 670));
        f.passes(1000);
        assert!(f.cover.lines[&(2, Side::Top)].hidden(520));
        f.panel = None;
        f.passes(1500);
        assert!(!f.cover.lines[&(2, Side::Top)].hidden(520));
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
        assert_eq!(f.free(), 2, "{:?}", f.places);
        f.cover.stirred = false;
        f.panel = Some(VIEW);
        f.passes(2000);
        assert!(f.places.is_empty() && f.cover.stirred, "{:?}", f.places);
        f.cover.stirred = false;
        // Closed at once: not looked at all over again within the moment, then it is.
        f.panel = None;
        f.passes(7000);
        assert_eq!(f.free(), 2, "{:?}", f.places);
        assert!(f.cover.stirred);
    }

    #[test]
    fn who_sits_on_a_line_keeps_it_while_a_menu_is_over_it_for_a_moment_and_nobody_else_gets_it() {
        let mut f = Finder::new(pictures());
        f.bodies = vec![ON_IT];
        f.passes(2000);
        // A menu, closed again after a second.
        f.panel = Some(Rect::new(50, 450, 600, 650));
        f.passes(800);
        assert_eq!(f.on(500), [(104, 396, true)], "theirs only");
        f.passes(200);
        f.panel = None;
        f.passes(800);
        assert_eq!(f.on(500), [(104, 396, false)]);
        // Something that stays: they leave after two seconds, as when a window closes.
        f.panel = Some(Rect::new(50, 450, 600, 650));
        f.passes(1800);
        assert_eq!(f.on(500), [(104, 396, true)]);
        f.passes(1000);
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
        assert_eq!(f.on(500), [(104, 396, true)], "a new line, and theirs until it is asked for");
        f.passes(500);
        assert_eq!(f.on(500), [(104, 396, false)]);
        f.parts.pop();
        f.read_again(true);
        f.passes(2100);
        assert_eq!(f.on(500), []);
    }

    #[test]
    fn a_line_partly_under_a_panel_is_as_long_as_what_shows() {
        let wide = page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Image, Some(0), [0, 300, 1000, 700])]);
        let mut f = Finder::new(wide.clone());
        f.panel = Some(Rect::new(0, 200, 330, 800));
        f.passes(3000);
        let [(x1, x2, _)] = f.on(300)[..] else { panic!("{:?}", f.on(300)) };
        assert!((330..=330 + FINE).contains(&x1) && x2 == 996, "{x1} to {x2}");
        // Covered at both ends: what shows in the middle.
        let mut f = Finder::new(wide.clone());
        let ends = [Rect::new(0, 200, 330, 800), Rect::new(700, 200, 1000, 800)];
        let mut cover = Cover::default();
        for _ in 0..200 {
            f.now += LOOK;
            while let Some(p) = cover.next(&wide, &f.places, &[], UNIT, f.now) {
                let part = if ends.iter().any(|r| (r.left..r.right).contains(&p.x)) { 0 } else { 1 };
                cover.hear(&wide, &[], Some(Answer::of(&wide, part)), f.now);
            }
        }
        let mut marked = wide.clone();
        cover.mark(&mut marked);
        let [(4, x1), (x2, 996)] = marked[1].covered.top[..] else { panic!("{:?}", marked[1].covered) };
        assert!((330..=330 + FINE).contains(&x1) && (700 - FINE..=700).contains(&x2), "{x1} to {x2}");
    }

    /// Something small over the middle of a line leaves a place on each side of it, whether the page tells of it or not.
    #[test]
    fn a_button_over_the_middle_of_a_line_leaves_both_sides_of_it() {
        let wide = (Role::Image, Some(0), [100, 300, 900, 700]);
        let mut f = Finder::new(page(&[(Role::Document, None, [0, 0, 1000, 800]), wide, (Role::Button, Some(0), [440, 280, 560, 324])]));
        f.passes(3000);
        let sides = |f: &Finder| f.on(300).iter().map(|&(a, b, _)| (a, b)).collect::<Vec<_>>();
        let mut both = sides(&f);
        both.sort();
        assert_eq!(both, [(104, 440), (560, 896)]);
        assert_eq!(f.cover.lines[&(1, Side::Top)].points.len(), 5, "its middle, its ends, and beside the button");
        // The page doesn't tell of it: found to within a bit, by asking between.
        let mut f = Finder::new(page(&[(Role::Document, None, [0, 0, 1000, 800]), wide]));
        f.panel = Some(Rect::new(440, 280, 560, 324));
        f.passes(4000);
        let mut both = sides(&f);
        both.sort();
        let [(104, x1), (x2, 896)] = both[..] else { panic!("{both:?}") };
        assert!((440 - FINE..=440).contains(&x1) && (560..=560 + FINE).contains(&x2), "{both:?}");
        assert!(f.cover.lines[&(1, Side::Top)].points.len() <= 10);
        // Over all of it: no place, and its middle and its ends are enough to know.
        f.panel = Some(VIEW);
        f.passes(6000);
        assert!(f.places.is_empty(), "{:?}", f.places);
        assert_eq!(f.cover.lines[&(1, Side::Top)].points.len(), 3);
    }

    /// Two pictures that take no clicks with a word under each, a picture under a clear link, and one in a link of its own.
    fn gallery() -> Vec<Part> {
        page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Image, Some(0), [100, 100, 400, 300]),
            (Role::Label, Some(0), [100, 310, 180, 330]),
            (Role::Image, Some(0), [600, 100, 900, 300]),
            (Role::Label, Some(0), [600, 310, 680, 330]),
            (Role::Image, Some(0), [110, 510, 390, 650]),
            (Role::Control, Some(0), [100, 500, 400, 700]), // the clear link over the whole card
            (Role::Control, Some(0), [600, 500, 900, 700]),
            (Role::Image, Some(7), [610, 510, 890, 650]),
        ])
    }

    #[test]
    fn a_picture_that_takes_no_clicks_isnt_covered_but_under_a_panel_it_is() {
        let mut f = Finder::new(gallery());
        f.silent = vec![1, 3, 8];
        let there = |f: &Finder| [(100, 104), (100, 604), (510, 114), (510, 614)].map(|(y, x)| f.on(y).iter().any(|p| p.0 == x));
        f.passes(6000);
        assert_eq!(there(&f), [true; 4], "{:?}", f.places);
        // What is beside them only makes it likely that they show, so nobody goes there on their own. A link says it.
        assert_eq!([(100, 104), (100, 604), (510, 114), (510, 614)].map(|(y, x)| f.on(y).iter().any(|p| p.0 == x && p.2)), [true, true, false, false], "{:?}", f.places);
        // A panel the page doesn't tell of, over the right half: what lies under it is gone, and back once it closes.
        f.panel = Some(Rect::new(500, 0, 1000, 800));
        f.passes(6000);
        assert_eq!(there(&f), [true, false, true, false], "{:?}", f.places);
        f.panel = None;
        f.passes(8000);
        assert_eq!(there(&f), [true; 4], "{:?}", f.places);
        // Open from the start: nothing there ever answered.
        let mut f = Finder::new(gallery());
        (f.silent, f.panel) = (vec![1, 3, 8], Some(Rect::new(500, 0, 1000, 800)));
        f.passes(6000);
        assert_eq!(there(&f), [true, false, true, false], "{:?}", f.places);
        // Nothing near it that could tell: taken to be covered.
        let mut f = Finder::new(pictures());
        f.silent = vec![1];
        f.passes(6000);
        assert!(f.on(200).is_empty() && !f.on(500).is_empty(), "{:?}", f.places);
    }

    /// A page that scrolls above a bar (from 700 on): two rows of pictures, the second one cut off at the bar, as
    /// WebKit tells it. A scroll bar over what still shows of the second row takes the clicks there.
    fn cut_off() -> Vec<Part> {
        page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Container, Some(0), [0, 0, 1000, 700]),
            (Role::Label, Some(1), [100, 640, 180, 660]),
            (Role::Image, Some(1), [100, 680, 400, 790]),
            (Role::Image, Some(1), [420, 680, 720, 790]),
            (Role::Container, Some(0), [0, 700, 1000, 800]),
            (Role::Button, Some(5), [200, 735, 300, 755]),
            (Role::Label, Some(5), [500, 735, 600, 755]),
        ])
    }

    #[test]
    fn what_a_box_cuts_off_goes_by_what_is_in_that_box() {
        let parts = cut_off();
        let near = |parts: &[Part], i: usize| witnesses(parts, i, &HashSet::new(), 250, UNIT);
        assert_eq!(near(&parts, 3), [2], "neither the bar's button nor the picture beside it, whose middle is under the bar");
        assert!(near(&parts, 4).is_empty(), "no word near it");
        // The button in the bar isn't cut off: it goes by what is around it, in the bar or not.
        assert_eq!(near(&parts, 6), [2]);
        // A picture in a link that is only as tall as a line of text isn't cut off, nor is it a pixel beyond its box.
        for link in [[100, 280, 400, 300], [100, 101, 400, 299]] {
            let card = page(&[(Role::Document, None, [0, 0, 1000, 600]), (Role::Control, Some(0), link), (Role::Image, Some(1), [100, 100, 400, 300]), (Role::Label, Some(0), [100, 310, 180, 330])]);
            assert_eq!(near(&card, 2), [3], "{link:?}");
        }
    }

    #[test]
    fn a_picture_cut_off_at_a_bar_is_gone_under_a_panel_and_puts_nothing_in_doubt() {
        let mut f = Finder::new(cut_off());
        (f.silent, f.at_once) = (vec![3, 4], true);
        f.passes(6000);
        assert!(!f.on(680).is_empty() && !f.on(700).is_empty(), "{:?}", f.places);
        assert!(f.on(790).is_empty(), "its lower end is under the bar");
        // Nothing comes or goes, so no answer is another one than before.
        assert!(f.cover.swept.is_none(), "{:?}", f.cover.swept);
        // A panel over the page, down to the bar.
        f.panel = Some(Rect::new(0, 0, 1000, 700));
        f.passes(6000);
        assert!(f.on(680).is_empty() && !f.on(700).is_empty(), "{:?}", f.places);
        // A bar the page doesn't tell of: what lies under it is gone as well.
        let mut f = Finder::new(cut_off()[..5].to_vec());
        (f.silent, f.at_once, f.panel) = (vec![3, 4], true, Some(Rect::new(0, 700, 1000, 800)));
        f.passes(6000);
        assert!(!f.on(680).is_empty() && f.on(790).is_empty(), "{:?}", f.places);
    }

    /// A page with a heading above a bar, and a panel over the page down to `bottom`, which the page tells of. The picture in the
    /// panel lies over the middle of the page's.
    fn heading_behind(bottom: i32) -> Vec<Part> {
        page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Container, Some(0), [0, 0, 1000, 700]),
            (Role::Image, Some(1), [100, 100, 400, 300]),
            (Role::Label, Some(1), [100, 670, 900, 690]),
            (Role::Container, Some(0), [0, 0, 1000, bottom]),
            (Role::Image, Some(4), [200, 60, 300, 360]),
            (Role::Container, Some(0), [0, 700, 1000, 800]),
            (Role::Label, Some(6), [20, 730, 90, 750]),
        ])
    }

    #[test]
    fn what_lies_wholly_behind_a_panel_is_not_in_the_way_of_a_line_that_shows() {
        // The bar's top is free over its whole length: the heading right above it is behind the panel.
        let mut f = Finder::new(heading_behind(700));
        f.passes(6000);
        let whole: Vec<u64> = f.parts.iter().filter(|p| p.covered.whole).map(|p| p.id).collect();
        assert_eq!(whole, [1, 2, 3], "the page and what is in it, but nothing of the panel or the bar");
        assert_eq!(f.on(700), [(4, 996, false)], "{:?}", f.places);
        // It sticks out from under the panel, by a little or as good as whole: it is in the way.
        for bottom in [688, 672] {
            let mut f = Finder::new(heading_behind(bottom));
            f.passes(6000);
            assert!(!f.parts[3].covered.whole);
            assert!(!f.on(700).iter().any(|&(a, b, by_hand)| !by_hand && a < 900 && b > 100), "{bottom}: {:?}", f.on(700));
        }
        // The panel closes: it is in the way again.
        let mut f = Finder::new(heading_behind(700));
        f.passes(6000);
        let all = std::mem::take(&mut f.parts);
        f.parts = all.into_iter().filter(|p| ![4, 5].contains(&p.id)).map(|p| Part { parent: p.parent.map(|k| if k == 6 { 4 } else { k }), ..p }).collect();
        f.read_again(true);
        f.passes(6000);
        assert!(!f.parts[3].covered.whole && !f.on(700).iter().any(|&(a, b, by_hand)| !by_hand && a < 900 && b > 100), "{:?}", f.on(700));
    }

    #[test]
    fn who_asks_is_told_when_another_answer_says_more_of_what_lies_behind() {
        // First the picture in the panel answers for the line, then the panel beside it: the line is covered all the same.
        let mut f = Finder::new(heading_behind(700));
        let mut told = false;
        for _ in 0..200 {
            f.now += LOOK;
            while let Some(p) = f.cover.next(&f.parts, &f.places, &[], UNIT, f.now) {
                let answer = f.at(p.x, p.y, true);
                if f.cover.hear(&f.parts, &[], answer, f.now) {
                    f.cover.mark(&mut f.parts);
                }
                let mut now = f.parts.clone();
                f.cover.mark(&mut now);
                assert!(now == f.parts, "something is marked in another way, and nobody was told: part {:?} at {p:?}", answer.map(|a| a.part));
                told |= f.parts[3].covered.whole;
            }
        }
        assert!(told);
    }

    #[test]
    fn a_panel_hides_only_what_comes_before_it_or_is_on_the_side_of_the_line_it_covers() {
        // A panel that comes first in the page, over a card; beside the card a row of buttons that lies over the panel.
        let mut f = Finder::new(page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Container, Some(0), [0, 0, 1000, 700]), // the panel: what it covers comes after it
            (Role::Container, Some(0), [100, 100, 500, 400]),
            (Role::Image, Some(2), [100, 100, 500, 300]),
            (Role::Label, Some(2), [120, 340, 220, 360]),
            (Role::Label, Some(0), [600, 340, 700, 360]),
        ]));
        let panel = Answer::of(&f.parts, 1);
        for _ in 0..60 {
            f.now += LOOK;
            while f.cover.next(&f.parts, &f.places, &[], UNIT, f.now).is_some() {
                f.cover.hear(&f.parts, &[], Some(panel), f.now);
            }
        }
        f.cover.mark(&mut f.parts);
        let whole: Vec<u64> = f.parts.iter().filter(|p| p.covered.whole).map(|p| p.id).collect();
        assert_eq!(whole, [2, 3, 4], "the card and what is in it; nobody knows of the word beside it");
    }

    #[test]
    fn many_in_one_page_share_the_time_and_leave_some_for_the_others() {
        for (late, soon) in [(5, 1200), (50, 1200), (190, 3200)] {
            let mut f = Finder::new(long_page());
            f.browser.late = Duration::from_millis(late);
            f.passes(12_000);
            let all: Vec<Line> = f.cover.lines.keys().copied().collect();
            let on = |k: i32, top: bool| Rect::new(200, if top { 25 } else { 85 } + 110 * k, 230, if top { 60 } else { 120 } + 110 * k);
            f.bodies = (0..4).flat_map(|k| [on(k, true), on(k, false)]).collect();
            f.passes(3000);
            let sat: Vec<Line> = f.cover.lines.iter().filter(|(_, k)| k.under.is_some()).map(|(l, _)| *l).collect();
            assert_eq!(sat.len(), 8);
            let (mut longest, was) = (Duration::ZERO, f.now);
            for _ in 0..300 {
                f.passes(50);
                longest = sat.iter().map(|l| f.now.duration_since(f.cover.lines[l].under.unwrap().0)).max().unwrap().max(longest);
            }
            assert!(longest <= Duration::from_millis(soon), "{late} ms late: {longest:?}");
            let others = all.iter().filter(|l| !sat.contains(l)).map(|l| f.cover.lines[l].asked.unwrap());
            assert!(others.clone().count() >= 6 && others.min().unwrap() > was, "{late} ms late: the others' turn comes too");
            // One more, on a line under a panel that just opened over it: gone soon.
            f.panel = Some(Rect::new(0, 485, 1000, 600));
            f.bodies.push(on(4, true));
            f.passes(1000);
            assert!(f.on(500).is_empty(), "{late} ms late: {:?}", f.on(500));
        }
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
        let says = |part: usize| over(&parts, 2, 200, &point, Some(Answer::of(&parts, part)));
        assert_eq!((says(2), says(3)), (Some(Said::Itself), Some(Said::Itself)), "itself, and what is in it");
        assert_eq!(says(4), Some(Said::Shows), "a line is there all the same");
        assert_eq!(says(5), Some(Said::Covered(Some((0, 1000)))), "another part");
        assert_eq!((says(0), says(1)), (Some(Said::Holder), Some(Said::Holder)), "what holds both, wherever it ends");
        // Another window (ours, while the pointer is on a companion): no answer. Nor is one for another point.
        assert_eq!(over(&parts, 2, 200, &point, None), None);
        assert_eq!(over(&parts, 2, 200, &point, Some(Answer { part: 5, rect: Rect::new(0, 700, 1000, 800), named: false })), None);
    }

    /// A panel that wasn't read yet: what is in it answers with its own frame, and with the page's part that holds both.
    #[test]
    fn a_row_of_a_panel_nobody_has_read_yet_covers_what_it_doesnt_surround() {
        let parts = page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Container, Some(0), [0, 0, 1000, 700]), (Role::Image, Some(1), [600, 200, 780, 380])]);
        let point = Point { x: 690, y: 203, line: (2, Side::Top) };
        let says = |[l, t, r, b]: [i32; 4]| over(&parts, 2, 200, &point, Some(Answer { part: 1, rect: Rect::new(l, t, r, b), named: false }));
        assert_eq!(says([500, 160, 920, 228]), Some(Said::Covered(Some((500, 920)))), "the row");
        assert_eq!(says([590, 190, 790, 420]), Some(Said::Holder), "what is around it lies over it or holds it");
        assert_eq!(says([601, 190, 779, 420]), Some(Said::Holder), "to within a point");
        assert_eq!(says([590, 200, 790, 230]), Some(Said::Shows), "it ends on the same line");
        // So the first question that meets the row tells that something came.
        let mut f = Finder::new(parts.clone());
        f.passes(3000);
        assert_eq!(f.on(200), [(604, 776, false)]);
        (f.panel, f.things) = (Some(Rect::new(0, 0, 1000, 700)), vec![Rect::new(500, 160, 920, 228)]);
        f.under = 1;
        assert!(f.notices() && f.on(200).iter().all(|(.., by_hand)| *by_hand), "{:?}", f.places);
        f.passes(2000);
        assert!(f.on(200).is_empty(), "{:?}", f.places);
    }

    /// Three rows of three pictures, with a notice over the middle that was open before the page was read. The page may tell of
    /// what is in the notice, never of the notice.
    fn under_a_notice(wide: i32, told: bool, links: bool) -> (Finder, Rect) {
        let notice = Rect::new(500 - wide / 2, 250, 500 + wide / 2, 560);
        let mut parts = vec![(Role::Document, None, [0, 0, 1000, 800])];
        for k in 0..9 {
            let (x, y) = (40 + 320 * (k % 3), 60 + 240 * (k / 3));
            if links {
                parts.push((Role::Control, Some(0), [x, y, x + 280, y + 160]));
            }
            parts.push((Role::Image, Some(if links { parts.len() - 1 } else { 0 }), [x, y, x + 280, y + 160]));
        }
        let from = parts.len();
        if told {
            let words = [[20, 262, 260, 286], [20, 330, wide - 20, 430], [wide / 2, 500, wide / 2 + 140, 532]];
            parts.extend(words.iter().map(|w| (Role::Label, Some(0), [notice.left + w[0], w[1], notice.left + w[2], w[3]])));
        }
        let mut f = Finder::new(page(&parts));
        (f.panel, f.above) = (Some(notice), (from..parts.len()).collect());
        if links {
            f.silent = (2..from).step_by(2).collect();
        }
        (f, notice)
    }

    /// The places companions choose on lines this lies over.
    fn chosen_under(f: &Finder, over: Rect) -> Vec<(i32, i32, i32)> {
        let under = |s: &&Spot| over.contains_point((s.x1 + s.x2) / 2, if line_of(&s.id).is_some_and(|l| l.1 == Side::Top) { s.y + 2 } else { s.y - 2 });
        f.sure().filter(|s| s.free()).filter(under).map(|s| (s.x1, s.x2, s.y)).collect()
    }

    /// Pictures beside the notice, and the words in it, are there themselves. That tells nothing of what lies behind it.
    #[test]
    fn nobody_chooses_a_line_behind_a_notice_that_was_open_before_the_page_was_read() {
        for wide in [560, 600, 700, 900] {
            for (told, links, own) in [(false, false, false), (true, false, false), (false, true, false), (true, true, false), (false, false, true)] {
                let (mut f, notice) = under_a_notice(wide, told, links);
                // (Chrome tells the notice's own frame, Safari and Windows only what holds it.)
                f.things = if own { vec![notice] } else { Vec::new() };
                for _ in 0..80 {
                    f.passes(250);
                    assert_eq!(chosen_under(&f, notice), [], "{wide} wide, its words told: {told}, in links: {links}, its frame told: {own}");
                }
                let chosen = |f: &Finder, y: i32| (0..3).all(|k| f.on(y).iter().any(|p| p.0 == 44 + 320 * k && !p.2));
                assert!(chosen(&f, 60), "the row above it shows: {:?}", f.places);
                // It closes: all of them show, whatever was taken for a picture without clicks before.
                (f.panel, f.things, f.above) = (None, Vec::new(), Vec::new());
                f.parts.truncate(if links { 19 } else { 10 });
                f.passes(500);
                f.read_again(true);
                f.passes(12_000);
                assert!([60, 300, 540].iter().all(|y| chosen(&f, *y)), "{wide} wide, its words told: {told}, in links: {links}, its frame told: {own}: {:?}", f.places);
            }
        }
    }

    /// The same for one that fills more than a third of what holds it, or ends where that does.
    #[test]
    fn a_large_picture_under_a_notice_isnt_taken_for_one_that_shows() {
        for holder in [[0, 0, 1000, 780], [0, 80, 1000, 780]] {
            let mut f = Finder::new(page(&[
                (Role::Document, None, [0, 0, 1000, 800]),
                (Role::Container, Some(0), holder),
                (Role::Image, Some(1), [40, 80, 760, 560]),
                (Role::Label, Some(1), [40, 720, 400, 750]),
            ]));
            let notice = Rect::new(60, 45, 900, 420);
            (f.panel, f.under) = (Some(notice), 1);
            for _ in 0..40 {
                f.passes(250);
                assert_eq!(chosen_under(&f, notice), [], "in {holder:?}");
            }
        }
    }

    /// The middle of a line is asked for first, and only what is beside it can tell there. That the line is there itself at its
    /// ends doesn't make it sure: nobody goes there on their own until the middle is known as well.
    #[test]
    fn points_that_show_dont_make_a_guess_at_another_one_sure() {
        let mut f = Finder::new(page(&[
            (Role::Document, None, [0, 0, 1000, 800]),
            (Role::Image, Some(0), [100, 300, 900, 600]),
            (Role::Label, Some(0), [420, 610, 580, 640]),
        ]));
        f.panel = Some(Rect::new(380, 290, 620, 605));
        let (mut both, mut last) = (false, Vec::new());
        for _ in 0..600 {
            f.passes(50);
            let k = &f.cover.lines[&(1, Side::Top)];
            both |= k.guess() && k.points.iter().any(|p| p.shows() && !p.guess);
            last = f.on(300);
            assert!(!last.iter().any(|(x1, x2, by_hand)| !by_hand && *x1 < 500 && *x2 > 500), "{:?}", f.places);
        }
        assert!(both, "the ends answered while the middle was a guess");
        assert!(f.cover.swept.is_none(), "that the middle is covered was so all the time: nothing came");
        assert!(last.iter().any(|p| p.1 < 500) && last.iter().any(|p| p.0 > 500), "both sides are places: {last:?}");
    }

    /// A box as high as the window, whose pictures run on below it, once the page is scrolled: they show, and the box tells
    /// nothing about them, however much of it is still told of.
    #[test]
    fn a_box_that_ends_above_what_it_holds_cuts_nothing_off() {
        for main in [[0, -600, 1000, 200], [0, 0, 1000, 200], [0, 0, 1000, 400]] {
            let picture = |x: i32| (Role::Image, Some(1), [x, 300, x + 300, 500]);
            let word = |x: i32| (Role::Label, Some(1), [x, 510, x + 200, 530]);
            let mut f = Finder::new(page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Container, Some(0), main), picture(100), word(100), picture(500), word(500)]));
            (f.silent, f.at_once) = (vec![2, 4], true);
            f.passes(6000);
            assert_eq!((f.on(300).len(), f.on(500).len()), (2, 2), "{main:?}: {:?}", f.places);
            f.panel = Some(VIEW);
            f.passes(6000);
            assert!(f.on(300).is_empty() && f.on(500).is_empty(), "{main:?}: {:?}", f.places);
        }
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
    /// A read that asks what is at a point of its own (a long list's rows) while a question is open: what the browser finds for
    /// that one comes in its place, and then it only guesses again.
    #[test]
    fn a_question_about_something_else_in_between_makes_no_covered_line_show() {
        let mut f = Finder::new(pictures());
        (f.browser, f.panel) = (Browser::new(Duration::from_millis(150)), Some(VIEW));
        f.passes(4000);
        assert_eq!(f.sure().count(), 0, "{:?}", f.places);
        let row = Some(Answer { part: 0, rect: Rect::new(900, 20, 990, 40), named: false });
        for k in 0..80 {
            f.passes(50 * (1 + k % 9));
            f.browser.at((950, 30), row, || row, f.now);
            f.cover.interrupted();
            assert_eq!(f.sure().count(), 0, "after {k} of them: {:?}", f.places);
        }
    }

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
        assert!(f.sure().next().is_none(), "{:?}", f.places);
    }

    #[test]
    fn a_line_that_is_only_a_guess_is_asked_for_once_somebody_is_on_it() {
        // A button alone: nothing tells whether it is drawn.
        let mut f = Finder::new(page(&[(Role::Document, None, [0, 0, 1000, 800]), (Role::Button, Some(0), [100, 500, 400, 700])]));
        let there = |f: &Finder| f.places.iter().filter(|s| s.y == 500).map(|s| (s.x1, s.x2)).collect::<Vec<_>>();
        f.panel = Some(VIEW);
        f.passes(5000);
        assert_eq!((there(&f), f.browser.asked), (vec![(104, 396)], 0));
        // Let go on it, under a panel: asked for at once, and gone.
        f.bodies = vec![ON_IT];
        f.passes(400);
        assert_eq!(there(&f), []);
        assert!(f.browser.asked > 0);
        // One that shows stays.
        f.panel = None;
        f.bodies.clear();
        f.read_again(true);
        f.passes(6000);
        f.bodies = vec![ON_IT];
        f.passes(6000);
        assert_eq!(there(&f), [(104, 396)]);
    }

    /// Eight pictures in two columns, their tops and bottoms sixteen lines.
    fn wall() -> Vec<Part> {
        let mut parts = vec![(Role::Document, None, [0, 0, 1000, 800])];
        parts.extend((0..8).map(|k| (Role::Image, Some(0), [100 + 400 * (k % 2), 100 + 180 * (k / 2), 400 + 400 * (k % 2), 180 + 180 * (k / 2)])));
        page(&parts)
    }

    /// How many places companions choose themselves, and how many they don't: in the left column, in the right one.
    fn sides(f: &Finder) -> [(usize, usize); 2] {
        [f.sure().filter(|s| s.x1 < 450).collect::<Vec<_>>(), f.sure().filter(|s| s.x1 > 450).collect()].map(|s| (s.iter().filter(|s| s.free()).count(), s.iter().filter(|s| !s.free()).count()))
    }

    #[test]
    fn once_one_line_is_covered_nobody_goes_to_any_other_until_it_is_seen_to_show() {
        let mut f = Finder::new(wall());
        f.browser = Browser::new(Duration::from_millis(190));
        f.passes(12_000);
        let whole = sides(&f);
        assert_eq!([whole[0].0, whole[1].0], [4, 4], "{:?}", f.places);
        // Something opens over the left half of the left column and closes again, and nothing tells.
        f.panel = Some(Rect::new(50, 0, 250, 800));
        f.passes(12_000);
        assert!(f.on(100).iter().any(|p| p.0 >= 250) && f.on(100).iter().all(|p| p.1 >= 250), "{:?}", f.places);
        f.panel = None;
        f.passes(12_000);
        assert_eq!(sides(&f), whole, "{:?}", f.places);
        // Over all of it.
        f.panel = Some(Rect::new(50, 0, 450, 800));
        assert!(f.notices(), "with half of the lines under it");
        let now = sides(&f);
        assert_eq!([now[0].0, now[1].0], [0, 0], "nobody chooses any of them");
        assert!(now[0].1 >= 6 && now[1].1 >= 7, "whoever is there or on the way still can: {now:?}");
        // While the lines are asked for none that is hidden is chosen for a moment.
        for _ in 0..60 {
            f.passes(100);
            assert_eq!(sides(&f)[0].0, 0, "{:?}", f.places);
        }
        assert_eq!(sides(&f), [(0, 0), whole[1]], "{:?}", f.places);
        // It closes: all of them are back as they were.
        f.panel = None;
        f.passes(12_000);
        assert_eq!(sides(&f), whole, "{:?}", f.places);
    }

    /// Nothing is said about some points of a panel, or about any: a line that an answer doesn't tell of is chosen by nobody,
    /// whatever it was before, and it is there for whoever sits on it.
    #[test]
    fn where_a_page_says_nothing_nobody_chooses_a_line_but_whoever_is_there_stays() {
        let things = vec![Rect::new(60, 90, 300, 330), Rect::new(520, 450, 700, 800)];
        for (mute, all) in [(VIEW, true), (Rect::new(200, 0, 1000, 800), false), (Rect::new(0, 0, 450, 800), false), (Rect::new(600, 200, 1000, 700), false)] {
            let mut f = Finder::new(wall());
            (f.at_once, f.things) = (true, things.clone());
            f.passes(12_000);
            let whole = sides(&f);
            assert_eq!([whole[0].0, whole[1].0], [4, 4], "{:?}", f.places);
            (f.panel, f.mute) = (Some(VIEW), Some(mute));
            assert!(f.notices(), "nothing said in {mute:?}");
            for _ in 0..240 {
                assert_eq!(f.free(), 0, "nothing said in {mute:?}: {:?}", f.places);
                f.passes(50);
            }
            assert!(!all || sides(&f) == whole.map(|(a, b)| (0, a + b)), "all of them for who is there: {:?}", f.places);
            // It closes, and there is still nothing said about those: they are back, for who is there.
            f.panel = None;
            f.passes(12_000);
            let now = sides(&f);
            assert!((0..2).all(|k| now[k].0 + now[k].1 == whole[k].0 + whole[k].1), "nothing said in {mute:?}: {:?}", f.places);
            assert!(!all || f.free() == 0);
            // It answers again.
            f.mute = None;
            f.passes(12_000);
            assert_eq!(sides(&f), whole, "nothing said in {mute:?} for a while: {:?}", f.places);
        }
    }

    #[test]
    fn a_line_with_one_point_the_page_never_tells_of_goes_by_its_others() {
        let mut f = Finder::new(wall());
        // (A picture without a description in the middle of the left column's lines.)
        (f.at_once, f.mute) = (true, Some(Rect::new(230, 0, 270, 800)));
        f.passes(12_000);
        assert_eq!(sides(&f), [(4, 4); 2], "{:?}", f.places);
        for _ in 0..2 {
            f.panel = Some(VIEW);
            f.passes(12_000);
            assert!(f.sure().next().is_none(), "{:?}", f.places);
            f.panel = None;
            f.passes(12_000);
            assert_eq!(sides(&f), [(4, 4); 2], "{:?}", f.places);
        }
    }

    #[test]
    fn whoever_hides_the_point_they_sit_on_makes_no_other_line_unsure() {
        let mut f = Finder::new(wall());
        f.at_once = true;
        f.passes(12_000);
        f.bodies = vec![Rect::new(200, 60, 240, 100)];
        f.passes(3000);
        assert_eq!(sides(&f), [(4, 4); 2]);
        // (A window of ours, where the pointer is on them.)
        f.mute = Some(Rect::new(180, 40, 330, 130));
        for k in 0..100 {
            f.passes(50);
            assert!(f.free() >= 7 && f.on(100).iter().any(|p| p.0 < 220 && p.1 > 220), "{:?}", f.places);
            if k == 50 {
                f.mute = None;
            }
        }
        assert_eq!(sides(&f), [(4, 4); 2]);
    }

    #[test]
    fn a_new_line_is_chosen_by_nobody_before_the_page_said_that_it_shows() {
        let moved = |by: i32| {
            let mut parts = wall();
            parts[1..].iter_mut().for_each(|p| p.rect = Rect::new(p.rect.left + by, p.rect.top, p.rect.right + by, p.rect.bottom));
            parts
        };
        let mut f = Finder::new(wall());
        assert_eq!((f.free(), sides(&f)), (0, [(0, 8); 2]), "{:?}", f.places);
        f.passes(12_000);
        assert_eq!(sides(&f), [(4, 4); 2]);
        // A dialog takes the page's scroll bar away: all of its lines are a bit further along, and under it.
        (f.parts, f.panel) = (moved(8), Some(VIEW));
        f.read_again(true);
        for _ in 0..160 {
            assert_eq!(f.free(), 0, "{:?}", f.places);
            f.passes(50);
        }
        assert!(f.sure().next().is_none(), "{:?}", f.places);
        // It closes, and they are where they were.
        (f.parts, f.panel) = (moved(0), None);
        f.read_again(true);
        f.passes(4000);
        assert_eq!(sides(&f), [(4, 4); 2], "{:?}", f.places);
        // Other lines every five seconds, under a panel.
        f.panel = Some(VIEW);
        for k in 0..60 {
            f.parts = moved(8 * (k % 2 + 1));
            f.read_again(true);
            for _ in 0..50 {
                f.passes(100);
                assert_eq!(f.free(), 0, "{:?}", f.places);
            }
        }
    }

    #[test]
    fn a_line_nobody_is_sure_of_stays_for_whoever_is_on_it_however_many_there_are_and_whatever_is_switched_off() {
        // Twenty-five pictures: fifty lines, more than a window keeps by hand.
        let mut grid = vec![(Role::Document, None, [0, 0, 1000, 800])];
        grid.extend((0..25).map(|i| (Role::Image, Some(0), [20 + 190 * (i % 5), 30 + 150 * (i / 5), 190 + 190 * (i % 5), 130 + 150 * (i / 5)])));
        for (page, by_hand, over) in [(wall(), false, 450), (page(&grid), true, 205), (page(&grid), false, 205)] {
            let mut f = Finder::new(page);
            f.passes(25_000);
            let ids = |f: &Finder| f.kept(by_hand).into_iter().map(|s| s.id).collect::<HashSet<_>>();
            let before = ids(&f);
            // Somebody on the last one of those that companions choose, and something opens over the first column.
            let on = f.kept(by_hand).into_iter().filter(|s| s.free() && s.x1 > 450).max_by_key(|s| s.y).unwrap();
            let body = Rect::new(on.x1 + 40, on.y - 40, on.x1 + 80, on.y);
            f.bodies = vec![body];
            f.passes(1000);
            f.panel = Some(Rect::new(0, 0, over, 800));
            assert!(f.notices());
            assert_eq!(f.free(), 0, "{:?}", f.places);
            for _ in 0..80 {
                let now = ids(&f);
                let lost: Vec<_> = f.places.iter().filter(|s| s.x1 > over && before.contains(&s.id) && !now.contains(&s.id)).collect();
                assert!(lost.is_empty() && now.contains(&on.id), "by hand {by_hand}: {lost:?}");
                f.passes(50);
            }
            // A menu over them, too: they have two seconds.
            f.passes(12_000);
            f.panel = Some(Rect::new(450, 0, 1000, 800));
            f.passes(1500);
            assert!(ids(&f).contains(&on.id), "by hand {by_hand}");
            f.passes(2500);
            assert!(!ids(&f).contains(&on.id), "by hand {by_hand}");
        }
    }

    /// What the finder tells of the page of the check in a real browser (`follow`), on the made-up one that answers so late.
    fn watched(late: u64, from_start: bool) -> [Told; 3] {
        let role = |kind| match kind {
            "field" => Role::Field,
            "button" => Role::Button,
            _ => Role::Image,
        };
        let mut parts = vec![(Role::Document, None, [0, 0, 1000, 800])];
        parts.extend(follow::THINGS.iter().map(|(kind, r)| (role(*kind), Some(0), [r.left, r.top, r.right, r.bottom])));
        let mut f = Finder::new(page(&parts));
        f.browser = Browser::new(Duration::from_millis(late));
        let mut told: [Told; 3] = Default::default();
        let open = if from_start { follow::WAITS } else { follow::OPEN };
        for (k, ms) in [follow::CLOSED, open, follow::AFTER].into_iter().enumerate().skip(usize::from(from_start)) {
            let places = |f: &Finder| f.sure().map(|s| Place { x1: s.x1, x2: s.x2, y: s.y, free: s.free() }).collect::<Vec<_>>();
            told[k].push((0, places(&f)));
            f.panel = (k == 1).then_some(follow::PANEL);
            f.things = follow::IN_PANEL.iter().map(|(_, r)| *r).collect();
            for after in (50..=ms).step_by(50) {
                f.passes(50);
                if told[k].last().is_none_or(|(_, last)| *last != places(&f)) {
                    told[k].push((after, places(&f)));
                }
            }
        }
        told
    }

    /// The verdict of that check: nothing to say about places that follow, however late the browser answers, and something
    /// about those that stay whatever opens, go late or don't come back.
    #[test]
    fn the_check_in_a_browser_lets_through_only_places_that_follow() {
        for late in [5, 125, 200] {
            let told = watched(late, false);
            let (seen, wrong) = follow::verdict(&told, false);
            assert!(wrong.is_empty(), "{late} ms late, {wrong:?}: {seen:#?}");
            // The two the panel leaves free are chosen again while it is still open.
            let free = |places: &[Place]| places.iter().filter(|p| p.free).count();
            let since = told[1].iter().rposition(|(_, places)| free(places) < 2).map(|k| told[1][k + 1].0);
            assert!(since.is_some_and(|t| t < 6000), "{late} ms late: {since:?}");
        }
        // It closed and the finder saw that before the title said so: what was told just before counts for the new title.
        let mut told = watched(5, false);
        let (gone, back) = (told[1].last().unwrap().1.clone(), told[2].last().unwrap().1.clone());
        told[1].extend([(14_737, Vec::new()), (14_791, back.clone())]);
        assert_eq!(follow::verdict(&told, false).1.len(), 2, "as it stands");
        told[2].clear();
        follow::turned(&mut told, 2, 14_884);
        assert_eq!((&told[1].last().unwrap().1, &told[2]), (&gone, &vec![(0, gone.clone()), (0, Vec::new()), (0, back.clone())]));
        assert!(follow::verdict(&told, false).1.is_empty(), "{:?}", follow::verdict(&told, false));
        let told = watched(5, false);
        let wrong = |change: &dyn Fn(&mut [Told; 3])| {
            let mut told = told.clone();
            change(&mut told);
            follow::verdict(&told, false).1.len()
        };
        let known = told[0].last().unwrap().1.clone();
        assert_eq!(wrong(&|t| t[1] = vec![(0, known.clone())]), 2, "they stay while it is open");
        assert_eq!(wrong(&|t| t[1].iter_mut().skip(1).for_each(|(after, _)| *after += 3000)), 1, "they go late");
        assert!(wrong(&|t| t[2].truncate(1)) > 0, "they don't come back");
        assert!(wrong(&|t| t[0] = vec![(0, Vec::new())]) > 0, "there were none");
    }

    /// The same for the page that opens with the panel over it: something to say about a line chosen behind it at any moment
    /// but the first ones, and about one that isn't chosen once it closed.
    #[test]
    fn the_check_in_a_browser_lets_through_no_line_behind_a_panel_that_was_there_first() {
        for late in [5, 125, 200] {
            let told = watched(late, true);
            let (seen, wrong) = follow::verdict(&told, true);
            assert!(told[0].is_empty() && wrong.is_empty(), "{late} ms late, {wrong:?}: {seen:#?}");
            // At no moment at all.
            let behind = |p: &Place| p.free && p.y < follow::PANEL.bottom && !follow::IN_PANEL.iter().any(|(_, r)| r.top == p.y);
            assert!(!told[1].iter().any(|(_, places)| places.iter().any(behind)), "{late} ms late: {:?}", told[1]);
        }
        let told = watched(5, true);
        let wrong = |change: &dyn Fn(&mut [Told; 3])| {
            let mut told = told.clone();
            change(&mut told);
            follow::verdict(&told, true).1.len()
        };
        let (open, closed) = (told[1].last().unwrap().1.clone(), told[2].last().unwrap().1.clone());
        let one = *closed.iter().find(|p| p.free && p.y == 150).unwrap();
        let behind = |from: u64, to: u64| {
            wrong(&|t| t[1] = vec![(0, Vec::new()), (from, open.iter().copied().chain([one]).collect()), (to, open.clone())])
        };
        assert_eq!((behind(900, 2900), behind(900, 3100), behind(12_000, 12_050)), (0, 1, 1));
        assert_eq!(wrong(&|t| t[1].push((15_000, closed.clone()))), 2, "all of them to the end");
        assert_eq!(wrong(&|t| t[2].iter_mut().for_each(|(_, places)| places.retain(|p| p.y != one.y || p.x1 != one.x1))), 1, "one doesn't come back");
        assert_eq!(wrong(&|t| t[2].iter_mut().skip(1).for_each(|(after, _)| *after += 12_000)), 1, "they come back late");
        assert!(wrong(&|t| t[1] = vec![(0, Vec::new())]) > 0, "nothing was found at all");
    }

    #[test]
    fn a_panel_over_one_end_of_the_lines_leaves_all_of_them_whole_once_it_closes() {
        let mut f = Finder::new(wall());
        f.browser = Browser::new(Duration::from_millis(190));
        f.passes(20_000);
        let lines = |f: &Finder| {
            let mut all: Vec<_> = f.sure().map(|s| (s.y, s.x1, s.x2, s.free())).collect();
            all.sort_unstable();
            all
        };
        let whole = lines(&f);
        for right in [250, 300] {
            f.panel = Some(Rect::new(50, 0, right, 800));
            f.passes(30_000);
            assert_ne!(lines(&f), whole);
            f.panel = None;
            f.passes(16_000);
            assert_eq!(lines(&f), whole, "up to {right}");
        }
    }

    #[test]
    fn whoever_comes_down_on_a_line_in_doubt_stays_if_it_shows_and_leaves_at_once_if_not() {
        for hidden in [true, false] {
            let mut f = Finder::new(wall());
            f.passes(12_000);
            f.panel = Some(Rect::new(50, 0, if hidden { 900 } else { 450 }, 800));
            assert!(f.notices());
            let k = f.cover.lines.iter().find(|((id, side), k)| *side == Side::Top && k.doubt && id % 2 == 0).map(|(_, k)| (k.x1, k.y)).expect("one of the right column");
            f.bodies = vec![Rect::new(k.0 + 100, k.1 - 40, k.0 + 140, k.1)];
            f.passes(400);
            assert_eq!(f.on(k.1).iter().any(|p| p.0 > 450), !hidden, "{:?}", f.places);
        }
    }

    #[test]
    fn a_panel_that_opens_again_while_the_lines_are_still_asked_for_is_followed_too() {
        let mut f = Finder::new(wall());
        f.passes(12_000);
        f.panel = Some(VIEW);
        f.passes(8000);
        assert!(f.sure().next().is_none());
        // Closed, and open again as soon as three of them were seen to show.
        f.panel = None;
        assert!((0..200).any(|_| {
            f.passes(50);
            f.free() >= 3
        }));
        f.panel = Some(VIEW);
        f.passes(12_000);
        assert!(f.sure().next().is_none(), "{:?}", f.places);
        f.panel = None;
        f.passes(12_000);
        assert_eq!(sides(&f), [(4, 4); 2], "{:?}", f.places);
    }

    #[test]
    fn something_that_comes_and_goes_over_a_page_all_the_time_leaves_its_lines_alone_most_of_the_time() {
        // Over one picture, over a column (a show of pictures), each few seconds.
        for (over, every) in [([50, 90, 450, 190], 6), ([50, 0, 450, 800], 6), ([50, 0, 450, 800], 3)] {
            let mut f = Finder::new(wall());
            f.passes(12_000);
            let (mut chosen, mut all) = (0, 0);
            for k in 0..180 {
                f.panel = (k / every % 2 == 0).then(|| Rect::new(over[0], over[1], over[2], over[3]));
                f.passes(1000);
                if k >= 30 {
                    (chosen, all) = (chosen + sides(&f)[1].0, all + 4);
                }
            }
            assert!(chosen * 10 >= all * 8, "{chosen} of {all} with {over:?} every {every} s");
        }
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

    /// Twenty-five pictures, all of them other ones every second, against the same page left alone; with somebody on one or not.
    #[test]
    fn a_page_that_keeps_changing_costs_at_most_twice_what_a_still_one_does() {
        let grid = |first: u64| {
            let mut parts = vec![(Role::Document, None, [0, 0, 1000, 800])];
            parts.extend((0..25).map(|i| (Role::Image, Some(0), [20 + 190 * (i % 5), 30 + 150 * (i / 5), 190 + 190 * (i % 5), 130 + 150 * (i / 5)])));
            let mut parts = page(&parts);
            parts[1..].iter_mut().for_each(|p| p.id += first);
            parts
        };
        let asked = |changes: bool, slower: u32, sat: bool| {
            let mut f = Finder::new(grid(0));
            f.cover.slower = slower;
            if sat {
                f.bodies = vec![Rect::new(60, 140, 90, 180)];
            }
            let mut each = Vec::new();
            for minute in 0..3 {
                let was = f.browser.asked;
                for second in 0..60 {
                    if changes {
                        f.parts = grid(100 * (minute * 60 + second + 1));
                        f.read_again(true);
                    }
                    f.passes(1000);
                }
                each.push(f.browser.asked - was);
            }
            each
        };
        for sat in [false, true] {
            let (still, changing) = (asked(false, 1, sat), asked(true, 1, sat));
            let (still_battery, battery) = (asked(false, 2, sat), asked(true, 2, sat));
            println!("asked in each of three minutes, somebody there: {sat}; still {still:?}, changing {changing:?}, on battery {still_battery:?} and {battery:?}");
            for (still, changing) in still.iter().zip(&changing).chain(still_battery.iter().zip(&battery)) {
                assert!(*changing <= still * 21 / 10, "{changing} against {still}");
            }
            // (Getting to know the page takes as many on battery, only longer.)
            assert!(battery[2] * 10 <= changing[2] * 6 && still_battery[2] * 10 <= still[2] * 6, "half the pace on battery");
        }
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
