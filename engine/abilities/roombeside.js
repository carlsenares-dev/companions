// Room beside a companion on its surface for something it puts down there (a page to
// write on, a little shrine): on the side it prefers, else the other, inside the surface's ends, short of the home
// on the floor, and not under a window. Never on a line of text or a seat at its end (a page's
// words would be covered). Not an ability itself.

import { freeBeside } from '../apart.js';
import { env, chance } from '../core.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';

// Where a thing `w` of its pixels wide goes, `gap` pixels from its side: { side (1 right, -1 left),
// x (the thing's middle on screen), ledge, dx (from the surface's left end) }, or null.
// With a height, keep its whole place clear of the others too.
export function roomBeside(me, w, { gap = 2, height = 0, prefer = chance(0.5) ? 1 : -1 } = {}) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || base.kind === 'text' || q.at) return null;
  const s = me.s, lo = q.x1 + 2 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 2 * s;
  const off = (me.shapes.normal.bw / 2 + gap + w / 2) * s;
  if (height && Math.min(q.y, q.room ?? Infinity) < height * s) return null;
  const free = height && freeBeside(me, { least: 0, over: 0 });
  for (const side of [prefer, -prefer]) {
    const x = me.x + side * off;
    if (height) {
      const half = w * s / 2;
      if (x - half < 0 || x + half > env.W || !free(x, x, q.y, s, { l: -half, r: half, t: q.y - height * s, b: q.y }).length) continue;
    }
    if (x - (w / 2) * s >= lo && x + (w / 2) * s <= hi && visibleOn(base, x, q.y, s)) return { side, x, ledge: base, dx: x - q.x1 };
  }
  return null;
}
