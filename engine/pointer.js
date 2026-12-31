// The person's pointer, for companions that play with it ("Pointer play", the catalog's
// `pointer`) and to keep them out of its way. The pointer is the person's tool, so play is calm,
// short and never in the way:
//
// - Only where it is, as the host's input reports it (runtime/README.md: input): never what is
//   under it, never which keys. A pointer that can't hover (a touch screen: there is none between
//   taps) or that left the screen (another monitor, out of the browser window) is no one's to play with.
// - It invites play while it idles or wanders slowly, or comes close to a companion and lingers.
// - The person is working with it while they type, click, scroll or drag, and for a moment after
//   it moved with purpose (fast and straight, going somewhere): then every play stops at once, and
//   none starts. A companion never goes where the pointer is (only beside it, keeping clear, so the
//   pointer never ends up over it), so it never takes a click meant for what's under the pointer.
//   (A few times in a snowfall a snowball bursts right beside its tip, with rules of its own: engine/weather/teasing.js.)
//
// The runtime feeds it every input signal (pointerInput); what it keeps is a few numbers and the
// last two seconds of where the pointer went. calls decides whether it invites a companion to play.

import { clockNow } from './clock.js';
import { env } from './core.js';
import { heightOf } from './companion.js';
import { unseen } from './cover.js';
import { can } from './catalog.js';
import { ability } from './abilities.js';
import { playsFor } from './plays-here.js';

const HISTORY = 2000;            // ms of where the pointer went that it keeps
const PURPOSE_MS = 300;          // over this long, a move with purpose...
const PURPOSE_WAY = 150;         // ...goes at least this far (logical pixels, net)...
const STRAIGHT = 0.7;            // ...and about straight (net way / way travelled)
const PURPOSE_AFTER = 1200;      // ms it still counts as working after a move with purpose (the click that follows)
const BUSY_AFTER = 3500;         // ms after a key, a click, a scroll or a drag
const SLOW = 220;                // logical pixels a second: slower than this, the pointer wanders
const REST = 1500;               // ms without moving: the pointer rests
const FORGET = 60000;            // ms of rest after which a resting pointer no longer calls (the person left)
const LINGER = 1400;             // ms close to a companion: it lingers there
const NEAR = 26;                 // how close is close, its pixels from its body

// ---------- where the pointer is ----------
const pt = { x: 0, y: 0, here: false, hover: false, pressed: false, seen: false,
  since: -Infinity, movedAt: -Infinity, busyAt: -Infinity, hurryAt: -Infinity, heldAt: -Infinity, pressAt: -Infinity, handAt: -Infinity };
const trail = [];                // { t, x, y }, oldest first: the last HISTORY ms, and where it was before that

// Every input signal the runtime hears: `move` (with `pointerType` and `pressed` when the host
// knows them), `out` (it left this screen), `down`, `up`, `cancel`, `key`, `activity` (a click,
// a scroll), `idle`. Answers whether the person did something: a `move` may only say once more where it is. (A browser does
// that when something comes under the pointer or goes, maybe with an `out` before it, a host when it can't know what the page saw itself.)
export function pointerInput(e, now = clockNow()) {
  switch (e.type) {
    case 'move': {
      // (Less than a pixel: they round its place each in their own way. A hand that goes on that slowly adds up.)
      const pressed = !!e.pressed, again = pt.seen && pressed === pt.pressed && Math.hypot(e.x - pt.x, e.y - pt.y) < 1;
      if (pressed && !pt.pressed) pt.pressAt = now;
      Object.assign(pt, { seen: true, hover: e.pointerType !== 'touch', pressed });
      if (pressed) pt.busyAt = pt.heldAt = now;            // dragging something
      if (again && pt.here) return pressed;
      if (!pt.here) { pt.here = true; pt.since = now; trail.length = 0; }
      if (again) { trail.push({ t: now, x: pt.x, y: pt.y }); return pressed; }
      Object.assign(pt, { x: e.x, y: e.y, movedAt: now });
      trail.push({ t: now, x: e.x, y: e.y });
      while (trail.length > 2 && trail[1].t < now - HISTORY) trail.shift();
      if (withPurpose(now)) pt.hurryAt = now;
      break;
    }
    case 'out': pt.here = false; pt.pressed = false; trail.length = 0; break;
    case 'down': pt.pressed = true; pt.busyAt = pt.heldAt = pt.pressAt = pt.handAt = now; break;
    case 'up': case 'cancel': pt.pressed = false; pt.busyAt = pt.heldAt = pt.handAt = now; break;
    case 'activity': pt.busyAt = pt.heldAt = now; if (!e.wheel) pt.pressAt = pt.handAt = now; break;     // (a press on something else, too)
    case 'key': pt.busyAt = now; break;
    default: break;
  }
  return e.type !== 'out' && e.type !== 'idle';
}
// Forgets it all (a runtime going away, or the gallery starting a recording).
export function resetPointer() {
  Object.assign(pt, { here: false, hover: false, pressed: false, seen: false, since: -Infinity, movedAt: -Infinity, busyAt: -Infinity, hurryAt: -Infinity, heldAt: -Infinity, pressAt: -Infinity, handAt: -Infinity });
  trail.length = 0;
}

const lp = px => px / (env.unit || 1);                    // canvas pixels to logical ones
// Where it was at time t (the last place it was seen by then).
function at(t) {
  for (let i = trail.length - 1; i >= 0; i--) if (trail[i].t <= t) return trail[i];
  return trail[0];
}
// The way travelled from time t to now (canvas pixels).
function way(t) {
  let d = 0;
  for (let i = trail.length - 1; i > 0 && trail[i].t > t; i--) d += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
  return d;
}
// Going somewhere: far and about straight over the last PURPOSE_MS.
function withPurpose(now) {
  const from = at(now - PURPOSE_MS), to = trail[trail.length - 1];
  if (!from || !to) return false;
  const net = Math.hypot(to.x - from.x, to.y - from.y);
  return lp(net) >= PURPOSE_WAY && net >= STRAIGHT * way(now - PURPOSE_MS);
}

// The pointer on this screen ({ x, y, hover }), or null. For the eyes that follow it (the runtime).
export const pointerAt = () => (pt.here ? { x: pt.x, y: pt.y, hover: pt.hover } : null);
// The point a play may use, including the last place it was seen for a Show me.
export const pointerForPlay = shown => (pt.here && pt.hover || shown && pt.seen ? { x: pt.x, y: pt.y } : null);
// Where it was so many ms ago (canvas pixels), or null: it wasn't here yet, or it is one that can't hover.
export function pointerWas(ms, now = clockNow()) {
  const was = pt.hover && at(now - ms);
  return was && was.t <= now - ms ? { x: was.x, y: was.y } : null;
}
// The way it went with no button down, from where it is now back to where it was so many ms ago at most, or `after` ms after the last press or drag (or a turn of the wheel): each place it was at,
// the newest first, goes to visit(x, y), until that says false. None for a pointer that can't hover. (Nothing is made for it: it may be asked in every frame.)
export function eachPlace(visit, ms, after, now = clockNow()) {
  if (!pt.here || !pt.hover || pt.pressed) return;
  const since = Math.max(now - ms, pt.heldAt + after);
  for (let i = trail.length - 1; i >= 0 && trail[i].t >= since; i--) if (visit(trail[i].x, trail[i].y) === false) return;
}
// How far it went over the last `ms` (canvas pixels): a lot of it wakes sleepers (the runtime).
export const travelled = (ms, now = clockNow()) => (pt.here ? way(now - ms) : 0);
// The person is busy: typing, clicking, scrolling or dragging just now. They are working with it: that, or it just
// moved with purpose.
export const busy = (now = clockNow()) => pt.pressed || now - pt.busyAt < BUSY_AFTER;
export const working = (now = clockNow()) => busy(now) || now - pt.hurryAt < PURPOSE_AFTER;
// Their hand alone, on whatever it presses, a thing of ours too (runtime/work.js leaves those out): when it last began to press,
// and for how long it has let go by now (0 while it holds something).
export const pressBegan = () => pt.pressAt;
export const sincePress = (now = clockNow()) => (pt.pressed ? 0 : now - pt.handAt);
// It could be played with now: a pointer that hovers, here, and nobody working with it.
export const calm = (now = clockNow()) => pt.here && pt.hover && !working(now);
// How long it has rested where it is (0 while it moves or isn't here).
export const restingFor = (now = clockNow()) => (pt.here ? now - pt.movedAt : 0);
// Wandering: it moved in the last moment, slowly.
const wanders = now => now - pt.movedAt < 500 && lp(way(now - 1000)) < SLOW;

// How far the point is from its body (its box as last drawn, else where its body stands), canvas
// pixels; 0 inside it.
export function distanceTo(me, p = pt) {
  const s = me.s, b = me.bbox || { l: me.x - 7 * s, r: me.x + 7 * s, t: me.y - heightOf(me), b: me.y };
  return Math.hypot(Math.max(b.l - p.x, 0, p.x - b.r), Math.max(b.t - p.y, 0, p.y - b.b));
}
// The room it keeps around the pointer (canvas pixels): the hit regions' own margins and a little more.
export const clearOf = (me, s = me.s) => 3 * s + 6 * (env.unit || 1);
// Close to it (but not on it: the person may be about to pick it up) the whole last `ms`.
function lingers(me, ms, now) {
  if (now - pt.since < ms) return false;
  const near = p => { const d = distanceTo(me, p); return d > clearOf(me) && d < NEAR * me.s; };
  if (!near(pt)) return false;
  for (let i = trail.length - 1; i >= 0; i--) {
    if (!near(trail[i])) return false;
    if (trail[i].t <= now - ms) break;                     // where it was when the time began
  }
  return true;
}

// ---------- whether to play ----------
// A design's own way to play with the pointer ("pointer" in its "moves"), or null for the shared one.
export const ownPlay = me => ability(me.design.moves?.pointer)?.pointer || null;
// Whether the pointer invites it to play now: it plays with it (its switch), it isn't waiting after
// the last time, and the pointer is calm (and not left alone for a long while: nobody is there)
// and lingers close to it. One whose own play reaches the
// whole screen ("reach": "screen": Neko, Cursor) also comes when the pointer rests or wanders
// anywhere it can see, unless it would play an animation somebody drew there: that one waits for it close by. None plays from under a window. Cheap enough to ask every frame while it rests (acts.js: dwell).
export function calls(me, now = clockNow()) {
  const rest = restingFor(now);
  if (!calm(now) || rest > FORGET || now < (me.pointerAgain || 0) || !can(me, 'pointer') || unseen(me)) return false;
  if (lingers(me, LINGER, now)) return true;
  return ownPlay(me)?.reach === 'screen' && distanceTo(me) >= clearOf(me) && (rest > REST || wanders(now)) && !playsFor(me.design)?.pointerHere(me, now);
}
