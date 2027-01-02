//! The desktop's widgets as places (macOS; `Snapshot::widgets` is empty on Windows): the top of each card is like a window's,
//! behind every window. Pure; the system module finds them.

use serde::Serialize;

use super::{spots, Monitor, Rect, DEFAULT_SIZE, EDGE_WEIGHT};

/// Shared by all of them, as the icons' weight is by the icons; each counts at most as much as a window's top.
const WEIGHT_WIDGETS: f64 = 8.0;
/// Left out at both ends of a card's top, in logical pixels: a card's corners are rounder than a window's.
const CORNER: f64 = 12.0;

/// A widget on the desktop.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))] // only a Mac has them
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Widget {
    /// Its window's.
    pub id: u64,
    /// The card people see, in desktop coordinates.
    pub bounds: Rect,
}

/// The part of a widget's top on a monitor where a companion stands without covering another widget (the longest such part),
/// from `x1` to `x2`.
#[derive(Debug, PartialEq)]
pub(super) struct Top {
    pub x1: i32,
    pub x2: i32,
    /// The height up to the widget above it, when one is within reach.
    pub room: Option<i32>,
}

/// None where its top isn't on the monitor, or where the widgets right above it leave no room to stand.
pub(super) fn top(widget: &Widget, all: &[Widget], m: &Monitor) -> Option<Top> {
    let card = &widget.bounds;
    if card.top < m.bounds.top || card.top >= m.bounds.bottom {
        return None;
    }
    let (s, corner) = (DEFAULT_SIZE * m.scale, (CORNER * m.scale).round() as i32);
    let cap = spots::ROOM_CAP * s;
    let others: Vec<Rect> = all.iter().filter(|w| w.id != widget.id).map(|w| w.bounds).collect();
    let (x1, x2, room) = spots::free(card.left + corner, card.right - corner, card.top, s, 0.0, cap, &others, &m.bounds)?;
    // (`free` says how much it looked for where nothing is.)
    Some(Top { x1, x2, room: ((room as f64) < cap).then_some(room) })
}

/// The part of an icon's top, from `x1` to `x2` at `y`, that no widget lies over: the longer one where a widget leaves both ends. Icons and widgets
/// are equally far in front (`DESKTOP_Z`), so nothing else keeps anybody from standing on what a widget hides.
pub(super) fn beside(mut x1: i32, mut x2: i32, y: i32, all: &[Widget]) -> Option<(i32, i32)> {
    for card in all.iter().map(|w| &w.bounds).filter(|c| c.top <= y && y < c.bottom) {
        if card.right <= x1 || card.left >= x2 {
            continue;
        }
        if card.left - x1 >= x2 - card.right {
            x2 = card.left;
        } else {
            x1 = card.right;
        }
    }
    (x1 < x2).then_some((x1, x2))
}

pub(super) fn weight(widgets: usize) -> f64 {
    (WEIGHT_WIDGETS / widgets.max(1) as f64).min(EDGE_WEIGHT)
}
