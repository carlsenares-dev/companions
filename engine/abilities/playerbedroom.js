// Room for two beds and what is built round them, on what two player skins stand on: where all of it goes, and that whoever else is there makes room.
// Not an ability itself: the duels with beds use it (playerbedfight.js).
//
// A size is what it needs: out, in   from the middle of a bed to the outer side of what is round it and to its side toward the other one (pixels of whose it is)
//   lane     between the two (pixels at screen size): at least, and at the most
//   tall     (me) => so many of its pixels over the ground, for the highest of what they do there        stands   as high it is most of the time

import { canMakeRoom } from '../records.js';
import { bodyAt, cast, heightOf, spotPoint, spotScale, takesPlace } from '../companion.js';
import { env, clamp } from '../core.js';
import { chooseSpot } from '../acts.js';
import { hooks } from '../hooks.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, attacksInFront, castleLeft, ceiling, floorStretches, showsAt, windowList } from '../world.js';
import { takenIn } from './playerbedparts.js';
import { BLOCK } from './playercover.js';

// For beds under covers of blocks, the larger size first; room: that of makeCover (playercover.js). High enough for somebody with its hat on who leaps from the
// top of one.
const covers = (room, lane) => ({ room, out: (1 + room) * BLOCK, in: (1 + room) * BLOCK, lane, stands: (1 + room) * BLOCK, tall: me => (1 + room) * BLOCK + heightOf(me, 1) + 24 });
export const COVERED = [covers(2, [60, 84]), covers(1, [40, 60])];

// Whoever is in that part of a surface, or on the way there: { l, r } on screen, each with a bit of air.
function others(D, lo, hi, y, tall, counts = () => true) {
  const found = [];
  for (const o of cast) {
    if (D.fighters.includes(o) || !takesPlace(o) || !counts(o)) continue;
    const to = o.dest && spotPoint(o, o.dest);
    for (const box of [!o.moving && bodyAt(o, o.x, o.y, o.s, o.anchor?.rest), to && bodyAt(o, to.x, to.y, o.s, o.dest.rest)]) {
      if (box && box.b > y - tall && box.t < y + 1 && box.r > lo && box.l < hi) found.push({ l: box.l - 3 * env.S, r: box.r + 3 * env.S });
    }
  }
  return found;
}
// Where all of it fits on that surface, as near as possible to where they are: { base, from, to (from where the surface begins), sides, size, tall }. alone: with
// nobody else in the way; else only whoever can't be asked to go counts.
function placeOn(D, base, [L, R], size, alone) {
  const q = base.geom(), U = env.S;
  if (!q || (base !== FLOOR && base.kind !== 'edge') || q.sit === false) return null;
  const [l, r] = [L, R].map(me => spotScale(me, { ledge: base })), tall = Math.max(size.tall(L) * l, size.tall(R) * r), ends = (size.out + size.in) * (l + r), least = ends + size.lane[0] * U;
  if ((q.room != null && q.room < tall) || q.y - (ceiling() ?? 0) < tall) return null;
  // (In front of the windows, as the big attacks are, or behind them as everybody: then all that stands there has to be seen, and only a leap may go behind one.)
  const ups = attacksInFront() ? [1] : [1, size.stands / 2 * l, size.stands * l];
  const lo = Math.max(q.x1, 0, D.area?.x1 ?? 0), hi = Math.min(q.x2, env.W, base === FLOOR ? castleLeft() : Infinity, D.area?.x2 ?? Infinity), wins = windowList();
  let free = (base === FLOOR ? floorStretches(lo, hi) : [[lo, hi]]).filter(([a, b]) => b - a >= least);
  const without = (from, to) => { free = free.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([u, v]) => v - u >= least))); };
  for (const o of takenIn({ l: lo, r: hi, t: q.y - tall, b: q.y })) without(o.l - U, o.r + U);
  for (const o of others(D, lo, hi, q.y, tall, o => alone || o.sleeping || o.held)) without(o.l, o.r);
  for (let x = lo + 1; free.length && x < hi; x += 4 * U) if (!ups.every(up => showsAt(base, x, q.y - up, wins))) without(x - 4 * U, x + 4 * U);
  const middle = (L.x + R.x) / 2;
  let best = null;
  for (const [a, b] of free) {
    const wide = Math.min(b - a, ends + size.lane[1] * U), from = clamp(middle - wide / 2, a, b - wide), off = Math.abs(from + wide / 2 - middle);
    if (!best || off < best.off) best = { off, base, size, tall, from: from - q.x1, to: from + wide - q.x1, sides: [{ me: L, dir: 1, at: from + size.out * l - q.x1, s: l }, { me: R, dir: -1, at: from + wide - size.out * r - q.x1, s: r }] };
  }
  return best;
}
// asked: somebody wants to see it now. Then the floor will do as well, when there is no room where they are. sizes: those it can have, the first that there is room for.
export function placeFor(D, sizes, asked) {
  const pair = [...D.fighters].sort((a, b) => a.x - b.x), bases = [...pair.map(me => baseOf(me.anchor)), ...(asked ? [FLOOR] : [])].filter((b, i, all) => all.findIndex(o => o.id === b.id) === i);
  for (const size of sizes) for (const alone of [true, false]) for (const base of bases) { const place = placeOn(D, base, pair, size, alone); if (place && canMakeRoom(footprint(D, boxOf(place)), 12 * env.S)) return place; }
  return null;
}
// Where it is on the screen now: { l, r, y }.
export const boxOf = ({ base, from, to }) => { const q = base.geom(); return q && { l: q.x1 + from, r: q.x1 + to, y: q.y, q }; };
export const inTheWay = (D, place) => { const o = boxOf(place); return !!o && others(D, o.l, o.r, o.y, place.tall).length > 0; };
function footprint(D, o) {
  const n = Math.ceil((o.r - o.l) / (12 * env.S));
  return [...D.fighters, ...Array.from({ length: n }, (_, i) => ({ x: o.l + (i + 0.5) * (o.r - o.l) / n, y: o.y }))];
}
// Whoever stands there is asked to go: out at its nearer end, or somewhere else altogether.
export function asksAway(D, place) {
  const o = boxOf(place), U = env.S;
  if (!o) return;
  return hooks.makeRoom?.(footprint(D, o), 12 * U, async g => {
    for (let k = 0; k < 12; k++) {
      const spot = chooseSpot(g.me, k ? {} : { near: { x: g.me.x < (o.l + o.r) / 2 ? o.l - 14 * U : o.r + 14 * U, y: o.y } }), pt = spot && spotPoint(g.me, spot);
      if (pt && (Math.abs(pt.y - o.y) > place.tall || pt.x < o.l - 10 * U || pt.x > o.r + 10 * U)) { g.me.hurry = true; try { await travelTo(spot, g); } finally { g.me.hurry = false; } return; }
    }
  });
}
