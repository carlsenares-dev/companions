// Napping on its belly, like a penguin (Tux): side-on, it flops down onto its belly (its design's
// lying look, see slide.js), shuts its eyes and sleeps there, now and then wiggling its feet in a
// dream. Waking, it pushes itself back up.

import { wait, chance } from '../core.js';
import { setShape } from '../companion.js';
import { flop, getUp } from './slide.js';

export default {
  label: 'Naps on its belly',
  sleep: {
    // Its z's rise from its head, at the front.
    zeds: me => ({ x: me.x + me.face * (me.shape.bw / 2 - 2) * me.s, y: me.y - (me.shape.bh + 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me;
      await flop(g, me.view === 'side' ? me.face : chance(0.5) ? 1 : -1);
      await wait(300, g);
    },
    // A dream: every few seconds its feet wiggle (a tiny hop of its tail end).
    sleeping(me, now) {
      const k = (now % 4700) / 4700;
      me.rot = k > 0.92 ? me.face * -0.04 * Math.sin((k - 0.92) / 0.08 * Math.PI * 2) : 0;
    },
    async wakeUp(g) {
      const me = g.me;
      me.rot = 0;
      await getUp(g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
