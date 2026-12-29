// Warping across the screen as a pointer does when the mouse is flicked (Cursor): a click where it
// stands, and it's gone, a streak of afterimages flashing along the straight way over, and it's
// there with a little bounce and a click.

import { wait, animate, lerp, clamp } from '../core.js';
import { spotPoint, spotScale, pulse } from '../companion.js';
import { clickRing, leaveTrail, tipOf } from './cursorshapes.js';

export default {
  label: 'Teleports',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, s0 = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
    pulse(me, 'squash');
    await wait(160, g);
    const tip = tipOf(me);
    clickRing(tip.x, tip.y, s0);
    // Over in a flash: drawn only as its afterimages along the way.
    try {
      await animate(clamp(dist / (220 * s0), 0.12, 0.3) * 1000, g, t => {
        me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t); me.s = Math.round(lerp(s0, s1, t));
        me.alpha = 0;
        leaveTrail(me);
      });
    } finally { me.alpha = 1; }
    me.x = end.x; me.y = end.y; me.s = s1;
    pulse(me, 'stretch');
    const at = tipOf(me);
    clickRing(at.x, at.y, s1);
    await wait(200, g);
  },
};
