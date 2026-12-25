//! The Dock's icons: a spot on top of each app, folder, document and the Bin while the Dock
//! shows. The Dock's application element has one list (`AXList`) of items (`AXDockItem`, the
//! kind in the subrole), each as tall as the Dock's row and as wide as its icon's place.
//!
//! Whether it shows comes from the list's frame alone (one call): a Dock that hides itself sits
//! just outside the screen and slides in over about 0.3 s, its items in step. While the frame
//! changes from one look to the next it is sliding: no spots until it holds still. The items are
//! read once, again when the Dock says items came or went (`AXCreated`, `AXUIElementDestroyed`)
//! or its list changed size, and kept relative to the list, so they follow it.

use std::time::Instant;

use objc2_application_services::AXError;

use super::super::super::spots::{MIN_SPAN, WEIGHT_TASKBAR_ICONS};
use super::super::super::{On, Rect, Spot, SpotKind};
use super::ax::{self, Element, Name};
use super::observe::{Heard, Observer};

/// The Dock's own bundle id and name: its spots' program.
pub(super) const BUNDLE: &str = "com.apple.dock";
const NAME: &str = "Dock";

/// Item kinds that are icons. Separators and minimized windows (a window's picture) are not.
const ICONS: [&str; 5] = ["AXApplicationDockItem", "AXFolderDockItem", "AXTrashDockItem", "AXDocumentDockItem", "AXURLDockItem"];

/// macOS 26 draws every app icon as a rounded square on Apple's grid: the picture starts this
/// far into its square (100 of 1024) on each side.
const ICON_MARGIN: f64 = 100.0 / 1024.0;

/// What the Dock does now.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Shows {
    /// Away (outside every screen) or not all on one.
    Hidden,
    /// Moved since the last look: showing or hiding. Its frame, if any of it is on a screen.
    Sliding(Option<Rect>),
    /// On a screen and still, at this frame.
    Shown(Rect),
}

/// Whether the Dock shows, from its list's frame now and at the last look.
pub(super) fn shows(last: Option<Rect>, now: Rect, screens: &[Rect]) -> Shows {
    if last != Some(now) {
        Shows::Sliding(screens.iter().any(|s| s.intersect(&now).is_some()).then_some(now))
    } else if !now.is_empty() && screens.iter().any(|s| s.contains(&now)) {
        Shows::Shown(now)
    } else {
        Shows::Hidden
    }
}

pub(super) struct Dock {
    pub pid: u32,
    app: Element,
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
}

impl Dock {
    pub fn new(pid: u32) -> Dock {
        Dock {
            pid,
            app: ax::application(pid),
            list: None,
            observer: None,
            frame: None,
            state: Shows::Hidden,
            items: Vec::new(),
            items_size: None,
            stale: true,
            looked: None,
        }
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

    /// Looks at the list's frame (and reads the items when they are needed): whether it shows.
    pub fn look(&mut self, screens: &[Rect]) -> Result<Shows, AXError> {
        self.looked = Some(Instant::now());
        if self.list.is_none() {
            let kids = ax::attr(&self.app, Name::Children)?;
            self.list = ax::elements(Some(&kids)).into_iter().find(|k| {
                ax::attr(k, Name::Role).is_ok_and(|r| ax::string(Some(&r)) == "AXList")
            });
        }
        let Some(list) = self.list.clone() else { return Ok(Shows::Hidden) };
        let frame = match ax::attrs(&list, &[Name::Position, Name::Size]) {
            Ok(v) => ax::frame(v[0].as_deref(), v[1].as_deref()),
            Err(e) => {
                // The list went away (the Dock restarted): found again next time.
                self.list = None;
                return Err(e);
            }
        };
        let Some(frame) = frame else { return Ok(Shows::Hidden) };
        self.state = shows(self.frame, frame, screens);
        self.frame = Some(frame);
        let size = (frame.width(), frame.height());
        if matches!(self.state, Shows::Shown(_)) && (self.stale || self.items_size != Some(size)) {
            self.read_items(&list, &frame)?;
            self.items_size = Some(size);
            self.stale = false;
        }
        Ok(self.state)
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

    /// The icons' spots while it shows (`s`: points per pixel of a companion at the default
    /// size); `on` is set by whoever places them.
    pub fn spots(&self, s: f64) -> Vec<Spot> {
        let Shows::Shown(frame) = self.state else { return Vec::new() };
        let items: Vec<(u64, Rect)> = self
            .items
            .iter()
            .map(|(id, r)| (*id, Rect::new(r.left + frame.left, r.top + frame.top, r.right + frame.left, r.bottom + frame.top)))
            .collect();
        icon_spots(&items, &frame, s)
    }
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
            stand_only: false,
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
