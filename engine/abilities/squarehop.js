// A hop with three corners (Ninety, the snake): straight up, straight over, straight down, a square at a time.

import { wait } from '../core.js';
import { CELL } from './snakeline.js';

const MS = 42;                   // a square

export default {
  label: 'Hops in right angles',
  async hop(target, g, toScale) {
    const me = g.me, p = me.pose, s = me.s, step = CELL * s, x0 = me.x, y0 = me.y, end = target();
    if (!end) return false;
    const go = async (n, fn) => { for (let k = 1; k <= n; k++) { fn(k / n); await wait(MS, g); } };
    const rise = Math.max(0, y0 - end.y) + 2 * step, far = Math.abs(end.x - x0), was = p.eyes;
    try {
      p.eyes = 'up';
      await go(Math.round(rise / step), t => { me.jump = rise * t; });
      p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : 'center';
      await go(Math.round(far / step), t => { const q = target() || end; me.x = x0 + (q.x - x0) * t; if (t > 0.5) me.s = toScale; });
      const q = target() || end, drop = rise - (y0 - q.y);
      p.eyes = 'down';
      Object.assign(me, { x: q.x, y: q.y, jump: drop, s: toScale });
      await go(Math.max(1, Math.round(drop / step)), t => { me.jump = drop * (1 - t); });
    } finally { me.jump = 0; p.eyes = was === 'closed' ? 'closed' : 'center'; }
    return true;
  },
};
