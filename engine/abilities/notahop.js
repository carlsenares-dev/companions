// How it jumps: up in the air it's not ticked, and as it comes down it is again. So a click on it does what a click on a box does.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { inkOf } from './notaparts.js';

export default {
  label: 'Ticks itself off as it lands',
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose, ticked = !p.variant;
    pulse(me, 'squash'); await wait(100, g);
    const x0 = me.x, y0 = me.y, s0 = me.s;
    let end = target();
    if (!end) return false;
    const far = Math.hypot(end.x - x0, end.y - y0), high = clamp(far * 0.3, 3.4 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3, there = far > 2 * s0;
    if (there) p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'down';
    try {
      setShape(me, 'stretch');
      if (ticked) p.variant = 'empty';
      await animate(clamp(far * 1.4, 330, 720), g, t => {
        end = target() || end;
        me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t); me.jump = 4 * high * t * (1 - t);
        if (t > 0.45) setShape(me, 'normal');
        if (ticked && t > 0.8) p.variant = 'half';
        me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      });
    } finally { me.jump = 0; if (ticked) p.variant = null; }
    pulse(me, 'squash');
    if (ticked) for (const d of [-1, 0, 1]) fx.emit({ kind: 'square', x: me.x + (3 + 2 * d) * me.s, y: me.y - 12 * me.s, vx: (3 + d * 4) * me.s, vy: -(9 - Math.abs(d) * 3) * me.s, g: 40 * me.s, life: 380, size: 0.7, color: inkOf(me, 'G'), fade: 0.9 });
    await wait(90, g);
    if (there) p.eyes = 'center';
    return true;
  },
};
