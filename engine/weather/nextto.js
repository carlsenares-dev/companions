// Where somebody stands right beside a snowman, on the side where it is already: for whoever brings one of the person's own something (gift.js), and whoever keeps one company (company.js).
import { env } from '../core.js';
import { baseOf, cast, marginOn, onScreen, takesPlace } from '../companion.js';
import { pointerAt } from '../pointer.js';
import * as world from '../world.js';

// besideOf(me, dir, man, leans): how far from its middle that is (building.js).
export function createNextTo({ men, besideOf }) {
  // How far the pointer is from a stretch of the edge, as high as that one is with whoever stands beside it.
  function pointerFrom({ heap, balls, s }, x1, x2) {
    const p = pointerAt();
    return p ? Math.hypot(Math.max(x1 - p.x, 0, p.x - x2), Math.max(heap.y + balls.at(-1).top * s - p.y, 0, p.y - heap.y)) : Infinity;
  }
  // The places beside it and further back on the same side, with the bounds of the way there; or null if the way is blocked.
  // `high`: how near above or below the edge (units) another one is in its way. `gap`: so many of its pixels are left between the two; `leans`: it is to lean on it (roomFor in builders.js).
  function placeFor(me, man, { near: far, back, high }, { gap = 0, leans = 0 } = {}) {
    const { heap, x } = man, ledge = baseOf(me.anchor), edge = ledge.geom(), dir = Math.sign(x - me.x) || 1, half = me.shapes.normal.bw / 2 * me.s, wins = world.windowList();
    if (!edge || Math.abs(x - me.x) > far * env.S) return null;
    const near = x - dir * (besideOf(me, dir, man, leans) + gap * me.s), margin = marginOn(me, edge, me.s), [a, b] = onScreen(me, me.s, edge.x1 + margin, edge.x2 - margin);
    if (near < a || near > b) return null;
    const ends = Math.min(b, Math.max(a, near - dir * back * me.s)), lo = Math.min(me.x, near, ends) - half, hi = Math.max(me.x, near, ends) + half;
    const taken = cast.some(o => o !== me && takesPlace(o) && Math.abs(o.y - heap.y) < high * env.S && o.x > lo - half && o.x < hi + half) || men.inTheWay(heap, lo, hi, man);
    if (!taken && heap.pieces.some(({ x1, x2 }) => x1 <= lo + half && x2 >= hi - half) && [near, ends].every(at => world.visibleOn(ledge, at, heap.y, me.s, wins))) return { near, ends, dir, ledge, lo: Math.min(lo, x), hi: Math.max(hi, x) };
    return null;
  }
  return { pointerFrom, placeFor };
}
