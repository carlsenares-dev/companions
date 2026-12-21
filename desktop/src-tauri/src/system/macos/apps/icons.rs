//! Desktop icons: Finder's desktop is a scroll area of the Finder app holding a group with one
//! image per icon (the picture without its label, 64 points square by default). Each gets a spot
//! on its picture's top. Only while the desktop's icon window is on screen (CoreGraphics,
//! `list::desktop_icons_shown`): Accessibility reports the icons also while Stage Manager or a
//! full-screen Space hides them. Their names are never read.

use objc2_application_services::AXError;

use super::super::super::spots::{MIN_SPAN, WEIGHT_ICONS};
use super::super::super::{On, Rect, Spot, SpotKind};
use super::ax::{self, Element, Name, Program};

/// Finder's bundle id.
pub(super) const FINDER: &str = "com.apple.finder";

/// A picture's own top is this far into its square (Apple's grid: 100 of 1024).
const ICON_MARGIN: f64 = 100.0 / 1024.0;

/// The icons' pictures (id, frame): the app's children, its scroll area's group, its images.
pub(super) fn pictures(finder: &Element) -> Result<Vec<(u64, Rect)>, AXError> {
    let kids = ax::attr(finder, Name::Children)?;
    let mut out = Vec::new();
    for area in ax::elements(Some(&kids)) {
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
                    out.push((ax::hash(&image), r));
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
        let finder = Program { bundle: FINDER.into(), name: "Finder".into() };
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
