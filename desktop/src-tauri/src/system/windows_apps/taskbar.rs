//! The taskbar's search box (Windows 11: the round box next to Start): companions hop down into
//! it and lean on the free end beside its icon and placeholder text.

use super::super::spots::WEIGHT_BAR;
use super::super::{Hold, On, Rect, Spot, SpotKind};
use super::uia::{collect, descends, hwnd, pid_of, El, Programs, Uia};

/// The search box of one taskbar, when it has one wide enough (not the icon-only button).
pub(super) unsafe fn search_box(uia: &Uia, programs: &mut Programs, taskbar: u64, bounds: &Rect, s: f64) -> Option<Spot> {
    let h = hwnd(taskbar);
    let root = uia.automation.ElementFromHandleBuildCache(h, &uia.tree).ok()?;
    let mut els = Vec::new();
    collect(&root, None, &mut els);
    let explorer = programs.of_pid(pid_of(h));
    bar_spot(&els, taskbar, bounds, s, (&explorer.exe, &explorer.name))
}

/// The bar among a taskbar's elements and the free stretch inside it.
fn bar_spot(els: &[El], taskbar: u64, bounds: &Rect, s: f64, app: (&str, &str)) -> Option<Spot> {
    let (k, b) = els.iter().enumerate().find(|(_, e)| e.searchy && e.rect.width() as f64 >= 24.0 * s && bounds.contains(&e.rect))?;
    let contents = els.iter().filter(|e| descends(els, e, k)).filter_map(|e| e.rect.intersect(&b.rect));
    let (x1, x2, at_left) = search_gap(b.rect, contents, s)?;
    Some(Spot {
        id: "search".into(),
        on: On::Taskbar(taskbar),
        kind: SpotKind::Bar,
        x1,
        x2,
        y: b.rect.bottom,
        room: None,
        bar: Some(b.rect),
        line: None,
        at_left,
        stand_only: false,
        by_hand: false,
        hold: Hold::No,
        weight: WEIGHT_BAR,
        app: app.0.to_string(),
        app_name: app.1.to_string(),
    })
}

fn search_gap(bar: Rect, contents: impl Iterator<Item = Rect>, s: f64) -> Option<(i32, i32, bool)> {
    let (left, right) = contents.fold((bar.right, bar.left), |(left, right), r| (left.min(r.left), right.max(r.right)));
    let padding = (0.8 * s).round() as i32;
    let at_left = left - bar.left > bar.right - right;
    let (x1, x2) = if at_left { (bar.left, left - padding) } else { (right + padding, bar.right) };
    ((x2 - x1) as f64 >= 12.0 * s).then_some((x1, x2, at_left))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_mirrored_search_box_leaves_room_at_its_left_end() {
        let bar = Rect::new(100, 200, 400, 240);
        let items = [Rect::new(120, 210, 140, 230), Rect::new(150, 210, 230, 230)];
        assert_eq!(search_gap(bar, items.into_iter(), 5.0), Some((234, 400, false)));
        let mirrored = items.map(|r| Rect::new(500 - r.right, r.top, 500 - r.left, r.bottom));
        assert_eq!(search_gap(bar, mirrored.into_iter(), 5.0), Some((100, 266, true)));
        let used = Rect::new(130, 210, 370, 230);
        assert_eq!(search_gap(bar, [used].into_iter(), 5.0), None);
    }
}
