//! Companions moving between overlays. The cast (`crate::cast`) says which monitor each one is
//! on; this keeps the pages in step with it, so nobody is lost or shown twice:
//!
//! - Wandering: now and then a free companion is asked to leave over an edge of its monitor (`Wander`),
//!   on a trip of its own or because there is more room elsewhere (`Cast::asks`), one at a time. Its page
//!   answers once it is gone (or stayed); it then comes in over the opposite edge of the monitor it was
//!   asked to go to (`Arrive`). Its settings need not come along: every page shares one store (`crate::settings`),
//!   so every runtime knows everyone's settings.
//! - Dragging across: the overlay where the press started keeps the mouse until release (it has
//!   the pointer capture), so when the cursor crosses onto another monitor the companion is
//!   handed over (`Remove` there, `Hold` here) and the cursor is fed to the new page once a frame
//!   (`Pointer`) until the button goes up (`Release`): it lands where it was dropped. `press.rs`
//!   knows what is in the hand, and ends it.
//!
//! All of that is for the look of it. An event can be lost on its way, or come late, and so can what a page says. So each
//! sign of life of a page (once a second) is answered with what is true for it (`Truth`), and it sets itself right by that.

use std::time::Instant;

use serde::Serialize;
use serde_json::json;

use super::{no_overlay, HostEvent, Overlay, Shared, State};
use crate::cast::{entry_at, Answer, Outcome};
use crate::system::Monitor;

/// What is true for an overlay's page now, whatever it has heard or said. It compares (desktop/app/agree.js): what is another way there for the second
/// time in a row isn't only on its way, so it sets that right.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct Truth {
    /// Who is to be seen there, also the one in the hand.
    cast: Vec<String>,
    /// The number of the question that is open there (`cast::Leaving`): nobody else is on the way out.
    trip: Option<u64>,
    /// The number of the grab that page has in the hand.
    grab: Option<u64>,
    /// Paused, or about to run on once it has the newest world (`Overlay::flush_world`).
    paused: bool,
    /// As in `HostEvent::Resume`: one that missed a whole pause has another one.
    stretch: u64,
}

/// For the page number `page` of the overlay `label`. None for one that was replaced or is gone: as for a window that is no overlay.
pub(super) fn truth(st: &State, label: &str, page: u64) -> Result<Truth, String> {
    let o = st.overlays.iter().find(|o| o.label == label && o.lease.is_from(page)).ok_or_else(|| no_overlay(label))?;
    Ok(Truth {
        cast: st.cast.seen_on(&o.monitor.id),
        trip: st.cast.question_on(&o.monitor.id),
        grab: st.hand.grab.as_ref().filter(|g| g.holder == label).map(|g| g.id),
        paused: o.paused || o.delivery.resume,
        stretch: o.lease.stretch(),
    })
}

/// The monitors companions can go to and leave now, in overlay order: those that are there, and whose page answers and isn't paused.
pub(super) fn taking_part(overlays: &[Overlay]) -> Vec<&Monitor> {
    overlays.iter().filter(|o| !o.unlisted && !o.paused && o.ready()).map(|o| &o.monitor).collect()
}

/// Where somebody new, or whose monitor is gone, goes to: the monitors that take part. While there is none (the pages load, or
/// everybody is hidden), those where nothing else keeps them from being seen, and if there is none of those either the primary. Never one
/// that was taken away or gave up (`Overlay::unlisted`, `given_up`) while there is another. `over`: the setting `OVER_FULL_SCREEN`.
pub(super) fn places(overlays: &[Overlay], over: bool) -> Vec<&Monitor> {
    let mut places = taking_part(overlays);
    if places.is_empty() {
        places = overlays.iter().filter(|o| !o.unlisted && !o.given_up && !o.hidden(over, false)).map(|o| &o.monitor).collect();
    }
    if places.is_empty() {
        places.extend(overlays.iter().min_by_key(|o| (o.unlisted, o.given_up)).map(|o| &o.monitor));
    }
    places
}

/// Whoever is on no monitor appears where there is room for them: theirs is gone, its overlay gave up, or the app has just
/// started. An overlay that is up shows them now, a new one gets them when its page attaches. Returns who moved.
pub(super) fn rehome(st: &mut State, now: Instant) -> Vec<String> {
    let State { cast, overlays, over_full_screen, .. } = &mut *st;
    let none_is_up = overlays.iter().all(|o| o.given_up);
    let there: Vec<&str> = overlays.iter().filter(|o| none_is_up || !o.given_up).map(|o| o.monitor.id.as_str()).collect();
    let moved = cast.rehome(&there, &places(overlays, *over_full_screen), now);
    for id in &moved {
        let Some(m) = cast.get(id) else { continue };
        if let Some(o) = overlays.iter().find(|o| o.monitor.id == m.monitor) {
            o.appear(id);
        }
    }
    moved
}

/// The cursor moved while a companion may be in the hand: over another monitor, the overlay there holds it from now on.
pub(super) fn carry(shared: &Shared, st: &mut State, p: super::Pointer) {
    let Some(g) = &st.hand.grab else { return };
    let (Some(id), from) = (g.companion.clone(), g.holder.clone()) else { return };
    let Some(t) = st.overlays.iter().position(|o| o.monitor.bounds.contains_point(p.x, p.y)) else { return };
    // A paused (full screen) or loading overlay doesn't take it: it waits at the edge.
    if st.overlays[t].label == from || st.overlays[t].paused || !st.overlays[t].ready() {
        return;
    }
    let target = &mut st.overlays[t];
    let (x, y) = target.to_page(p.x, p.y);
    target.feed_at = Some(Instant::now());
    target.feed_seen = Some((p.x, p.y, p.pressed())); // it is held right there
    target.feed_out = false;
    let (label, monitor) = (target.label.clone(), target.monitor.id.clone());
    let Some(g) = &mut st.hand.grab else { return };
    g.turn += 1;
    g.holder = label.clone();
    let (grab, turn) = (g.id, g.turn);
    if let Some(m) = st.cast.get_mut(&id) {
        m.moves_to(monitor, Instant::now());
    }
    if let Some(o) = st.overlays.iter().find(|o| o.label == from) {
        o.send(HostEvent::Remove { id: id.clone(), grab });
    }
    st.overlays[t].send(HostEvent::Hold { id: id.clone(), x, y, grab, turn });
    shared.log(json!({ "kind": "transfer", "how": "hold", "id": id, "from": from, "to": label, "x": x, "y": y, "grab": grab, "turn": turn }));
}

/// Once a second: does somebody go to another monitor?
pub(super) fn wander(shared: &Shared, st: &mut State, now: Instant) {
    let State { cast, overlays, rng, hand, .. } = &mut *st;
    cast.forgets(now);
    if overlays.len() < 2 {
        cast.rests();
        return;
    }
    let Some(id) = cast.asks(&taking_part(overlays), now, rng, |id| hand.has(id)) else { return };
    let Some(m) = cast.get(&id) else { return };
    let (Some(asked), Some(o)) = (&m.leaving, overlays.iter().find(|o| o.monitor.id == m.monitor)) else { return };
    o.send(HostEvent::Wander { id: id.clone(), side: asked.side, question: asked.question, room: asked.room });
    shared.log(json!({
        "kind": "transfer", "how": "wander", "id": id, "overlay": o.label, "side": asked.side, "toward": asked.to, "question": asked.question,
        "room": asked.room,
    }));
}

/// The page number `page` of overlay `i` answers a `Wander` for the companion `id`: `x` is where it went out, in its page's pixels.
/// One that was replaced meanwhile has nothing to say: whoever it let go is on the new one.
pub(super) fn wandered(shared: &Shared, st: &mut State, (i, page): (usize, u64), id: &str, answer: Answer, x: f64) {
    let State { cast, overlays, .. } = &mut *st;
    let from = &overlays[i];
    let outcome = if from.lease.is_from(page) {
        cast.answers(id, &from.monitor.id, answer, &taking_part(overlays), Instant::now())
    } else {
        Outcome::Old
    };
    let how = match outcome {
        Outcome::Comes { monitor, side } => {
            let Some(target) = overlays.iter().find(|o| o.monitor.id == monitor) else { return };
            let at = entry_at(&target.monitor, side, from.area.left + (x * from.unit()).round() as i32);
            // A target whose page isn't attached gets it in its first configuration instead.
            target.send(HostEvent::Arrive { id: id.to_string(), side, at });
            shared.log(json!({ "kind": "transfer", "how": "arrive", "id": id, "from": from.label, "to": target.label, "side": side, "at": at }));
            return;
        }
        Outcome::Old => "stale",
        Outcome::Stays => "stayed",
    };
    shared.log(json!({ "kind": "transfer", "how": how, "id": id, "overlay": from.label }));
}
