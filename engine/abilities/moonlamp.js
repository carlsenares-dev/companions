// The cow's nap: she folds her legs under her and lies down, side-on, and the moon she jumps over
// comes down to keep her company, a little golden crescent that settles over her horns and glows
// there like a night light, rising and falling with her breath, tiny stars blinking around it.
// Waking, she gives it a nudge and it floats back up.

import { wait, animate, rand, chance, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { loafDown, loafUp } from './loaf.js';
import { headTop } from './ontop.js';
import { moonProp, glint } from './moonlight.js';
import { ding } from './cowbell.js';

const R = 4;                     // the little moon, its middle to its edge (her pixels)
const naps = new WeakMap();

// Where it rests: just over her horns.
const cradle = me => { const q = headTop(me); return { x: q.x + me.face * me.s, y: q.y - (R + 4) * me.s }; };

export default {
  label: 'Naps under a night light moon',
  sleep: {
    zeds: me => { const q = headTop(me); return { x: q.x + me.face * 8 * me.s, y: q.y }; },
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose;
      if (!await loafDown(g, chance(0.5) ? 1 : -1)) return;
      ding(me);
      p.eyes = 'up';
      await wait(300, g);
      // Down it comes.
      const moon = moonProp(me, { x: me.x, y: me.y - 40 * s, r: R, phase: 0.4, tilt: -Math.PI / 4, glow: 0.9, front: true, alpha: 0 });
      naps.set(me, { moon, next: 0 });
      await animate(1100, g, t => {
        const k = easeInOut(t), q = cradle(me);
        moon.x = q.x + Math.sin(t * Math.PI * 3) * 3 * s * (1 - t); moon.y = q.y - 22 * s * (1 - k); moon.alpha = Math.min(1, t * 2.5);
      });
      glint(me, moon.x, moon.y, { arm: 3, life: 520 });
      p.eyes = 'closed';
      await wait(200, g);
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const s = me.s, q = cradle(me);
      nap.moon.x = q.x; nap.moon.y = q.y + Math.sin(now / 900) * 0.6 * s;
      nap.moon.glow = 0.9 + 0.35 * Math.sin(now / 900);
      if (now > nap.next) {
        nap.next = now + rand(600, 1300);
        glint(me, q.x + rand(-14, 14) * s, q.y + rand(-10, 4) * s, { arm: 1, life: rand(500, 900) });
      }
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, nap = naps.get(me);
      me.pose.eyes = 'up';
      naps.delete(me);
      if (nap) {
        // A nudge, and up it floats.
        ding(me);
        const { moon } = nap, y0 = moon.y;
        await animate(650, g, t => { moon.y = y0 - 24 * s * easeOut(t); moon.alpha = 1 - t * t; });
        props.delete(moon);
      }
      await loafUp(g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
