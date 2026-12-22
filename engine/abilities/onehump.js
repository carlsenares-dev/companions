// Asleep under water (Nessie): her eyes fall shut, her head sinks into the water, the humps go
// under, and then only one big round hump comes up again, rising and falling with her breath, a
// bubble now and then beside it. Anyone passing would take it for a rock.

import { wait, animate } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, snapShape } from '../companion.js';
import { apart, together, headTo, thingsTo, bubble, plop, GONE, UP } from './lochparts.js';

const BREATH = 3600;             // ms from one breath to the next

export default {
  label: 'Sleeps with only one hump out of the water',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 3 * me.s, y: me.y - 12 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      await wait(120, g);
      const loch = me.loch = apart(me, { pace: 0.7 });
      p.eyes = 'closed';
      // Nodding off: down a little, up with a start, and down for good.
      await headTo(g, 0.2, 900);
      p.eyes = 'wide';
      await headTo(g, 0.02, 160);
      await wait(320, g);
      p.eyes = 'closed';
      const humps = thingsTo(g, loch, 0, { ms: 700, gap: 420 });
      humps.catch(() => {});
      await headTo(g, GONE, 1500);
      await humps;
      bubble(me, 3, 4);
      await wait(600, g);
      loch.things = [];
      p.variant = 'hump';
      snapShape(me);
      plop(me, 0);
      await headTo(g, UP, 900);
      me.humpAt = clockNow();
    },
    sleeping(me, now) {
      me.sink = 0.07 * (1 - Math.cos((now - (me.humpAt ?? now)) / BREATH * Math.PI * 2)) / 2;
      if (now > (me.bubbleAt ?? 0)) { me.bubbleAt = now + BREATH; bubble(me, 8, 2); }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, loch = me.loch || apart(me);
      me.loch = null;
      try {
        await headTo(g, GONE, 420);
        plop(me, 0);
        p.variant = 'neck'; p.eyes = 'closed';
        loch.things = [{ item: 'humplet', at: -9, up: 0 }, { item: 'hump', at: -4, up: 0 }];
        await wait(260, g);
        plop(me, 4, 0.5);
        await headTo(g, UP, 420);
        await thingsTo(g, loch, 1, { ms: 340, gap: 200 });
        await animate(320, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 4) * (1 - t); });
      } finally { together(me, loch); }
    },
  },
};
