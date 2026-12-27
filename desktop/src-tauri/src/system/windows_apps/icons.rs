//! Desktop icons: the desktop's list view's items (one call for all of them), each icon's top
//! across its cell, where the desktop shows.

use ::windows::core::PCWSTR;
use ::windows::Win32::Foundation::HWND;
use ::windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, IsWindowVisible};

use super::super::spots::{MIN_SPAN, WEIGHT_ICONS};
use super::super::{AppWindow, Hold, On, Rect, Spot, SpotKind, DEFAULT_SIZE};
use super::uia::{pid_of, rect, wide, Programs, Uia};

/// Every icon's spot: (the cells that show, the program that draws them).
pub(super) unsafe fn icon_spots(uia: &Uia, programs: &mut Programs, windows: &[AppWindow], always: bool) -> Option<Vec<Spot>> {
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
        cells.push((i, rect(r)));
    }
    let explorer = programs.of_pid(pid_of(list));
    Some(spots_of(&cells, windows, always, |x, y| super::unit_at(x, y), (&explorer.exe, &explorer.name)))
}

/// Spots for icon cells (index, cell): those not hidden behind a window (all with `always`),
/// each the top of the icon's picture across its cell. `unit_at`: desktop units per pixel of a
/// companion at a point.
pub(super) fn spots_of(cells: &[(i32, Rect)], windows: &[AppWindow], always: bool, unit_at: impl Fn(i32, i32) -> f64, app: (&str, &str)) -> Vec<Spot> {
    let shown: Vec<&(i32, Rect)> =
        cells.iter().filter(|(_, c)| c.width() > 0 && c.height() > 0 && (always || !windows.iter().any(|w| w.bounds.contains(c)))).collect();
    let weight = (WEIGHT_ICONS / shown.len().max(1) as f64).min(1.2);
    shown
        .into_iter()
        .filter_map(|&(i, cell)| {
            let s = unit_at(cell.left, cell.top);
            // The picture starts a few pixels below its cell's top (measured at 100 %).
            let y = cell.top + (4.0 * s / DEFAULT_SIZE).round() as i32;
            (cell.width() as f64 >= MIN_SPAN * s).then(|| Spot {
                id: format!("icon{i}"),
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
    fn icons_behind_a_window_have_no_spot_and_share_their_weight() {
        let cells: Vec<(i32, Rect)> = (0..4).map(|i| (i, Rect::new(0, 5 + i * 100, 120, 75 + i * 100))).collect();
        let window = AppWindow { id: 1, pid: 1, owner: "a.exe".into(), class: "A".into(), bounds: Rect::new(0, 200, 800, 900), z: 1, in_parts: None };
        let spots = spots_of(&cells, &[window.clone()], false, |_, _| 5.0, ("explorer.exe", "Windows Explorer"));
        // Icons 2 and 3 lie under the window.
        assert_eq!(spots.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["icon0", "icon1"]);
        assert_eq!((spots[0].x1, spots[0].x2, spots[0].y), (0, 120, 9));
        assert_eq!(spots[0].weight, 1.2);
        // The test switch keeps them all; at 125 % the picture starts 5 px down.
        let all = spots_of(&cells, &[window], true, |_, _| 6.25, ("explorer.exe", "Windows Explorer"));
        assert_eq!(all.len(), 4);
        assert_eq!(all[1].y, 110);
        // A cell narrower than a companion needs: no spot.
        assert!(spots_of(&[(0, Rect::new(0, 0, 80, 70))], &[], false, |_, _| 5.0, ("e", "E")).is_empty());
    }
}
