// Asleep and awake at once, a quantum bit's nap (Qubit): it flops down soft like Bit, shuts its eyes
// and its shimmer slows right down; and out of it rises a faint second one of it in its other
// colors, wide awake, that hovers just over it, looking about and blinking, keeping watch while the
// other one sleeps. Waking, the awake one sinks back into it, and it's one again with a twinkle.

import { animate, wait, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { copiesProp, OTHER } from './superposition.js';

const FLAT = 2;                  // how far it flops (its squash, in steps)
const RISE = 7;                  // how far over it the awake one hovers (its pixels)
const LOOKS = ['left', 'center', 'right', 'up', 'center', 'left'];
const naps = new WeakMap();

export default {
  label: 'Sleeps awake and asleep at once',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      turn(me, 0);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      for (let k = 1; k <= FLAT; k++) { squish(me, k); await wait(140, g); }
      p.pace = 0.3;                                            // its shimmer slows right down
      // Its awake self rises out of it and hovers there, keeping watch.
      const nap = { rise: 0 }, s = () => me.s, shape = me.shapes.normal;
      nap.prop = copiesProp(me, now => [{
        x: me.x - 3 * s() + Math.round(Math.sin(now / 1300) * 1.2) * s(),
        y: me.y - nap.rise * RISE * s() + Math.round(Math.sin(now / 900) * 0.6) * s(),
        alpha: 0.42 * nap.rise, shape,
        pose: { swap: OTHER, eyes: LOOKS[Math.floor(now / 1400) % LOOKS.length], blink: now % 3300 < 150 },
      }]);
      naps.set(me, nap);
      await animate(900, g, t => { nap.rise = easeInOut(t); });
    },
    // It rises and sinks a row as it breathes.
    sleeping(me, now) { squish(me, Math.sin(now / 1500) > 0.2 ? FLAT - 1 : FLAT); },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      if (nap) {
        await animate(380, g, t => { nap.rise = 1 - easeInOut(t); });
        props.delete(nap.prop);
      }
      me.pose.pace = 1;
      fx.star(me.x + 5 * me.s, (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s, 400);
      await wobble(g, FLAT);
    },
  },
};
