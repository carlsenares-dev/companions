// Going far the way wax does (Lull): it turns up its light, all its wax gets warm and gathers at the top, and
// up goes the lamp with it, slowly, swaying a little. Over there it lets itself cool: the wax sinks, and down
// comes the lamp, heavier and heavier, and sits.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, rand, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { takeWax, giveBack, drifting, waxColor } from './waxwork.js';
import { MID } from './waxblobs.js';

const GLOW = ['#FFE9A8', '#FFC27A', '#FF9A5C'];

// All of it under the cap, or in a heap over the light; `k` from the one (1) to the other (-1), 0: as it drifts.
export const heaped = k => (b, i) => {
  const top = [{ x: MID, y: 5.8, r: 2.8, w: 1.1 }, { x: MID, y: 3.2, r: 1.3, w: 1.5 }, { x: MID + 1.6, y: 7.9, r: 1.1 }, { x: MID - 1.5, y: 8.3, r: 1 }, { x: MID + 0.3, y: 10, r: 0.7 }][i];
  const low = [{ x: MID, y: 8.3, r: 2.7, w: 1.25 }, { x: MID, y: 11.4, r: 1.6, w: 2.2 }, { x: MID - 2.6, y: 10.2, r: 1.2 }, { x: MID + 2.6, y: 10.2, r: 1.2 }, { x: MID, y: 11, r: 1.4 }][i];
  const to = k > 0 ? top : low, u = Math.abs(k);
  return b && to ? { x: lerp(b.x, to.x, u), y: lerp(b.y, to.y, u), r: lerp(b.r, to.r, u), w: lerp(b.w ?? 1, to.w ?? 1, u) } : b;
};

export default {
  label: 'Floats up',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const q = takeWax(g, { ms: 420 });
    let next = 0;
    // Warmth coming off its foot.
    const warm = n => { const now = clockNow(); if (now > next) { next = now + 120; for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-3.5, 3.5) * me.s, y: me.y - rand(0, 2) * me.s, vx: rand(-1, 1) * me.s, vy: rand(1, 5) * me.s, life: rand(400, 800), size: rand(0.6, 1.2), color: i % 2 ? waxColor(me, 'L') : GLOW[Math.floor(rand(0, 3))], fade: 0.7 }); } };
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'up'; q.mouth = 'oh';
      q.aim = heaped(1);
      await animate(1100, g, t => { if (t > 0.4) warm(2); });
      p.eyes = 'center'; q.mouth = 'grin'; p.legs = 'none';
      end = spotPoint(me, spot) || end;
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), t0 = clockNow();
      const high = Math.min(y0, end.y) - 16 * s0, far = Math.abs(end.x - x0);
      const up = clamp((y0 - high) / (30 * s0), 0.7, 3), over = clamp(far / (34 * s0), 0.3, 2.4), down = clamp((end.y - high) / (34 * s0), 0.6, 3), all = up + over * 0.8 + down;
      me.rotAround = 'top';
      for (let t = 0; t < 1;) {
        await tick(g);
        const now = clockNow();
        t = Math.min(1, (now - t0) / (all * 1000));
        end = spotPoint(me, spot) || end;
        // Up first, over while it's up, and down at the end, one going over into the other.
        const at = t * all, ry = easeInOut(clamp(at / up, 0, 1)), rd = easeInOut(clamp((at - (all - down)) / down, 0, 1)), rx = easeInOut(clamp((at - up * 0.55) / (all - up * 0.55 - down * 0.35), 0, 1));
        me.x = lerp(x0, end.x, rx); me.y = lerp(lerp(y0, high, ry), end.y, rd);
        me.s = Math.round(lerp(s0, s1, rx));
        me.rot = 0.07 * Math.sin(at * 2.6) * Math.min(1, at * 2) * (1 - rd);
        const falls = at > all - down * 1.25;
        q.aim = heaped(falls ? -1 : 1);
        if (falls) { p.eyes = 'down'; q.mouth = 'flat'; } else warm(1);
      }
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      p.legs = 'stand'; p.eyes = 'closed';
      fx.puff(me.x, me.y, me.s);
      q.ms = 120; q.push = { x: 0, y: 1 };
      await wait(170, g);
      q.push = { x: 0, y: -1 };
      await wait(200, g);
      p.eyes = 'center';
      await drifting(g, q, 700);
    } finally {
      giveBack(q);
      me.rot = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', eyes: 'center' });
    }
  },
};
