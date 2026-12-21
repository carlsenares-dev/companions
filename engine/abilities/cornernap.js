// Napping in a corner, as a little ghost does (Mallow): it drifts over to the nearer end of what
// it's on (the corner of the screen on the floor, the corner of a window on its top; the other end
// when someone's there already, and where it is when both are taken or far), tucks itself
// up small and round (its "tuck" look) and fades to half see-through, rising and sinking slowly as
// it breathes, a little fainter and a little stronger. Waking, it comes back solid.

import { animate } from '../core.js';
import { cast, aboveHead, insideMargin, spotScale, spotPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, floorRest, floorStretches, visibleOn } from '../world.js';

const FADED = 0.55;              // how solid it is asleep (at least half: it can still be picked up and clicked)
const NEAR = 4;                  // already this close to the corner (its pixels), it stays where it is
const FAR = 160;                 // a corner further than this (its pixels) is too far to go for a nap

// The nearer end of the surface it's on, where it may stay (on the floor, of the stretch it's on), or null.
// (A little star naps in a corner too: starnap.js.)
export function cornerOf(me) {
  const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
  if (!geo) return null;
  const s = me.s, half = geo.inside ? insideMargin(me, spotScale(me, { ledge: base })) : 9 * s;
  let lo = geo.x1 + half, hi = (base === FLOOR ? Math.min(geo.x2, castleLeft()) : geo.x2) - half;
  if (base === FLOOR && floorRest()) {
    const piece = floorStretches(lo - half, hi + half).find(([a, b]) => me.x >= a + half - 1 && me.x <= b - half + 1);
    if (!piece) return null;
    lo = Math.max(lo, piece[0] + half); hi = Math.min(hi, piece[1] - half);
  }
  if (hi < lo) return null;
  // The nearer end, or the other one when someone's there already (not too far off).
  const ends = me.x - lo < hi - me.x ? [lo, hi] : [hi, lo];
  for (const x of ends) {
    if (Math.abs(x - me.x) < NEAR * s) return null;                // it's in its corner already
    if (Math.abs(x - me.x) > FAR * s || taken(me, x, geo.y) || !visibleOn(base, x, geo.y, s)) continue;
    return { ledge: base, dx: x - geo.x1, rest: 'stand' };
  }
  return null;
}

// Is another companion there, or on its way there?
function taken(me, x, y) {
  const near = q => q && Math.hypot(q.x - x, q.y - y) < 20 * me.s;
  return cast.some(o => o !== me && o.alpha > 0 && (near(o) || near(o.dest && spotPoint(o, o.dest))));
}

export default {
  label: 'Naps in a corner',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, corner = cornerOf(me);
      if (corner) await travelTo(corner, g);
      Object.assign(me.pose, { variant: 'tuck', eyes: 'closed', armL: 'none', armR: 'none' });
      await animate(1000, g, t => { me.alpha = 1 - (1 - FADED) * t; });
    },
    // Breathing slowly, and fading a little in and out.
    sleeping(me, now) {
      me.bob = Math.round((0.5 + 0.5 * Math.sin(now / 1300)) * me.s);
      me.alpha = FADED + 0.1 * (0.5 + 0.5 * Math.sin(now / 1900));
    },
    zeds: aboveHead,
    async wakeUp(g) {
      const me = g.me, a0 = me.alpha;
      await animate(700, g, t => { me.alpha = a0 + (1 - a0) * t; });
      me.alpha = 1;
      Object.assign(me.pose, { variant: null, armL: 'side', armR: 'side' });
    },
  },
};
