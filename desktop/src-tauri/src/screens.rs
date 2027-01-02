//! How many companions belong on each screen, which screens are next to each other, and who gives whom when one has too many. Plain functions
//! that know no windows and no pages: they get the monitors that take part (`overlay/transfer.rs` says which those are) in overlay order, and how
//! many are on each. `cast.rs` says who goes and when.

use std::cmp::Ordering;
use std::time::Duration;

use crate::cast::Side;
use crate::geometry::Rect;
use crate::system::Monitor;

/// A screen that is to have somebody has nobody for about this long.
const EMPTY_FOR: Duration = Duration::from_secs(60);
/// A screen has two more or two fewer than belong there for about this long; the more it is, the shorter.
const UNEVEN_FOR: Duration = Duration::from_secs(90);

/// The room a screen has: companions stand on edges, so its length counts and not its area, as large as things are shown there.
fn room(m: &Monitor) -> f64 {
    let scale = if m.scale.is_finite() && m.scale > 0.0 { m.scale } else { 1.0 };
    (f64::from(m.bounds.width().max(1)) * f64::from(m.bounds.height().max(1))).sqrt() / scale
}

/// How many of `n` companions belong on each screen: one on each first, the primary before the others and those by their room, and the
/// others one by one where there is the most room for each. So one more changes nothing for those before it.
pub fn targets(screens: &[&Monitor], n: usize) -> Vec<usize> {
    let rooms: Vec<f64> = screens.iter().map(|m| room(m)).collect();
    let mut has: Vec<usize> = vec![0; screens.len()];
    for _ in 0..n {
        let key = |i: usize| match has[i] {
            0 => (false, !screens[i].primary, -rooms[i]),
            count => (true, false, (count as f64 + 0.5) / rooms[i]),
        };
        // (Of equals the first one.)
        let next = (0..screens.len()).min_by(|&a, &b| key(a).partial_cmp(&key(b)).unwrap_or(Ordering::Equal));
        let Some(next) = next else { break };
        has[next] += 1;
    }
    has
}

/// Where one more goes while `counts` are there: where the most are missing. None: there is no screen.
pub fn fairest(screens: &[&Monitor], counts: &[usize]) -> Option<usize> {
    let goal = targets(screens, counts.iter().sum::<usize>() + 1);
    (0..screens.len()).min_by_key(|&i| counts[i] as i64 - goal[i] as i64)
}

/// A way from one screen to another and back: `b` is on that `side` of `a`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Route {
    pub a: usize,
    pub b: usize,
    pub side: Side,
}

/// The ways between the screens: over every stretch of edge that two of them share. Where that leaves some apart (they touch at a corner only, or
/// the one between them doesn't take part), the two nearest of two groups get a way, until everybody can get everywhere.
pub fn routes(screens: &[&Monitor]) -> Vec<Route> {
    let n = screens.len();
    let pairs = || (0..n).flat_map(move |a| (a + 1..n).map(move |b| (a, b)));
    let mut out = Vec::new();
    let mut group: Vec<usize> = (0..n).collect();
    for (a, b) in pairs() {
        if let Some(side) = shared_edge(screens[a].bounds, screens[b].bounds) {
            out.push(Route { a, b, side });
            join(&mut group, a, b);
        }
    }
    loop {
        let apart = pairs().filter(|&(a, b)| group[a] != group[b]);
        let nearest = apart.min_by_key(|&(a, b)| distance(screens[a].bounds, screens[b].bounds));
        let Some((a, b)) = nearest else { return out };
        out.push(Route { a, b, side: toward(screens[a].bounds, screens[b].bounds) });
        join(&mut group, a, b);
    }
}

fn join(group: &mut [usize], a: usize, b: usize) {
    let (into, from) = (group[a], group[b]);
    for g in group.iter_mut().filter(|g| **g == from) {
        *g = into;
    }
}

/// The side of `a` on which `b` shares a stretch of edge with it (corners don't count).
fn shared_edge(a: Rect, b: Rect) -> Option<Side> {
    let rows = a.bottom.min(b.bottom) - a.top.max(b.top);
    let cols = a.right.min(b.right) - a.left.max(b.left);
    if rows > 0 && b.left == a.right {
        Some(Side::Right)
    } else if rows > 0 && b.right == a.left {
        Some(Side::Left)
    } else if cols > 0 && b.top == a.bottom {
        Some(Side::Bottom)
    } else if cols > 0 && b.bottom == a.top {
        Some(Side::Top)
    } else {
        None
    }
}

/// From the middle of `a` to the middle of `b`, twice as far as it is.
fn middles(a: Rect, b: Rect) -> (i64, i64) {
    (i64::from(b.left + b.right - a.left - a.right), i64::from(b.top + b.bottom - a.top - a.bottom))
}

/// How far apart two screens are: what is between them, and of those that are equally far the ones with the nearer middles.
fn distance(a: Rect, b: Rect) -> (i64, i64) {
    let x = i64::from(a.left.max(b.left) - a.right.min(b.right)).max(0);
    let y = i64::from(a.top.max(b.top) - a.bottom.min(b.bottom)).max(0);
    let (dx, dy) = middles(a, b);
    (x * x + y * y, dx * dx + dy * dy)
}

/// The side of `a` on which `b` is, by where their middles are.
fn toward(a: Rect, b: Rect) -> Side {
    let (dx, dy) = middles(a, b);
    match (dx.abs() >= dy.abs(), dx >= 0, dy >= 0) {
        (true, true, _) => Side::Right,
        (true, false, _) => Side::Left,
        (false, _, true) => Side::Bottom,
        (false, _, false) => Side::Top,
    }
}

/// The screens next to `from`, and the side of it each is on.
pub fn neighbours(routes: &[Route], from: usize) -> Vec<(usize, Side)> {
    routes.iter().filter_map(|r| {
        if r.a == from {
            Some((r.b, r.side))
        } else if r.b == from {
            Some((r.a, r.side.opposite()))
        } else {
            None
        }
    }).collect()
}

/// How many screens it is from each of the `n` to `to`.
fn steps(routes: &[Route], n: usize, to: usize) -> Vec<usize> {
    let mut out = vec![usize::MAX; n];
    let mut line = vec![to];
    out[to] = 0;
    let mut at = 0;
    while at < line.len() {
        let here = line[at];
        for (next, _) in neighbours(routes, here) {
            if out[next] == usize::MAX {
                out[next] = out[here] + 1;
                line.push(next);
            }
        }
        at += 1;
    }
    out
}

/// How long it may stay like this before somebody is asked to go where there is more room; None: as long as it likes. One more or
/// one fewer than belongs somewhere is fine as long as nobody's place is empty, and a single companion goes as it likes.
pub fn patience(counts: &[usize], goal: &[usize]) -> Option<Duration> {
    if counts.iter().sum::<usize>() < 2 {
        return None;
    }
    let empty = counts.iter().zip(goal).any(|(&count, &goal)| count == 0 && goal > 0).then_some(EMPTY_FOR);
    let off = counts.iter().zip(goal).map(|(&count, &goal)| count.abs_diff(goal)).max().unwrap_or(0);
    let uneven = (off >= 2).then(|| UNEVEN_FOR.div_f64((off - 1) as f64));
    empty.into_iter().chain(uneven).min()
}

/// Somebody on the screen `from` goes over that side of it to its neighbour `next`, because there is room on `to`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Hop {
    pub from: usize,
    pub side: Side,
    pub next: usize,
    pub to: usize,
}

/// Who gives whom, one step at a time. A screen that is to have somebody and has nobody gets one first, from the nearest that has more than
/// one (or isn't to have any). Else one with fewer than belong there, from the nearest that has more. `can`: whether somebody there can be asked.
/// Each step brings the two nearest of them together or nearer to it, so it always comes to an end.
pub fn hop(counts: &[usize], goal: &[usize], routes: &[Route], can: &[bool]) -> Option<Hop> {
    let n = counts.len();
    let empty = |i: usize| counts[i] == 0 && goal[i] > 0;
    let filling = (0..n).any(empty);
    let missing = |i: usize| goal[i] as i64 - counts[i] as i64;
    let mut best: Option<((usize, i64), Hop)> = None;
    for to in (0..n).filter(|&to| if filling { empty(to) } else { missing(to) > 0 }) {
        let far = steps(routes, n, to);
        for from in 0..n {
            let gives = if filling { counts[from] > 1 || goal[from] == 0 } else { missing(from) < 0 };
            if !gives || !can[from] || far[from] == usize::MAX {
                continue;
            }
            // The nearest, and of those the ones that need it most.
            let key = (far[from], missing(from) - missing(to));
            if best.is_some_and(|(least, _)| least <= key) {
                continue;
            }
            let Some((next, side)) = neighbours(routes, from).into_iter().find(|&(next, _)| far[next] + 1 == far[from]) else { continue };
            best = Some((key, Hop { from, side, next, to }));
        }
    }
    best.map(|(_, hop)| hop)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monitor(id: &str, primary: bool, bounds: Rect, scale: f64) -> Monitor {
        Monitor { id: id.into(), primary, bounds, work: bounds, scale, dpr: scale, cutouts: Vec::new() }
    }

    /// Full HD at 100 %, its left top corner there.
    fn at(id: &str, left: i32, top: i32) -> Monitor {
        monitor(id, id == "A", Rect::new(left, top, left + 1920, top + 1080), 1.0)
    }

    fn refs(monitors: &[Monitor]) -> Vec<&Monitor> {
        monitors.iter().collect()
    }

    #[test]
    fn everybody_is_dealt_over_all_screens_by_their_room() {
        let two = [at("A", 0, 0), at("B", 1920, 0)];
        let three = [at("A", 0, 0), at("B", 1920, 0), at("C", 3840, 0)];
        for (n, on_two, on_three) in [
            (0, [0, 0], [0, 0, 0]), (1, [1, 0], [1, 0, 0]), (2, [1, 1], [1, 1, 0]), (3, [2, 1], [1, 1, 1]), (4, [2, 2], [2, 1, 1]),
            (5, [3, 2], [2, 2, 1]), (50, [25, 25], [17, 17, 16]),
        ] {
            assert_eq!(targets(&refs(&two), n), on_two, "{n}");
            assert_eq!(targets(&refs(&three), n), on_three, "{n}");
        }
        // A laptop at 150 % with a monitor that has twice its room.
        let desk = [monitor("A", true, Rect::new(0, 1440, 1920, 2520), 1.5), monitor("B", false, Rect::new(0, 0, 2560, 1440), 1.0)];
        for (n, want) in [(1, [1, 0]), (2, [1, 1]), (3, [1, 2]), (4, [1, 3]), (5, [2, 3]), (10, [3, 7])] {
            assert_eq!(targets(&refs(&desk), n), want, "{n}");
        }
        // The primary first, then the larger one, whatever their order is. And an upright one has the room of a lying one.
        let sizes = [at("A", 0, 0), monitor("B", false, Rect::new(1920, 0, 3200, 800), 1.0), monitor("C", false, Rect::new(3200, 0, 4280, 1920), 1.0)];
        assert_eq!(targets(&refs(&sizes), 2), [1, 0, 1]);
        assert_eq!(targets(&refs(&sizes)[1..], 1), [0, 1], "the primary doesn't take part");
        assert_eq!(targets(&refs(&sizes[..1]), 7), [7]);
        assert!(targets(&[], 7).is_empty());
    }

    #[test]
    fn one_more_goes_where_one_is_missing_and_moves_nobody() {
        let monitors = [at("A", 0, 0), monitor("B", false, Rect::new(1920, 0, 4480, 1440), 1.0), monitor("C", false, Rect::new(0, -720, 1280, 0), 1.25)];
        let screens = refs(&monitors);
        let mut counts = vec![0; 3];
        for n in 0..60 {
            assert_eq!(counts, targets(&screens, n));
            let next = fairest(&screens, &counts).unwrap();
            counts[next] += 1;
        }
        let two = [at("A", 0, 0), at("B", 1920, 0)];
        assert_eq!(fairest(&refs(&two), &[0, 2]), Some(0));
        assert_eq!(fairest(&refs(&two), &[3, 1]), Some(1));
        assert_eq!(fairest(&[], &[]), None);
    }

    #[test]
    fn screens_are_next_to_each_other_over_an_edge_they_share() {
        let side = |list: &[Monitor]| routes(&refs(list)).iter().map(|r| (r.a, r.b, r.side)).collect::<Vec<_>>();
        // A laptop to the left and a little lower, one above, three in a row, an L, two times two.
        assert_eq!(side(&[at("A", 0, 0), at("B", -1920, 120)]), [(0, 1, Side::Left)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", 200, -1080)]), [(0, 1, Side::Top)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", -1920, 0), at("C", 1920, 0)]), [(0, 1, Side::Left), (0, 2, Side::Right)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", 0, 1080), at("C", 1920, 1080)]), [(0, 1, Side::Bottom), (1, 2, Side::Right)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", 0, 1080), at("C", 1920, 0), at("D", 1920, 1080)]),
            [(0, 1, Side::Bottom), (0, 2, Side::Right), (1, 3, Side::Right), (2, 3, Side::Bottom)]);
        let row = [at("A", 0, 0), at("B", -1920, 0), at("C", 1920, 0)];
        let ways = routes(&refs(&row));
        assert_eq!(neighbours(&ways, 0), [(1, Side::Left), (2, Side::Right)]);
        assert_eq!(neighbours(&ways, 2), [(0, Side::Left)]);
    }

    #[test]
    fn where_screens_share_no_edge_the_nearest_ones_get_a_way() {
        let side = |list: &[Monitor]| routes(&refs(list)).iter().map(|r| (r.a, r.b, r.side)).collect::<Vec<_>>();
        // Corner to corner, and two with the one between them gone, beside and above each other.
        assert_eq!(side(&[at("A", 0, 0), at("B", 1920, 1080)]), [(0, 1, Side::Right)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", 3840, 0)]), [(0, 1, Side::Right)]);
        assert_eq!(side(&[at("A", 0, 0), at("B", 0, -2160)]), [(0, 1, Side::Top)]);
        // Two pairs that touch at a corner.
        let pairs = [at("A", 0, 0), at("B", 1920, 0), at("C", 3840, 1080), at("D", 5760, 1080)];
        assert_eq!(side(&pairs), [(0, 1, Side::Right), (2, 3, Side::Right), (1, 2, Side::Right)]);
        assert!(side(&pairs[..1]).is_empty());
    }

    #[test]
    fn it_may_be_one_off_but_nobodys_place_stays_empty() {
        let secs = |counts: &[usize], goal: &[usize]| patience(counts, goal).map(|d| d.as_secs());
        assert_eq!(secs(&[3, 2], &[2, 3]), None);
        assert_eq!(secs(&[2, 0], &[1, 1]), Some(60));
        assert_eq!(secs(&[3, 0], &[2, 1]), Some(60));
        assert_eq!(secs(&[5, 1], &[3, 3]), Some(90));
        assert_eq!(secs(&[6, 1], &[4, 3]), Some(90));
        assert_eq!(secs(&[5, 5, 2], &[4, 4, 4]), Some(90), "two fewer");
        assert_eq!(secs(&[10, 4], &[7, 7]), Some(45));
        assert_eq!(secs(&[10, 0], &[5, 5]), Some(22), "90 s / 4 is less than 60 s");
        assert_eq!(secs(&[1, 1, 0], &[1, 1, 0]), None, "fewer companions than screens");
        assert_eq!(secs(&[0, 1], &[1, 0]), None, "a single one goes as it likes");
        assert_eq!(secs(&[0, 0], &[0, 0]), None);
    }

    #[test]
    fn somebody_goes_from_the_nearest_screen_that_can_give_one() {
        let row = [at("A", 0, 0), at("B", 1920, 0), at("C", 3840, 0)];
        let ways = routes(&refs(&row));
        let goes = |counts: [usize; 3], goal: [usize; 3], can: [bool; 3]| hop(&counts, &goal, &ways, &can).map(|h| (h.from, h.next, h.to));
        let all = [true; 3];
        // Three in a row fill up: one goes to the middle, and from there one goes on.
        assert_eq!(goes([2, 1, 0], [1, 1, 1], all), Some((0, 1, 2)));
        assert_eq!(goes([1, 2, 0], [1, 1, 1], all), Some((1, 2, 2)));
        assert_eq!(goes([12, 0, 0], [4, 4, 4], all), Some((0, 1, 1)));
        assert_eq!(goes([11, 1, 0], [4, 4, 4], all), Some((0, 1, 2)), "the middle one isn't empty for the sake of the last");
        assert_eq!(goes([10, 2, 0], [4, 4, 4], all), Some((1, 2, 2)));
        assert_eq!(goes([5, 4, 3], [4, 4, 4], all), Some((0, 1, 2)));
        // Nobody there can be asked.
        assert_eq!(goes([2, 1, 0], [1, 1, 1], [false, true, true]), None);
        assert_eq!(goes([4, 3, 2], [3, 3, 3], [false, true, true]), None);
        // One that isn't to have anybody gives its only one.
        assert_eq!(goes([0, 1, 1], [1, 1, 0], all), Some((2, 1, 0)));
        assert_eq!(goes([1, 1, 1], [1, 1, 1], all), None);
        let one = hop(&[0, 2], &[1, 1], &routes(&refs(&row[..2])), &[true; 2]).unwrap();
        assert_eq!((one.from, one.side, one.next, one.to), (1, Side::Left, 0, 0));
    }
}
