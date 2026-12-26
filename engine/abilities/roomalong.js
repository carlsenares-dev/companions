// Room along the surface somebody stands on, for a row of things or for others beside it: whether it's there on this
// side, and a place at a certain distance from a friend. Not an ability itself (Gopher's and Tux's moves).

import { env } from '../core.js';
import { cast, reachOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { sameSurface } from './company.js';

// Whether there's room for `far` of its pixels beside it on this side (1 right, -1 left): surface, on screen, and
// nobody standing there. `but`: one who may.
export function roomFor(me, side, far, but = null) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || q.at || base.kind === 'text') return false;
  const lo = Math.max(q.x1, 0) + s, hi = Math.min(q.x2, env.W, base === FLOOR ? castleLeft() : Infinity) - s, end = me.x + side * far * s;
  if (end < lo || end > hi) return false;
  for (let d = 12; d < far - 8; d += 12) if (!visibleOn(base, me.x + side * d * s, q.y, s)) return false;
  return !cast.some(o => o !== me && o !== but && o.alpha > 0.5 && Math.abs(o.y - q.y) < 3 * s && (o.x - me.x) * side > 0 && Math.abs(o.x - me.x) - reachOf(o) * o.s < far * s);
}
// The side with that much room (the one with more of it, if both have), or 0.
export function sideFor(me, far) {
  const q = me.anchor && baseOf(me.anchor).geom(), more = q && q.x2 - me.x < me.x - q.x1 ? -1 : 1;
  return [more, -more].find(side => roomFor(me, side, far)) || 0;
}
// Where it goes to stand `far` of its pixels from F's middle, on its own side of F if there's room: null when it's there
// already (`near` enough), false when there's no place for that.
export function spotFrom(me, F, far, near = 4) {
  const s = me.s, own = Math.sign(me.x - F.x) || 1, base = F.anchor && baseOf(F.anchor), q = base?.geom();
  if (sameSurface(me, F) && Math.abs(Math.abs(me.x - F.x) / s - far) < near) return null;
  const side = q && [own, -own].find(k => roomFor(F, k, (far + reachOf(me)) * s / F.s, me));
  return side ? { ledge: base, dx: F.x + side * far * s - q.x1, rest: 'stand' } : false;
}
