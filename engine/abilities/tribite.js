// Three heads biting in turn, Cerberus's: it turns side-on, crouches with all three heads snarling,
// and lets the pest come. Then the near head lunges and snaps at it, the middle one, and last the
// far one comes down from above and finishes it; and all three bark at once.
//
// For a companion with three heads (heads.js: Cerberus).

import { wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { flurry } from './knockback.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { shove } from './weapons.js';
import { headsOf, mouthOf, barkLines } from './heads.js';

const FRONT = 12;                // how far ahead of its middle the pest gets bitten, its pixels
const SNAP = ['#FFFFFF', '#F2EEE6'];

export default {
  label: 'Triple bite',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const heads = headsOf(me), st = heads.st;
    try {
      // Down low, all three snarling.
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      for (const h of st) h.open = 1;
      const growl = () => { const i = Math.floor(rand(0, 3)), m = mouthOf(me, i); fx.emit({ kind: 'square', x: m.x, y: m.y, vx: dir * rand(2, 6) * s, vy: -rand(1, 4) * s, life: 240, size: 0.4, color: '#5A4E60', fade: 0.6 }); };
      await animate(380, g, t => { if (Math.random() < 0.5) growl(); me.bob = Math.floor(t * 12) % 2 ? Math.max(1, Math.round(s * 0.4)) : 0; });
      me.bob = 0;
      for (const h of st) h.open = 0;
      // The pest comes at it (and it closes in on one that doesn't).
      await miteTo(g, mite, me.x + dir * FRONT * s, 520);
      setShape(me, 'side', 'side', dir);
      if (Math.abs(mite.x - me.x) > (FRONT + 2) * s) {
        const x0 = me.x;
        me.pose.legs = 'walk';
        await shove(g, () => mite.x - dir * FRONT * s, 300, easeOut, () => { me.pose.stride = Math.abs(me.x - x0) / (1.6 * s); });
        Object.assign(me.pose, { legs: 'stand', stride: 0 });
      }
      // In turn: the near head, the middle one, and the far one from above.
      flurry(g, mite, 300);
      for (const [k, i] of [2, 1, 0].entries()) {
        const last = k === 2, lean = [0.04, 0.08, 0.14][k];
        st[i].open = 2;
        await animate(150, g, t => { me.rot = -dir * 0.04 * easeOut(t); });
        await shove(g, me.x + dir * 2.5 * s, 110, t => t * t, t => { me.rot = dir * lerp(-0.04, lean, t * t); });
        st[i].open = 0;
        const m = mouthOf(me, i);
        fx.burst(m.x + dir * s, mite.y - 2 * s, s, [...SNAP, ...mite.colors.slice(0, 2)], 9, 9, 20, 300);
        fx.star(m.x + dir * 2 * s, m.y - s, 280);
        pulse(me, 'sideSquash');
        mite.hit = 1;
        if (!last) {
          await miteTo(g, mite, mite.x + dir * 3 * s, 150);
          mite.hit = 0;
          await shove(g, me.x - dir * 2.5 * s, 220, easeInOut, t => { me.rot = dir * lean * (1 - t); });
          await miteTo(g, mite, me.x + dir * FRONT * s, 220);
        } else {
          await wait(140, g);
          killMite(mite);
          await animate(260, g, t => { me.rot = dir * lean * (1 - easeInOut(t)); });
        }
      }
      me.rot = 0;
      // All three bark at once.
      await wait(150, g);
      for (const [i, h] of st.entries()) { h.open = 1; barkLines(me, i, dir); }
      pulse(me, 'stretch');
      await wait(180, g);
      for (const h of st) h.open = 0;
      await wait(150, g);
    } finally {
      heads.done();
      me.rot = 0; me.bob = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
