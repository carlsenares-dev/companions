//! What lies over the lines of a web page. A page tells of its parts and where they are, never that one hides another: a
//! queue over a player's page, a header over what scrolled under it, a dialog. The panel itself may not be told of at
//! all. So the page is asked what is at a few points just inside the lines companions are offered (`Cover::next`), and
//! what it answers (`Cover::hear`) says how much of each line shows (`Cover::mark`). The same on every system; each
//! system's page reader only does the asking.
//!
//! Few calls: the places' lines only, three points of each and a few more where one of them is covered, kept until the
//! page changes. Nothing tells of a panel that opens or closes, so one line after the other is asked for again (`ROUND`),
//! and all of them at once when one answer is another than before. A line somebody is on is asked for more often, and at
//! once when they arrive.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use super::spots::{line_of, Line, Part, Side, INSET};
use super::{Rect, Spot};

/// How often the line somebody is on is asked for.
const SAT_ON: Duration = Duration::from_millis(250);
/// How long a place stays under whoever is on it once something covers it (a menu, a hover button) or a read misses it.
pub const STAYS: Duration = Duration::from_secs(2);
/// After the page changed a line is asked for again, but not sooner than this after the last time.
const AGAIN: Duration = Duration::from_secs(5);
/// One line is asked for again this often, whether something changed or not (`Cover::slower` times as long).
const ROUND: Duration = Duration::from_secs(1);
/// So far below a top (above a bottom) the point lies, in desktop units.
const INSIDE: i32 = 3;
/// What ends this close to a line has that line too: a picture's caption, a link laid over a whole card.
const SAME: i32 = 3;
/// Points closer than this to each other are one; where a line goes under something is found to this.
const CLOSE: i32 = 12;
const FINE: i32 = 48;
/// So many answers for a point may be guesses (`surely`).
const GUESSES: usize = 2;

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
    /// The page changed since.
    again: bool,
    /// Somebody is on it: when it was asked for them last, and whether it showed then or before.
    under: Option<(Instant, bool)>,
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

/// What is known of the lines of one page.
#[derive(Debug, Default)]
pub struct Cover {
    lines: HashMap<Line, Known>,
    /// Places that are gone but for whoever is on them, since when.
    gone: HashMap<String, Instant>,
    /// When the last answer came, and when one last had all lines asked for anew.
    heard: Option<Instant>,
    /// How many lines the round asked for: each time another of a line's points.
    rounds: usize,
    swept: Option<Instant>,
    /// An answer says something came or went over the page: it is to be read again. Whoever does takes it.
    pub stirred: bool,
    /// How many times slower the round goes (on battery; 0 as 1).
    pub slower: u32,
}

/// Whether somebody (one of the boxes) is on this place, and where.
fn on(s: &Spot, bodies: &[Rect]) -> Option<i32> {
    let b = bodies.iter().find(|b| b.left < s.x2 && b.right > s.x1 && b.top < s.y && b.bottom >= s.y - 2)?;
    Some((b.left.max(s.x1) + b.right.min(s.x2)) / 2)
}

/// Whether what is at a point just inside a part's line covers it there: something that is neither in the part nor ends on
/// the same line (then a line is there all the same). An answer that isn't at the point (what an app said about another
/// one, its menu bar while it is hidden) says nothing.
fn over(parts: &[Part], i: usize, y: i32, point: &Point, answer: Option<Answer>) -> bool {
    let Some(a) = answer.filter(|a| (a.rect.left..=a.rect.right).contains(&point.x) && (a.rect.top..=a.rect.bottom).contains(&point.y)) else { return false };
    let mut at = Some(a.part);
    let mut steps = 0;
    while let Some(k) = at.filter(|k| *k < parts.len() && steps <= parts.len()) {
        if k == i {
            return false;
        }
        (at, steps) = (parts[k].parent, steps + 1);
    }
    let its = if point.line.1 == Side::Top { a.rect.top } else { a.rect.bottom };
    (its - y).abs() > SAME
}

impl Cover {
    /// The page was read again. What is known of a line stays while its part is where it was; `changed`: something else
    /// on the page isn't, so each is asked for again in time.
    pub fn read(&mut self, parts: &[Part], changed: bool) {
        let at: HashMap<u64, Rect> = parts.iter().map(|p| (p.id, p.rect)).collect();
        self.lines.retain(|line, k| at.get(&line.0) == Some(&k.of));
        for k in self.lines.values_mut() {
            k.again |= changed;
        }
    }

    /// Its window moved, and the page with it.
    pub fn shift(&mut self, dx: i32, dy: i32) {
        let moved = |r: Rect| Rect::new(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy);
        for k in self.lines.values_mut() {
            (k.x1, k.x2, k.y, k.of) = (k.x1 + dx, k.x2 + dx, k.y + dy, moved(k.of));
            k.points.iter_mut().for_each(|p| p.0 += dx);
        }
    }

    /// Where to ask next: where somebody is or just arrived, then of each place (the first ones first) what isn't known of
    /// its line, then what may have changed, then the round. None: everything is known for now.
    pub fn next(&mut self, parts: &[Part], places: &[Spot], bodies: &[Rect], unit: f64, now: Instant) -> Option<Point> {
        let index: HashMap<u64, usize> = parts.iter().enumerate().filter(|(_, p)| p.shown()).map(|(i, p)| (p.id, i)).collect();
        let inset = (2.0 * INSET * unit).round() as i32;
        let mut sat = None;
        let mut order = Vec::new();
        for s in places {
            let Some((line, i)) = line_of(&s.id).and_then(|l| Some((l, *index.get(&l.0)?))) else { continue };
            let k = self.lines.entry(line).or_insert_with(|| Known { x1: s.x1, x2: s.x2, y: s.y, of: parts[i].rect, points: Vec::new(), asked: None, again: false, under: None });
            (k.x1, k.x2) = (k.x1.min(s.x1), k.x2.max(s.x2));
            if let Some(x) = on(s, bodies) {
                if k.under.is_none_or(|(t, _)| now.duration_since(t) >= SAT_ON) {
                    sat = sat.or(Some((line, x)));
                }
            }
            order.push(line);
        }
        let there = |line: &Line| places.iter().any(|s| line_of(&s.id) == Some(*line) && on(s, bodies).is_some());
        for (line, k) in self.lines.iter_mut().filter(|(_, k)| k.under.is_some()) {
            if !there(line) {
                k.under = None;
            }
        }
        // (Only of parts that are still there, and of lines that were asked for at all.)
        let known = || self.lines.iter().filter(|(line, k)| index.contains_key(&line.0) && !k.points.is_empty());
        let longest_ago = |(line, k): &(&Line, &Known)| (k.asked, line.0, line.1 == Side::Bottom);
        let wanted = sat.or_else(|| order.iter().find_map(|l| Some((*l, self.lines[l].wants(inset)?)))).or_else(|| {
            let due = |k: &Known| k.again && k.asked.is_none_or(|t| now.duration_since(t) >= AGAIN);
            let (line, k) = known().filter(|(_, k)| due(k)).min_by_key(longest_ago)?;
            Some((*line, k.points[k.points.len() / 2].0))
        }).or_else(|| {
            self.heard.filter(|t| now.duration_since(*t) >= ROUND * self.slower.max(1))?;
            let (line, k) = known().min_by_key(longest_ago)?;
            self.rounds = self.rounds.wrapping_add(1);
            Some((*line, k.points[self.rounds % k.points.len()].0))
        });
        let (line, x) = wanted?;
        let (k, p) = (&self.lines[&line], parts[*index.get(&line.0)?].rect);
        // (A thin line has nothing far inside.)
        let y = if line.1 == Side::Top { (k.y + INSIDE).min((k.y + p.bottom) / 2).max(k.y) } else { (k.y - INSIDE).max((p.top + k.y) / 2) };
        Some(Point { x, y, line })
    }

    /// What the page said is there (`surely`); None: nothing that was read, or no answer. Whether that changes what shows.
    pub fn hear(&mut self, point: Point, parts: &[Part], bodies: &[Rect], answer: Option<Answer>, now: Instant) -> bool {
        let Some(i) = parts.iter().position(|p| p.id == point.line.0) else { return false };
        let Some(k) = self.lines.get_mut(&point.line) else { return false };
        let covered = over(parts, i, k.y, &point, answer);
        let was = k.shows();
        let turned = k.belies(point.x, covered);
        if turned {
            k.points.clear();
        }
        k.put(point.x, covered);
        (k.asked, k.again) = (Some(now), false);
        if bodies.iter().any(|b| b.left <= point.x && b.right >= point.x && b.top < k.y && b.bottom >= k.y - 2) {
            k.under = Some((now, !covered || k.under.is_some_and(|(_, seen)| seen)));
        }
        let changed = k.shows() != was;
        self.heard = Some(now);
        // What hides this one now, or did before, may lie over the others too. (Not again at once: a page may have something
        // that comes and goes all the time.)
        if turned && self.swept.is_none_or(|t| now.duration_since(t) >= AGAIN) {
            (self.swept, self.stirred) = (Some(now), true);
            for k in self.lines.iter_mut().filter(|(line, _)| **line != point.line).map(|(_, k)| k) {
                (k.asked, k.again) = (None, true);
            }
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

/// Asks what is at a point so that the answer holds. Chromium answers at once from its parts' frames, in their order, or
/// with what it last found somewhere near, while its page is still looking; only a later question gets what the page
/// found (often not yet the second, a hundredth of a second after the first). So the first two answers count for
/// nothing, and one that hides a line only when it comes twice.
pub fn surely<E>(mut ask: impl FnMut() -> Result<Option<Answer>, E>, mut pause: impl FnMut(), hides: impl Fn(Option<Answer>) -> bool) -> Result<Option<Answer>, E> {
    for _ in 0..GUESSES {
        ask()?;
        pause();
    }
    let said = ask()?;
    if !hides(said) {
        return Ok(said);
    }
    pause();
    let again = ask()?;
    Ok(if again == said { said } else { None })
}

impl Cover {
    /// Whether this answer would hide the point's line there (`surely`).
    pub fn hides(&self, point: &Point, parts: &[Part], answer: Option<Answer>) -> bool {
        let i = parts.iter().position(|p| p.id == point.line.0);
        let y = self.lines.get(&point.line).map(|k| k.y);
        i.zip(y).is_some_and(|(i, y)| over(parts, i, y, point, answer))
    }
}

#[cfg(test)]
mod tests {
    use super::super::spots::{window_spots, Find, Measure, Role, Shows};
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

    /// The page as the finder has it: read, asked and measured pass by pass, 100 ms apart.
    struct Finder {
        parts: Vec<Part>,
        cover: Cover,
        places: Vec<Spot>,
        bodies: Vec<Rect>,
        /// A panel over the page that it doesn't tell of.
        panel: Option<Rect>,
        now: Instant,
    }

    impl Finder {
        fn new(parts: Vec<Part>) -> Finder {
            let mut f = Finder { parts, cover: Cover::default(), places: Vec::new(), bodies: Vec::new(), panel: None, now: Instant::now() };
            f.measure();
            f
        }

        fn measure(&mut self) {
            let find = Find { fields: true, edges: true, by_hand: true };
            let now = window_spots(&self.parts, &VIEW, Measure { unit: UNIT, size: 3.0 }, ("app", "App"), find);
            let was = std::mem::replace(&mut self.places, now);
            self.cover.keep(&was, &mut self.places, &self.bodies, self.now);
        }

        /// What really is at a point: the page itself where the panel is, else the last part there.
        fn at(&self, x: i32, y: i32) -> Option<Answer> {
            let inside = |r: &Rect| r.left <= x && x < r.right && r.top <= y && y < r.bottom;
            let part = if self.panel.is_some_and(|r| inside(&r)) { 0 } else { self.parts.iter().rposition(|p| inside(&p.rect))? };
            Some(Answer { part, rect: self.parts[part].rect })
        }

        fn passes(&mut self, ms: u64) {
            for _ in 0..ms / 100 {
                self.now += Duration::from_millis(100);
                for _ in 0..3 {
                    let Some(p) = self.cover.next(&self.parts, &self.places, &self.bodies, UNIT, self.now) else { break };
                    self.cover.hear(p, &self.parts, &self.bodies, self.at(p.x, p.y), self.now);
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
        f.passes(300);
        assert_eq!(f.on(500), [(104, 396, false)]);
        f.bodies = vec![ON_IT];
        f.passes(100);
        assert_eq!(f.on(500), [], "asked at once, and gone at once");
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
        for _ in 0..30 {
            let Some(p) = cover.next(&wide, &f.places, &[], UNIT, f.now) else { break };
            let part = if ends.iter().any(|r| (r.left..r.right).contains(&p.x)) { 0 } else { 1 };
            cover.hear(p, &wide, &[], Some(Answer { part, rect: wide[part].rect }), f.now);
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
        assert!(!covers(2) && !covers(3), "itself, and what is in it");
        assert!(!covers(4) && !covers(1), "a line is there all the same");
        assert!(covers(5) && covers(0), "another part; what holds both, for a panel nothing tells of");
        // Another window (ours, while the pointer is on a companion): no answer. Nor is one for another point.
        assert!(!over(&parts, 2, 200, &point, None));
        assert!(!over(&parts, 2, 200, &point, Some(Answer { part: 5, rect: Rect::new(0, 700, 1000, 800) })));
    }

    #[test]
    fn the_first_answers_count_for_nothing_and_one_that_hides_only_when_it_comes_twice() {
        let answer = |part: usize| Some(Answer { part, rect: VIEW });
        let ask = |said: [usize; 4]| {
            let (mut n, pauses) = (0, std::cell::Cell::new(0));
            let next = || {
                n += 1;
                Ok::<_, ()>(answer(said[n - 1]))
            };
            let got = surely(next, || pauses.set(pauses.get() + 1), |a| a == answer(9)).unwrap();
            (got, pauses.get())
        };
        // 9 hides the line.
        assert_eq!(ask([9, 9, 1, 1]), (answer(1), 2), "guesses from the frames");
        assert_eq!(ask([1, 1, 9, 9]), (answer(9), 3), "and the other way round");
        assert_eq!(ask([9, 9, 9, 1]), (None, 3), "still guessing: not known");
        assert_eq!(surely(|| Err::<Option<Answer>, _>("busy"), || (), |_| true), Err("busy"));
    }

    #[test]
    fn a_page_is_asked_little_once_its_lines_are_known() {
        let mut f = Finder::new(pictures());
        let (mut asked, mut cover) = (0, std::mem::take(&mut f.cover));
        while let Some(p) = cover.next(&f.parts, &f.places, &[], UNIT, f.now) {
            cover.hear(p, &f.parts, &[], f.at(p.x, p.y), f.now);
            asked += 1;
            assert!(asked < 100);
        }
        // Three points each of the two pictures' tops and bottoms.
        assert_eq!(asked, 12);
        // Read again without a change: the round alone, one point a second, on battery every second one.
        cover.read(&f.parts, false);
        cover.slower = 2;
        assert!(cover.next(&f.parts, &f.places, &[], UNIT, f.now + ROUND).is_none());
        cover.slower = 1;
        assert!(cover.next(&f.parts, &f.places, &[], UNIT, f.now + ROUND - Duration::from_millis(1)).is_none());
        let p = cover.next(&f.parts, &f.places, &[], UNIT, f.now + ROUND).expect("one line of the round");
        cover.hear(p, &f.parts, &[], f.at(p.x, p.y), f.now + ROUND);
        assert!(cover.next(&f.parts, &f.places, &[], UNIT, f.now + ROUND).is_none() && !cover.stirred);
        // Changed: one point each, and not before a while is over.
        cover.heard = Some(f.now + AGAIN * 2);
        cover.read(&f.parts, true);
        assert!(cover.next(&f.parts, &f.places, &[], UNIT, f.now + AGAIN / 2).is_none());
        let later = f.now + AGAIN * 2;
        for _ in 0..4 {
            let p = cover.next(&f.parts, &f.places, &[], UNIT, later).expect("each line once");
            cover.hear(p, &f.parts, &[], f.at(p.x, p.y), later);
        }
        assert!(cover.next(&f.parts, &f.places, &[], UNIT, later).is_none());
        // What moved is another line.
        for p in f.parts.iter_mut() {
            p.rect = Rect::new(p.rect.left, p.rect.top + 40, p.rect.right, p.rect.bottom + 40);
        }
        cover.read(&f.parts, true);
        assert!(cover.lines.is_empty());
    }
}
