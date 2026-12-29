// Text and controls kept free (`keepFree` in a host's world), as far as it is about a companion: when one that covers something goes, and
// where on a surface there is room for its body. What is occupied, and the test for a body in a box, are in occupied.js, and busyIn in world.js
// asks for that: so does whoever looks for a place, a walk's end or a way to rest, and whatever comes to rest somewhere without looking
// (restless in acts.js). Who has no place at all is out of sight until there is one: runtime/keep-free.js.
//
// The website's script has nothing of this file (web/build.mjs).
import { env } from './core.js';
import { clockNow } from './clock.js';
import { baseOf, bodyAt } from './companion.js';
import { TOUCH, calm, keepsFree, occupied, roomOf } from './occupied.js';
import { busyIn, visibleOn, windowList } from './world.js';

const MOMENT = 500;            // ms something is under one, and no window has moved, before it goes
const DOUBT = 3000;            // the same on a place that the world isn't sure of just now: an app may be read anew
const LONG = 10000;            // ms after which it goes also while some window is still on the move

// ---------- one that covers something where it is ----------
const since = new WeakMap();                                   // a companion -> since when it has, in one go
// Whether it goes: not at once, as windows move and an app is read piece by piece. `is`: whether it covers something just now.
export function goesFrom(me, is) {
  if (!keepsFree()) return is;
  if (!is) { since.delete(me); return false; }
  const now = clockNow();
  if (!since.has(me)) since.set(me, now);
  const ms = now - since.get(me);
  return (ms >= (baseOf(me.anchor).geom?.()?.byHand ? DOUBT : MOMENT) && calm()) || ms >= LONG;
}

// ---------- where there is room ----------
// The parts of [lo, hi] on a surface at the height y where one may stand and is seen, all of them. What that depends on only changes
// where an end of its body, or a point it is looked at (visibleOn), comes to a side of something: one look between two such places is enough.
export function clear(me, ledge, y, s, lo, hi) {
  if (!keepsFree()) return [[lo, hi]];
  const wins = windowList(), body = bodyAt(me, 0, y, s), room = roomOf(ledge);
  const ok = x => visibleOn(ledge, x, y, s, wins) && !busyIn({ ...body, l: body.l + x, r: body.r + x }, ledge);
  if (hi <= lo) return ok(lo) ? [[lo, hi]] : [];
  const ends = [body.l, body.r], looks = [...ends, 0, -8 * s, 8 * s, -4.8 * s, 4.8 * s], turns = new Set([lo, hi]);
  const by = (list, points) => {
    for (const q of list) if (q && q.b > body.t - TOUCH && q.t < body.b + 2 * TOUCH) for (const side of [q.l, q.r]) for (const p of points) if (side - p > lo && side - p < hi) turns.add(side - p);
  };
  by(occupied(), ends); by([...wins, { ...body, l: 0, r: env.W }], looks); by([room], ends);
  const at = [...turns].sort((a, b) => a - b), free = [];
  for (let i = 1; i < at.length; i++) {
    if (!ok((at[i - 1] + at[i]) / 2)) continue;
    if (free.at(-1)?.[1] === at[i - 1]) free.at(-1)[1] = at[i]; else free.push([at[i - 1], at[i]]);
  }
  return free.map(([a, b]) => { const in_ = Math.min(0.5, (b - a) / 2); return [a + in_, b - in_]; });   // (at its very end it would touch)
}
