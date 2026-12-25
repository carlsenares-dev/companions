// Getting along as a cassette (Mixtape): the walk and the hop everyone knows, but its reels turn as
// far as it goes, forward to the right and back to the left, and it all goes on tape (triptape.js)
// for its rewind.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { walkOn } from '../travel.js';
import { arcHeight } from './bounce.js';
import { onTape } from './triptape.js';

export default {
  label: 'Walks and hops with its reels turning',
  walk: (ledge, toX, g, opts = {}) => onTape(g, () => walkOn(ledge, toX, g, { ...opts, style: 'walk' }), { from: ledge }),
  // A hop to target() (read live), its arms up.
  hop: (target, g, toScale = g.me.s) => onTape(g, async () => {
    const me = g.me, p = me.pose, x0 = me.x, y0 = me.y, s0 = me.s, quick = me.hurry ? 1.8 : 1;
    let end = target();
    if (!end) return false;
    pulse(me, 'squash');
    await wait(100 / quick, g);
    const dist = Math.hypot(end.x - x0, end.y - y0), here = dist < 2 * s0, arc = arcHeight(end.y - y0, here ? 2.6 * s0 : clamp(dist * 0.3, 3 * s0, 12 * s0));
    p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : 'center';
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'walkB' });
    setShape(me, 'stretch');
    await animate(clamp(dist * 1.4, 300, 720) / quick, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * arc * t * (1 - t);
      if (t > 0.45) setShape(me, 'normal');
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    });
    me.jump = 0;
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    pulse(me, 'squash');
    await wait(90 / quick, g);
    return true;
  }),
};
