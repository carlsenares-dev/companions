// Things a person can grab that aren't companions (the weather's snowball). README.md (Things that can be grabbed) says what
// one has to give. They come in groups, one per owner, so an owner's end or error takes its own along.
//
// The host decides from the boxes given out last who gets a press: we, or the program underneath. So a press is judged
// by the same boxes, never by newer ones: a thing nobody was told of takes none.
import { clockNow } from '../engine/clock.js';
import { report } from './clock.js';

const EDGE = 0.01;                           // pixels: a point's place reaches a page as a rounded number
const inside = (boxes, p) => !!boxes?.some(b => p.x >= b.x - EDGE && p.x <= b.x + b.width + EDGE && p.y >= b.y - EDGE && p.y <= b.y + b.height + EDGE);
const isBox = b => b && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(b[k])) && b.width > 0 && b.height > 0;

// ms: a pointer that is on it within this time was there first. The host tells where it is a moment late, and nobody aims
// that fast.
const TOO_SOON = 100;
// ms: one that gave way (`lets`) takes nothing for this long, so that whoever wanted what lies behind it gets on with that.
const AGAIN = 10000;

// `gesture`: gesture.js. shown(): things are drawn now (not while paused, or with nobody on screen); without it none has a
// box. release(pointerId): the input lets go of that pointer. changed(): the boxes are others now, before the next frame.
// gaveWay(): one of them just did.
export function createThings({ gesture, shown, release, changed, gaveWay }) {
  // In the order they came: { thing, group, given, since, late, under, gave }. given: its boxes as the host has them (null:
  // none), and since when it has any. late: those it had, for the one frame in which it gives none any more but is still
  // drawn there: a press that was on its way to us then is nobody's. under: it came to the pointer, not the pointer to it.
  // gave: when it gave way, until it has boxes again (null: it didn't).
  const list = [];
  let pointer = null, looking = false;       // where the pointer is, as far as anybody knows; null: not here
  const tell = () => { if (!looking) changed(); };
  // The person has just set it down where the pointer is, and may take it right up again.
  function placed(it) {
    try { return it.gave === null && !!it.thing.placed?.(); } catch (e) { it.group.failed(e); return false; }
  }

  function look(it) {
    if (!shown()) { it.given = it.late = null; return; }
    if (!list.includes(it) || gesture.holds(it)) return;       // (gone with one before it; or in the hand: as at the press)
    if (it.gave !== null && clockNow() - it.gave < AGAIN) { it.given = it.late = null; return; }
    let boxes;
    try { boxes = [].concat(it.thing.box() ?? []).filter(isBox); } catch (e) { it.group.failed(e); return; }
    // A click where the pointer rests is meant for what was there: one that comes there waits until the pointer has left.
    it.under = !!pointer && inside(boxes, pointer) && (it.under || !inside(it.given, pointer)) && !placed(it);
    if (!it.under) it.gave = null;
    const now = boxes.length && !it.under ? boxes : null;
    if (now && !it.given) it.since = clockNow();
    it.late = now || it.under ? null : it.given;
    it.given = now;
  }
  function pointerAt(pt) {
    pointer = pt;
    const first = list.filter(it => pt && inside(it.given, pt) && clockNow() - it.since < TOO_SOON && !gesture.holds(it) && !placed(it));
    for (const it of first) { it.under = true; it.given = null; }
    if (first.length) tell();
  }
  // Its boxes are gone at once, without the frame `late` is for: what lies behind it is what was meant.
  function giveWay(it) {
    it.gave = clockNow();
    gaveWay();
    if (gesture.holds(it)) return;                             // (when it's let go)
    it.given = it.late = null;
    tell();
  }
  // The boxes for the host. `lets`: that one gives way.
  function regions() {
    if (!looking) {
      looking = true;
      try { for (const it of [...list]) look(it); } finally { looking = false; }
    }
    return list.filter(it => it.given).map(({ thing, given }) => {
      const parts = given.map(({ x, y, width, height }) => ({ x, y, width, height }));
      const x = Math.min(...parts.map(b => b.x)), y = Math.min(...parts.map(b => b.y));
      return { id: thing.id, exact: true, ...(thing.lets && { lets: true }), x, y, width: Math.max(...parts.map(b => b.x + b.width)) - x, height: Math.max(...parts.map(b => b.y + b.height)) - y, parts };
    });
  }

  // A press at pt: the one drawn last first, of those in `front` of the companions or of the others. What took it, or null.
  // `over`: nothing is in the hand, but the press is used up: nobody below it is asked. `button`: which one, if the host says so
  // (0: the left one, or a touch). One that gives way does so for any other.
  function press(pointerId, pt, front, button) {
    for (const it of [...list].reverse()) {
      if (!!it.thing.front !== front || !list.includes(it)) continue;
      if (inside(it.late, pt)) return { thing: it.thing.id, over: true };
      if (!inside(it.given, pt)) continue;
      if (it.thing.lets && button) { giveWay(it); return { thing: it.thing.id, over: true }; }
      let hand = null;
      const guarded = (how, then = () => {}) => at => { try { hand[how]?.(at); } catch (e) { it.group.failed(e); } then(); };
      // (It isn't drawn where it was grabbed any more. Told to give way while it was in the hand, it does so from now on.)
      const over = () => { if (it.gave !== null) it.gave = clockNow(); look(it); it.late = null; tell(); };
      try { hand = it.thing.down(pt); } catch (e) { it.group.failed(e); }
      if (!hand) continue;
      // In its `down` it was taken away, or the runtime stopped, or something else came into the hand: it's over already.
      if (!list.includes(it) || !shown() || gesture.busy()) { guarded('cancel')(); return { thing: it.thing.id, over: true }; }
      gesture.begin(pointerId, it, { move: guarded('move'), up: guarded('up', over), cancel: guarded('cancel', over) }, pt, () => release(pointerId));
      return { thing: it.thing.id };
    }
    return null;
  }

  // A turn of the wheel at pt: what would be asked first for a press there gives way, if it does that at all. companionAt(pt):
  // the companion there.
  function wheel(pt, companionAt) {
    if (gesture.busy()) return;
    const first = front => list.findLast(it => !!it.thing.front === front && inside(it.given, pt));
    const it = first(true) ?? (companionAt(pt) ? null : first(false));
    if (it?.thing.lets) giveWay(it);
  }

  // An owner's: failed(error) hears what goes wrong in one of its things.
  function group(failed) {
    const mine = { failed };
    let closed = false;
    const of = thing => list.find(it => it.group === mine && it.thing === thing);
    function drop(gone) {
      if (!gone.length) return;
      for (const it of gone) list.splice(list.indexOf(it), 1);
      for (const it of gone) gesture.take(it);
      tell();
    }
    const clear = () => drop(list.filter(it => it.group === mine));
    return {
      // One with the same id takes its place.
      add(thing) {
        if (closed || of(thing)) return;
        drop(list.filter(it => it.thing.id === thing.id));
        list.push({ thing, group: mine, given: null, since: 0, late: null, under: false, gave: null });
      },
      remove(thing) { drop(list.filter(it => it === of(thing))); },
      // Whether a click can still come for it: the host has a box of it.
      open: thing => !!of(thing)?.given,
      // It gives way now.
      lets(thing) { const it = of(thing); if (it) giveWay(it); },
      clear,
      close() { closed = true; clear(); },
    };
  }

  return {
    group, regions, press, pointerAt, wheel,
    any: () => list.length > 0,
  };
}
