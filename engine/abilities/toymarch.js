// A wooden soldier's march. Swing to the stop, hold, stamp, then stand quite still between steps.
import { clockNow } from '../clock.js';
import { wait, tick, clamp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';

export default {
  label: 'Parade march',
  async walk(ledge, toX, g, { stayTurned } = {}) {
    const me = g.me, p = me.pose, from = ledge.geom();
    if (!from) return false;
    const dx = me.x - from.x1, far = toX - me.x, face = Math.sign(far);
    if (!face) return true;
    const steps = Math.max(1, Math.round(Math.abs(far) / (4.5 * me.s)));
    const arm = p.armR;
    setShape(me, 'side', 'side', face);
    try {
      await wait(160, g);
      p.legs = 'walk';
      const start = clockNow(), ms = steps * (me.hurry ? 155 : 315) * (g.tempo ?? 1);
      for (;;) {
        await tick(g);
        const q = ledge.geom();
        if (!q) return false;
        const t = Math.min(1, (clockNow() - start) / ms);
        const i = Math.min(steps - 1, Math.floor(t * steps)), u = t * steps - i;
        const up = easeInOut(clamp(Math.min(u / 0.34, (0.84 - u) / 0.26), 0, 1));
        const swing = (i % 2 ? -1 : 1) * up;
        p.stride = swing * Math.PI / 2;
        if (arm === 'side') p.armR = 1.48 * swing;
        p.tail = -0.12 * Math.sin(2 * p.stride);
        me.bob = -Math.round(0.85 * up * me.s);
        me.x = q.x1 + dx + far * (i + easeInOut(Math.min(1, u / 0.85))) / steps;
        me.y = q.y;
        if (t === 1) break;
      }
      p.legs = 'stand';
      if (!stayTurned) { await wait(100, g); setShape(me, 'normal', 'front'); await wait(160, g); }
      return true;
    } finally {
      Object.assign(p, { armR: arm, tail: 0, stride: 0, legs: 'stand' });
      me.bob = 0;
    }
  },
};
