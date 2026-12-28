//! The taskbar's search box (Windows 11: the round box next to Start): companions hop down into
//! it and lean on its right end, right of its icon and placeholder text.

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

/// The bar among a taskbar's elements: its inside from right of its icon and text to its end.
fn bar_spot(els: &[El], taskbar: u64, bounds: &Rect, s: f64, app: (&str, &str)) -> Option<Spot> {
    let (k, b) = els.iter().enumerate().find(|(_, e)| e.searchy && e.rect.width() as f64 >= 24.0 * s && bounds.contains(&e.rect))?;
    let used = els.iter().filter(|e| descends(els, e, k) && e.rect.width() > 0).map(|e| e.rect.right).max().unwrap_or(b.rect.left);
    let x1 = used + (0.8 * s).round() as i32;
    ((b.rect.right - x1) as f64 >= 12.0 * s).then(|| Spot {
        id: "search".into(),
        on: On::Taskbar(taskbar),
        kind: SpotKind::Bar,
        x1,
        x2: b.rect.right,
        y: b.rect.bottom,
        room: None,
        bar: Some(b.rect),
        line: None,
        stand_only: false,
        by_hand: false,
        hold: Hold::No,
        weight: WEIGHT_BAR,
        app: app.0.to_string(),
        app_name: app.1.to_string(),
    })
}
