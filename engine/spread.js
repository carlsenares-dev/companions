// Ambient: everybody spread over the whole screen, and nobody standing there like a statue.
//
// Where several are on one bar while a window, an icon or a line elsewhere is free, one of them is more and more likely to go there
// with its next thing to do. Nothing sends it: no moment at which it has to, no least distance between two, and nothing that opens
// starts anything. Two may well end up side by side, after a game, say.
//
// How crowded a place is counts between every two, the same from either side. So whoever goes only where it is clearly less crowded
// for itself makes it less crowded for all of them together, and they come to rest once they are spread, instead of going on for ever.
import { clockNow } from './clock.js';
import { chance, clamp, env, rand, wait, weighted } from './core.js';
import { baseOf, cast, setShape, spotPoint, takesPlace } from './companion.js';
import { unseen } from './cover.js';
import { findSpots } from './acts.js';
import { surfacesNow, visibleOn } from './world.js';

// ---------- how crowded ----------
const REACH = 1.2;             // as far as others are felt: so many times the room each of them has, if the screen were shared out
const BAR = 40;                // up to so many points higher or lower is the same bar, whatever it is made of
const SAME_BAR = 0.3;          // how much each other one on the same bar counts, however far along it
const LEAST = 0.25;            // a trip has to make it at least so much less crowded
const TRIP = 0.6;              // ... and more by so much, the farther it is (this for as far as the screen is wide)
const PLENTY = 0.9;            // so much more than that, and it wants to go as much as it ever does

const others = me => cast.filter(o => o !== me && !o.atHome && takesPlace(o) && !unseen(o))
  .map(o => (o.dest && spotPoint(o, o.dest)) || { x: o.x, y: o.y }).filter(o => Number.isFinite(o.x + o.y));
export function crowded(x, y, all) {
  const reach = REACH * Math.sqrt(env.W * env.H / (all.length + 1));
  return all.reduce((sum, o) => sum + Math.max(0, 1 - Math.hypot(o.x - x, o.y - y) / reach) ** 2 +
    SAME_BAR * Math.max(0, 1 - Math.abs(o.y - y) / (BAR * env.unit)), 0);
}

// ---------- what stays ----------
// How much of the last minutes one could stand at a place on the screen: 0 to 1, the longer ago the less it counts. It is kept by
// where that is, and not by the surface's name: a window read anew, an edge in other pieces are the same place, and a window that was
// moved is a new one. Whoever switches windows all the time has companions on what stays.
const LOOKS = 2000;            // ms between two looks
const FADES = 3 * 60000;       // ms until about two thirds of it are what was there since
const WIDE = 48, HIGH = 6;     // a place is so large (points)
const DOUBTFUL = 0.6, SURE = 0.9;      // below this it doesn't count at all, and from this on fully
let steady = new Map(), looked = -Infinity, screen = '';
const column = x => Math.floor(x / (WIDE * env.unit)), row = y => Math.round(y / (HIGH * env.unit));

// For the frame loop, while anybody is in Ambient.
export function watch(now = clockNow()) {
  if (now < looked + LOOKS && now >= looked) return;
  // (What is there at the start has always been there, for all it knows; also on another screen, or after nobody looked for a while.)
  const size = [env.W, env.H, env.unit].join(), anew = size !== screen || !(now >= looked && now - looked < 30 * LOOKS), more = 1 - Math.exp(-(now - looked) / FADES);
  if (anew) steady = new Map();
  looked = now; screen = size;
  const here = new Set();
  for (const l of surfacesNow().surfaces) {
    for (let c = column(l.x1); c <= column(l.x2); c++) {
      const x = clamp((c + 0.5) * WIDE * env.unit, l.x1, l.x2);
      if (!here.has(row(l.y) + ' ' + c) && visibleOn(l, x, l.y, Math.min(env.S, l.s ?? env.S))) here.add(row(l.y) + ' ' + c);
    }
  }
  if (anew) { for (const key of here) steady.set(key, 1); return; }
  for (const [key, much] of steady) if (!here.has(key)) { if (much * (1 - more) < 0.03) steady.delete(key); else steady.set(key, much * (1 - more)); }
  for (const key of here) { const much = steady.get(key) ?? 0; steady.set(key, much + (1 - much) * more); }
}
export function stays(x, y) {
  const c = column(x), r = row(y);
  return Math.max(...[r - 1, r, r + 1].map(q => steady.get(q + ' ' + c) ?? 0));
}

// ---------- where it would rather be ----------
const SAME_PLACE = 160;        // points: it is still about where it was
const LONG = 15 * 60000;       // after so long in one place it wants to go as much as it ever does for that alone
const WEARY = 0.6;             // ... and so much that is, as if its place were that much more crowded
const AGAIN = 2 * 60000;       // ms a surface is left out after there was no way to it
const ACROSS = 4, DOWN = 3;    // of several places close together only the best counts: the screen in so many parts
const since = new WeakMap(), noWay = new Map();

function timeHere(me, now) {
  const was = since.get(me);
  if (was && Math.hypot(was.x - me.x, was.y - me.y) <= SAME_PLACE * env.unit) return now - was.at;
  since.set(me, { x: me.x, y: me.y, at: now });
  return 0;
}
// Somewhere else on the screen with more room, and how much it would like to go there: { spot, pull } (pull up to 1), or null.
export function roomier(me) {
  const now = clockNow(), long = timeHere(me, now), from = baseOf(me.anchor).id, all = others(me);
  const here = crowded(me.x, me.y, all) + WEARY * Math.min(1, long / LONG) - LEAST, parts = new Map();
  if (here <= 0) return null;
  for (const [id, until] of noWay) if (until <= now) noWay.delete(id);
  for (const { spot, x, y, tight, w } of findSpots(me, { filter: l => l.id !== from && !noWay.has(l.id), lean: false })) {
    if (tight) continue;
    const sure = baseOf(spot).id === 'floor' ? 1 : clamp((stays(x, y) - DOUBTFUL) / (SURE - DOUBTFUL), 0, 1);
    const far = TRIP * Math.hypot(x - me.x, y - me.y) / env.W;
    const pull = clamp((here - crowded(x, y, all) - far) / PLENTY, 0, 1) * sure;
    const part = Math.floor(x / env.W * ACROSS) + ' ' + Math.floor(y / env.H * DOWN);
    if (pull > (parts.get(part)?.pull ?? 0)) parts.set(part, { spot, pull, w });
  }
  if (!parts.size) return null;
  const places = [...parts.values()], { spot } = weighted(places, p => p.w * p.pull ** 2);
  return { spot, pull: Math.max(...places.map(p => p.pull)) };
}
export function noWayTo(spot) { noWay.set(baseOf(spot).id, clockNow() + AGAIN); }

// ---------- no statue ----------
// It looks at something on its screen for a while: mostly to where the others are, or to where there is more of it. Afterwards its eyes
// stay there as often as not, instead of coming back to the person at once. Whoever stands and has a side view turns that way now and then.
export async function glance(g) {
  const { me } = g, p = me.pose;
  if (p.eyes === 'closed') return;
  const near = others(me).filter(o => Math.abs(o.x - me.x) > 10 * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
  const toward = Math.sign((near && chance(0.6) ? near.x : env.W / 2) - me.x) || 1, dir = chance(0.75) ? toward : -toward, aside = dir < 0 ? 'left' : 'right';
  const turns = me.anchor?.rest === 'stand' && me.shapes.side && chance(0.35);
  p.eyes = aside;
  await wait(rand(700, 1500), g);
  if (turns) {
    setShape(me, 'normal', 'side', dir);
    try { await wait(rand(4000, 9000), g); } finally { setShape(me, 'normal', 'front'); }
  } else await wait(rand(1500, 4000), g);
  if (chance(0.25)) { p.eyes = 'up'; await wait(rand(800, 1800), g); }
  p.eyes = chance(0.65) ? aside : 'center';
}
