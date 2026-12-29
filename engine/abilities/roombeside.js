// Room beside a companion on its surface for something it puts down there (a page to
// write on, a little shrine): on the side it prefers, else the other, inside the surface's ends, short of the home
// on the floor, and not under a window. Never on a line of text or a seat at its end (a page's
// words would be covered). Not an ability itself.

import { chance } from '../core.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';

// Where a thing `w` of its pixels wide goes, `gap` pixels from its side: { side (1 right, -1 left),
// x (the thing's middle on screen), ledge, dx (from the surface's left end) }, or null.
export function roomBeside(me, w, { gap = 2, prefer = chance(0.5) ? 1 : -1 } = {}) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || base.kind === 'text' || q.at) return null;
  const s = me.s, lo = q.x1 + 2 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 2 * s;
  const off = (me.shapes.normal.bw / 2 + gap + w / 2) * s;
  for (const side of [prefer, -prefer]) {
    const x = me.x + side * off;
    if (x - (w / 2) * s >= lo && x + (w / 2) * s <= hi && visibleOn(base, x, q.y, s)) return { side, x, ledge: base, dx: x - q.x1 };
  }
  return null;
}
