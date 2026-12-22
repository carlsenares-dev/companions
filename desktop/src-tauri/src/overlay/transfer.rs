//! Companions moving between overlays. The cast (`crate::cast`) says which monitor each one is
//! on; this keeps the pages in step with it, so nobody is lost or shown twice:
//!
//! - Wandering: now and then a free companion is asked to leave over the edge its monitor shares
//!   with another (`Wander`). Its page answers once it is gone (or stayed); it then comes in over
//!   the matching edge of the other monitor (`Arrive`). Its settings need not come along: every
//!   page shares one store (`crate::settings`), so every runtime knows everyone's settings.
//! - Dragging across: the overlay where the press started keeps the mouse until release (it has
//!   the pointer capture), so when the cursor crosses onto another monitor the companion is
//!   handed over (`Remove` there, `Hold` here) and the cursor is fed to the new page once a frame
//!   (`Pointer`) until the button goes up (`PointerUp`): it lands where it was dropped.

use std::time::{Duration, Instant};

use serde_json::json;

use super::{HostEvent, Shared, State};
use crate::cast::{across, entry_at, Side};

/// A wander nobody answered (its page went away) is forgotten after this.
const ANSWER_WITHIN: Duration = Duration::from_secs(180);

/// A companion held by the mouse.
#[derive(Clone, Debug)]
pub(super) struct Drag {
    pub id: String,
    /// The overlay where the press started: it has the mouse until release.
    pub press: String,
    /// The overlay showing the companion now.
    pub host: String,
}

impl Drag {
    pub fn involves(&self, label: &str) -> bool {
        self.press == label || self.host == label
    }
}

/// The overlay showing a companion dragged in from another one (the cursor is fed to it).
pub(super) fn drag_host(st: &State) -> Option<String> {
    st.drag.as_ref().filter(|d| d.host != d.press).map(|d| d.host.clone())
}

/// A page grabbed one of its companions (pointer capture) or let go. With a companion, letting go means
/// that this one isn't held any more though the button may still be down: it has another design now, or
/// it stopped. Then the overlay that shows it says so, whichever has the mouse.
pub(super) fn captured(shared: &Shared, st: &mut State, label: &str, active: bool, companion: Option<String>) {
    if active {
        if let Some(id) = companion.filter(|id| st.cast.get(id).is_some()) {
            st.drag = Some(Drag { id, press: label.to_string(), host: label.to_string() });
        }
        return;
    }
    let Some(d) = &st.drag else { return };
    if let Some(id) = companion {
        if d.id == id && d.host == label {
            st.drag = None;
        }
        return;
    }
    if d.press != label {
        return;
    }
    if d.host == d.press {
        st.drag = None; // its own page saw the release
        return;
    }
    // Held over another monitor: dropped there when the tracker sees the button go up, or now
    // if it is up already.
    if !st.pointer.is_some_and(|p| p.pressed) {
        drop_held(shared, st);
    }
}

/// The drag ends; a companion held over another monitor than the press drops there.
fn drop_held(shared: &Shared, st: &mut State) {
    let Some(d) = st.drag.take() else { return };
    if d.host == d.press {
        return;
    }
    let (Some(o), Some(p)) = (st.overlays.iter().find(|o| o.label == d.host), st.pointer) else { return };
    let (x, y) = o.to_page(p.x, p.y);
    o.send(HostEvent::PointerUp { x, y });
    shared.log(json!({ "kind": "transfer", "how": "drop", "id": d.id, "overlay": o.label, "x": x, "y": y }));
}

/// The pages of these overlays are gone or start anew: a companion held through one of them is let go,
/// also on the page of another monitor that shows it by now.
pub(super) fn let_go(shared: &Shared, st: &mut State, gone: &[String]) {
    if st.drag.as_ref().is_some_and(|d| gone.iter().any(|label| d.involves(label))) {
        let _ = shared;
        st.drag = None;
    }
}

/// The cursor moved (or a button changed) while a companion may be held: hand it to the overlay
/// under the cursor when that is another one, drop it on release.
pub(super) fn follow(shared: &Shared, st: &mut State, p: super::Pointer, release: bool) {
    if release {
        drop_held(shared, st);
        return;
    }
    let Some(d) = st.drag.clone() else { return };
    if !p.pressed {
        return;
    }
    let Some(t) = st.overlays.iter().position(|o| o.monitor.bounds.contains_point(p.x, p.y)) else { return };
    if st.overlays[t].label == d.host {
        return;
    }
    // A paused (full screen) or loading overlay doesn't take it: it waits at the edge.
    if st.overlays[t].paused || st.overlays[t].events.is_none() {
        return;
    }
    if let Some(from) = st.overlays.iter().find(|o| o.label == d.host) {
        from.send(HostEvent::Remove { id: d.id.clone() });
    }
    let target = &mut st.overlays[t];
    let (x, y) = target.to_page(p.x, p.y);
    target.send(HostEvent::Hold { id: d.id.clone(), x, y });
    target.feed_at = Some(Instant::now());
    target.feed_seen = Some((p.x, p.y, p.pressed)); // it is held right there
    target.feed_out = false;
    let (label, monitor) = (target.label.clone(), target.monitor.id.clone());
    if let Some(m) = st.cast.get_mut(&d.id) {
        m.moves_to(monitor);
    }
    shared.log(json!({ "kind": "transfer", "how": "hold", "id": d.id, "from": d.host, "to": label, "x": x, "y": y }));
    if let Some(drag) = &mut st.drag {
        drag.host = label;
    }
}

/// Once a second: is it someone's time to wander to another monitor?
pub(super) fn wander(shared: &Shared, st: &mut State) {
    let now = Instant::now();
    for m in st.cast.members.iter_mut() {
        if m.leaving.is_some_and(|(_, asked)| now.duration_since(asked) > ANSWER_WITHIN) {
            m.leaving = None;
        }
    }
    if st.pause.any() || st.overlays.len() < 2 {
        return;
    }
    let State { cast, overlays, monitors, rng, drag, .. } = &mut *st;
    let ready = |id: &str| overlays.iter().any(|o| o.monitor.id == id && o.events.is_some() && !o.paused);
    let Some((id, side, to)) = cast.wanderer(monitors, now, rng, ready) else { return };
    if drag.as_ref().is_some_and(|d| d.id == id) {
        return; // in someone's hand
    }
    let Some(m) = cast.get_mut(&id) else { return };
    let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) else { return };
    m.leaving = Some((side, now));
    o.send(HostEvent::Wander { id: id.clone(), side, stay: m.stay });
    shared.log(json!({ "kind": "transfer", "how": "wander", "id": id, "overlay": o.label, "side": side, "toward": to }));
}

/// What a page answers to a `Wander`: whether it is `gone` over `side` (at `x` in its page's pixels), or
/// stayed. `stay` is the number that came with the request.
pub(super) struct Wandered {
    pub side: Side,
    pub gone: bool,
    pub x: f64,
    pub stay: u64,
}

/// The page of overlay `i` answers a `Wander` for the companion `id`.
pub(super) fn wandered(shared: &Shared, st: &mut State, i: usize, id: &str, Wandered { side, gone, x, stay }: Wandered) {
    let State { cast, overlays, monitors, .. } = &mut *st;
    let from = &overlays[i];
    let Some(m) = cast.get_mut(id) else { return };
    if m.stay == stay {
        m.leaving = None;
    }
    if m.stay != stay || m.monitor != from.monitor.id {
        // Moved meanwhile (its monitor went away, or it was dragged), or taken off the screen and put
        // there again: the page's news is old.
        shared.log(json!({ "kind": "transfer", "how": "stale", "id": id, "overlay": from.label }));
        return;
    }
    if !gone {
        shared.log(json!({ "kind": "transfer", "how": "stayed", "id": id, "overlay": from.label }));
        return;
    }
    // Over the edge: onto the monitor across it, or back where it came from when that is gone or
    // can't take it now.
    let ready = |mid: &str| overlays.iter().any(|o| o.monitor.id == mid && o.events.is_some() && !o.paused);
    let across = across(monitors, &from.monitor.id, side).filter(|t| ready(t));
    let (to, enters) = match across {
        Some(t) => (t, side.opposite()),
        None => (from.monitor.id.clone(), side),
    };
    let x_desktop = from.area.left + (x * from.unit()).round() as i32;
    let Some(target) = overlays.iter().find(|o| o.monitor.id == to) else { return };
    let at = entry_at(&target.monitor, side, x_desktop);
    m.moves_to(to);
    // A target whose page isn't attached gets it in its first configuration instead.
    target.send(HostEvent::Arrive { id: id.to_string(), side: enters, at });
    shared.log(json!({ "kind": "transfer", "how": "arrive", "id": id, "from": from.label, "to": target.label, "side": enters, "at": at }));
}
