//! Whose the mouse is: the press that is down now, and what is in the person's hand with it.
//!
//! - The press belongs to whoever it began on until every button is up again, whatever becomes of the companions and
//!   things there: an overlay (its window accepts the mouse where it began), or the apps underneath. That alone
//!   decides whether an overlay takes the mouse meanwhile; a press from elsewhere that is dragged over a companion
//!   stays the app's.
//! - A grab is a companion or a thing in the hand. It has one number, from its page (desktop/app/hand.js), wherever
//!   it goes: carried over another monitor, the overlay there holds it from then on, and what the one before says
//!   about it changes nothing. It ends once: its page says so, or the button it began with goes up
//!   (`HostEvent::Release`), or whoever holds or pressed it can't any more (`HostEvent::Cancel`).
//!
//! The page and the tracker see the same press in either order, a few milliseconds apart: what a page says of one
//! the tracker hasn't seen waits for it (`Early`), and what it says of one that is over already only tells whether
//! that was work (`Ended`).
//!
//! The tracker looks every 8 ms: a press that begins and is dragged across a companion's edge between two looks is
//! judged where the second one finds it.

use std::time::{Duration, Instant};

use serde_json::json;

use super::{HostEvent, Overlay, Pointer, Shared, State};

/// A page and the tracker tell of the same press within this.
const APART: Duration = Duration::from_millis(100);

/// Whoever is let go of further than this from where they were taken (logical pixels) was put there.
const MOVED: f64 = 50.0;

/// The numbers of a page's grabs count up from its own number times this (desktop/app/hand.js).
const GRABS: u64 = 1 << 20;

/// A press, until every button is up.
#[derive(Debug)]
struct Press {
    /// The buttons it began with: when those are up, the grab is over.
    buttons: u8,
    /// The overlay it began on; None: the apps underneath.
    owner: Option<String>,
    /// That overlay takes the mouse. Not any more after a pause or with a new page: then nobody of ours does.
    ours: bool,
    began: Instant,
    place: (i32, i32),
    /// Where the buttons it began with were all up for the first time. Another one can still be down, and the mouse goes on.
    up: Option<(i32, i32)>,
    /// Its page said what was there.
    said: bool,
}

/// A companion or a thing in the hand.
#[derive(Clone, Debug)]
pub(super) struct Grab {
    pub id: u64,
    /// How often it went to another monitor.
    pub turn: u32,
    /// None: it stays on its monitor (a thing, or a companion that only visits for a Show me).
    pub companion: Option<String>,
    /// The overlay where the press began, and the one that holds it now.
    press: String,
    pub holder: String,
    /// Where it was taken.
    from: (i32, i32),
}

/// What a page said of a press before the tracker saw it.
#[derive(Debug)]
struct Early {
    label: String,
    grab: u64,
    thing: bool,
    companion: Option<String>,
    /// It let go again already.
    over: bool,
    at: Instant,
}

/// A press on an overlay that ended before its page said anything of it.
#[derive(Debug)]
struct Ended {
    label: String,
    at: Instant,
    /// Where it began, and where the button went up.
    from: (i32, i32),
    place: (i32, i32),
}

#[derive(Debug, Default)]
pub(super) struct Hand {
    press: Option<Press>,
    pub grab: Option<Grab>,
    /// Its page said just now that this one is over. That was a release if the button goes up now too.
    let_go: Option<(Grab, Instant)>,
    early: Option<Early>,
    ended: Option<Ended>,
}

/// What a page says of a grab (the command `set_capture`).
#[derive(Clone, Debug)]
pub(super) struct Said {
    pub page: u64,
    pub grab: u64,
    pub turn: u32,
    pub active: bool,
    /// None: a thing.
    pub companion: Option<String>,
}

impl Hand {
    /// While a button is down: whether `label` takes the mouse. None: no button is, and what is under the cursor decides.
    pub fn takes(&self, label: &str) -> Option<bool> {
        self.press.as_ref().map(|p| p.ours && p.owner.as_deref() == Some(label))
    }

    /// The overlay a companion was brought to in the hand: its page can't see the mouse for it, so it is told where it is.
    pub fn guest_of(&self) -> Option<&str> {
        self.grab.as_ref().filter(|g| g.turn > 0).map(|g| g.holder.as_str())
    }

    pub fn has(&self, id: &str) -> bool {
        self.grab.as_ref().is_some_and(|g| g.companion.as_deref() == Some(id))
    }

    /// `id` isn't held any more, and its page knows.
    pub fn forget(&mut self, id: &str) {
        if self.has(id) {
            self.grab = None;
        }
    }
}

fn overlay<'a>(st: &'a State, label: &str) -> Option<&'a Overlay> {
    st.overlays.iter().find(|o| o.label == label)
}

/// The button of the grab `grab` is up at `at` (physical pixels): its page on `label` hears it.
fn release(st: &State, label: &str, grab: u64, at: (i32, i32)) {
    if let Some(o) = overlay(st, label) {
        let (x, y) = o.to_page(at.0, at.1);
        o.send(HostEvent::Release { grab, x, y });
    }
}

fn cancel(st: &State, label: &str, grab: u64) {
    if let Some(o) = overlay(st, label) {
        o.send(HostEvent::Cancel { grab });
    }
}

/// What is in the hand is let go without a release. It is over before anybody hears of it.
fn call_off(shared: &Shared, st: &mut State, why: &str) {
    if let Some(g) = st.hand.grab.take() {
        cancel(st, &g.holder, g.id);
        shared.log(json!({ "kind": "grab", "how": "cancel", "why": why, "grab": g.id, "companion": g.companion, "overlay": g.holder }));
    }
}

/// The grab `grab` of the page of `label`, which took what is in it at `from`.
fn new_grab(st: &State, label: &str, grab: u64, companion: Option<String>, from: (i32, i32)) -> Grab {
    let here = overlay(st, label).map(|o| &o.monitor.id);
    let companion = companion.filter(|id| st.cast.get(id).is_some_and(|m| Some(&m.monitor) == here));
    Grab { id: grab, turn: 0, companion, press: label.to_string(), holder: label.to_string(), from }
}

/// `label` has it in the hand from now on.
fn grabbed(shared: &Shared, st: &mut State, label: &str, grab: u64, companion: Option<String>) {
    call_off(shared, st, "another grab");
    let from = st.hand.press.as_ref().map(|p| p.place).unwrap_or_default();
    st.hand.grab = Some(new_grab(st, label, grab, companion, from));
}

/// The page of `label` says only now that it grabbed something, and the button is up already: it went up at `at`.
fn grabbed_late(st: &mut State, label: &str, grab: u64, companion: Option<String>, from: (i32, i32), at: (i32, i32), now: Instant) {
    release(st, label, grab, at);
    let g = new_grab(st, label, grab, companion, from);
    put_down(st, &g, at, now);
}

/// The person let go of it at `at`. On another monitor than where they took it, or some way off, they put it there, and it
/// stays for a while (`Cast::put`). A click or a little push is nothing of that kind.
fn put_down(st: &mut State, g: &Grab, at: (i32, i32), now: Instant) {
    let (Some(id), Some(o)) = (&g.companion, overlay(st, &g.holder)) else { return };
    let way = f64::from(at.0 - g.from.0).hypot(f64::from(at.1 - g.from.1));
    if g.holder != g.press || way > MOVED * o.scale() {
        st.cast.put(id, now);
    }
}

/// The tracker's look at the buttons.
pub(super) fn look(shared: &Shared, st: &mut State, p: Pointer, now: Instant) {
    if st.hand.press.is_none() && p.pressed() {
        begins(shared, st, p, now);
    }
    let Some(press) = &mut st.hand.press else { return };
    let (over, all_up) = (press.buttons & p.buttons == 0, !p.pressed());
    if over {
        press.up = press.up.or(Some((p.x, p.y)));
        let let_go = st.hand.let_go.take().filter(|(_, at)| now.saturating_duration_since(*at) < APART).map(|(g, _)| g);
        let grab = st.hand.grab.take();
        if let Some(g) = &grab {
            release(st, &g.holder, g.id, (p.x, p.y));
            shared.log(json!({ "kind": "grab", "how": "release", "grab": g.id, "companion": g.companion, "overlay": g.holder }));
            if g.turn > 0 {
                shared.log(json!({ "kind": "transfer", "how": "drop", "id": g.companion, "overlay": g.holder }));
            }
        }
        if let Some(g) = grab.or(let_go) {
            put_down(st, &g, (p.x, p.y), now);
        }
    }
    if all_up {
        st.work.released(now);
        let Some(Press { owner, ours, said, place, up, .. }) = st.hand.press.take() else { return };
        st.hand.ended = owner.filter(|_| ours && !said).map(|label| Ended { label, at: now, from: place, place: up.unwrap_or((p.x, p.y)) });
    }
}

/// The system doesn't say where the mouse is (Windows, while a permission prompt is there), so a release would go unseen,
/// and the next press would pass for this one: what is in the hand is let go, and nobody of ours takes the mouse until
/// every button was up.
pub(super) fn unseen(shared: &Shared, st: &mut State) {
    call_off(shared, st, "the mouse can't be seen");
    if let Some(p) = &mut st.hand.press {
        p.ours = false;
    }
}

/// A button went down. The press lands on the overlay that is (or is about to be) accepting the mouse there. If its page
/// spoke of a grab just now, that is the one; what any other page said came late and means a press that is over.
fn begins(shared: &Shared, st: &mut State, p: Pointer, now: Instant) {
    let owner = st.overlays.iter().find(|o| !o.paused && o.area.contains_point(p.x, p.y) && (o.accepting || o.over(p))).map(|o| o.label.clone());
    let (early, late) = match st.hand.early.take() {
        Some(e) if Some(&e.label) != owner.as_ref() => (None, Some(e)),
        early => (early, None),
    };
    if let Some(e) = late {
        st.work.missed();
        if !e.over {
            cancel(st, &e.label, e.grab);
        }
    }
    st.hand.ended = None;
    st.work.pressed(owner.is_some(), now);
    shared.log(json!({ "kind": "press", "x": p.x, "y": p.y, "accepted_by": owner.as_slice() }));
    st.hand.press = Some(Press { buttons: p.buttons, ours: owner.is_some(), owner, began: now, place: (p.x, p.y), up: None, said: early.is_some() });
    if let Some(e) = early {
        st.work.grabbed(e.thing);
        if !e.over {
            grabbed(shared, st, &e.label, e.grab, e.companion);
        }
    }
}

/// Between two changes: a press only its page saw was too short for the tracker, and is over.
pub(super) fn tick(st: &mut State, now: Instant) {
    let Some(e) = st.hand.early.take_if(|e| now.saturating_duration_since(e.at) >= APART) else { return };
    st.work.missed();
    if let (false, Some(p)) = (e.over, st.pointer) {
        release(st, &e.label, e.grab, (p.x, p.y));
    }
}

/// The page of `label` grabbed something, or let it go.
pub(super) fn says(shared: &Shared, st: &mut State, label: &str, said: Said, now: Instant) {
    let Said { page, grab, turn, active, companion } = said;
    let Some(o) = st.overlays.iter_mut().find(|o| o.label == label) else { return };
    if !o.lease.is_from(page) {
        return; // (a page that is gone)
    }
    if let Some(g) = st.hand.grab.as_ref().filter(|g| g.id == grab) {
        // Only whoever holds it now ends it.
        if !active && g.turn == turn && g.holder == label {
            st.hand.let_go = st.hand.grab.take().map(|g| (g, now));
        }
        return;
    }
    if let Some(e) = st.hand.early.as_mut().filter(|e| e.grab == grab) {
        e.over |= !active;
        return;
    }
    // From here on it is the first word of a grab that began here, or it changes nothing.
    if turn != 0 || grab / GRABS != page || grab <= o.grabs {
        return;
    }
    o.grabs = grab;
    let (paused, thing) = (o.paused, companion.is_none());
    let young = |t: Instant| now.saturating_duration_since(t) < APART;
    match &mut st.hand.press {
        // On this overlay, or it was just judged to be the app's underneath: a page only sees what reached its window.
        Some(p) if !paused && ((p.ours && p.owner.as_deref() == Some(label)) || (p.owner.is_none() && young(p.began))) => {
            (p.owner, p.ours, p.said) = (Some(label.to_string()), true, true);
            let (from, up) = (p.place, p.up);
            st.work.grabbed(thing);
            match up {
                _ if !active => {}
                Some(at) => grabbed_late(st, label, grab, companion, from, at, now),
                None => grabbed(shared, st, label, grab, companion),
            }
            return;
        }
        Some(_) => {}
        None => {
            if let Some(e) = st.hand.ended.take_if(|e| e.label == label) {
                if young(e.at) {
                    st.work.ended(thing);
                    grabbed_late(st, label, grab, companion, e.from, e.place, now);
                    return;
                }
            }
            if !paused {
                if st.hand.early.replace(Early { label: label.to_string(), grab, thing, companion, over: !active, at: now }).is_some() {
                    st.work.missed();
                }
                return;
            }
        }
    }
    if active {
        cancel(st, label, grab); // (its page paused, or that press isn't its)
    }
}

/// The overlay `label` can't hold anything from now on: it pauses, its page is gone or loads anew, or its monitor is
/// gone. What it holds or pressed is let go. A press that began on it stays nobody else's until the button is up.
pub(super) fn leaves(shared: &Shared, st: &mut State, label: &str, why: &str) {
    if st.hand.grab.as_ref().is_some_and(|g| g.press == label || g.holder == label) {
        call_off(shared, st, why);
    }
    if let Some(p) = st.hand.press.as_mut().filter(|p| p.owner.as_deref() == Some(label)) {
        p.ours = false;
    }
    if let Some(e) = st.hand.early.take_if(|e| e.label == label) {
        cancel(st, label, e.grab);
    }
    st.hand.ended.take_if(|e| e.label == label);
}
