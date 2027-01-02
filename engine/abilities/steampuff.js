// Testing the engine while parked: two chuffs and a perfect smoke ring.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { smokeRing } from './smokering.js';
import { crank, exhaust, VAPOR } from './steamparts.js';

export default {
  label: 'Smoke rings',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me); setShape(me, 'normal', 'front');
    let ring = null;
    try {
      for (let k = 0; k < 2; k++) {
        await animate(450, g, t => { crank(me, t * 4); me.rot = 0.035 * Math.sin(t * 2 * Math.PI); });
        exhaust(me, 5); await wait(350, g);
      }
      p.variant = null; me.rot = 0;
      ring = smokeRing(me, me.x - 4 * me.s, me.y - 7 * me.s, { dir: -1, rise: 10, colors: VAPOR });
      p.eyes = 'up';
      await wait(1600, g);
    } finally {
      if (ring) props.delete(ring);
      p.variant = null; p.eyes = 'center'; me.rot = 0;
    }
  },
};
