// Powering down, Byte's nap: its eyes shut, it settles down a little flatter, and its cells go dark
// one by one, bit 7 first, till only bit 0 is lit; that one breathes slowly on and off like a
// sleeping computer's light, while it rises and sinks a row as it breathes. Waking, its cells light
// up again one by one, quickly, as if it were booting, and it wobbles into shape.

import { napSwap, endDrawing } from './temporary.js';
import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { ALL, bitLetters, showBits } from './bitcells.js';

const FLAT = 2;                  // how far it settles down (its squash, in steps)
const naps = new WeakMap();


export default {
  label: 'Lights out',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      turn(me, 0);
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'closed';
      for (let k = 1; k <= FLAT; k++) { squish(me, k); await wait(140, g); }
      // Its cells show the nap's value while the nap is on stage, so a nap cut short (its things
      // cleared away) leaves them all lit again.
      const nap = { kind: 'dimBits', redraw: 'still', owner: me, value: ALL };
      naps.set(me, nap);
      props.add(nap);
      napSwap(me, () => (props.has(nap) ? bitLetters(nap.value) : null));
      // Dark, one by one.
      for (let bit = 7; bit >= 1; bit--) { nap.value = (1 << bit) - 1; await wait(240, g); }
    },
    // The last light breathes, and it rises and sinks a row with it.
    sleeping(me, now) {
      const nap = naps.get(me), breath = Math.sin(now / 1400);
      if (nap) nap.value = breath > -0.3 ? 1 : 0;
      squish(me, breath > 0.2 ? FLAT - 1 : FLAT);
    },
    zeds: me => ({ x: me.x + 6 * me.s, y: (me.bbox ? me.bbox.t : me.y - 8 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      // Booting: the cells light up one by one, quickly.
      if (nap) for (let bit = 0; bit < 8; bit++) { nap.value = (2 << bit) - 1; await wait(70, g); }
      props.delete(nap);
      showBits(me, ALL);
      fx.star(me.x + 8 * me.s, (me.bbox ? me.bbox.t : me.y - 8 * me.s) + me.s, 400);
      await wobble(g, FLAT);
    },
  },
};
