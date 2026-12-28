// What nobody may stay over where a host keeps text and controls free (`keepFree` in its world): companions pass over anything, but they stay
// only where their body is over the desktop, over room of an app that the host knows to be free, or beside what is there.
//
// Occupied is, as far as the host tells of it, whatever has its rectangle (runtime/README.md, "World provider"):
//   every window (`occluders`), all of it that shows, also one that nobody may use. What it says itself is free is the room of a surface
//   inside it (`room` above it, and its legs' below one they may sit on), and that counts only for whoever is on that surface. A place the
//   world isn't sure of, or no longer (`byHand`), has none.
//   the desktop's own things (`icons`, and widgets: occluders behind every window, at z 0), but for the one a companion is on.
//   what lies in front of all windows (`over`), also over free room inside one of them.
// Not the strip of a Dock (`cuts: false`), which is wider than the Dock. And a window in front of what a companion is on covers the companion
// there (cover.js), and not the other way round.
//
// covers() is the one test, and world.js asks it for everybody (busyIn). The floor's free stretches (clearFloor) are for what stands there
// beside a companion: a bed, a chair, a party. All of it goes by boxes and surfaces alone; what a companion makes of it is in keep-free.js.
//
// Without `keepFree` nothing here is asked for more than that, and the website's script has nothing of this file (web/build.mjs).
import { env } from './core.js';
import { clockNow } from './clock.js';
import { without } from './boxes.js';

export const TOUCH = 1;        // px: so far one thing may be over another: both are rounded on their way here
const LEGS = 3;                // pixels of a companion: so deep is the room below a surface inside an app that they may sit on
const MOMENT = 500;            // ms without a window moving
const LOW = 8;                 // pixels of a companion above the floor: what stands there is this high at least

let seen = null, kept = null;  // the host's last world, and what is occupied in it: { id, z, l, t, r, b } each (`front`: before all windows); null: nobody asked for it
let movedAt = -Infinity, turn = 0;
let floors = new Map();        // how high (px) -> the floor's free stretches in that world

const FIELDS = ['id', 'z', 'l', 't', 'r', 'b'];
const same = (a, b) => a.length === b.length && a.every((q, i) => FIELDS.every(f => q[f] === b[i][f]));
// With every new world of the host.
export function lookAt(world) {
  if (world === seen) return;
  seen = world;
  if (!world.keepFree) { kept = null; return; }
  const was = kept;
  kept = [...(world.occluders ?? []).filter(w => w.cuts !== false), ...(world.icons ?? []).map(q => ({ z: 0, ...q })), ...(world.over ?? []).map(q => ({ ...q, id: 'over', z: -Infinity, front: true }))]
    .filter(q => q.r > q.l && q.b > q.t);
  floors = new Map(); turn++;
  if (!was || !same(was, kept)) movedAt = clockNow();
}
export const keepsFree = () => kept !== null;
// All of it, or null: nobody asked for it.
export const occupied = () => kept;
// No window has moved for a moment.
export const calm = () => clockNow() - movedAt >= MOMENT;
// Another number with every world the host tells.
export const worldNow = () => turn;

// ---------- the test ----------
const over = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > TOUCH && Math.min(a.b, b.b) - Math.max(a.t, b.t) > TOUCH;
const seenOf = q => q.r - q.l > TOUCH && q.b - q.t > TOUCH;
const common = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
// The free room that a surface inside an app comes with, or null.
export function roomOf(ledge) {
  const g = ledge?.geom?.();
  if (g?.room == null || g.byHand) return null;
  if (g.pill) return g.pill;
  if (ledge.kind === 'under') return { l: g.x1, r: g.x2, t: g.y, b: g.y + g.room };
  return { l: g.x1, r: g.x2, t: g.y - g.room, b: g.y + (g.sit === false ? 0 : LEGS * Math.min(env.S, g.s ?? env.S)) };
}
// Whether somebody on `ledge` (none: up in the air) covers something with a body in this box. The floor, and how far in front a surface
// is (`zOf`), are the world's to say.
export function covers(box, ledge, floor, zOf) {
  if (!kept || ledge?.kind === 'top') return false;          // (on somebody's head it is where that one is)
  // (A chair and a bed stand on the floor, as in cover.js.)
  const on = ledge?.kind === 'chair' || ledge?.kind === 'bed' ? floor : ledge, z = on ? zOf(on) : Infinity;
  const its = q => !!on && (q.id === on.id || (q.z === 0 && q.id === on.ownerId));    // the icon or widget it is on
  const under = kept.filter(q => q.z <= z && over(q, box) && !its(q));
  if (!under.length) return false;
  const shows = without(box, kept.filter(q => q.z > z && over(q, box))), own = on?.ownerId ? under.find(q => q.id === on.ownerId) : null;
  if (!own) return shows.some(part => under.some(q => over(q, part)));
  // In its own window it is over the room there or over something. What lies behind that window is under the rest of it only, what lies in
  // front of all windows is over that room, too.
  const room = roomOf(on), rest = shows.flatMap(part => without(part, [own]));
  return shows.some(part => (over(part, own) && without(common(part, own), room ? [room] : []).some(seenOf)) || under.some(q => q.front && over(q, part)))
    || rest.some(part => under.some(q => q !== own && over(q, part)));
}
// The stretches of the floor with nothing over them up to so many pixels of a companion; null: nobody asked for that.
export function clearFloor(floor, zOf, tall = LOW) {
  if (!kept) return null;
  const high = tall * env.S;
  if (!floors.has(high)) {
    const { x1, x2, y } = floor.geom(), z = zOf(floor), band = { l: x1, r: x2, t: y - high, b: y };
    floors.set(high, without(band, kept.filter(q => q.z <= z && over(q, band)).map(q => ({ ...band, l: q.l, r: q.r }))).map(q => [q.l, q.r]).sort((a, b) => a[0] - b[0]));
  }
  return floors.get(high);
}
