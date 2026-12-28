// Nobody stays over text and controls: where a host's world says `keepFree`, companions pass over anything, but they stay only where
// their body is over the desktop, over room of an app that the host knows to be free, or beside what is there.
//
// Occupied is, as far as the host tells of it, whatever has its rectangle (runtime/README.md, "World provider"):
//   every window (`occluders`), all of it that shows, also one that nobody may use. What it says itself is free is the room of a surface
//   inside it (`room` above it, and its legs' below one they may sit on), and that counts only for whoever is on that surface. A place the
//   world isn't sure of, or no longer (`byHand`), has none.
//   the desktop's own things (`icons`, and widgets: occluders behind every window, at z 0), but for the one a companion is on.
//   what lies in front of all windows (`over`).
// Not the strip of a Dock (`cuts: false`), which is wider than the Dock. And a window in front of what a companion is on covers the companion
// there (cover.js), and not the other way round.
//
// covers() is the one test. busyIn in world.js asks it, and so does whoever looks for a place, a walk's end or a way to rest, and whatever
// comes to rest somewhere without looking (restless in acts.js). The floor's free stretches (clearFloor) are for what stands there beside a
// companion: a bed, a chair, a party. Who has no place at all is out of sight until there is one: runtime/keep-free.js.
//
// Without `keepFree` nothing here is asked for more than that, and the website's script has nothing of this file (web/build.mjs).
import { env } from './core.js';
import { clockNow } from './clock.js';
import { baseOf, bodyAt } from './companion.js';
import { without } from './cover.js';
import { FLOOR, visibleOn, windowList, zOfLedge } from './world.js';

const TOUCH = 1;               // px: so far one thing may be over another: both are rounded on their way here
const LEGS = 3;                // pixels of a companion: so deep is the room below a surface inside an app that they may sit on
const MOMENT = 500;            // ms something is under one, and no window has moved, before it goes
const DOUBT = 3000;            // the same on a place that the world isn't sure of just now: an app may be read anew
const LONG = 10000;            // ms after which it goes also while some window is still on the move
const LOW = 8;                 // pixels of a companion above the floor: what stands there is this high at least

let seen = null, kept = null;  // the host's last world, and what is occupied in it: { id, z, l, t, r, b } each; null: nobody asked for it
let movedAt = -Infinity, turn = 0;
let floors = new Map();         // how high (px) -> the floor's free stretches in that world

// ---------- what is occupied ----------
const FIELDS = ['id', 'z', 'l', 't', 'r', 'b'];
const same = (a, b) => a.length === b.length && a.every((q, i) => FIELDS.every(f => q[f] === b[i][f]));
// With every new world of the host.
export function lookAt(world) {
  if (world === seen) return;
  seen = world;
  if (!world.keepFree) { kept = null; return; }
  const was = kept;
  kept = [...(world.occluders ?? []).filter(w => w.cuts !== false), ...(world.icons ?? []).map(q => ({ z: 0, ...q })), ...(world.over ?? []).map(q => ({ id: 'over', z: -Infinity, ...q }))]
    .filter(q => q.r > q.l && q.b > q.t);
  floors = new Map(); turn++;
  if (!was || !same(was, kept)) movedAt = clockNow();
}
export const keepsFree = () => kept !== null;
// No window has moved for a moment.
export const calm = () => clockNow() - movedAt >= MOMENT;
// Another number with every world the host tells.
export const worldNow = () => turn;

// ---------- the test ----------
const over = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > TOUCH && Math.min(a.b, b.b) - Math.max(a.t, b.t) > TOUCH;
const seenOf = q => q.r - q.l > TOUCH && q.b - q.t > TOUCH;
const meet = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
// The free room that a surface inside an app comes with, or null.
function roomOf(ledge) {
  const g = ledge?.geom?.();
  if (g?.room == null || g.byHand) return null;
  if (g.pill) return g.pill;
  if (ledge.kind === 'under') return { l: g.x1, r: g.x2, t: g.y, b: g.y + g.room };
  return { l: g.x1, r: g.x2, t: g.y - g.room, b: g.y + (g.sit === false ? 0 : LEGS * Math.min(env.S, g.s ?? env.S)) };
}
// Whether somebody on `ledge` (none: up in the air) covers something with a body in this box.
export function covers(box, ledge = null) {
  if (!kept || ledge?.kind === 'top') return false;          // (on somebody's head it is where that one is)
  // (A chair and a bed stand on the floor, as in cover.js.)
  const on = ledge?.kind === 'chair' || ledge?.kind === 'bed' ? FLOOR : ledge, z = on ? zOfLedge(on) : Infinity;
  const its = q => !!on && (q.id === on.id || (q.z === 0 && q.id === on.ownerId));    // the icon or widget it is on
  const under = kept.filter(q => q.z <= z && over(q, box) && !its(q));
  if (!under.length) return false;
  const shows = without(box, kept.filter(q => q.z > z && over(q, box))), own = on?.ownerId ? under.find(q => q.id === on.ownerId) : null;
  if (!own) return shows.some(part => under.some(q => over(q, part)));
  // In its own window it is over the room there or over something. What lies behind that window is under the rest of it only.
  const room = roomOf(on), rest = shows.flatMap(part => without(part, [own]));
  return shows.some(part => over(part, own) && without(meet(part, own), room ? [room] : []).some(seenOf)) || rest.some(part => under.some(q => q !== own && over(q, part)));
}

// ---------- one that covers something where it is ----------
const since = new WeakMap();                                   // a companion -> since when it has, in one go
// Whether it goes: not at once, as windows move and an app is read piece by piece. `is`: whether it covers something just now.
export function goesFrom(me, is) {
  if (!kept) return is;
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
  if (!kept) return [[lo, hi]];
  const wins = windowList(), body = bodyAt(me, 0, y, s), room = roomOf(ledge);
  const ok = x => visibleOn(ledge, x, y, s, wins) && !covers({ ...body, l: body.l + x, r: body.r + x }, ledge);
  if (hi <= lo) return ok(lo) ? [[lo, hi]] : [];
  const ends = [body.l, body.r], looks = [...ends, 0, -8 * s, 8 * s, -4.8 * s, 4.8 * s], turns = new Set([lo, hi]);
  const by = (list, points) => {
    for (const q of list) if (q && q.b > body.t - TOUCH && q.t < body.b + 2 * TOUCH) for (const side of [q.l, q.r]) for (const p of points) if (side - p > lo && side - p < hi) turns.add(side - p);
  };
  by(kept, ends); by([...wins, { ...body, l: 0, r: env.W }], looks); by([room], ends);
  const at = [...turns].sort((a, b) => a - b), free = [];
  for (let i = 1; i < at.length; i++) {
    if (!ok((at[i - 1] + at[i]) / 2)) continue;
    if (free.at(-1)?.[1] === at[i - 1]) free.at(-1)[1] = at[i]; else free.push([at[i - 1], at[i]]);
  }
  return free.map(([a, b]) => { const in_ = Math.min(0.5, (b - a) / 2); return [a + in_, b - in_]; });   // (at its very end it would touch)
}
// The stretches of the floor with nothing over them up to so many pixels of a companion; null: nobody asked for that.
export function clearFloor(tall = LOW) {
  if (!kept) return null;
  const high = tall * env.S;
  if (!floors.has(high)) {
    const { x1, x2, y } = FLOOR.geom(), z = zOfLedge(FLOOR), band = { l: x1, r: x2, t: y - high, b: y };
    floors.set(high, without(band, kept.filter(q => q.z <= z && over(q, band)).map(q => ({ ...band, l: q.l, r: q.r }))).map(q => [q.l, q.r]).sort((a, b) => a[0] - b[0]));
  }
  return floors.get(high);
}
