// The fire tail (Kratt), its way to somewhere far, as the old stories tell it: at night a kratt flies over the
// farms like a streak of fire, bringing home what it has found. The straw of its broom catches fire, it
// tucks in its spoons, and up it goes, trailing flames. Over there it comes down on its last sparks, and its
// broom still smokes. It pats it out with its ladle.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, rand } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';

const FIRE = ['#FFF1B0', '#FFC845', '#FF8A2E', '#E5482F'], SMOKE = ['#8D8790', '#B5B0B8'];

// A few flames out of its broom, blown `vx`, `vy` (its pixels a second).
function flames(me, n, vx, vy, big = 1) {
  const s = me.s, a = me.rot, x = me.x + Math.sin(-a) * 1.5 * s, y = me.y - 4 * s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y + rand(-1, 2) * s, vx: (vx + rand(-4, 4)) * s, vy: (vy + rand(-3, 3)) * s, life: rand(240, 620) * big, size: rand(0.8, 2) * big, color: FIRE[Math.floor(Math.random() * 4)], fade: 1 });
}
const smoke = (me, n = 1) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * me.s, y: me.y - rand(1, 4) * me.s, vx: rand(-2, 2) * me.s, vy: -rand(5, 10) * me.s, life: rand(500, 900), size: rand(0.8, 1.5), color: SMOKE[i % 2], wobble: true, fade: 1 }); };

export default {
  label: 'Fire tail',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      let next = 0;
      const every = (ms, fn) => { const now = clockNow(); if (now > next) { next = now + ms; fn(); } };
      await animate(380, g, () => every(70, () => smoke(me)));
      p.eyes = 'wide'; p.variant = 'oh';
      await animate(420, g, t => { every(40, () => flames(me, 2, 0, 3 + 6 * t, 0.5 + 0.5 * t)); me.bob = Math.floor(clockNow() / 60) % 2 ? 0 : -me.s; });
      me.bob = 0; p.variant = 'grin'; p.eyes = 'up'; p.legs = 'none'; p.armL = p.armR = 'down';
      fx.puff(me.x, me.y, me.s);
      end = spotPoint(me, spot) || end;
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), ms = clamp(Math.hypot(end.x - x0, end.y - y0) / (62 * s0), 0.9, 2.4) * 1000;
      const high = Math.max(22 * s0, Math.min(y0, end.y) - 22 * s0), t0 = clockNow();
      for (let was = { x: x0, y: y0 }, t = 0; t < 1;) {
        await tick(g);
        t = Math.min(1, (clockNow() - t0) / ms);
        end = spotPoint(me, spot) || end;
        // Up steeply, over in a bow, and down on its tail.
        const u = t * t * (3 - 2 * t), v = 1 - u, mx = lerp(x0, end.x, 0.35);
        me.x = v * v * x0 + 2 * u * v * mx + u * u * end.x;
        me.y = v * v * y0 + 2 * u * v * (2 * high - (y0 + end.y) / 2) + u * u * end.y;
        me.s = lerp(s0, s1, u);
        const vx = (me.x - was.x) / me.s;
        me.rot = lerp(me.rot, clamp(vx * 0.35, -0.75, 0.75) * (t > 0.8 ? 0.2 : 1), 0.2);
        p.eyes = t < 0.5 ? 'up' : 'down';
        flames(me, t > 0.8 ? 4 : 3, -vx * 4, t > 0.6 ? 14 : 9, t > 0.8 ? 0.7 : 1.1);
        was = { x: me.x, y: me.y };
      }
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', variant: null, eyes: 'down' });
      pulse(me, 'squash');
      fx.burst(me.x, me.y - 2 * me.s, me.s, FIRE, 10, 12, 20, 420);
      await animate(450, g, () => every(80, () => smoke(me)));
      // Pat, pat.
      for (let k = 0; k < 3; k++) {
        p.armR = 'hold'; await wait(90, g);
        p.armR = 'crossed'; smoke(me, k < 2 ? 2 : 1); await wait(120, g);
      }
      Object.assign(p, { armR: 'side', eyes: 'center' });
      await wait(150, g);
    } finally {
      me.rot = me.bob = 0;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', variant: null });
    }
  },
};
