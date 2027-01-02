// Uses if present: no looks, points or letters (with a side drawing it turns to face the way it flies).
//
// Flying: it lifts off and drifts to the spot at an easy pace, a little faster than walking, rising
// and dipping gently on the way like something light on the air, then settles.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait } from '../core.js';
import { spotPoint, setShape } from '../companion.js';

const SPEED = 16;   // its pixels per second (walking is 11 to 12)
const WAVE = 30;    // one rise or dip every this many of its pixels along the way

export default {
  label: 'Flies',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1, turns = !!me.design.body.side;
    me.pose.eyes = turns || dir > 0 ? 'right' : 'left';           // ahead (side-on it's mirrored: always its right)
    if (turns) { setShape(me, 'side', 'side', dir); await wait(160, g); }
    // In a hurry it flies twice as fast.
    const dist = Math.hypot(end.x - x0, end.y - y0), pace = me.design.moves?.pace ?? 1;
    const dur = clamp(dist / (SPEED * s * pace), 1.2, 9) * (me.hurry ? 500 : 1000);
    const peak = Math.min(y0, end.y) - clamp(dist * 0.3, 3 * s, 8 * s);   // a short hop along a surface arcs lower
    // The rises and dips: an odd number of them, so it lifts off and lands out of a rise, exactly on
    // the spot, and never dips into the ground.
    const waves = 2 * Math.floor(dist / (2 * WAVE * s)) + 1, sway = clamp(dist * 0.06, 1 * s, 3 * s);
    const t0 = clockNow();
    for (;;) {
      await tick(g);
      const now = clockNow(), t = Math.min(1, (now - t0) / dur);
      end = spotPoint(me, spot) || end;
      me.x = lerp(x0, end.x, easeInOut(t));
      me.y = (t < 0.5 ? lerp(y0, peak, easeInOut(t * 2)) : lerp(peak, end.y, easeInOut((t - 0.5) * 2)))
        - Math.sin(Math.PI * waves * t) * sway;
      me.bob = Math.round(Math.sin(now / 160) * 0.8 * s * Math.sin(Math.PI * t));
      if (t >= 1) break;
    }
    me.bob = 0;
    me.pose.eyes = 'center';
    if (turns) { setShape(me, 'normal', 'front'); await wait(160, g); }
  },
};
