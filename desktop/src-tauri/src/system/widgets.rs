//! The desktop's widgets as places (macOS; `Snapshot::widgets` is empty on Windows): the top of each card is like a window's,
//! behind every window and in front of the desktop's icons. Pure; the system module finds them.

use serde::Serialize;

use super::{spots, Monitor, Rect, DEFAULT_SIZE, EDGE_WEIGHT};

/// Where widgets are among everything (`Occluder::z`): in front of the desktop's icons (0). While there are any, windows begin above it.
pub const WIDGETS_Z: u32 = 1;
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

pub(super) fn weight(widgets: usize) -> f64 {
    (WEIGHT_WIDGETS / widgets.max(1) as f64).min(EDGE_WEIGHT)
}
