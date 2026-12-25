// A pest. It lifts one little finger. Behind it something very big does the same.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo, killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundOf } from './weapons.js';
import { shadowOf, shadowTo, ripples, upright } from './oldoneparts.js';

const NEAR = 27;                 // where it lets a pest come to (its pixels)

export default {
  label: 'Its shadow is bigger',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe, arm = dir > 0 ? 'armR' : 'armL', fast = foe ? 0.45 : 1;
    let shadow = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      if (!foe && Math.abs(mite.x - me.x) > NEAR * s) await miteTo(g, mite, me.x + dir * NEAR * s, 700);
      if (!mite.alive) return;
      p.eyes = 'center';
      shadow = shadowOf(me);
      shadow.eyes = 0;
      const grow = shadowTo(g, shadow, 1, 1000 * fast);
      grow.catch(() => {});
      await wait(500 * fast, g);
      // The pest looks up, and up.
      const x = mite.x, face = mite.face;
      await animate(700 * fast, g, t => { shadow.eyes = t; if (!foe) { mite.x = x + 0.4 * s * Math.sin(clockNow() / 22); mite.face = t > 0.5 ? -face : face; } });
      await grow;
      // One little finger.
      const over = () => ({ x: mite.x, y: groundOf(mite) - 26 * s }), out = () => ({ x: me.x + dir * 17 * s, y: me.y - 8 * s });
      p.variant = 'spread';
      await animate(560 * fast, g, t => {
        const a = out(), b = over(), k = easeInOut(t);
        p[arm] = lerp(0.25, 2.4, k); shadow.hand = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
      });
      await animate(360 * fast, g, t => { shadow.hand = { x: over().x, y: over().y - 2 * s * Math.sin(Math.PI * t) }; });
      await animate(130, g, t => { const a = over(), y = groundOf(mite); shadow.hand = { x: a.x, y: lerp(a.y, y, t * t) }; p[arm] = lerp(2.4, 0.9, t); });
      // Thud.
      const hx = mite.x, hy = groundOf(mite);
      mite.hit = 1; killMite(mite);
      fx.burst(hx, hy - s, s, ['#FFFFFF', '#6DBE93', '#7A62B8'], 14, 14, 20, 420);
      ripples(me, () => ({ x: hx, y: hy }), { far: 22, every: 0, ms: 600 });
      pulse(me, 'squash');
      await animate(220, g, t => { me.jump = 2.5 * s * 4 * t * (1 - t); });
      me.jump = 0;
      await wait(260 * fast, g);
      const b = shadow.hand;
      await animate(300 * fast, g, t => { const a = out(), k = easeOut(t); shadow.hand = { x: lerp(b.x, a.x, k), y: lerp(b.y, a.y, k) }; p[arm] = lerp(0.9, 0.25, t); });
      shadow.hand = null;
      p[arm] = 'side'; p.variant = null;
      await shadowTo(g, shadow, 0, 420 * fast);
      p.eyes = 'closed'; await wait(220 * fast, g);
    } finally {
      if (shadow) props.delete(shadow);
      if (isCurrent(g)) upright(me);
    }
  },
};
