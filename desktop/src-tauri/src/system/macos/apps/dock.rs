//! The Dock's icons: a spot on top of each app, folder, document and the Bin while the Dock
//! shows. The Dock's application element has one list (`AXList`) of items (`AXDockItem`, the
//! kind in the subrole), each as tall as the Dock's row and as wide as its icon's place.
//!
//! Whether it shows comes from the list's frame alone (one call): a Dock that hides itself sits
//! just outside the screen and slides in over about 0.3 s, its items in step. While the frame
//! changes from one look to the next, or stands still halfway, it is sliding. How often it is looked at: `Pace`.
//! The items are read once it holds still, again when the Dock says items came or went (`AXCreated`,
//! `AXUIElementDestroyed`) or its list changed size, and kept relative to the list, so their spots go along with it,
//! also while it slides.

use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::{Cadence, MIN_SPAN, WEIGHT_TASKBAR_ICONS};
use super::super::super::{hides_into, AppsPace, Edge, Hold, Monitor, On, Rect, Slide, Spot, SpotKind, Taskbar};
use super::ax::{self, Application, Element, Name};
use super::observe::{Heard, Observer};

/// The Dock's own bundle id and name: its spots' program.
pub(super) const BUNDLE: &str = "com.apple.dock";
const NAME: &str = "Dock";

/// Item kinds that are icons. Separators and minimized windows (a window's picture) are not.
const ICONS: [&str; 5] = ["AXApplicationDockItem", "AXFolderDockItem", "AXTrashDockItem", "AXDocumentDockItem", "AXURLDockItem"];

/// macOS 26 draws every app icon as a rounded square on Apple's grid: the picture starts this
/// far into its square (100 of 1024) on each side.
const ICON_MARGIN: f64 = 100.0 / 1024.0;

/// How much lower a Dock along the bottom is drawn than its list says, from macOS 26 on (`drawn`).
const LOWER: i32 = 6;

/// How often the frame of a Dock that hides itself is looked at while it is away and the pointer isn't near it, at
/// the pace of the mains (twice as long on battery, three times with energy saver).
const IDLE: Duration = Duration::from_secs(1);
/// This far beyond the strip where the Dock lies the pointer is near it, and this close to the screen's edge at that, in points.
const NEAR: i32 = 40;
const AT_EDGE: i32 = 3;
/// The Dock comes or goes within this time after the pointer came closer or went away, or it doesn't.
const EXPECTED: Duration = Duration::from_millis(700);
/// A Dock that hasn't stood still for this long doesn't come or go: it is looked at as often as one that is away.
const STUCK: Duration = Duration::from_secs(3);
/// A Dock that stands still with no more than this on a screen is hidden: it may keep a few points there.
const PEEKS: i32 = 8;

/// What the Dock does now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Shows {
    /// Away: outside every screen, or next to nothing of it on one.
    Hidden,
    /// Moved since the last look, or halfway: showing or hiding. Its frame, if any of it is on a screen.
    Sliding(Option<Rect>),
    /// On a screen and still, at this frame.
    Shown(Rect),
}

/// The screens the Dock can be seen on with its list there: not one it only hides into, beside its own.
pub(super) fn screens_of(bar: &Taskbar, list: Rect, monitors: &[Monitor]) -> Vec<Rect> {
    let there = Taskbar { bounds: list, ..bar.clone() };
    monitors.iter().map(|m| m.bounds).filter(|m| !hides_into(&there, m)).collect()
}

/// Whether the Dock shows, from its list's frame now and at the last look (`screens`: `screens_of`).
pub(super) fn shows(last: Option<Rect>, now: Rect, screens: &[Rect]) -> Shows {
    if last != Some(now) {
        Shows::Sliding(screens.iter().any(|s| s.intersect(&now).is_some()).then_some(now))
    } else if !now.is_empty() && screens.iter().any(|s| s.contains(&now)) {
        Shows::Shown(now)
    } else if screens.iter().filter_map(|s| s.intersect(&now)).any(|on| on.width().min(on.height()) > PEEKS) {
        // (It turns round on its way: two looks can find it at the same place then.)
        Shows::Sliding(Some(now))
    } else {
        Shows::Hidden
    }
}

/// Where the pointer is, for a Dock that hides itself: the closer to its side of the screen, the sooner it may come.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(super) enum Pointer {
    #[default]
    Away,
    /// A little outside the strip where the Dock lies when it shows.
    Near,
    /// In that strip.
    Over,
    /// At the very edge of the screen, which brings it out.
    Edge,
}

/// Where the pointer is. A Dock that hides itself comes to the screen the pointer is on, so its side of any of them counts,
/// whichever it is reported on.
pub(super) fn pointer(bar: &Taskbar, monitors: &[Monitor], (x, y): (i32, i32)) -> Pointer {
    let Some(on) = monitors.iter().map(|m| m.bounds).find(|b| bar.auto_hide && b.contains_point(x, y)) else { return Pointer::Away };
    let (b, shows) = (&bar.bounds, bar.bounds.intersect(&on).is_some() && !hides_into(bar, &on));
    // How far in from the edge it is, how thick the Dock is, and how far in that reaches.
    let (depth, thick, reach) = match bar.edge {
        Edge::Left => (x - on.left, b.width(), b.right - on.left),
        Edge::Right => (on.right - 1 - x, b.width(), on.right - b.left),
        Edge::Top | Edge::Bottom => (on.bottom - 1 - y, b.height(), on.bottom - b.top),
    };
    let reach = if shows { thick.max(reach) } else { thick };
    if depth < AT_EDGE {
        Pointer::Edge
    } else if depth < reach {
        Pointer::Over
    } else if depth < reach + NEAR {
        Pointer::Near
    } else {
        Pointer::Away
    }
}

/// When the Dock is looked at, and what waits until it was (pure, for the tests).
#[derive(Default)]
pub(super) struct Pace {
    pub pointer: Pointer,
    sliding: Option<Instant>,
    /// It has been on its way for longer than any Dock is (`STUCK`).
    stuck: bool,
    /// When what takes long began to wait for it (`expects`).
    waits: Option<Instant>,
}

impl Pace {
    pub fn pointer_at(&mut self, pointer: Pointer, now: Instant) {
        if std::mem::replace(&mut self.pointer, pointer) != pointer && self.waits.is_none_or(|t| now.saturating_duration_since(t) >= EXPECTED * 2) {
            self.waits = Some(now);
        }
    }

    /// How often its frame is looked at; zero: with every pass, and these come faster then. One that stays up (`hides`
    /// false) changes only when items come or go, which it says. One that hides itself comes and goes with the pointer:
    /// while that is near, and until the Dock is away again, every pass sees where it is, also on battery. Else now and
    /// then, for what makes it come without the pointer (a key, Mission Control, an app that wants something). One that never
    /// stands still or lies half outside the screen isn't on its way for ever: that often, too, after a while (`expects`).
    pub fn every(&self, state: Shows, hides: bool, pace: AppsPace, cadence: &Cadence) -> Duration {
        match state {
            Shows::Sliding(_) if self.stuck && self.pointer == Pointer::Away => IDLE * pace.factor(),
            Shows::Sliding(_) => Duration::ZERO,
            _ if !hides => cadence.taskbar,
            Shows::Shown(_) => Duration::ZERO,
            Shows::Hidden if self.pointer != Pointer::Away => Duration::ZERO,
            Shows::Hidden => IDLE * pace.factor(),
        }
    }

    /// Whether what takes long in other apps (a page, a window's walk) waits: the Dock slides, or may be about to, as the
    /// pointer just came closer or went away. Never for long, and then not again for as long: neither a pointer that rests
    /// there holds anything up, nor one that comes and goes all the time.
    pub fn expects(&mut self, state: Shows, hides: bool, now: Instant) -> bool {
        if matches!(state, Shows::Sliding(_)) {
            let slides = now.saturating_duration_since(*self.sliding.get_or_insert(now));
            self.stuck = slides >= STUCK;
            return hides && slides < EXPECTED;
        }
        (self.sliding, self.stuck) = (None, false);
        hides && self.waits.is_some_and(|t| now.saturating_duration_since(t) < EXPECTED)
    }
}

pub(super) struct Dock {
    pub pid: u32,
    app: Application,
    list: Option<Element>,
    observer: Option<Observer>,
    /// The list's frame at the last look.
    frame: Option<Rect>,
    pub state: Shows,
    /// Icons relative to the list's top-left (id, frame), and the list's size when read.
    items: Vec<(u64, Rect)>,
    items_size: Option<(i32, i32)>,
    stale: bool,
    pub looked: Option<Instant>,
    /// How many looks there were, and how far above its screen's bottom edge the list ended when it was last all out.
    looks: u32,
    above_edge: Option<i32>,
    /// The last look, if it found the Dock on its way and where that ends is known (`out` as the list says).
    slide: Option<Slide>,
}

impl Dock {
    pub fn new(pid: u32) -> Dock {
        Dock {
            pid,
            app: Application::new(pid),
            list: None,
            observer: None,
            frame: None,
            state: Shows::Hidden,
            items: Vec::new(),
            items_size: None,
            stale: true,
            looked: None,
            looks: 0,
            above_edge: None,
            slide: None,
        }
    }

    /// The list's frame at the last look, also outside every screen.
    #[cfg(test)]
    pub fn frame(&self) -> Option<Rect> {
        self.frame
    }

    /// Hears what the Dock says (while it is observed).
    pub fn observe(&mut self) {
        if self.observer.is_none() {
            self.observer = Observer::new(self.pid, &self.app, &[Heard::Items, Heard::Shown]);
        }
    }

    /// Stops hearing it (nothing is looked at for a while).
    pub fn unobserve(&mut self) {
        self.observer = None;
    }

    /// Items came or went: read them again when it next shows.
    pub fn items_changed(&mut self) {
        self.stale = true;
    }

    pub fn missing(&mut self) -> Shows {
        (self.frame, self.above_edge, self.slide, self.state) = (None, None, None, Shows::Hidden);
        self.state
    }

    /// Looks at the list's frame (and reads the items when they are needed): whether it shows.
    pub fn look(&mut self, bar: &Taskbar, monitors: &[Monitor]) -> Result<Shows, AXError> {
        self.looked = Some(Instant::now());
        if self.list.is_none() {
            self.list = self.app.children()?.into_iter().find(|k| {
                ax::attr(k, Name::Role).is_ok_and(|r| ax::string(Some(&r)) == "AXList")
            });
        }
        let Some(list) = self.list.clone() else { return Ok(self.missing()) };
        let frame = match ax::attrs(&list, &[Name::Position, Name::Size]) {
            Ok(v) => ax::frame(v[0].as_deref(), v[1].as_deref()),
            Err(e) => {
                // The list went away (the Dock restarted): found again next time.
                self.list = None;
                return Err(e);
            }
        };
        let Some(frame) = frame else { return Ok(self.missing()) };
        self.saw(frame, &screens_of(bar, frame, monitors), Instant::now());
        let size = (frame.width(), frame.height());
        if matches!(self.state, Shows::Shown(_)) && (self.stale || self.items_size != Some(size)) {
            self.read_items(&list, &frame)?;
            self.items_size = Some(size);
            self.stale = false;
        }
        Ok(self.state)
    }

    /// Its list was at this frame then, on these screens (`screens_of`).
    fn saw(&mut self, frame: Rect, screens: &[Rect], seen: Instant) {
        self.state = shows(self.frame, frame, screens);
        self.frame = Some(frame);
        self.looks = self.looks.wrapping_add(1);
        let bottom = screens.iter().find(|s| s.intersect(&frame).is_some()).map(|s| s.bottom);
        if let Shows::Shown(list) = self.state {
            self.above_edge = bottom.map(|b| b - list.bottom);
        }
        // (By where it ends, not by where it begins: one that magnifies its icons is higher as long as the pointer is on it.)
        let out = bottom.zip(self.above_edge).map(|(b, above)| b - above - frame.height());
        self.slide = out.filter(|_| matches!(self.state, Shows::Sliding(Some(_)))).map(|out| Slide { seen, look: self.looks, out });
    }

    /// The last look at one along the bottom that hides itself, while it is on its way and was all out before.
    pub fn slide(&self, bar: &Taskbar) -> Option<Slide> {
        let along = bar.auto_hide && bar.edge == Edge::Bottom;
        self.slide.filter(|_| along).map(|s| Slide { out: s.out + if self.lower(bar) { LOWER } else { 0 }, ..s })
    }

    /// Whether it is drawn lower than its list says (`drawn`).
    fn lower(&self, bar: &Taskbar) -> bool {
        bar.edge == Edge::Bottom && objc2::available!(macos = 26.0)
    }

    /// The items' kinds and frames, relative to the list (one call for the list, one per item).
    fn read_items(&mut self, list: &Element, frame: &Rect) -> Result<(), AXError> {
        let kids = ax::attr(list, Name::Children)?;
        let mut items = Vec::new();
        for item in ax::elements(Some(&kids)) {
            let Ok(v) = ax::attrs(&item, &[Name::Subrole, Name::Position, Name::Size]) else { continue };
            if !ICONS.contains(&ax::string(v[0].as_deref()).as_str()) {
                continue;
            }
            let Some(r) = ax::frame(v[1].as_deref(), v[2].as_deref()) else { continue };
            items.push((ax::hash(&item), Rect::new(r.left - frame.left, r.top - frame.top, r.right - frame.left, r.bottom - frame.top)));
        }
        self.items = items;
        Ok(())
    }

    /// The Dock as it is drawn, while it shows or slides: where it is, and its icons' spots (`s`: points per pixel of a
    /// companion at the default size); `on` is set by whoever places them.
    pub fn found(&self, bar: &Taskbar, s: f64) -> Option<(Rect, Vec<Spot>)> {
        self.placed(self.lower(bar), s)
    }

    /// The same, `lower` than its list says or right where that is.
    pub(super) fn placed(&self, lower: bool, s: f64) -> Option<(Rect, Vec<Spot>)> {
        let (Shows::Shown(list) | Shows::Sliding(Some(list))) = self.state else { return None };
        let (glass, row) = if lower { drawn(&list) } else { (list, list) };
        let spots = self.items_size.map(|size| icon_spots(&items_in(&self.items, size, &row), &row, s));
        Some((glass, spots.unwrap_or_default()))
    }
}

/// Where a Dock along the bottom is drawn whose list says it is there: its glass, and the list with its row of icons.
/// Accessibility tells of it that it is higher up than it shows. Measured on macOS 26 with Docks of three sizes, one that
/// hides itself and one that stays up: the glass began 5 to 6 lower and ended 4 to 5 lower, was up to 2.5 narrower on either
/// side, and the icons' tops were 5 to 6 lower. For one at a side of the screen nothing is measured, so there it is taken to be
/// drawn where the list says, and before macOS 26, which draws another Dock. (`live_dock_as_drawn` in drawn.rs measures both
/// along the bottom.)
fn drawn(list: &Rect) -> (Rect, Rect) {
    (
        Rect::new(list.left + 2, list.top + LOWER, list.right - 2, list.bottom + LOWER - 2),
        Rect::new(list.left, list.top + LOWER, list.right, list.bottom + LOWER),
    )
}

/// The items (relative to the list, as they were read when that had this size) in the list as it is now. One that grew or
/// shrank since (the pointer over a Dock that magnifies its icons) takes them along evenly, until it is still and they are
/// read again.
fn items_in(items: &[(u64, Rect)], (width, height): (i32, i32), list: &Rect) -> Vec<(u64, Rect)> {
    let to = |v: i32, now: i32, was: i32| if now == was { v } else { (v as f64 * now as f64 / was.max(1) as f64).round() as i32 };
    let (x, y) = (|v| list.left + to(v, list.width(), width), |v| list.top + to(v, list.height(), height));
    items.iter().map(|(id, r)| (*id, Rect::new(x(r.left), y(r.top), x(r.right), y(r.bottom)))).collect()
}

/// Where an item's picture is: a square as wide as the item's place (the Dock shrinks its icons
/// to fit), centred in it, and the picture inside that square on Apple's grid.
pub(super) fn picture(item: &Rect) -> Rect {
    let side = item.width().min(item.height()) as f64;
    let left = item.left as f64 + (item.width() as f64 - side) / 2.0;
    let top = item.top as f64 + (item.height() as f64 - side) / 2.0;
    let m = side * ICON_MARGIN;
    Rect::new((left + m).round() as i32, (top + m).round() as i32, (left + side - m).round() as i32, (top + side - m).round() as i32)
}

/// A spot on top of each icon. A row's icons stand side by side at one height, so a companion
/// standing on one may reach over its neighbours' tops: its span is centred on the icon, at least
/// as wide as a companion needs, and kept within the row. In a column (a Dock at the side) only
/// an icon with room above it (the first) has one.
pub(super) fn icon_spots(items: &[(u64, Rect)], list: &Rect, s: f64) -> Vec<Spot> {
    let pictures: Vec<(u64, Rect)> = items.iter().map(|(id, r)| (*id, picture(r))).collect();
    let column = list.height() > list.width();
    let (Some(first), Some(last)) = (pictures.iter().map(|(_, p)| p.left).min(), pictures.iter().map(|(_, p)| p.right).max()) else {
        return Vec::new();
    };
    let span = MIN_SPAN * s;
    let weight = (WEIGHT_TASKBAR_ICONS / pictures.len() as f64).min(1.0);
    let mut out = Vec::new();
    for (k, (id, p)) in pictures.iter().enumerate() {
        if column && k > 0 {
            continue;
        }
        let width = (p.width() as f64).max(span);
        let mid = (p.left + p.right) as f64 / 2.0;
        let (mut x1, mut x2) = (mid - width / 2.0, mid + width / 2.0);
        if !column && (last - first) as f64 >= width {
            // Within the row: shifted in at its ends.
            let shift = (first as f64 - x1).max(0.0) - (x2 - last as f64).max(0.0);
            x1 += shift;
            x2 += shift;
        }
        out.push(Spot {
            id: format!("dock{id:x}"),
            on: On::Desktop, // the Dock's taskbar, set when placed
            kind: SpotKind::Edge,
            x1: x1.round() as i32,
            x2: x2.round() as i32,
            y: p.top,
            room: None,
            bar: None,
            line: None,
            at_left: false,
            stand_only: false,
            by_hand: false,
            hold: Hold::No,
            weight,
            app: BUNDLE.to_string(),
            app_name: NAME.to_string(),
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect::new(0, 0, 1512, 982);

    #[test]
    fn a_dock_that_hides_itself_shows_once_it_holds_still() {
        // As macOS 26 does it: hidden its list sits right below the
        // screen; it slides in over a few frames and then holds still.
        let hidden = Rect::new(200, 982, 1300, 1042);
        assert_eq!(shows(Some(hidden), hidden, &[SCREEN]), Shows::Hidden);
        let steps = [Rect::new(200, 950, 1300, 1010), Rect::new(200, 920, 1300, 980), Rect::new(200, 915, 1300, 975)];
        assert_eq!(shows(Some(hidden), steps[0], &[SCREEN]), Shows::Sliding(Some(steps[0])));
        assert_eq!(shows(Some(steps[1]), steps[2], &[SCREEN]), Shows::Sliding(Some(steps[2])));
        assert_eq!(shows(Some(steps[0]), hidden, &[SCREEN]), Shows::Sliding(None));
        assert_eq!(shows(Some(steps[2]), steps[2], &[SCREEN]), Shows::Shown(steps[2]));
        // The first look can't tell yet.
        assert_eq!(shows(None, steps[2], &[SCREEN]), Shows::Sliding(Some(steps[2])));
    }

    fn monitor(id: &str, bounds: Rect) -> Monitor {
        Monitor { id: id.into(), primary: id == "display:1", bounds, work: bounds, scale: 1.0, dpr: 2.0, cutouts: Vec::new() }
    }

    fn bar(bounds: Rect, edge: Edge) -> Taskbar {
        Taskbar { id: 1, monitor: "display:1".into(), bounds, edge, auto_hide: true, z: 9, slide: None }
    }

    /// Hidden, its list lies on the screen beside its own, on that side: whole, or with only a part of it.
    #[test]
    fn a_dock_that_hides_into_the_screen_beside_its_own_is_hidden_and_isnt_near_everywhere_there() {
        let list = Rect::new(200, 984, 1300, 1044);
        for below in [Rect::new(0, 982, 1920, 2062), Rect::new(900, 982, 2820, 2062)] {
            let screens = [monitor("display:1", SCREEN), monitor("display:2", below)];
            let bar = bar(list, Edge::Bottom);
            assert_eq!(shows(Some(list), list, &screens_of(&bar, list, &screens)), Shows::Hidden, "{below:?}");
            // As it comes, and on that screen itself.
            let out = Rect::new(200, 915, 1300, 975);
            assert_eq!(shows(Some(out), out, &screens_of(&bar, out, &screens)), Shows::Shown(out));
            let there = Rect::new(1000, 1995, 1900, 2055);
            assert_eq!(shows(Some(there), there, &screens_of(&bar, there, &screens)), Shows::Shown(there));
            // The pointer up on that screen brings nothing out, at its lower edge it does.
            assert_eq!((pointer(&bar, &screens, (1200, 1100)), pointer(&bar, &screens, (1200, 1700))), (Pointer::Away, Pointer::Away));
            assert_eq!(pointer(&bar, &screens, (1200, 2061)), Pointer::Edge);
        }
        for (edge, beside, list, far) in [
            (Edge::Left, Rect::new(-1920, 0, 0, 1080), Rect::new(-62, 200, -2, 800), (-900, 500)),
            (Edge::Right, Rect::new(1512, 0, 3432, 1080), Rect::new(1514, 200, 1574, 800), (2500, 500)),
        ] {
            let (screens, bar) = ([monitor("display:1", SCREEN), monitor("display:2", beside)], bar(list, edge));
            assert_eq!(shows(Some(list), list, &screens_of(&bar, list, &screens)), Shows::Hidden, "{edge:?}");
            assert_eq!(pointer(&bar, &screens, far), Pointer::Away, "{edge:?}");
        }
    }

    #[test]
    fn only_a_dock_along_the_bottom_is_drawn_lower_than_its_list() {
        let list = Rect::new(36, 915, 1476, 972);
        let dock = with_icons(Shows::Shown(list));
        assert_eq!((dock.placed(true, 1.0).unwrap().0.top, dock.placed(false, 1.0).unwrap().0), (921, list));
        // At a side of the screen: as the list says, on every macOS.
        assert_eq!(dock.found(&bar(list, Edge::Left), 1.0).unwrap().0, list);
        // One that stays up like one that hides itself.
        let (hides, stays) = (bar(list, Edge::Bottom), Taskbar { auto_hide: false, ..bar(list, Edge::Bottom) });
        assert_eq!(dock.found(&hides, 1.0).unwrap().0, dock.found(&stays, 1.0).unwrap().0);
    }

    /// A Dock that hides itself, 50 points high with 10 below it: `out` says how much of its way it has come (0 to 1).
    fn at(out: f64) -> Rect {
        let top = 982 - (60.0 * out.clamp(0.0, 1.0)).round() as i32;
        Rect::new(200, top, 1300, top + 50)
    }

    /// What the finder sees of such a Dock, in ms: when it looked, when the page was told, and what it saw. Its thread's
    /// passes begin `first` ms after the beginning and are as far apart as `Looker::tick` has them; the pointer comes from
    /// the watcher every 50 ms, which also takes a frame to tell the page of a pass. `page`: a page that changes all
    /// the time is read once a second for 200 ms, unless that waits.
    fn seen(first: u64, until: u64, (pace, page): (AppsPace, bool), out: impl Fn(u64) -> f64, at_ms: impl Fn(u64) -> (i32, i32)) -> Vec<(u64, u64, Shows)> {
        let (cadence, start) = (Cadence::at(pace).unwrap(), Instant::now());
        let (bar, screens) = (bar(Rect::new(0, 982, 1512, 1042), Edge::Bottom), [monitor("display:1", SCREEN)]);
        let (mut dock, mut told, mut looks) = (Pace::default(), Pointer::Away, Vec::<(u64, u64, Shows)>::new());
        let (mut state, mut frame, mut next, mut busy_until, mut read) = (Shows::Hidden, Some(at(0.0)), first, 0, 0);
        for now in 0..until {
            if now % 50 == 0 {
                let is = pointer(&bar, &screens, at_ms(now));
                if std::mem::replace(&mut told, is) != is {
                    next = now.max(next.saturating_sub(50)); // (woken: 50 ms after the last pass at the soonest)
                }
            }
            if now < next || now < busy_until {
                continue;
            }
            let at_now = start + Duration::from_millis(now);
            dock.pointer_at(told, at_now);
            let every = |state| dock.every(state, true, pace, &cadence).as_millis() as u64;
            let looked = looks.last().is_none_or(|(last, ..)| now >= last + every(state));
            if looked {
                state = shows(frame, at(out(now)), &[SCREEN]);
                frame = Some(at(out(now)));
            }
            let reads = page && now >= read + 1000 && !dock.expects(state, true, at_now);
            (read, busy_until) = if reads { (now, now + 200) } else { (read, now) };
            if looked {
                looks.push((now, busy_until + 17, state));
            }
            next = now + if dock.every(state, true, pace, &cadence).is_zero() { 50 } else { 100 };
        }
        looks
    }

    #[test]
    fn a_dock_that_the_pointer_brings_out_and_sends_away_is_told_of_at_once_also_while_a_page_is_read() {
        // The pointer comes down to the screen's edge at 3.02 s and leaves the Dock at 6.52 s; the Dock follows a fifth of a second later and slides for 0.3 s.
        let (comes, goes) = (3220, 6720);
        let out = |t: u64| ((t as f64 - comes as f64) / 300.0).clamp(0.0, 1.0) - ((t as f64 - goes as f64) / 300.0).clamp(0.0, 1.0);
        let pointer = |t: u64| if (3020..6520).contains(&t) { (700, 981) } else { (700, 400) };
        for how in [(AppsPace::Mains, false), (AppsPace::Mains, true), (AppsPace::Battery, true), (AppsPace::Saver, true)] {
            for first in (0..1000).step_by(37) {
                let looks = seen(first, 9000, how, out, pointer);
                let late = |from: u64, what: fn(Shows) -> bool| looks.iter().find(|(t, _, s)| *t >= from && what(*s)).unwrap().1 - from;
                // (In its first moments it has moved by less than a point.)
                let slides = |s| matches!(s, Shows::Sliding(Some(_)));
                assert!(late(comes + 3, slides) <= 120, "{how:?}, it comes: {} ms late", late(comes + 3, slides));
                assert!(late(goes + 3, slides) <= 120, "{how:?}, it goes: {} ms late", late(goes + 3, slides));
                assert!(late(goes + 300, |s| matches!(s, Shows::Sliding(None) | Shows::Hidden)) <= 120, "{how:?}, it is gone");
                assert!(looks.iter().any(|(_, _, s)| *s == Shows::Shown(at(1.0))));
            }
        }
    }

    #[test]
    fn a_dock_is_looked_at_once_a_second_while_the_pointer_is_elsewhere() {
        for (pointer, pace, most) in [((700, 400), AppsPace::Mains, 10), ((0, 300), AppsPace::Mains, 10), ((700, 400), AppsPace::Battery, 5)] {
            assert!(seen(0, 10_000, (pace, false), |_| 0.0, |_| pointer).len() <= most, "{pointer:?} {pace:?}");
        }
        // It comes without the pointer, by a key: noticed within a second, and from then on every look sees where it is.
        let out = |t: u64| (t as f64 - 3300.0) / 300.0;
        let looks = seen(0, 6000, (AppsPace::Mains, false), out, |_| (700, 400));
        let from = looks.iter().position(|(t, ..)| *t > 3300).unwrap();
        assert!(looks[from].0 <= 4300);
        assert!(looks[from..].windows(2).all(|w| w[1].0 - w[0].0 == 50));
    }

    #[test]
    fn a_dock_that_turns_round_halfway_is_there_all_the_way() {
        // Out at 1.0 s, back from 1.3 s on, before it was all there: it stands still for a moment as it turns.
        let out = |t: u64| match t {
            0..1000 => 0.0,
            1000..1200 => (t - 1000) as f64 / 300.0,
            1200..1300 => 200.0 / 300.0,
            _ => (200.0 - (t as f64 - 1300.0)).max(0.0) / 300.0,
        };
        let looks = seen(0, 3000, (AppsPace::Mains, true), out, |t| if (900..1200).contains(&t) { (700, 981) } else { (700, 940) });
        let halfway: Vec<_> = looks.iter().filter(|(t, ..)| (1100..1450).contains(t)).collect();
        assert!(halfway.windows(2).any(|w| w[0].2 == w[1].2), "two looks found it at the same place");
        assert!(halfway.iter().all(|(_, _, s)| matches!(s, Shows::Sliding(Some(_)))), "{halfway:?}");
        assert!(matches!(looks.last().unwrap().2, Shows::Hidden));
        // One that keeps a few points of the screen is hidden all the same.
        let peeks = Rect::new(200, 978, 1300, 1028);
        assert_eq!(shows(Some(peeks), peeks, &[SCREEN]), Shows::Hidden);
    }

    #[test]
    fn a_dock_that_never_stands_still_is_looked_at_less_often_after_a_while() {
        let (mut dock, t, cadence) = (Pace::default(), Instant::now(), Cadence::at(AppsPace::Battery).unwrap());
        let slides = Shows::Sliding(Some(SCREEN));
        for hides in [true, false] {
            let mut every = |ms, state| {
                dock.expects(state, hides, t + Duration::from_millis(ms));
                dock.every(state, hides, AppsPace::Battery, &cadence)
            };
            assert_eq!([0, 1000, 2900].map(|ms| every(ms, slides)), [Duration::ZERO; 3]);
            assert_eq!([3000, 60_000].map(|ms| every(ms, slides)), [IDLE * 2; 2]);
            // It stood still, and goes on its way again.
            every(61_000, Shows::Shown(SCREEN));
            assert_eq!(every(62_000, slides), Duration::ZERO);
            every(62_500, Shows::Hidden);
        }
        // With the pointer near it every pass counts all the same.
        dock.expects(slides, true, t);
        dock.expects(slides, true, t + STUCK);
        dock.pointer_at(Pointer::Near, t + STUCK);
        assert_eq!(dock.every(slides, true, AppsPace::Battery, &cadence), Duration::ZERO);
    }

    #[test]
    fn what_takes_long_waits_only_while_the_dock_may_move() {
        let (mut dock, t) = (Pace::default(), Instant::now());
        let after = |ms| t + Duration::from_millis(ms);
        assert!(!dock.expects(Shows::Hidden, true, t));
        dock.pointer_at(Pointer::Edge, t);
        dock.pointer_at(Pointer::Edge, after(600));
        assert!(dock.expects(Shows::Hidden, true, after(600)) && !dock.expects(Shows::Hidden, true, after(800)), "a pointer that rests there holds nothing up");
        assert!(dock.expects(Shows::Sliding(Some(SCREEN)), true, after(5000)) && !dock.expects(Shows::Shown(SCREEN), true, after(5000)));
        dock.pointer_at(Pointer::Near, after(6000));
        assert!(dock.expects(Shows::Shown(SCREEN), true, after(6100)), "it goes away now");
        assert!(!dock.expects(Shows::Shown(SCREEN), false, after(6100)), "one that stays up");
        // Over a border and back twice a second, for a minute: held up for half of that at most.
        let held = (0..1200).filter(|k| {
            let now = after(10_000 + k * 50);
            dock.pointer_at(if k / 5 % 2 == 0 { Pointer::Near } else { Pointer::Over }, now);
            dock.expects(Shows::Hidden, true, now)
        });
        assert!(held.count() <= 600);
    }

    #[test]
    fn where_the_pointer_is_for_a_dock_goes_by_its_side_of_the_screen_it_is_on() {
        let screen = |id: &str, bounds| Monitor { id: id.into(), primary: id == "1", bounds, work: bounds, scale: 1.0, dpr: 1.0, cutouts: Vec::new() };
        let screens = [screen("1", SCREEN), screen("2", Rect::new(1512, -200, 3432, 880))];
        let bar = |edge, bounds, auto_hide| Taskbar { id: 1, monitor: "1".into(), bounds, edge, auto_hide, z: 9, slide: None };
        let is = |bar: &Taskbar, x, y| pointer(bar, &screens, (x, y));
        let below = bar(Edge::Bottom, Rect::new(0, 982, 1512, 1042), true);
        assert_eq!([981, 979, 978, 922, 921, 882, 881].map(|y| is(&below, 700, y)), [Pointer::Edge, Pointer::Edge, Pointer::Over, Pointer::Over, Pointer::Near, Pointer::Near, Pointer::Away]);
        // It comes to the other screen, too, whichever it is reported on.
        assert_eq!([879, 850, 700].map(|y| is(&below, 2000, y)), [Pointer::Edge, Pointer::Over, Pointer::Away]);
        assert_eq!(is(&below, 700, 1200), Pointer::Away, "on no screen");
        // While it shows, it is as far in as it is drawn.
        let out = bar(Edge::Bottom, Rect::new(200, 921, 1300, 973), true);
        assert_eq!([921, 920].map(|y| is(&out, 700, y)), [Pointer::Over, Pointer::Near]);
        assert_eq!(is(&bar(Edge::Bottom, Rect::new(0, 922, 1512, 982), false), 700, 981), Pointer::Away, "one that stays up");
        let left = bar(Edge::Left, Rect::new(-60, 33, 0, 982), true);
        assert_eq!([0, 59, 99, 100].map(|x| is(&left, x, 500)), [Pointer::Edge, Pointer::Over, Pointer::Near, Pointer::Away]);
        assert_eq!(is(&bar(Edge::Right, Rect::new(1512, 33, 1572, 982), true), 1500, 500), Pointer::Over);
    }

    /// A Dock whose list was read with three icons, 40 wide, from its left end.
    fn with_icons(state: Shows) -> Dock {
        let items = (0..3).map(|k| (k as u64, Rect::new(5 + 40 * k, 0, 45 + 40 * k, 50))).collect();
        Dock { state, items, items_size: Some((1100, 50)), ..Dock::new(0) }
    }

    fn hiding() -> Taskbar {
        Taskbar { id: 1, monitor: "display:1".into(), bounds: Rect::new(0, 982, 1512, 1042), edge: Edge::Bottom, auto_hide: true, z: 9, slide: None }
    }

    #[test]
    fn a_stalled_list_releases_the_finder_and_a_missing_frame_clears_the_slide() {
        let mut pace = Pace::default();
        let t = Instant::now();
        let mut dock = with_icons(Shows::Hidden);
        dock.saw(at(1.0), &[SCREEN], t);
        dock.saw(at(1.0), &[SCREEN], t);
        dock.saw(at(0.5), &[SCREEN], t);
        assert!(pace.expects(dock.state, true, t));
        dock.saw(at(0.5), &[SCREEN], t + EXPECTED);
        assert!(!pace.expects(dock.state, true, t + EXPECTED));
        assert!(dock.slide.is_some());
        dock.missing();
        assert!(dock.frame.is_none() && dock.above_edge.is_none() && dock.slide.is_none() && dock.state == Shows::Hidden);
    }

    #[test]
    fn the_icons_go_along_while_the_dock_slides() {
        let tops = |state| {
            let (glass, spots) = with_icons(state).found(&hiding(), 1.0).unwrap();
            (spots.iter().map(|s| (s.id.clone(), s.x1)).collect::<Vec<_>>(), spots[0].y - glass.top, glass.top)
        };
        let (there, off, top) = tops(Shows::Shown(at(1.0)));
        assert_eq!(there.len(), 3);
        for out in [0.9, 0.5, 0.2] {
            let (sliding, down, now) = tops(Shows::Sliding(Some(at(out))));
            assert_eq!((sliding, down), (there.clone(), off), "the same icons, as far below its top");
            assert!(now > top);
        }
        assert!(with_icons(Shows::Hidden).found(&hiding(), 1.0).is_none() && with_icons(Shows::Sliding(None)).found(&hiding(), 1.0).is_none());
    }

    #[test]
    fn each_look_at_a_dock_on_its_way_says_when_it_was_and_where_the_dock_ends_up() {
        let (mut dock, bar, t) = (Dock::new(0), hiding(), Instant::now());
        let lower = if dock.lower(&bar) { LOWER } else { 0 };
        let mut look = |ms: u64, list: Rect| {
            dock.saw(list, &[SCREEN], t + Duration::from_millis(ms));
            dock.slide(&bar).map(|s| (s.seen, s.look, s.out - lower))
        };
        let then = |ms| t + Duration::from_millis(ms);
        // Nobody knows where it ends before it was all out once.
        assert_eq!([look(0, at(0.0)), look(50, at(0.4)), look(100, at(1.0)), look(150, at(1.0))], [None; 4]);
        // Going: every look counts, also one that finds it where it was, until nothing of it is on the screen.
        assert_eq!(look(200, at(0.8)), Some((then(200), 5, 922)));
        assert_eq!(look(250, at(0.8)), Some((then(250), 6, 922)));
        assert_eq!([look(300, at(0.0)), look(350, at(0.0))], [None; 2]);
        // Coming, higher than it was for the pointer on it: it ends as far above the edge, and begins higher.
        assert_eq!(look(400, Rect::new(180, 950, 1320, 1016)), Some((then(400), 9, 906)));
        // One that stays up or lies at a side of the screen has no course that is known.
        dock.saw(at(0.5), &[SCREEN], t);
        for other in [Taskbar { auto_hide: false, ..hiding() }, Taskbar { edge: Edge::Left, ..hiding() }] {
            assert!(dock.slide(&bar).is_some() && dock.slide(&other).is_none());
        }
    }

    #[test]
    fn a_dock_that_grows_under_the_pointer_takes_its_icons_along() {
        let of = |list| with_icons(Shows::Sliding(Some(list))).found(&hiding(), 1.0).unwrap().1;
        let (small, grown) = (of(Rect::new(200, 922, 1300, 972)), of(Rect::new(90, 922, 1410, 972)));
        assert_eq!(small.iter().map(|s| &s.id).collect::<Vec<_>>(), grown.iter().map(|s| &s.id).collect::<Vec<_>>());
        for (a, b) in small.iter().zip(&grown) {
            let mid = |s: &Spot, left: i32, width: i32| ((s.x1 + s.x2) as f64 / 2.0 - left as f64) / width as f64;
            assert!((mid(a, 200, 1100) - mid(b, 90, 1320)).abs() < 0.001, "as far along it as before");
            assert!((a.y - 4..=a.y).contains(&b.y), "a larger icon's top is a little higher: {} and {}", a.y, b.y);
        }
    }

    #[test]
    fn a_dock_along_the_bottom_is_drawn_lower_than_its_list_says() {
        // Docks of two sizes: the list, the glass and the icons' tops as drawn, in points.
        for (list, glass, icons) in [
            (Rect::new(100, 920, 1400, 974), [102.5, 926.0, 1398.0, 978.0], 935.0),
            (Rect::new(100, 920, 1400, 977), [102.5, 926.0, 1398.0, 981.0], 936.0),
        ] {
            let side = if list.height() == 54 { 42 } else { 46 };
            let mut dock = with_icons(Shows::Shown(list));
            (dock.items, dock.items_size) = (vec![(1, Rect::new(10, 0, 10 + side, list.height()))], Some((list.width(), list.height())));
            let (is, spots) = dock.placed(true, 1.0).unwrap();
            for (is, drawn) in [is.left, is.top, is.right, is.bottom].into_iter().zip(glass) {
                assert!((is as f64 - drawn).abs() <= 0.5, "{is} for {drawn}");
            }
            // Whoever stands on an icon touches it: at most a point of its feet is lost in it, and there is no gap.
            assert!((0.0..=1.0).contains(&(spots[0].y as f64 - icons)), "{} for {icons}", spots[0].y);
        }
    }

    #[test]
    fn each_icon_gets_its_pictures_top_with_room_for_a_companion() {
        // A Dock with small icons: items 40 wide and 52 tall from x 205 at y 915, a
        // separator between (left out by its kind before this).
        let items: Vec<(u64, Rect)> = (0..5).map(|k| (k, Rect::new(205 + 40 * k as i32, 915, 245 + 40 * k as i32, 967))).collect();
        let list = Rect::new(200, 915, 1300, 967);
        let spots = icon_spots(&items, &list, 5.0);
        assert_eq!(spots.len(), 5);
        // A 40-point square centred in the 52-point row starts at 921; the picture 4 points
        // lower.
        assert_eq!(picture(&items[0].1), Rect::new(209, 925, 241, 957));
        assert!(spots.iter().all(|s| s.y == 925 && s.kind == SpotKind::Edge && s.app == BUNDLE));
        // Every span is as wide as a companion needs (90 points) and stays within the row
        // (pictures from 209 to 401): the first is shifted right, the middle one is centred.
        assert!(spots.iter().all(|s| s.x2 - s.x1 == 90 && s.x1 >= 209 && s.x2 <= 401), "{spots:?}");
        assert_eq!((spots[0].x1, spots[2].x1, spots[4].x2), (209, 260, 401));
        assert_eq!(spots[0].weight, 1.0);
        // Many icons share their weight.
        let many: Vec<(u64, Rect)> = (0..30).map(|k| (k, Rect::new(40 * k as i32, 915, 40 * k as i32 + 40, 967))).collect();
        assert!((icon_spots(&many, &list, 5.0)[0].weight - WEIGHT_TASKBAR_ICONS / 30.0).abs() < 1e-9);
    }

    #[test]
    fn a_dock_at_the_side_has_a_spot_only_on_its_first_icon() {
        let items: Vec<(u64, Rect)> = (0..4).map(|k| (k, Rect::new(4, 300 + 48 * k as i32, 56, 348 + 48 * k as i32))).collect();
        let list = Rect::new(4, 290, 56, 500);
        let spots = icon_spots(&items, &list, 5.0);
        assert_eq!(spots.len(), 1);
        assert_eq!(spots[0].y, picture(&items[0].1).top);
    }
}
