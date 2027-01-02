//! The finder on a Dock and on text views that aren't there: what an app answers is made up here (`ax::Answering`), all else is as in
//! the app, from the look at it to the places it finds and the world a page gets.

use std::cell::{Cell, RefCell};
use std::rc::Rc;

use objc2_application_services::{AXUIElement, AXValueType};
use objc2_core_foundation::{CFArray, CFRetained, CFString, CFType, CGPoint, CGRect, CGSize, Type};

use super::super::super::{to_world, AppsPace, Edge, Monitor, Taskbar, World};
use super::ax::{a_value, some_element, Answering};
use super::*;

const SCREEN: Rect = Rect::new(0, 0, 1512, 982);

pub(super) type Answer = Result<CFRetained<CFType>, AXError>;

pub(super) fn kind(s: &'static str) -> Answer {
    Ok(CFString::from_static_str(s).into())
}

pub(super) fn elements(of: &[Element]) -> Answer {
    let array = CFArray::from_retained_objects(of);
    Ok(array.as_opaque().retain().into())
}

// ---------- the Dock ----------

/// Where the Dock's list is, or how it fails.
type List = Rc<Cell<Result<Rect, AXError>>>;

/// A Dock with three icons.
fn dock_with(list: List) -> Answering {
    let (its, icons) = (some_element(2), [3, 4, 5].map(some_element));
    Answering::with(move |el: &AXUIElement, name, _| {
        let at = list.get()?;
        let icon = icons.iter().position(|i| **i == *el).map(|k| Rect::new(at.left + 5 + 40 * k as i32, at.top, at.left + 45 + 40 * k as i32, at.bottom));
        let r = icon.unwrap_or(at);
        match name {
            Name::Children if *el == *its => elements(&icons),
            Name::Children => elements(&[its.clone()]),
            Name::Role => kind("AXList"),
            Name::Subrole => kind("AXApplicationDockItem"),
            Name::Position => Ok(a_value(AXValueType::CGPoint, CGPoint { x: r.left as f64, y: r.top as f64 })),
            Name::Size => Ok(a_value(AXValueType::CGSize, CGSize { width: r.width() as f64, height: r.height() as f64 })),
            _ => Err(AXError::NoValue),
        }
    })
}

/// A screen with its Dock on that side, as the snapshot has it: the strip that one that stays up reserves, or outside the screen.
fn screen(edge: Edge, auto_hide: bool) -> Snapshot {
    let (work, strip) = match edge {
        Edge::Left => (Rect::new(70, 33, 1512, 982), Rect::new(0, 33, 70, 982)),
        Edge::Right => (Rect::new(0, 33, 1442, 982), Rect::new(1442, 33, 1512, 982)),
        _ => (Rect::new(0, 33, 1512, 910), Rect::new(0, 910, 1512, 982)),
    };
    let (work, bounds) = if auto_hide { (Rect::new(0, 33, 1512, 982), Rect::new(0, 982, 1512, 1042)) } else { (work, strip) };
    let monitor = Monitor { id: "display:1".into(), primary: true, bounds: SCREEN, work, scale: 1.0, dpr: 2.0, cutouts: Vec::new() };
    Snapshot { monitors: vec![monitor], taskbars: vec![Taskbar { id: DOCK_ID, monitor: "display:1".into(), bounds, edge, auto_hide, z: 9, slide: None }], ..Snapshot::default() }
}

/// What a page is told of this screen, with what the finder knows.
fn told(looker: &Looker, snap: &Snapshot) -> World {
    let mut with = snap.clone();
    place(&looker.found(snap), &mut with, &SpotRules::default(), &[]);
    to_world(&with, "display:1", 0.0).unwrap()
}

/// How many places there are on icons.
fn icons_in(world: &World) -> usize {
    world.surfaces.iter().filter(|s| s.id.contains(":dock")).count()
}

/// The next look at the Dock is due.
fn look(looker: &mut Looker, snap: &Snapshot) {
    if let Some(dock) = &mut looker.dock {
        dock.looked = None;
    }
    looker.dock(snap, &[], &Cadence::at(AppsPace::Mains).unwrap());
}

#[test]
fn no_look_at_a_dock_that_stays_up_changes_the_floor() {
    let below = Rect::new(200, 920, 1300, 970);
    let list: List = Rc::new(Cell::new(Ok(below)));
    let _answering = dock_with(Rc::clone(&list));
    let snap = screen(Edge::Bottom, false);
    let floor = to_world(&snap, "display:1", 0.0).unwrap().floor;
    assert_eq!((floor.x1, floor.x2, floor.y), (0.0, 1512.0, 910.0));
    // The floor as the snapshot has it, whatever the finder knows, and nothing over it but icons.
    let check = |looker: &Looker, snap: &Snapshot, icons: usize, when: &str| {
        let world = told(looker, snap);
        assert_eq!(world.floor, to_world(snap, "display:1", 0.0).unwrap().floor, "{when}");
        assert!(world.surfaces.iter().all(|s| s.kind != "bar"), "{when}");
        assert_eq!(icons_in(&world), icons, "{when}");
    };
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    check(&looker, &snap, 0, "before the first look");
    let there = |looker: &mut Looker| {
        looker.dock = Some(Dock::new(1));
        looker.dock_sought = Some(Instant::now()); // (the real one isn't sought)
        look(looker, &snap);
        check(looker, &snap, 0, "after a look that can't tell yet whether it moves");
        look(looker, &snap);
        assert_eq!(looker.dock.as_ref().unwrap().state, Shows::Shown(below));
        check(looker, &snap, 3, "after a good look");
    };
    there(&mut looker);
    // It didn't answer in time, comes late, and is another one then.
    list.set(Err(AXError::CannotComplete));
    look(&mut looker, &snap);
    assert_eq!((looker.stats.failures, looker.dock.as_ref().unwrap().state), (1, Shows::Hidden));
    check(&looker, &snap, 0, "after a look that timed out");
    list.set(Ok(below));
    there(&mut looker);
    list.set(Err(AXError::InvalidUIElement));
    look(&mut looker, &snap);
    assert_eq!(looker.stats.failures, 2);
    check(&looker, &snap, 0, "after a look that failed");
    // The permission goes and comes.
    list.set(Ok(below));
    there(&mut looker);
    looker.forget();
    check(&looker, &snap, 0, "without the permission");
    there(&mut looker);
    // It moves to another side and back, before the next look at it.
    for edge in [Edge::Left, Edge::Right] {
        check(&looker, &screen(edge, false), 3, "on another side, last seen below");
    }
    let beside = Rect::new(5, 300, 65, 800);
    list.set(Ok(beside));
    look(&mut looker, &screen(Edge::Left, false));
    look(&mut looker, &screen(Edge::Left, false));
    assert_eq!(looker.dock.as_ref().unwrap().state, Shows::Shown(beside));
    check(&looker, &snap, 1, "below again, last seen on the left");
}

#[test]
fn a_dock_that_hides_itself_is_a_bar_over_the_floor_after_a_good_look_only() {
    let list: List = Rc::new(Cell::new(Ok(Rect::new(200, 920, 1300, 970))));
    let _answering = dock_with(Rc::clone(&list));
    let snap = screen(Edge::Bottom, true);
    let bars = |looker: &Looker| {
        let world = told(looker, &snap);
        assert_eq!((world.floor.x1, world.floor.x2, world.floor.y), (0.0, 1512.0, 982.0));
        world.surfaces.iter().filter(|s| s.kind == "bar").map(|s| (s.y, icons_in(&world))).collect::<Vec<_>>()
    };
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    assert!(bars(&looker).is_empty());
    looker.dock = Some(Dock::new(1));
    look(&mut looker, &snap);
    look(&mut looker, &snap);
    // (macOS 26 draws it a little lower than its list says.)
    assert!(matches!(bars(&looker)[..], [(y, 3)] if (920.0..=926.0).contains(&y)));
    list.set(Err(AXError::CannotComplete));
    look(&mut looker, &snap);
    assert!(bars(&looker).is_empty());
}

// ---------- text views ----------

/// A text view with ten characters a line, of which every second one is short, so there is a place at the end of each of the others.
#[derive(Clone, Copy)]
struct View {
    /// So many lines show, from this one on.
    lines: isize,
    top: isize,
    /// How long it takes to tell of a line, and the line it can't tell of.
    slow: Duration,
    fails: Option<(isize, AXError)>,
    /// How many lines it was asked for, and how often for the last one.
    asked: usize,
    whole: usize,
}

const QUICK: View = View { lines: 10, top: 0, slow: Duration::ZERO, fails: None, asked: 0, whole: 0 };

/// In `fails`: it doesn't even tell what shows.
const WHAT_SHOWS: isize = -1;

type Views = Rc<RefCell<Vec<View>>>;

/// The element of a window's text view number `k`, and where it is.
fn view(k: usize) -> (Element, Rect) {
    let left = 100 + 400 * k as i32;
    (some_element(10 + k as u32), Rect::new(left, 100, left + 380, 1700))
}

/// A window with these text views, looked at already, in the app that answers for them.
fn window_with(views: Vec<View>) -> (Answering, Views, Looker, AppWindow) {
    let n = views.len();
    let views: Views = Rc::new(RefCell::new(views));
    let theirs = Rc::clone(&views);
    let answering = Answering::with(move |el: &AXUIElement, name, parameter| {
        let mut views = theirs.borrow_mut();
        let k = (0..views.len()).find(|k| *view(*k).0 == *el).unwrap();
        let v = &mut views[k];
        let range = |from: isize, length: isize| -> Answer { Ok(ax::range_value(from, length).unwrap().into()) };
        let index = || ax::integer(parameter.unwrap()).unwrap();
        match name {
            Name::VisibleCharacterRange => match v.fails {
                Some((WHAT_SHOWS, e)) => Err(e),
                _ => range(10 * v.top, 10 * v.lines),
            },
            Name::LineForIndex => Ok(ax::number(index() / 10).into()),
            Name::RangeForLine => {
                thread::sleep(v.slow);
                v.asked += 1;
                v.whole += (index() == v.top + v.lines - 1) as usize;
                match v.fails {
                    Some((line, e)) if line == index() => Err(e),
                    _ => range(10 * index(), 10),
                }
            }
            Name::BoundsForRange => {
                let of = ax::range(parameter.unwrap()).unwrap();
                let line = of.location / 10;
                let width = if of.length == 1 { 5.0 } else if line % 2 == 0 { 200.0 } else { 50.0 };
                let origin = CGPoint { x: view(k).1.left as f64, y: (300 + 20 * (line - v.top)) as f64 };
                Ok(a_value(AXValueType::CGRect, CGRect { origin, size: CGSize { width, height: 18.0 } }))
            }
            _ => Err(AXError::NoValue),
        }
    });
    let w = AppWindow { id: 1, pid: i32::MAX as u32, owner: "App".into(), class: String::new(), bounds: Rect::new(50, 50, 1500, 1800), z: 1, in_parts: None };
    let mut looker = Looker::new(AppParts::ALL, AppsControl::default());
    looker.programs.insert(w.pid, Program::default());
    looker.apps.insert(w.pid, App::new(w.pid, Program::default()));
    let mut seen = Seen::new(&w, Depth::Fields);
    (seen.looked, seen.looks) = (Some(Instant::now()), 2);
    seen.docs = (0..n).map(|k| Doc { element: view(k).0, id: k as u64, area: view(k).1, shown: view(k).1, text: text::Text::default() }).collect();
    looker.seen.insert(w.id, seen);
    (answering, views, looker, w)
}

const SOON: Duration = Duration::from_millis(100);
/// When a window behind the one in front is read again anyway.
const LATER: Duration = Duration::from_secs(3);

/// The next pass, so long after the last. The places in each text view then, and whether one of them is to be read on.
fn next(looker: &mut Looker, w: &AppWindow, after: Duration, changed: bool) -> (Vec<usize>, bool) {
    let seen = looker.seen.get_mut(&w.id).unwrap();
    seen.read = seen.read.map(|t| t - after);
    looker.window(w, false, Depth::Fields, changed, &Cadence::at(AppsPace::Mains).unwrap());
    let seen = &looker.seen[&w.id];
    let places = (0..seen.docs.len()).map(|k| seen.lines.iter().filter(|s| s.id.starts_with(&format!("d{k}"))).count()).collect();
    (places, seen.docs.iter().any(|d| d.text.lines.due))
}

/// How often its app didn't answer in time, and how many reads failed at all.
fn struck(looker: &Looker, w: &AppWindow) -> (u32, u32) {
    (looker.apps[&w.pid].strikes, looker.stats.failures)
}

#[test]
fn a_slow_text_view_is_read_whole_over_a_few_turns() {
    let (_answering, views, mut looker, w) = window_with(vec![View { lines: 60, slow: Duration::from_millis(2), ..QUICK }]);
    let mut turns = vec![next(&mut looker, &w, SOON, false)];
    while turns.last().unwrap().1 {
        assert!(turns.len() < 60, "{turns:?}");
        turns.push(next(&mut looker, &w, SOON, false));
    }
    assert!(turns.len() > 1, "sixty times two milliseconds in one turn");
    assert!(turns[0].0[0] > 0 && turns.windows(2).all(|t| t[0].0 <= t[1].0), "{turns:?}");
    assert_eq!(turns.last().unwrap().0, [30]);
    assert_eq!((struck(&looker, &w), views.borrow()[0].asked), ((0, 0), 60));
    // Nothing changed: a glance says so.
    assert_eq!(next(&mut looker, &w, LATER, false), (vec![30], false));
    assert_eq!(views.borrow()[0].asked, 60);
    // Somebody types all the while: it is read again and again, and each round comes to its end. The places stay.
    // (How many turns a round takes is up to how fast this computer is.)
    let mut turns = 0;
    while turns < 12 || views.borrow()[0].whole < 2 {
        assert!(turns < 200, "the second round never ends");
        assert_eq!(next(&mut looker, &w, SOON, true).0, [30]);
        turns += 1;
    }
    // It scrolls in the middle of a round: what was known of it is gone, and only what was read since counts.
    while !looker.seen[&w.id].docs[0].text.lines.pending() {
        next(&mut looker, &w, SOON, true);
    }
    views.borrow_mut()[0].top = 7;
    let mut turn = next(&mut looker, &w, SOON, false);
    assert!((1..30).contains(&turn.0[0]), "{turn:?}");
    assert!(looker.seen[&w.id].lines.iter().all(|s| s.id.starts_with("d0g1")));
    while turn.1 {
        turn = next(&mut looker, &w, SOON, false);
    }
    assert_eq!((turn.0, struck(&looker, &w)), (vec![30], (0, 0)));
}

#[test]
fn a_line_an_app_cannot_tell_of_is_passed_over() {
    let (_answering, views, mut looker, w) = window_with(vec![View { fails: Some((4, AXError::IllegalArgument)), ..QUICK }]);
    assert_eq!(next(&mut looker, &w, SOON, false), (vec![4], false));
    assert_eq!((struck(&looker, &w), views.borrow()[0].asked), ((0, 0), 10));
    assert!(looker.seen[&w.id].looked.is_some());
}

#[test]
fn a_text_view_that_never_tells_what_shows_does_not_have_its_window_looked_at_all_the_time() {
    let (_answering, views, mut looker, w) = window_with(vec![View { fails: Some((WHAT_SHOWS, AXError::AttributeUnsupported)), ..QUICK }]);
    for turn in 1..4 {
        assert_eq!(next(&mut looker, &w, LATER, false), (vec![0], false));
        assert_eq!((struck(&looker, &w), looker.seen[&w.id].looked.is_some()), ((0, turn), true));
    }
    // Once it does, its lines are there. When that one goes away, the window is looked at soon for what is there now.
    views.borrow_mut()[0].fails = None;
    assert_eq!(next(&mut looker, &w, LATER, false), (vec![5], false));
    views.borrow_mut()[0].fails = Some((WHAT_SHOWS, AXError::InvalidUIElement));
    assert_eq!(next(&mut looker, &w, LATER, false), (vec![0], false));
    assert!(looker.seen[&w.id].looked.is_none());
}

#[test]
fn a_slow_text_view_leaves_the_other_its_turn() {
    let (_answering, views, mut looker, w) = window_with(vec![View { lines: 60, slow: Duration::from_millis(10), ..QUICK }, QUICK]);
    let mut turn = next(&mut looker, &w, SOON, false);
    // (What is under the last line isn't known yet, so a line alone has no place. On a busy computer the first one can take all of the turn.)
    let read = views.borrow()[0].asked;
    assert!((turn.0[0] > 0) == (read > 1) && turn.0[1] == 0 && turn.1, "{read} lines: {turn:?}");
    let mut before = turn.0;
    for turns in 1.. {
        turn = next(&mut looker, &w, SOON, false);
        assert!(turn.0[0] >= before[0] && turn.0[1] == 5, "{before:?} {turn:?}");
        before = turn.0;
        if !turn.1 {
            break;
        }
        assert!(turns < 60);
    }
    assert_eq!((before, struck(&looker, &w)), (vec![30, 5], (0, 0)));
    // Both are read once more, and all places stay meanwhile.
    for k in 0..30 {
        turn = next(&mut looker, &w, SOON, k == 0);
        assert_eq!(turn.0, [30, 5]);
    }
}

#[test]
fn an_app_that_does_not_answer_for_a_line_is_left_alone_for_a_while() {
    let (_answering, views, mut looker, w) = window_with(vec![QUICK, QUICK]);
    assert_eq!(next(&mut looker, &w, SOON, false), (vec![5, 5], false));
    // One scrolled two lines on, and the app doesn't answer for the fourth that shows now. The other isn't even looked at.
    let scrolled = View { top: 2, fails: Some((5, AXError::CannotComplete)), asked: 10, ..QUICK };
    views.borrow_mut()[0] = scrolled;
    assert_eq!(next(&mut looker, &w, LATER, false), (vec![0, 0], false));
    assert_eq!((struck(&looker, &w), views.borrow()[0].asked, views.borrow()[1].asked), ((1, 1), 14, 10));
    next(&mut looker, &w, LATER, true);
    assert_eq!((views.borrow()[0].asked, views.borrow()[1].asked), (14, 10));
    // Then both are read from the top, although nothing in them changed.
    views.borrow_mut()[0].fails = None;
    looker.apps.get_mut(&w.pid).unwrap().rest_until = None;
    assert_eq!(next(&mut looker, &w, LATER, false), (vec![5, 5], false));
    assert_eq!((views.borrow()[0].asked, views.borrow()[1].asked), (24, 20));
}
