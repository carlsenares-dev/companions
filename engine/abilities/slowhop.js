// Hopping in slow motion, a sloth's way: a long, lazy crouch, then up it floats in a high, slow arc
// as if the air were honey, arms up and eyes half shut with the bliss of it, and down it settles
// with a soft squash. A hop on the spot (a happy one) is a slow little bounce. "hop": "slowhop"
// makes every small jump one of these.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';

const SLOW = 2.6;                    // how much slower than an ordinary hop
const DUST = ['#E9E2D8', '#D8CFC2'];

export default {
  label: 'Hops in slow motion',
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose;
    let end = target();
    if (!end) return false;
    const s0 = me.s, x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
    pulse(me, 'squash');
    await wait(260, g);
    const height = dist < 2 * s0 ? 3 * s0 : clamp(dist * 0.3, 4 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3;
    const dur = SLOW * (dist < 2 * s0 ? 300 : clamp(dist * 1.4, 330, 720));
    p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'center';
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'walkB' });
    setShape(me, 'stretch');
    await animate(dur, g, t => {
      end = target() || end;
      const k = easeInOut(t);                      // it drifts off and drifts in, slowly
      me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
      me.jump = 4 * height * t * (1 - t);
      if (t > 0.3 && t < 0.7) p.eyes = 'closed';   // the bliss of it
      else if (t >= 0.7) p.eyes = 'down';
      if (t > 0.45) setShape(me, 'normal');
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    });
    me.jump = 0;
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
    pulse(me, 'squash');
    if (dist >= 2 * s0) fx.burst(me.x, me.y, me.s, DUST, 4, 3, 0, 360);
    await wait(240, g);
    p.eyes = 'center';
    return true;
  },
};
