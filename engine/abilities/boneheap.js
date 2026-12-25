// Sleeping as a heap of bones (a skeleton): a yawn, a wobble, and it comes apart where it stands and
// drops into a neat little heap with the skull on top, which snores. When it wakes the bones hop up and
// find their places again, the skull last, and the wrong way round: a twist, and it's awake.

import { wait, animate } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { bonesOf, fallApart, pullTogether, whole } from './bonepieces.js';
import { twistSkull } from './bonehop.js';

export default {
  label: 'Asleep in a heap',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 11 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      p.sit = false;
      setShape(me, 'normal', 'front');
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
      me.rotAround = 'feet';
      await animate(620, g, t => { me.rot = 0.13 * Math.sin(t * Math.PI * 3) * t; });
      me.rot = 0;
      const bones = bonesOf(me);
      try { await fallApart(g, bones); } finally { bones.done(); }
      p.variant = 'heap'; p.eyes = 'closed';
      setShape(me, 'heap', 'front'); snapShape(me);
    },
    // The skull rises and sinks a little on the heap, a snore every other breath.
    sleeping(me, now) { me.bob = Math.floor(now / 900) % 2 ? 0 : -Math.round(me.s * 0.5); },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.bob = 0;
      p.eyes = 'wide';
      await wait(300, g);
      // A rattle goes through the heap.
      me.rotAround = 'feet';
      await animate(300, g, t => { me.rot = 0.04 * Math.sin(t * Math.PI * 7); });
      me.rot = 0;
      p.variant = null;
      const bones = bonesOf(me);
      try {
        for (const b of bones.list) { b.x = me.x + b.heap[0] * me.s; b.y = me.y + b.heap[1] * me.s; b.rot = b.heap[2]; }
        bones.list[0].back = true;
        await pullTogether(g, bones);
        await twistSkull(g, bones.list[0]);
      } finally { whole(me, bones); }
      pulse(me, 'stretch');
    },
  },
};
