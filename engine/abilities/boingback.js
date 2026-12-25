// Boing, the water bear's way with a pest: nothing. The pest charges at its belly, and bounces off. It
// charges again, from further off, and bounces off further. A third time, with all it has: in goes the belly,
// deep, and out it comes, and the pest sails off. All that Tun has done meanwhile is blink, once.
//
// In a duel nobody charges, so it takes a slow step up, breathes in, and out comes the belly.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { shove, onSurface, onSurfaceOf } from './weapons.js';
import { knockFlying, IMPACT } from './knockback.js';

// Its belly pushed in by `deep` of its pixels (out, if it's below 0): narrower and taller, never bent.
function belly(me, deep) {
  const n = me.shapes.normal;
  me.shape = { bw: n.bw - Math.round(deep), bh: n.bh + Math.round(deep * 0.5), leg: n.leg };
  me.nextMorph = clockNow() + 60;
}

export default {
  label: 'Lets it bounce off',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      if (mite.foe) {
        const near = onSurface(me, mite.x - dir * 13 * s);
        await shove(g, near, clamp(Math.abs(near - me.x) / (22 * s), 0.15, 0.9) * 1000, t => t, t => { p.legs = Math.floor(t * 6) % 2 ? 'walkA' : 'walkB'; });
        p.legs = 'stand';
        await animate(420, g, t => belly(me, 3 * easeOut(t)));
        await animate(90, g, t => belly(me, lerp(3, -4, t)));
        const flies = knockFlying(g, mite, dir, { far: 20, high: 8, ms: 620 });
        flies.catch(() => {});                                   // awaited below
        await animate(420, g, t => belly(me, -4 * Math.cos(t * 9) * (1 - t)));
        await flies;
        p.eyes = 'closed';
        await wait(160, g);
        return;
      }
      const edge = () => me.x + dir * (me.shapes.normal.bw / 2 + 3) * s;
      await miteTo(g, mite, me.x + dir * 17 * s, 900);
      for (const [far, deep, ms] of [[9, 2, 420], [15, 3, 560], [0, 5, 0]]) {
        if (!mite.alive) return;
        // It charges...
        const x0 = mite.x, y0 = mite.y;
        mite.face = -dir;
        await animate(260, g, t => { mite.x = lerp(x0, edge(), t * t); });
        // ...in goes the belly...
        mite.hit = 1;
        await animate(90 + deep * 14, g, t => { belly(me, deep * easeOut(t)); mite.x = edge() - dir * deep * s * easeOut(t); });
        fx.burst(edge(), y0 - 3 * s, s, IMPACT, 4 + deep, 8, 0, 300);
        // ...and out again: boing.
        if (!far) {
          const flies = knockFlying(g, mite, dir, { far: 34, high: 15, ms: 900 });
          flies.catch(() => {});                                 // awaited below
          await animate(620, g, t => belly(me, -deep * 0.8 * Math.cos(t * 13) * (1 - t)));
          await flies;
          break;
        }
        const a = mite.x, b = onSurfaceOf(mite, edge() + dir * far * s);
        await animate(ms, g, t => {
          belly(me, deep * Math.cos(t * 13) * (1 - t));
          mite.x = lerp(a, b, t); mite.y = y0 - 4 * far * 0.45 * s * t * (1 - t); mite.hit = t < 0.4 ? 1 : 0;
        });
        mite.y = y0;
        await wait(240, g);
      }
      // One blink. That was it.
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(380, g);
      p.eyes = 'closed';
      await wait(260, g);
      p.eyes = 'center';
      await wait(420, g);
    } finally { Object.assign(p, { eyes: 'center', legs: 'stand' }); setShape(me, 'normal', 'front'); pulse(me, 'normal'); }
  },
};
