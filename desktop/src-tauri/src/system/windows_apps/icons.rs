//! Desktop icons: the desktop's list view's items (one call for all of them), each icon's top
//! across its cell, where the desktop shows.

use ::windows::core::PCWSTR;
use ::windows::Win32::Foundation::HWND;
use ::windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, IsWindowVisible};

use super::super::spots::{MIN_SPAN, WEIGHT_ICONS};
use super::super::{Hold, Monitor, On, OnDesktop, Rect, Spot, SpotKind, DEFAULT_SIZE};
use super::uia::{pid_of, rect, runtime_id, wide, Programs, Uia};

/// The desktop's icons as they show: the cell of each (runtime id, cell), with its name in it.
pub(super) type Cells = Vec<(u64, Rect)>;

/// The icons' cells, and the spots on them.
pub(super) unsafe fn icon_spots(uia: &Uia, programs: &mut Programs, monitors: &[Monitor]) -> Option<(Cells, Vec<Spot>)> {
    let list = desktop_list()?;
    let root = uia.automation.ElementFromHandleBuildCache(list, &uia.icons).ok()?;
    let items = root.GetCachedChildren().ok()?;
    let mut cells = Vec::new();
    for i in 0..items.Length().unwrap_or(0) {
        let Ok(item) = items.GetElement(i) else { continue };
        if item.CachedIsOffscreen().is_ok_and(|b| b.as_bool()) {
            continue;
        }
        let Ok(r) = item.CachedBoundingRectangle() else { continue };
        cells.push((runtime_id(&item), rect(r)));
    }
    let explorer = programs.of_pid(pid_of(list));
    let unit = |x, y| monitors.iter().find(|m| m.bounds.contains_point(x, y)).map_or(DEFAULT_SIZE, |m| DEFAULT_SIZE * m.scale);
    let spots = spots_of(&cells, unit, (&explorer.exe, &explorer.name));
    Some((cells, spots))
}

/// What the spot on an icon is called.
fn spot_id(icon: u64) -> String {
    format!("icon{icon}")
}

/// What is to be kept free of them.
pub(super) fn occupied(cells: &[(u64, Rect)]) -> Vec<OnDesktop> {
    cells.iter().filter(|(id, c)| *id != 0 && !c.is_empty()).map(|(id, c)| OnDesktop::icon(&spot_id(*id), *c)).collect()
}

/// Spots for icon cells (runtime id, cell), including those behind windows,
/// each the top of the icon's picture across its cell. `unit_at`: desktop units per pixel of a
/// companion at a point.
pub(super) fn spots_of(cells: &[(u64, Rect)], unit_at: impl Fn(i32, i32) -> f64, app: (&str, &str)) -> Vec<Spot> {
    let shown: Vec<_> = cells.iter().filter(|(id, c)| *id != 0 && !c.is_empty()).collect();
    let weight = (WEIGHT_ICONS / shown.len().max(1) as f64).min(1.2);
    shown
        .into_iter()
        .filter_map(|&(i, cell)| {
            let s = unit_at(cell.left, cell.top);
            // The picture starts a few pixels below its cell's top (measured at 100 %).
            let y = cell.top + (4.0 * s / DEFAULT_SIZE).round() as i32;
            (cell.width() as f64 >= MIN_SPAN * s).then(|| Spot {
                id: spot_id(i),
                on: On::Desktop,
                kind: SpotKind::Edge,
                x1: cell.left,
                x2: cell.right,
                y,
                room: None,
                bar: None,
                line: None,
                at_left: false,
                stand_only: false,
                by_hand: false,
                hold: Hold::No,
                weight,
                app: app.0.to_string(),
                app_name: app.1.to_string(),
            })
        })
        .collect()
}

/// The desktop's icon list view (in Progman, or a WorkerW behind it with a wallpaper slide
/// show), when it shows (icons can be hidden).
unsafe fn desktop_list() -> Option<HWND> {
    let progman = wide("Progman");
    let worker = wide("WorkerW");
    let defview = wide("SHELLDLL_DefView");
    let list = wide("SysListView32");
    let find = |parent: Option<HWND>, class: &[u16]| FindWindowExW(parent, None, PCWSTR(class.as_ptr()), PCWSTR::null()).ok();
    let in_host = |host: HWND| find(Some(host), &defview).and_then(|d| find(Some(d), &list));
    let mut view = find(None, &progman).and_then(in_host);
    if view.is_none() {
        let mut after: Option<HWND> = None;
        while let Ok(w) = FindWindowExW(None, after, PCWSTR(worker.as_ptr()), PCWSTR::null()) {
            if let Some(v) = in_host(w) {
                view = Some(v);
                break;
            }
            after = Some(w);
        }
    }
    view.filter(|v| IsWindowVisible(*v).as_bool())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deleting_and_reordering_icons_keeps_the_remaining_supports() {
        let cells: Vec<_> = (0..3).map(|i| (100 + i as u64, Rect::new(0, 5 + i * 300, 120, 75 + i * 300))).collect();
        let spots = spots_of(&cells, |_, _| 5.0, ("explorer.exe", "Windows Explorer"));
        let after = spots_of(&[cells[2], cells[1], (0, cells[0].1)], |_, _| 5.0, ("explorer.exe", "Windows Explorer"));
        assert_eq!(after, [spots[2].clone(), spots[1].clone()]);
        assert_eq!(after[0].id, "icon102");
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (0, 120, 9));
        assert_eq!(spots[0].weight, 1.2);
        let all = spots_of(&cells, |_, _| 6.25, ("explorer.exe", "Windows Explorer"));
        assert_eq!(all[1].y, 310);
        // A cell narrower than a companion needs: no spot. It is still there to be kept free, and is called as its spot would be.
        let small = [(1, Rect::new(0, 0, 80, 70)), (0, Rect::new(0, 100, 80, 170)), (2, Rect::new(0, 0, 0, 0))];
        assert!(spots_of(&small, |_, _| 5.0, ("e", "E")).is_empty());
        assert_eq!(occupied(&small), [OnDesktop { key: "desktop:icon1".into(), bounds: small[0].1 }]);
        assert_eq!(occupied(&cells)[2].key, format!("desktop:{}", spots[2].id));
    }
}
