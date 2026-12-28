// Filling up as it walks (Almost): it sets off at 0 % and its bar fills with the way it has come, quickly
// at first and slower and slower, the way they do. At 99 % it's stuck: one step from where it was going,
// one foot in the air. It waits. Now and then it waits for quite a while, looks about, and taps its feet.
// Then it puts the foot down, and that's that: it's there, and still at 99 %.
//
// A trip over several surfaces is one way: the bar goes on filling after a hop, and it's stuck only at the
// end. In a hurry (something is after it) it isn't stuck at all.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, rand, chance, isCurrent } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { onCut } from './temporary.js';
import { filled } from './percent.js';

const SHORT = 4;                 // how far from the end it gets stuck, its pixels
const FAST = 17, SLOW = 5.5;     // its pixels a second, over the first half and at the very end
const LEAST = 12;                // on a shorter way than this it isn't stuck
const LONG = 0.3;                // how often it's stuck for long
const trips = new WeakMap();     // companion -> progress over all legs of this trip

// Keep the same fill through a hop. Landing right on the destination skips
// the last walk, so the first drawing at rest can be the end of the trip too.
function progress(g, total) {
  const me = g.me, dest = me.dest, old = trips.get(me);
  if (dest && old?.dest === dest) return old;
  old?.end();
  const trip = { dest, pct: 0, total };
  const clear = filled(g, () => {
    if (trip.walking || (dest && me.dest === dest)) return trip;
    trip.end();
    return null;
  });
  const forget = onCut(g, () => trip.end());
  trip.end = () => {
    forget();
    clear();
    if (trips.get(me) === trip) trips.delete(me);
  };
  trips.set(me, trip);
  return trip;
}

export default {
  label: 'Fills up',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), len = Math.abs(goal - from);
    if (!dir) return true;
    // What is left after this surface, when there's more to come.
    const end = me.dest && baseOf(me.dest).id !== ledge.id ? spotPoint(me, me.dest) : null;
    const beyond = end ? Math.hypot(end.x - toX, end.y - geo.y) : 0;
    const trip = progress(g, len + beyond);
    trip.walking = true;
    const stuck = !beyond && !stayTurned && !me.hurry && len > LEAST * s, stop = stuck ? len - SHORT * s : len;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    let d = 0;
    const place = () => {
      geo = ledge.geom();
      if (!geo) return false;
      me.x = geo.x1 + from + dir * d; me.y = geo.y;
      return true;
    };
    const stay = async ms => { for (const until = clockNow() + ms; clockNow() < until;) { await tick(g); if (!place()) return false; } return true; };
    // Along to `to` (its way so far), its legs swinging with the distance.
    const goTo = async (to, speed) => {
      for (let last = clockNow(); to - d > 0.5;) {
        await tick(g);
        const now = clockNow(), step = Math.min(to - d, speed() * s * quick * Math.min(0.1, (now - last) / 1000));
        last = now; d += step;
        if (!place()) return false;
        p.stride += step / (2.2 * s);
        trip.pct = Math.max(trip.pct, 99 * clamp(1 - (stop - d + beyond) / (trip.total - (len - stop)), 0, 1));
      }
      d = to;
      return place();
    };
    try {
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      p.legs = 'walk'; p.stride = 0; p.eyes = 'center';
      if (!await goTo(stop, () => lerp(FAST, SLOW, clamp((trip.pct - 45) / 54, 0, 1)))) return false;
      if (stuck) {
        // 99 %. One foot in the air.
        trip.pct = 99;
        p.stride = Math.PI / 2;
        if (!await stay(rand(450, 800))) return false;
        if (chance(LONG)) {
          p.variant = 'flat';
          for (const eyes of ['left', 'right', 'up']) { p.eyes = eyes; if (!await stay(520)) return false; }
          p.eyes = 'center';
          for (let k = 0; k < 6; k++) { p.stride = k % 2 ? Math.PI / 2 : 0; if (!await stay(k % 2 ? 170 : 110)) return false; }
          if (!await stay(700)) return false;
          p.variant = null;
        }
        // Oh well.
        if (!await goTo(len, () => 16)) return false;
      }
    } finally {
      trip.walking = false;
      if (!beyond || !isCurrent(g)) trip.end();
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center', legs: 'stand', stride: 0 });
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(120, g); }
    return true;
  },
};
