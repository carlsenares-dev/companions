// Rolling itself up for a nap, a sticky note's way (Memo): its bottom edge curls up and rolls, and
// rolls, until it's tucked into itself like a sleeping bag, just its top and its sleepy eyes peeking
// over the roll. It breathes, its top rising and sinking a row. Waking, it unrolls itself again,
// row by row, and gives itself a little shake flat.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const ROLL = ['roll1', 'roll2', 'rolled'];      // its looks rolling up, from the bottom
const BREATH = 1700;                            // ms in and out

export default {
  label: 'Rolls itself up',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      for (const look of ROLL) { p.variant = look; await wait(220, g); }
      p.eyes = 'closed';
      fx.burst(me.x, me.y - 2 * me.s, me.s, ['#FFFFFF', me.look.color('@F', 0, 0, 0)], 4, 3, 0, 260);
      await wait(200, g);
    },
    // It breathes: in (its top a row higher, "rolledIn"), and out.
    sleeping(me, now) { me.pose.variant = Math.sin(now * 2 * Math.PI / BREATH / 2) > 0.3 ? 'rolledIn' : 'rolled'; },
    zeds: me => ({ x: me.x + 3 * me.s, y: (me.bbox ? me.bbox.t : me.y - 7 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      for (const look of [...ROLL].reverse()) { p.variant = look; await wait(160, g); }
      p.variant = null;
      fx.star(me.x + 4 * me.s, me.y - 10 * me.s, 380);
    },
  },
};
