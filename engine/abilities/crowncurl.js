// How a king sleeps (Nila): curled up, his crown pulled down over his eyes against the light. He dreams of the
// others. Now and then his head goes up in his sleep, and there's a small, quiet howl.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { strike, onFeet } from './catposes.js';
import { bodyPoint } from './snooze.js';
import { howlRings } from './bluedye.js';

const DREAM = 6400, HOWLS = 1500;        // ms from one howl to the next, and how long it takes

export default {
  label: 'Curls up, his crown over his eyes',
  sleep: {
    zeds: me => (me.pose.variant === 'dream' ? false : { x: me.x + me.face * 5 * me.s, y: me.y - 13 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, dir = me.face || 1;
      p.sit = false;
      // Round once, and down.
      for (const d of [dir, -dir, dir]) { setShape(me, 'side', 'side', d); await wait(300, g); }
      p.eyes = 'closed'; await wait(260, g);
      strike(me, 'curl', dir);
      p.eyes = 'closed';
      me.napFrom = null;
      await wait(400, g);
    },
    sleeping(me, now) {
      me.napFrom ??= now;
      const t = (now - me.napFrom) % DREAM, howls = t > DREAM - HOWLS, art = howls ? 'dream' : 'curl';
      if (me.pose.variant !== art) { strike(me, art, me.face); me.pose.eyes = 'closed'; me.howled = 0; }
      if (howls && t - (DREAM - HOWLS) > 250 + 380 * (me.howled || 0) && (me.howled || 0) < 3) {
        me.howled = (me.howled || 0) + 1;
        const q = bodyPoint(me, me.design.body.side.variants.dream.mouths[0]);
        howlRings(me, q.x, q.y, me.face, '#A9B4F5');
      }
      if (!howls) {                                          // breathing
        const rows = me.design.body.side.variants.curl.art;
        me.shape = { bw: rows[0].length, bh: rows.length - (Math.sin(now / 950) > 0.4 ? 1 : 0), leg: 0 };
        me.target = { ...me.shape, view: 'side', face: me.face };
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      delete me.napFrom; delete me.howled;
      onFeet(me);
      p.eyes = 'closed'; await wait(350, g);
      p.eyes = 'wide'; await wait(300, g);
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
