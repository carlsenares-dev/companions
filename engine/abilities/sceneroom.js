// Room for a scene in which a companion puts things down beside it. A scene says once what it needs, in its own pixels from the middle
// of its feet, with everything it ever draws inside: `ahead` (to the side it plays on), `behind` (to the other one) and `high`. The same
// sums say whether it can begin, and whether all of it still fits at any moment later:
//
//   const NEEDS = { ahead: 28, behind: 23, high: 20 };
//   room: me => !!sceneRoom(me, NEEDS),
//   async idle(g) {
//     const spot = sceneRoom(g.me, NEEDS);
//     if (!spot) return;
//     [g] = asLongAs([g], spot.holds);          // (footing.js)
//     ... spot.side is the side it plays on (1 right, -1 left) ...
//     } finally { ... }                         // clears everything away, also when the scene is over early
//
// Over at once then, when its window gets too narrow for it or goes up under the top of the screen, when the page moves and there is text
// under it, or when the host puts the companion on something else. What stands there has to go along with the surface by itself (footing,
// placeOn). With friends: stillRoom for where they stand once they are there, and sameSurface for each of them. In `finally` ask isCurrent
// of the tokens the scene was given, not of these. Not an ability itself.

import { env } from '../core.js';
import { freeBeside } from '../apart.js';
import { baseOf } from '../travel.js';
import { FLOOR, busyIn, castleLeft, ceiling, restsOnFloor, visibleOn } from '../world.js';
import { roomierSide } from './endsof.js';
import { placeOn } from './footing.js';

const WIDE = 16;                 // a window in front is looked for this often along it (its pixels: as wide as visibleOn looks)
const ROUNDED = 0.01;            // (what a sum of parts of a pixel is off by)

// The box on screen it needs with its feet at x on that surface, or null where the surface, as it is now, has no room for that: between its
// ends and those of the screen, under what is above it, on a stretch of the floor that is free, and over nothing of the host's own.
function boxAt(base, x, s, side, { ahead, behind, high }) {
  const q = base.geom();
  if (!q || q.at || base.kind === 'text') return null;
  const [left, right] = side > 0 ? [behind, ahead] : [ahead, behind], box = { l: x - left * s, r: x + right * s, t: q.y - high * s, b: q.y };
  if (box.l < Math.max(q.x1, 0) - ROUNDED || box.r > Math.min(q.x2, env.W, base === FLOOR ? castleLeft() : Infinity) + ROUNDED) return null;
  if (high * s > Math.min(q.room ?? Infinity, q.clearance ?? Infinity, (q.told ?? q.y) - (ceiling() ?? 0)) + ROUNDED) return null;
  return (base !== FLOOR || restsOnFloor(box.l, box.r)) && !busyIn(box, base) ? box : null;
}

// Whether the scene can begin with its feet at x on that surface: there is room for it, with no window in front and nobody else in it
// (`but`: friends who take part).
export function roomAt(me, base, x, side, needs, but = []) {
  const { s } = me, box = boxAt(base, x, s, side, needs);
  if (!box || !freeBeside(me, { but, least: 0, over: 0 })(x, x, box.b, s, { l: box.l - x, r: box.r - x, t: box.t, b: box.b }).length) return false;
  const n = Math.max(1, Math.floor((box.r - box.l) / (WIDE * s))), step = (box.r - box.l) / n;
  for (let k = 0; k < n; k++) if (!visibleOn(base, box.l + (k + 0.5) * step, box.b, s)) return false;
  return true;
}

// Whether all of it still fits, from where it stands when this is called: to be asked at any moment from then on.
export function stillRoom(me, side, needs) {
  const base = baseOf(me.anchor), at = placeOn(base, me.x, me.y);
  return () => !!me.anchor && baseOf(me.anchor).id === base.id && !!boxAt(base, at().x, me.s, side, needs);
}

// Room for it where it stands, on the side it prefers or else the other: { side, holds() }, or null.
export function sceneRoom(me, needs, prefer = roomierSide(me)) {
  const base = me.anchor && baseOf(me.anchor), side = base && [prefer, -prefer].find(k => roomAt(me, base, me.x, k, needs));
  return side ? { side, holds: stillRoom(me, side, needs) } : null;
}
