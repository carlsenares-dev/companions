// Napping in a corner, as a little ghost does (Mallow): it drifts over to the nearer end of what
// it's on (the corner of the screen on the floor, the corner of a window on its top; the other end
// when someone's there already, and where it is when both are taken or far), tucks itself
// up small and round (its "tuck" look) and fades to half see-through, rising and sinking slowly as
// it breathes, a little fainter and a little stronger. Waking, it comes back solid.

import { animate } from '../core.js';
import { aboveHead, bodyAt, insideMargin, spotScale } from '../companion.js';
import { freeBeside } from '../apart.js';
import { nextChange, setTo } from '../changes.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, floorRest, floorStretches, visibleOn } from '../world.js';

const FADED = 0.55;              // how solid it is asleep (at least half: it can still be picked up and clicked)
const STEPS = 12;                // asleep it fades in and out by that many
const NEAR = 4;                  // already this close to the corner (its pixels), it stays where it is
const FAR = 160;                 // a corner further than this (its pixels) is too far to go for a nap

// How high it breathes at a time (screen pixels), and how much of its fading in and out has come (0..1).
const risen = (me, now) => Math.round((0.5 + 0.5 * Math.sin(now / 1300)) * me.s);
const solid = now => Math.round((0.5 + 0.5 * Math.sin(now / 1900)) * STEPS) / STEPS;
const next = new WeakMap();      // me -> when it breathes by a pixel next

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
  const ends = me.x - lo < hi - me.x ? [lo, hi] : [hi, lo], free = freeBeside(me), body = bodyAt(me, 0, geo.y, s);
  for (const x of ends) {
    if (Math.abs(x - me.x) < NEAR * s) return null;                // it's in its corner already
    if (Math.abs(x - me.x) > FAR * s || !free(x, x, geo.y, s, body).length || !visibleOn(base, x, geo.y, s)) continue;
    return { ledge: base, dx: x - geo.x1, rest: 'stand' };
  }
  return null;
}

export default {
  label: 'Naps in a corner',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, corner = cornerOf(me);
      if (corner) await travelTo(corner, g);
      Object.assign(me.pose, { variant: 'tuck', eyes: 'closed', armL: 'none', armR: 'none' });
      await animate(1000, g, t => { me.alpha = 1 - (1 - FADED) * t; });
      next.set(me, nextChange(now => setTo(t => risen(me, t), now)));
    },
    // Breathing slowly, and fading a little in and out.
    sleeping(me, now) {
      me.bob = risen(me, now);
      me.alpha = FADED + 0.1 * solid(now);
      me.nextPicture = next.get(me)?.(now) ?? Infinity;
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
