// It walks as if it were a mile high: slowly, one heavy step after the other, and the ground ripples under each. And when it hops, its
// little wings beat like mad and hardly carry it.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { walkOn } from '../travel.js';
import { ripples, drops, beatWings } from './oldoneparts.js';

export default {
  label: 'Strides as if a mile high',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();
    let done = false, steps = 0;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile', stayTurned: true }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        const k = (p.stride || 0) * 0.8, up = Math.abs(Math.sin(k)), n = Math.floor(k / Math.PI);
        me.bob = -Math.round(1.7 * up * me.s); me.rot = me.face * (0.07 * up - 0.05);
        p.variant = up > 0.6 ? 'spread' : null;
        if (n !== steps) {                                      // thud
          steps = n; pulse(me, 'sideSquash');
          const x = me.x + me.face * 2 * me.s;
          ripples(me, () => { const q = ledge.geom(); return q && { x, y: q.y }; }, { far: 12, every: 0, ms: 700 });
          drops(me, x, me.y, 2);
        }
      }
      const ok = await walk;
      Object.assign(me, { rot: 0, bob: 0 }); p.variant = null;
      if (ok && !opts?.stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
      return ok;
    } finally { Object.assign(me, { rot: 0, bob: 0 }); if (p.variant === 'spread') p.variant = null; }
  },
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose;
    let end = target();
    if (!end) return false;
    try {
      pulse(me, 'squash');
      await animate(180, g, () => beatWings(me));
      const x0 = me.x, y0 = me.y, s0 = me.s;
      end = target() || end;
      const far = Math.hypot(end.x - x0, end.y - y0), high = clamp(far * 0.22, 3 * s0, 11 * s0) + Math.max(0, y0 - end.y) * 0.3;
      p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'down';
      await animate(clamp(far * 2.1, 560, 1150), g, t => {
        end = target() || end;
        const k = clamp(t * 1.12, 0, 1);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
        // Up in jerks, and at the end it drops.
        me.jump = Math.max(0, high * (t < 0.8 ? Math.sin(Math.min(1, t * 1.7) * Math.PI / 2) + 0.12 * Math.sin(clockNow() / 45) : (1 - t) / 0.2));
        me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
        beatWings(me, t < 0.8 ? 65 : 1e9);
      });
      Object.assign(me, { jump: 0, x: end.x, y: end.y });
      p.variant = null; pulse(me, 'squash');
      p.eyes = 'closed'; await wait(180, g); p.eyes = 'center';
      return true;
    } finally { me.jump = 0; if (p.variant === 'spread' || p.variant === 'beat') p.variant = null; }
  },
};
