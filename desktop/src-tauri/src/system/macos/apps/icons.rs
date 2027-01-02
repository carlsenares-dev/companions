//! Desktop icons: Finder's desktop is a scroll area of the Finder app holding a group with one
//! image per icon (the picture without its label, 64 points square by default). Each gets a spot
//! on its picture's top. Only while they are in sight (`InSight`: the settings and the window
//! list): Accessibility reports the icons also while Stage Manager or a full-screen Space hides
//! them. Their names are never read. Which files they stand for is asked only where the person allowed the app the files on
//! their desktop (`pictures.rs`): then the top of a picture file's icon is the top of the picture drawn in it.

use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::{MIN_SPAN, WEIGHT_ICONS};
use super::super::super::{Desktop, Hold, On, Rect, Snapshot, Spot, SpotKind};
use super::super::display::Icons;
use super::ax::{self, Application, Element, Name, Program};
use super::due;

/// Finder's bundle id.
pub(super) const FINDER: &str = "com.apple.finder";

/// A picture's own top is this far into its square (Apple's grid: 100 of 1024).
const ICON_MARGIN: f64 = 100.0 / 1024.0;
/// So much of the square is free on each side of a file's picture, in whole points: 4 of 64 and 7 of 128, measured in Finder
/// (macOS 26); the sizes between as the system draws such icons. And the picture is at least so many points thin (`drawn`).
const FREE: f64 = 0.0565;
const THINNEST: f64 = 10.0;

/// Whether the desktop's icons can be seen, on any monitor.
#[derive(Default)]
pub(super) struct InSight {
    pub shown: bool,
    /// At the last check, only the windows kept the desktop out of sight.
    pub covered: bool,
    checked: Option<Instant>,
    /// As the window list had them at the last check.
    desktops: Vec<Desktop>,
    /// Stage Manager's window over the icons has been there. Only then does the list tell when the icons it hides show;
    /// on a macOS without such a window (26 has it, others weren't looked at) they stay hidden, as the setting says.
    stage_seen: bool,
}

impl InSight {
    /// Checks when `every` has passed, and at once when the window list shows something else than before. True when the
    /// icons are to be read now, since some came into view. `settings` is asked only while the list has a desktop whose
    /// icons may show.
    pub fn check(&mut self, snapshot: &Snapshot, every: Duration, now: Instant, settings: impl FnOnce() -> Icons) -> bool {
        let changed = self.desktops != snapshot.desktops;
        if !changed && !due(self.checked, every, now) {
            return false;
        }
        self.checked = Some(now);
        if changed {
            self.desktops = snapshot.desktops.clone();
            self.stage_seen |= self.desktops.iter().any(|d| d.icons_hidden);
        }
        let was = self.shown;
        let visible = self.desktops.iter().any(|d| !d.icons_hidden);
        self.covered = visible && !desktop_shows(snapshot);
        self.shown = visible && !self.covered
            && match settings() {
                Icons::Show => true,
                Icons::HiddenInStage => self.stage_seen,
                Icons::Hidden => false,
            };
        self.shown && (changed || !was)
    }

    /// Nothing is known of them any more: the next check is due at once.
    pub fn forget(&mut self) {
        (self.shown, self.covered, self.checked) = (false, false, None);
    }
}

/// Whether any of the desktop shows (not every monitor's work area covered by a window).
fn desktop_shows(snapshot: &Snapshot) -> bool {
    snapshot.monitors.iter().any(|m| !snapshot.windows.iter().any(|w| w.bounds.contains(&m.work)))
}

/// Whether an icon from `x1` to `x2` with its top at `y` shows, by the window list of this very moment: the finder follows a little later.
pub(super) fn shows(x1: i32, x2: i32, y: i32, snapshot: &Snapshot) -> bool {
    let mid = x1 + (x2 - x1) / 2;
    let there = snapshot.monitors.iter().find(|m| m.bounds.contains_point(mid, y));
    there.is_some_and(|m| snapshot.desktops.iter().any(|d| d.monitor == m.id && !d.icons_hidden))
}

/// An icon on Finder's desktop. Only `icons` makes one, so what takes an `Icon` can't be asked of anything else.
pub(super) struct Icon {
    element: Element,
    pub id: u64,
    /// Its square.
    pub at: Rect,
}

impl Icon {
    pub(super) fn element(&self) -> &Element {
        &self.element
    }
}

/// The icons on the desktop: the app's children, its scroll area's group, its images.
pub(super) fn icons(finder: &Application) -> Result<Vec<Icon>, AXError> {
    let mut out = Vec::new();
    for area in finder.children()? {
        let v = ax::attrs(&area, &[Name::Role])?;
        if ax::string(v[0].as_deref()) != "AXScrollArea" {
            continue;
        }
        let groups = ax::attr(&area, Name::Children)?;
        for group in ax::elements(Some(&groups)) {
            let Ok(images) = ax::attr(&group, Name::Children) else { continue };
            for image in ax::elements(Some(&images)) {
                let v = ax::attrs(&image, &[Name::Role, Name::Position, Name::Size])?;
                if ax::string(v[0].as_deref()) != "AXImage" {
                    continue;
                }
                if let Some(at) = ax::frame(v[1].as_deref(), v[2].as_deref()) {
                    out.push(Icon { id: ax::hash(&image), at, element: image });
                }
            }
        }
    }
    Ok(out)
}

/// What the spot on an icon is called.
pub(super) fn spot_id(icon: u64) -> String {
    format!("icon{icon:x}")
}

/// Where Finder draws a file's picture in the icon's square: in its middle, as large as fits with `FREE` around it, and never
/// thinner than `THINNEST`.
pub(super) fn drawn(square: &Rect, aspect: f64) -> Rect {
    let square_side = square.width().min(square.height()) as f64;
    let side = square_side - 2.0 * (square_side * FREE).round();
    let thinnest = THINNEST.min(side);
    let (width, height) = if aspect >= 1.0 { (side, (side / aspect).max(thinnest)) } else { ((side * aspect).max(thinnest), side) };
    let (x, y) = ((square.left + square.right) as f64 / 2.0, (square.top + square.bottom) as f64 / 2.0);
    let [left, top, right, bottom] = [x - width / 2.0, y - height / 2.0, x + width / 2.0, y + height / 2.0].map(|v| v.round() as i32);
    Rect::new(left, top, right, bottom)
}

/// A spot on top of each icon (id, square): centred on it and at least as wide as a companion needs
/// (`s`: points per pixel of a companion at the default size), so a small icon carries one
/// standing on it. On a file's picture where its proportions are known (`aspect`: width by height), else on
/// where an icon's own picture begins. The icons that show share their weight.
pub(super) fn icon_spots(icons: &[(u64, Rect)], aspect: impl Fn(u64) -> Option<f64>, s: f64, app: &Program) -> Vec<Spot> {
    let shown: Vec<&(u64, Rect)> = icons.iter().filter(|(_, r)| r.width() > 0 && r.height() > 0).collect();
    let weight = (WEIGHT_ICONS / shown.len().max(1) as f64).min(1.2);
    shown
        .into_iter()
        .map(|(id, r)| {
            let picture = aspect(*id).map(|a| drawn(r, a));
            let width = (picture.unwrap_or(*r).width() as f64).max(MIN_SPAN * s);
            let mid = (r.left + r.right) as f64 / 2.0;
            Spot {
                id: spot_id(*id),
                on: On::Desktop,
                kind: SpotKind::Edge,
                x1: (mid - width / 2.0).round() as i32,
                x2: (mid + width / 2.0).round() as i32,
                y: picture.map_or_else(|| r.top + (r.height() as f64 * ICON_MARGIN).round() as i32, |p| p.top),
                room: None,
                bar: None,
                line: None,
                at_left: false,
                stand_only: false,
                by_hand: false,
                hold: Hold::No,
                weight,
                app: app.bundle.clone(),
                app_name: app.name.clone(),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_picture_gets_a_spot_on_its_top_wide_enough_to_stand() {
        // Pictures on the desktop: 64 points square.
        let pictures = [(1, Rect::new(1386, 59, 1450, 123)), (2, Rect::new(1386, 159, 1450, 223)), (3, Rect::new(0, 0, 0, 0))];
        let finder = Program { bundle: FINDER.into(), name: "Finder".into(), ..Program::default() };
        let spots = icon_spots(&pictures, |_| None, 5.0, &finder);
        assert_eq!(spots.len(), 2);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (1373, 1463, 65));
        assert_eq!(spots[1].y, 165);
        assert!(spots.iter().all(|s| s.on == On::Desktop && s.app == FINDER && s.weight == 1.2));
        // Big icons keep their own width.
        let big = icon_spots(&[(1, Rect::new(100, 100, 228, 228))], |_| None, 5.0, &finder);
        assert_eq!((big[0].x1, big[0].x2), (100, 228));
    }

    #[test]
    fn a_picture_file_gets_its_spot_on_top_of_the_picture_drawn_in_its_square() {
        let finder = Program { bundle: FINDER.into(), name: "Finder".into(), ..Program::default() };
        let square = Rect::new(200, 100, 264, 164);
        let spot = |square: Rect, aspect: Option<f64>| {
            let spot = icon_spots(&[(1, square)], |id| aspect.filter(|_| id == 1), 5.0, &finder).remove(0);
            (spot.x1, spot.x2, spot.y - square.top)
        };
        // An icon as it is, then pictures: 3 to 2, square, upright, and wider than Finder draws any.
        assert_eq!(spot(square, None), (187, 277, 6));
        assert_eq!(spot(square, Some(1.5)), (187, 277, 13));
        assert_eq!(spot(square, Some(1.0)), (187, 277, 4));
        assert_eq!(spot(square, Some(0.5)), (187, 277, 4));
        assert_eq!(spot(square, Some(40.0)), (187, 277, 27));
        // As wide as the picture on a large icon, and in its middle; a companion's width on an upright one.
        let large = Rect::new(200, 100, 328, 228);
        assert_eq!(spot(large, Some(1.5)), (207, 321, 26));
        assert_eq!(spot(large, Some(0.5)), (219, 309, 7));
    }

    #[test]
    fn pictures_are_where_finder_draws_them() {
        // Width by height, then the first and last points of it as measured on GitHub's Mac, in squares of 64 and 128 points.
        let measured = [
            ((3024, 1964), [4, 14, 60, 51], [7, 27, 121, 101]),
            ((1179, 2556), [19, 4, 46, 60], [38, 7, 91, 121]),
            ((1000, 1000), [4, 4, 60, 60], [7, 7, 121, 121]),
            ((4000, 400), [4, 27, 60, 37], [7, 58, 121, 70]),
            ((400, 4000), [27, 4, 37, 60], [58, 7, 70, 121]),
            ((16, 16), [4, 4, 60, 60], [7, 7, 121, 121]),
            ((40, 24), [4, 15, 60, 49], [7, 30, 121, 99]),
            ((3000, 2000), [4, 13, 60, 51], [7, 26, 121, 102]),
            ((2000, 3000), [13, 4, 51, 60], [26, 7, 102, 121]),
        ];
        for ((width, height), small, large) in measured {
            for (side, seen) in [(64, small), (128, large)] {
                let r = drawn(&Rect::new(0, 0, side, side), width as f64 / height as f64);
                let off = [r.left, r.top, r.right, r.bottom].iter().zip(seen).map(|(a, b)| (a - b).abs()).max().unwrap();
                assert!(off <= 1, "{width}x{height} at {side}: {r:?} for {seen:?}");
            }
        }
        // The free points on each side as the system draws icons of these sizes.
        for (side, free) in [(16, 1), (32, 2), (40, 2), (48, 3), (56, 3), (64, 4), (72, 4), (80, 5), (96, 5), (112, 6), (128, 7)] {
            assert_eq!(drawn(&Rect::new(0, 0, side, side), 1.0), Rect::new(free, free, side - free, side - free));
        }
    }
}
