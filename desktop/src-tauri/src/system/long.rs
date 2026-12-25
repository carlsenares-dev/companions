//! What shows of something in a page that holds a great many: a list of twenty thousand rows, eleven of them on screen. Asked
//! which of them are on screen, a browser on Windows looks at each (some 10 µs a row), in one call that nobody can cut short.
//! So what may hold that many is asked for its ends and a few of its first (`much`); if it does, for the one at a point where
//! it shows and from there to both sides (`showing`): some thirty short calls, however many there are.
//!
//! Only for those that need it: whoever goes from one to the next takes them to be in order. Where they aren't, it may find
//! less than there is, but nothing that isn't there. The same on every system; the page reader only does the asking.

use std::collections::HashSet;

use super::Rect;

/// So many are a great many: asked for all of them, a browser takes some 10 ms.
const MANY: i64 = 1000;
/// Those reach at least so many times as far as the page's view does.
const FAR: i64 = 10;
/// How far this many go tells how many there are.
const SAMPLE: usize = 16;
/// So many points are asked for one that shows, where the last ones left the most room.
const POINTS: usize = 6;
/// Room is what is higher than this part of the view.
const ROOM: i32 = 12;
/// So many in a row that don't show are passed on the way to the next that does.
const PAST: usize = 3;

/// Reads of a page in a row that their time cut short. Each is followed by another soon: what made it slow may be over (a page
/// that just opened), and the next one knows already what holds many. But only so often (`AGAIN`), so that a computer
/// that is too slow for the page doesn't read all the time; then it is read when it is due again.
#[derive(Default)]
pub(super) struct Cut(u32);

const AGAIN: u32 = 2;

impl Cut {
    /// A read is done, and was cut short or not: whether the next one is to come soon.
    pub(super) fn again(&mut self, late: bool) -> bool {
        self.0 = if late { self.0.saturating_add(1) } else { 0 };
        (1..=AGAIN).contains(&self.0)
    }
}

/// One of those something holds.
pub(super) trait Kid {
    fn id(&self) -> u64;
    fn rect(&self) -> Rect;
    fn offscreen(&self) -> bool;
}

/// What is at a point.
pub(super) enum Hit<K> {
    /// This one of those it holds, or something in it.
    Kid(K),
    /// Only itself: a gap.
    Itself,
    /// Something else lies there, or nobody knows.
    Elsewhere,
}

/// Something that may hold many, asked one call at a time.
pub(super) trait Holder {
    type Kid: Kid;
    type Gone;
    /// The first or the last of them.
    fn end(&mut self, last: bool) -> Result<Option<Self::Kid>, Self::Gone>;
    /// The one after this one, or before it.
    fn beside(&mut self, of: &Self::Kid, after: bool) -> Result<Option<Self::Kid>, Self::Gone>;
    fn at(&mut self, x: i32, y: i32) -> Result<Hit<Self::Kid>, Self::Gone>;
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Much {
    Nothing,
    Few,
    Many,
}

/// About how much it holds, on a page of which `page` shows. Three calls, some twenty for something that goes on far beyond.
/// Frames only: many that lie at one place count as few.
pub(super) fn much<H: Holder>(h: &mut H, page: &Rect) -> Result<Much, H::Gone> {
    let Some(first) = h.end(false)? else { return Ok(Much::Nothing) };
    let Some(last) = h.end(true)?.map(|k| k.rect()) else { return Ok(Much::Nothing) };
    // Down and across: how far it is from the start of one to the end of another.
    let reach = |a: &Rect, b: &Rect| [(b.bottom - a.top) as i64, (b.right - a.left) as i64];
    let far = [page.height() as i64 * FAR, page.width() as i64 * FAR];
    let goes_far = |a: &Rect| reach(a, &last).iter().zip(far).any(|(d, far)| *d > far);
    if !goes_far(&first.rect()) {
        return Ok(Much::Few);
    }
    // (From the second on: the first may be a head that stays where it is while the others are scrolled.)
    let Some(mut at) = h.beside(&first, true)? else { return Ok(Much::Few) };
    let second = at.rect();
    for _ in 0..SAMPLE {
        match h.beside(&at, true)? {
            Some(next) => at = next,
            None => return Ok(Much::Few),
        }
    }
    let went = [(at.rect().top - second.top) as i64, (at.rect().left - second.left) as i64];
    let many = reach(&second, &last).into_iter().zip(went).any(|(all, some)| some > 0 && all * SAMPLE as i64 / some >= MANY);
    Ok(if many { Much::Many } else { Much::Few })
}

/// Those of something that show in `view` (its own part of the page's view).
pub(super) struct Shown<K> {
    pub kids: Vec<K>,
    /// All it holds were passed: there aren't many (any more).
    pub all: bool,
    /// Where something else was at the points asked for, and none of them was found: there may be more.
    pub unknown: bool,
    /// Stopped before the end: too late, or `most` of them.
    pub cut: bool,
}

/// From one that shows to both sides, and again where that left room: a gap may have been there, or another column. At most
/// `most`; `late` says when to stop.
pub(super) fn showing<H: Holder>(h: &mut H, view: &Rect, most: usize, late: impl Fn() -> bool) -> Result<Shown<H::Kid>, H::Gone> {
    let mut out = Shown { kids: Vec::new(), all: false, unknown: false, cut: false };
    let mut ids = HashSet::new();
    let mut elsewhere = Vec::new();
    // Where there is nothing (more) to ask for, from top to bottom.
    let mut done: Vec<(i32, i32)> = Vec::new();
    for n in 0..POINTS {
        let Some((top, bottom)) = room(view, &done) else { break };
        if late() {
            out.cut = true;
            break;
        }
        // (In the middle first, then left and right of it: they may not be as wide as what holds them.)
        let (x, y) = (view.left + view.width() * [2, 1, 3][n % 3] / 4, (top + bottom) / 2);
        match h.at(x, y)? {
            Hit::Kid(kid) if shows(&kid, view) && !ids.contains(&kid.id()) => {
                let from = out.kids.len();
                walk(h, kid, view, most, &late, &mut ids, &mut out)?;
                done.extend(out.kids[from..].iter().map(|k| (k.rect().top, k.rect().bottom)));
            }
            Hit::Elsewhere => elsewhere.push(y),
            _ => {}
        }
        done.push((y, y));
        if out.all || out.cut {
            break;
        }
    }
    // A head that stays, over those that are scrolled under it, or a foot.
    for last in [false, true] {
        if out.all || out.cut {
            break;
        }
        if let Some(kid) = h.end(last)?.filter(|k| shows(k, view) && !ids.contains(&k.id())) {
            let from = out.kids.len();
            walk(h, kid, view, most, &late, &mut ids, &mut out)?;
            done.extend(out.kids[from..].iter().map(|k| (k.rect().top, k.rect().bottom)));
        }
    }
    out.unknown = !out.all && elsewhere.iter().any(|y| !out.kids.iter().any(|k| k.rect().top <= *y && *y < k.rect().bottom));
    Ok(out)
}

fn shows<K: Kid>(k: &K, view: &Rect) -> bool {
    !k.offscreen() && k.rect().intersect(view).is_some_and(|r| !r.is_empty())
}

/// The highest stretch of the view without any of these.
fn room(view: &Rect, done: &[(i32, i32)]) -> Option<(i32, i32)> {
    let mut done = done.to_vec();
    done.sort_unstable();
    let (mut from, mut best) = (view.top, None);
    for (top, bottom) in done.into_iter().chain([(view.bottom, view.bottom)]) {
        let top = top.min(view.bottom);
        if top - from > best.map_or(view.height() / ROOM, |(a, b)| b - a) {
            best = Some((from, top));
        }
        from = from.max(bottom);
    }
    best
}

/// This one, and those before and after it that show, in their order.
fn walk<H: Holder>(h: &mut H, kid: H::Kid, view: &Rect, most: usize, late: &impl Fn() -> bool, ids: &mut HashSet<u64>, out: &mut Shown<H::Kid>) -> Result<(), H::Gone> {
    ids.insert(kid.id());
    let (mut run, mut ends) = (vec![kid], 0);
    for after in [false, true] {
        // The last one that doesn't show, and how many of them there were in a row.
        let (mut hidden, mut past): (Option<H::Kid>, usize) = (None, 0);
        loop {
            if out.kids.len() + run.len() >= most || late() {
                out.cut = true;
                break;
            }
            let Some(next) = h.beside(hidden.as_ref().unwrap_or(&run[run.len() - 1]), after)? else {
                ends += 1;
                break;
            };
            if shows(&next, view) {
                if !ids.insert(next.id()) {
                    break; // found from another point
                }
                (hidden, past) = (None, 0);
                run.push(next);
            } else if past == PAST {
                break;
            } else {
                (hidden, past) = (Some(next), past + 1);
            }
        }
        // (So the first one is the last again, for the way down, and all are in their order in the end.)
        if !after {
            run.reverse();
        }
    }
    out.all |= ends == 2;
    out.kids.append(&mut run);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGE: Rect = Rect::new(0, 0, 1000, 800);

    #[derive(Clone, Copy, Debug, PartialEq)]
    struct Row {
        id: u64,
        rect: Rect,
        offscreen: bool,
    }

    impl Kid for Row {
        fn id(&self) -> u64 {
            self.id
        }
        fn rect(&self) -> Rect {
            self.rect
        }
        fn offscreen(&self) -> bool {
            self.offscreen
        }
    }

    /// A list as a browser tells of it: its rows, and what lies over it.
    #[derive(Default)]
    struct List {
        rows: Vec<Row>,
        over: Vec<Rect>,
        /// After the last comes the first again.
        round: bool,
        calls: usize,
        points: usize,
    }

    impl List {
        /// Rows from their frames; on screen is what is in `view`.
        fn new(view: &Rect, rows: impl IntoIterator<Item = Rect>) -> List {
            let rows = rows.into_iter().enumerate().map(|(i, rect)| Row { id: i as u64 + 1, rect, offscreen: rect.intersect(view).is_none() });
            List { rows: rows.collect(), ..List::default() }
        }

        /// What one call for all that is on screen would say.
        fn on_screen(&self) -> Vec<u64> {
            self.rows.iter().filter(|r| !r.offscreen).map(|r| r.id).collect()
        }

        fn shown(&mut self, view: &Rect) -> (Vec<u64>, Shown<Row>) {
            (self.calls, self.points) = (0, 0);
            let shown = showing(self, view, 300, || false).unwrap();
            let mut ids: Vec<u64> = shown.kids.iter().map(|k| k.id).collect();
            ids.sort_unstable();
            (ids, shown)
        }

        fn much(&mut self) -> Much {
            much(self, &PAGE).unwrap()
        }
    }

    impl Holder for List {
        type Kid = Row;
        type Gone = ();
        fn end(&mut self, last: bool) -> Result<Option<Row>, ()> {
            self.calls += 1;
            Ok(if last { self.rows.last() } else { self.rows.first() }.copied())
        }
        fn beside(&mut self, of: &Row, after: bool) -> Result<Option<Row>, ()> {
            self.calls += 1;
            let (at, all) = (of.id as usize - 1, self.rows.len());
            if self.round {
                return Ok(Some(self.rows[(at + if after { 1 } else { all - 1 }) % all]));
            }
            Ok(if after { self.rows.get(at + 1) } else { at.checked_sub(1).and_then(|k| self.rows.get(k)) }.copied())
        }
        fn at(&mut self, x: i32, y: i32) -> Result<Hit<Row>, ()> {
            self.calls += 1;
            self.points += 1;
            if self.over.iter().any(|r| r.contains_point(x, y)) {
                return Ok(Hit::Elsewhere);
            }
            // (What comes later in the page lies on top, but for a head that stays: it is on top of what is scrolled under it.)
            let there = |r: &&Row| r.rect.contains_point(x, y);
            let head = self.rows.first().filter(|r| r.rect.top == 100);
            Ok(head.filter(there).or_else(|| self.rows.iter().rev().find(there)).map_or(Hit::Itself, |r| Hit::Kid(*r)))
        }
    }

    /// The part of the page the lists here show in.
    const VIEW: Rect = Rect::new(100, 100, 700, 460);

    fn rows(n: i32, height: i32, gap: i32, scrolled: i32) -> impl Iterator<Item = Rect> {
        (0..n).map(move |i| i * (height + gap) + 100 - scrolled).map(move |top| Rect::new(100, top, 700, top + height))
    }

    #[test]
    fn twenty_thousand_rows_are_many_and_the_eleven_on_screen_take_few_calls() {
        for n in [3000, 20_000] {
            let end = n * 36 - VIEW.height();
            for scrolled in [0, 17, 36 * n / 2, end - 5, end] {
                let mut list = List::new(&VIEW, rows(n, 35, 1, scrolled));
                assert_eq!(list.much(), Much::Many, "{n} rows, scrolled by {scrolled}");
                assert!(list.calls <= 20, "{} calls", list.calls);
                let (ids, shown) = list.shown(&VIEW);
                assert_eq!(ids, list.on_screen(), "{n} rows, scrolled by {scrolled}");
                assert!((10..=11).contains(&ids.len()));
                assert!(!shown.all && !shown.unknown && !shown.cut);
                assert!(list.calls <= 30 && list.points == 1, "{} calls, {} points", list.calls, list.points);
            }
        }
    }

    #[test]
    fn what_holds_few_is_asked_the_whole_way() {
        // A page forty times as high as its view that is made of six blocks, and a chat of three hundred messages.
        let blocks = List::new(&PAGE, [(0, 60), (60, 400), (400, 9000), (9000, 25_000), (25_000, 31_000), (31_000, 32_000)].map(|(a, b)| Rect::new(0, a, 1000, b)));
        for mut few in [blocks, List::new(&VIEW, rows(300, 60, 10, 5000)), List::new(&VIEW, rows(12, 35, 1, 0)), List::new(&VIEW, rows(1, 35, 1, 0))] {
            assert_eq!(few.much(), Much::Few);
            assert!(few.calls <= 20);
        }
        assert_eq!(List::default().much(), Much::Nothing);
        // To the side as well as down: a row of pictures that goes on and on.
        let mut along = List::new(&VIEW, (0..5000).map(|i| Rect::new(100 + i * 110, 100, 200 + i * 110, 200)));
        assert_eq!(along.much(), Much::Many);
        assert_eq!(along.shown(&VIEW).0, along.on_screen());
    }

    #[test]
    fn a_gap_where_it_is_asked_first_hides_none() {
        // Groups of rows with room between them, the middle of the view in it; and a gap in which the point is off all others.
        for gap in [40, 90, 200] {
            let tops = (0..4000).map(|i| 100 - 30_000 + i * 36 + i / 5 * gap);
            let mut list = List::new(&VIEW, tops.map(|t| Rect::new(100, t, 700, t + 35)));
            let (ids, shown) = list.shown(&VIEW);
            assert_eq!(ids, list.on_screen(), "a gap of {gap}");
            assert!(!shown.unknown);
        }
        // Rows that don't reach the middle: left of it.
        let mut narrow = List::new(&VIEW, rows(4000, 35, 1, 36 * 500).map(|r| Rect::new(100, r.top, 300, r.bottom)));
        assert_eq!(narrow.shown(&VIEW).0, narrow.on_screen());
    }

    #[test]
    fn a_head_that_stays_is_there_with_the_rows_under_it() {
        for height in [40, 170, 300] {
            let mut list = List::new(&VIEW, [Rect::new(100, 100, 700, 100 + height)].into_iter().chain(rows(20_000, 35, 1, 36 * 9000)));
            assert_eq!(list.much(), Much::Many);
            assert_eq!(list.shown(&VIEW).0, list.on_screen(), "a head {height} high");
        }
    }

    #[test]
    fn rows_in_groups_are_found_group_by_group() {
        // Two groups of ten thousand: the list holds few, each group many; the second begins in the middle of the view.
        let half = 10_000 * 36;
        let mut groups = List::new(&VIEW, [Rect::new(100, 280 - half, 700, 280), Rect::new(100, 280, 700, 280 + half)]);
        assert_eq!(groups.much(), Much::Few);
        assert_eq!(groups.on_screen(), [1, 2]);
        let mut found = 0;
        for (group, from) in [(groups.rows[0].rect, 280 - half), (groups.rows[1].rect, 280)] {
            let its = group.intersect(&VIEW).unwrap();
            let mut list = List::new(&VIEW, (0..10_000).map(|i| Rect::new(100, from + i * 36, 700, from + i * 36 + 35)));
            assert_eq!(list.much(), Much::Many);
            let (ids, _) = list.shown(&its);
            assert_eq!(ids, list.on_screen());
            found += ids.len();
        }
        assert_eq!(found, 10);
        // A hundred rows in each of two hundred groups that lie in one list: the groups are asked for like rows.
        let mut many = List::new(&VIEW, rows(2000, 3600, 20, 3620 * 700 + 1800));
        assert_eq!((many.much(), many.shown(&VIEW).0), (Much::Many, many.on_screen()));
    }

    #[test]
    fn a_list_only_partly_on_screen_tells_what_is() {
        // Its last strip at the page's lower edge, one that begins right of the window, one narrower than a row is high.
        for its in [Rect::new(100, 100, 700, 130), Rect::new(690, 100, 700, 460), Rect::new(100, 455, 700, 460)] {
            let mut list = List::new(&its, rows(20_000, 35, 1, 36 * 400 + 10));
            let (ids, shown) = list.shown(&its);
            assert_eq!(ids, list.on_screen(), "{its:?}");
            assert!(!shown.unknown && list.calls <= 30);
        }
    }

    #[test]
    fn where_rows_are_out_of_order_or_hidden_it_finds_less_but_nothing_wrong() {
        // Three closed ones in a row are passed, a hundred closed ones aren't always.
        let closed = |many: usize, high: i32, first: usize| {
            let mut list = List::new(&VIEW, rows(5000, high - 1, 1, high * 1000));
            let hidden = first..first + many;
            for r in list.rows.iter_mut().filter(|r| hidden.contains(&(r.id as usize))) {
                (r.rect, r.offscreen) = (Rect::new(0, 0, 0, 0), true);
            }
            let below = high * many as i32;
            for r in list.rows.iter_mut().filter(|r| r.id as usize >= hidden.end) {
                r.rect = Rect::new(r.rect.left, r.rect.top - below, r.rect.right, r.rect.bottom - below);
                r.offscreen = r.rect.intersect(&VIEW).is_none();
            }
            list
        };
        let mut three = closed(3, 36, 1004);
        assert_eq!(three.shown(&VIEW).0, three.on_screen());
        // (Low ones, before the last at the view's lower edge: it leaves too little room to be asked for.)
        let mut low = closed(3, 18, 1020);
        assert_eq!(low.on_screen().last(), Some(&1023));
        assert_eq!(low.shown(&VIEW).0, low.on_screen());
        let mut hundred = closed(100, 36, 1004);
        assert_eq!(hundred.shown(&VIEW).0, hundred.on_screen(), "the others are asked for where they left room");
        // Two columns, one after the other: the second is found where it is asked for, if at all.
        let column = |x: i32| rows(5000, 35, 1, 36 * 2000).map(move |r| Rect::new(x, r.top, x + 280, r.bottom));
        let mut columns = List::new(&VIEW, column(100).chain(column(420)));
        let (ids, there) = (columns.shown(&VIEW).0, columns.on_screen());
        assert!(!ids.is_empty() && ids.iter().all(|id| there.contains(id)));
        let mut once = ids.clone();
        once.dedup();
        assert_eq!(once, ids, "none twice");
    }

    #[test]
    fn what_lies_over_a_list_is_asked_beside_and_nothing_is_made_up() {
        let mut list = List::new(&VIEW, rows(20_000, 35, 1, 36 * 4000));
        list.over = vec![Rect::new(300, 200, 500, 360)];
        assert_eq!(list.shown(&VIEW).0, list.on_screen(), "a dialog over its middle");
        list.over = vec![PAGE];
        let (ids, shown) = list.shown(&VIEW);
        assert!(ids.is_empty() && shown.unknown, "all of it covered: nobody knows its rows");
        assert!(list.points <= POINTS && list.calls <= 10, "{} calls", list.calls);
    }

    #[test]
    fn a_read_cut_short_is_followed_by_two_more_at_most_until_one_is_whole() {
        let mut cut = Cut::default();
        let after = |cut: &mut Cut, reads: &[bool]| reads.iter().map(|late| cut.again(*late)).collect::<Vec<_>>();
        assert_eq!(after(&mut cut, &[false, true, false]), [false, true, false], "one that is whole needs none");
        assert_eq!(after(&mut cut, &[true, true, true, true, true]), [true, true, false, false, false], "a computer too slow for the page");
        assert_eq!(after(&mut cut, &[false, true, true, true]), [false, true, true, false], "and again once one was whole");
    }

    #[test]
    fn it_stops_when_it_is_late_or_has_enough() {
        let mut list = List::new(&VIEW, rows(20_000, 35, 1, 36 * 4000));
        let shown = showing(&mut list, &VIEW, 5, || false).unwrap();
        assert!(shown.cut && shown.kids.len() == 5);
        let left = std::cell::Cell::new(4);
        list.calls = 0;
        let shown = showing(&mut list, &VIEW, 300, || left.replace(left.get() - 1) <= 0).unwrap();
        assert!(shown.cut && list.calls <= 5, "{} calls", list.calls);
        // An app that tells of them in a circle: each once.
        let mut round = List { round: true, ..List::new(&VIEW, rows(8, 35, 1, 0)) };
        assert_eq!(round.shown(&VIEW).0, round.on_screen());
        assert!(round.calls < 40, "{} calls", round.calls);
        // One that has become short since says so, and is asked the whole way the next time.
        let mut short = List::new(&VIEW, rows(8, 35, 1, 0));
        let (ids, shown) = short.shown(&VIEW);
        assert!(shown.all && ids == short.on_screen());
    }
}
