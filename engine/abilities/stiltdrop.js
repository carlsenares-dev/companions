// The toes race ahead. The roof waits for both feet to be planted.
import { wait } from '../core.js';
import { snapShape } from '../companion.js';
import { legsTo, settle, getUp, puff, LIGHT } from './hutparts.js';
import { letDown, freeFall } from './letdown.js';

export default {
  label: 'Feet first',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, rest = me.shapes.normal.leg;
    let long;
    return letDown(spot, g, from, {
      flight(start) {
        snapShape(me);
        long = Math.min(20, Math.round(start.height * 0.75));
        return freeFall(start);
      },
      frame({ u }) {
        p.legs = 'stand'; p.eyes = 'down';
        legsTo(me, rest + Math.round(long * u * u));
      },
      async lands(g) {
        legsTo(me, rest + long);
        p.eyes = 'wide';
        await wait(270, g);
        await settle(g, 510);
        p.swap = LIGHT.flare;
        puff(me, { n: 6, power: 1.4 });
        p.eyes = 'closed';
        await wait(260, g);
        p.swap = null; p.eyes = 'center';
        await getUp(g);
      },
      clean() { if (long != null) me.shape = { ...me.shapes.normal }; },
    });
  },
};
