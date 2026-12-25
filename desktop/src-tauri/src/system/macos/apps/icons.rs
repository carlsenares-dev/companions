//! Desktop icons: Finder's desktop is a scroll area of the Finder app holding a group with one
//! image per icon (the picture without its label, 64 points square by default). Each gets a spot
//! on its picture's top. Only while they are in sight (`InSight`: the settings and the window
//! list): Accessibility reports the icons also while Stage Manager or a full-screen Space hides
//! them. Their names are never read.

use std::time::{Duration, Instant};

use objc2_application_services::AXError;

use super::super::super::spots::{MIN_SPAN, WEIGHT_ICONS};
use super::super::super::{Desktop, On, Rect, Snapshot, Spot, SpotKind};
use super::super::display::Icons;
use super::ax::{self, Application, Element, Name, Program};
use super::due;

/// Finder's bundle id.
pub(super) const FINDER: &str = "com.apple.finder";

/// A picture's own top is this far into its square (Apple's grid: 100 of 1024).
const ICON_MARGIN: f64 = 100.0 / 1024.0;

/// Whether the desktop's icons can be seen, on any monitor.
#[derive(Default)]
pub(super) struct InSight {
    pub shown: bool,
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
        self.shown = self.desktops.iter().any(|d| !d.icons_hidden)
            && desktop_shows(snapshot)
            && match settings() {
                Icons::Show => true,
                Icons::HiddenInStage => self.stage_seen,
                Icons::Hidden => false,
            };
        self.shown && (changed || !was)
    }

    /// Nothing is known of them any more: the next check is due at once.
    pub fn forget(&mut self) {
        (self.shown, self.checked) = (false, None);
    }
}

/// Whether any of the desktop shows (not every monitor's work area covered by a window).
fn desktop_shows(snapshot: &Snapshot) -> bool {
    snapshot.monitors.iter().any(|m| !snapshot.windows.iter().any(|w| w.bounds.contains(&m.work)))
}

/// Whether an icon shows, by the window list of this very moment: the finder follows a little later.
pub(super) fn shows(icon: &Spot, snapshot: &Snapshot) -> bool {
    let mid = icon.x1 + (icon.x2 - icon.x1) / 2;
    let there = snapshot.monitors.iter().find(|m| m.bounds.contains_point(mid, icon.y));
    there.is_some_and(|m| snapshot.desktops.iter().any(|d| d.monitor == m.id && !d.icons_hidden))
}

/// The icons' pictures (id, frame).
pub(super) fn pictures(finder: &Application) -> Result<Vec<(u64, Rect)>, AXError> {
    Ok(images(finder)?.iter().map(|(image, r)| (ax::hash(image), *r)).collect())
}

/// The icons' elements, with their frames: the app's children, its scroll area's group, its images.
pub(super) fn images(finder: &Application) -> Result<Vec<(Element, Rect)>, AXError> {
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
                if let Some(r) = ax::frame(v[1].as_deref(), v[2].as_deref()) {
                    out.push((image, r));
                }
            }
        }
    }
    Ok(out)
}

/// A spot on top of each picture: centred on it and at least as wide as a companion needs
/// (`s`: points per pixel of a companion at the default size), so a small icon carries one
/// standing on it. The icons that show share their weight.
pub(super) fn icon_spots(pictures: &[(u64, Rect)], s: f64, app: &Program) -> Vec<Spot> {
    let shown: Vec<&(u64, Rect)> = pictures.iter().filter(|(_, r)| r.width() > 0 && r.height() > 0).collect();
    let weight = (WEIGHT_ICONS / shown.len().max(1) as f64).min(1.2);
    shown
        .into_iter()
        .map(|(id, r)| {
            let width = (r.width() as f64).max(MIN_SPAN * s);
            let mid = (r.left + r.right) as f64 / 2.0;
            Spot {
                id: format!("icon{id:x}"),
                on: On::Desktop,
                kind: SpotKind::Edge,
                x1: (mid - width / 2.0).round() as i32,
                x2: (mid + width / 2.0).round() as i32,
                y: r.top + (r.height() as f64 * ICON_MARGIN).round() as i32,
                room: None,
                bar: None,
                line: None,
                stand_only: false,
                by_hand: false,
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
        let spots = icon_spots(&pictures, 5.0, &finder);
        assert_eq!(spots.len(), 2);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (1373, 1463, 65));
        assert_eq!(spots[1].y, 165);
        assert!(spots.iter().all(|s| s.on == On::Desktop && s.app == FINDER && s.weight == 1.2));
        // Big icons keep their own width.
        let big = icon_spots(&[(1, Rect::new(100, 100, 228, 228))], 5.0, &finder);
        assert_eq!((big[0].x1, big[0].x2), (100, 228));
    }
}
