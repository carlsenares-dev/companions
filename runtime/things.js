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

// `gesture`: gesture.js. shown(): things are drawn now (not while paused, or with nobody on screen); without it none has a
// box. release(pointerId): the input lets go of that pointer. changed(): the boxes are others now, before the next frame.
export function createThings({ gesture, shown, release, changed }) {
  // In the order they came: { thing, group, given, since, late, under }. given: its boxes as the host has them (null:
  // none), and since when it has any. late: those it had, for the one frame in which it gives none any more but is still
  // drawn there: a press that was on its way to us then is nobody's. under: it came to the pointer, not the pointer to it.
  const list = [];
  let pointer = null, looking = false;       // where the pointer is, as far as anybody knows; null: not here
  const tell = () => { if (!looking) changed(); };

  function look(it) {
    if (!shown()) { it.given = it.late = null; return; }
    if (!list.includes(it) || gesture.holds(it)) return;       // (gone with one before it; or in the hand: as at the press)
    let boxes;
    try { boxes = [].concat(it.thing.box() ?? []).filter(isBox); } catch (e) { it.group.failed(e); return; }
    // A click where the pointer rests is meant for what was there: one that comes there waits until the pointer has left.
    it.under = !!pointer && inside(boxes, pointer) && (it.under || !inside(it.given, pointer));
    const now = boxes.length && !it.under ? boxes : null;
    if (now && !it.given) it.since = clockNow();
    it.late = now || it.under ? null : it.given;
    it.given = now;
  }
  function pointerAt(pt) {
    pointer = pt;
    const first = list.filter(it => pt && inside(it.given, pt) && clockNow() - it.since < TOO_SOON && !gesture.holds(it));
    for (const it of first) { it.under = true; it.given = null; }
    if (first.length) tell();
  }
  // The boxes for the host.
  function regions() {
    if (!looking) {
      looking = true;
      try { for (const it of [...list]) look(it); } finally { looking = false; }
    }
    return list.filter(it => it.given).map(({ thing, given }) => {
      const parts = given.map(({ x, y, width, height }) => ({ x, y, width, height }));
      const x = Math.min(...parts.map(b => b.x)), y = Math.min(...parts.map(b => b.y));
      return { id: thing.id, exact: true, x, y, width: Math.max(...parts.map(b => b.x + b.width)) - x, height: Math.max(...parts.map(b => b.y + b.height)) - y, parts };
    });
  }

  // A press at pt: the one drawn last first, of those in `front` of the companions or of the others. What took it, or null.
  // `over`: nothing is in the hand, but the press is used up: nobody below it is asked.
  function press(pointerId, pt, front) {
    for (const it of [...list].reverse()) {
      if (!!it.thing.front !== front || !list.includes(it)) continue;
      if (inside(it.late, pt)) return { thing: it.thing.id, over: true };
      if (!inside(it.given, pt)) continue;
      let hand = null;
      const guarded = (how, then = () => {}) => at => { try { hand[how]?.(at); } catch (e) { it.group.failed(e); } then(); };
      const over = () => { look(it); it.late = null; tell(); };   // (it isn't drawn where it was grabbed any more)
      try { hand = it.thing.down(pt); } catch (e) { it.group.failed(e); }
      if (!hand) continue;
      // In its `down` it was taken away, or the runtime stopped, or something else came into the hand: it's over already.
      if (!list.includes(it) || !shown() || gesture.busy()) { guarded('cancel')(); return { thing: it.thing.id, over: true }; }
      gesture.begin(pointerId, it, { move: guarded('move'), up: guarded('up', over), cancel: guarded('cancel', over) }, pt, () => release(pointerId));
      return { thing: it.thing.id };
    }
    return null;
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
        list.push({ thing, group: mine, given: null, since: 0, late: null, under: false });
      },
      remove(thing) { drop(list.filter(it => it === of(thing))); },
      // Whether a click can still come for it: the host has a box of it.
      open: thing => !!of(thing)?.given,
      clear,
      close() { closed = true; clear(); },
    };
  }

  return {
    group, regions, press, pointerAt,
    any: () => list.length > 0,
  };
}
