// Where the surface somebody stands on ends, as far as it's on the screen and short of the home on the floor:
// { base, y, x1, x2 }, or null where they stand on nothing with ends (a seat). Not an ability itself: for what a move
// puts beside them.

import { env } from '../core.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';

export function endsOf(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at) return null;
  return { base, y: q.y, x1: Math.max(q.x1, 0), x2: Math.min(base === FLOOR ? castleLeft() : q.x2, q.x2, env.W) };
}
