// Burrowing into its bedding to sleep, like a hamster in its cage: a heap of soft wood shavings piles
// up where it is, it digs in with a wiggle, shavings flying, and settles down into it until only its
// ears, the top of its head and its shut eyes show, the heap rising and falling with its breath.
// With its cheeks full (stuffcheeks.js) it first empties them into the heap, as hamsters do with
// their hoard. Waking, it pops up out of the heap, shakes the shavings off, and the heap is gone.

import { chance, wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { nestProp, flurry, SHAVINGS } from './nest.js';
import { emptyCheeks } from './stuffcheeks.js';

const SINK = 0.2;                // how far down into it it settles, of its height
const HEAP = 4;                  // how high the heap is in front of it, its pixels
const nests = new WeakMap();

export default {
  label: 'Burrows into its bedding to sleep',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (1 - me.sink) * (me.shape.bh + me.shape.leg) * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor);
      if (!base?.geom()) return;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // The heap piles up around it, and in goes whatever is in its cheeks.
      const nest = nestProp(me, SHAVINGS, { ledge: base, x: me.x, w: me.shapes.normal.bw + 8, h: HEAP, s });
      nests.set(me, nest);
      flurry(nest, SHAVINGS, 6);
      await animate(600, g, t => { nest.grown = easeOut(t); });
      await emptyCheeks(g);
      // It burrows in with a wiggle.
      me.rotAround = 'feet';
      await animate(1200, g, t => {
        me.sink = SINK * easeInOut(t);
        me.rot = 0.08 * Math.sin(t * 6 * Math.PI) * (1 - t);
        if (chance(0.12)) flurry(nest, SHAVINGS, 1, me.x);
      });
      me.rot = 0;
      pulse(me, 'squash');
      await wait(250, g);
    },
    // Snug: the heap breathes with it.
    sleeping(me, now) {
      const nest = nests.get(me);
      if (nest) nest.breath = 0.5 + 0.5 * Math.sin(now / 900);
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, nest = nests.get(me);
      // Up out of it, and a shake.
      await animate(300, g, t => { me.sink = SINK * (1 - t); me.jump = 4 * 3 * s * t * (1 - t); });
      me.sink = 0; me.jump = 0;
      if (nest) flurry(nest, SHAVINGS, 8, me.x);
      me.rotAround = 'feet';
      try { await animate(380, g, t => { me.rot = 0.12 * Math.sin(t * 6 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
      if (nest) {
        await animate(300, g, t => { nest.grown = 1 - t; });
        props.delete(nest);
      }
      nests.delete(me);
    },
  },
};
