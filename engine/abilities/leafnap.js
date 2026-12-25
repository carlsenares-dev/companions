// Napping curled up in a pile of leaves, like a hedgehog in autumn: a heap of fallen leaves rustles up
// where it is, leaves drifting down onto it, and it turns, curls up into its ball (curlball.js) and
// settles into the heap, its nose and shut eyes tucked in at the bottom (its "peek" look), the
// heap rising and falling with its breath. Waking, it opens its eyes, peeks about and unrolls,
// leaves flying, and the heap is gone.

import { rand, chance, wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { nestProp, flurry, LEAVES } from './nest.js';
import { curlUp, uncurl, ballRadius } from './curlball.js';
import { LEAF } from './snack.js';

const HEAP = 3;                  // how high the heap is in front of it, its pixels
const nests = new WeakMap();

// A leaf drifting down onto the heap.
function drift(me) {
  const s = me.s;
  fx.emit({ kind: 'sprite', art: LEAF, x: me.x + rand(-12, 6) * s, y: me.y - rand(22, 30) * s, vx: rand(1, 4) * s, vy: rand(8, 12) * s,
    life: 1500, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
}

export default {
  label: 'Naps curled up in a pile of leaves',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 3 * me.s, y: me.y - (2 * ballRadius(me) + 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor);
      if (!base?.geom()) return;
      // The leaves rustle up into a heap.
      const nest = nestProp(me, LEAVES, { ledge: base, x: me.x, w: 2 * ballRadius(me) + 8, h: HEAP, s });
      nests.set(me, nest);
      for (let k = 0; k < 3; k++) drift(me);
      flurry(nest, LEAVES, 5);
      await animate(700, g, t => { nest.grown = easeOut(t); });
      // Round it turns, and curls up in it.
      await curlUp(g, chance(0.5) ? 1 : -1);
      await wait(250, g);
      me.pose.variant = 'peek';
      me.pose.eyes = 'closed';
      pulse(me, 'sideSquash');
      flurry(nest, LEAVES, 3, me.x);
      await wait(300, g);
    },
    sleeping(me, now) {
      const nest = nests.get(me);
      if (nest) nest.breath = 0.5 + 0.5 * Math.sin(now / 1000);
    },
    async wakeUp(g) {
      const me = g.me, nest = nests.get(me);
      me.pose.eyes = 'center';
      await wait(300, g);
      if (nest) flurry(nest, LEAVES, 8, me.x);
      await uncurl(g, { peek: 500 });
      if (nest) {
        await animate(320, g, t => { nest.grown = 1 - t; });
        props.delete(nest);
      }
      nests.delete(me);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
