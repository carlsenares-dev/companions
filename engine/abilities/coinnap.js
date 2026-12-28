// Asleep on a heap of gold (King Midas). Coins come pouring down around him and heap up under him,
// lifting him up, and he settles on top, sitting in his gold with his legs dangling over it, and
// nods off with a happy smile. Now and then a coin slides down the heap with a clink, and the gold
// glints. Waking, he hops down off it and the heap sinks away in a twinkle.

import { wait, animate, rand, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { heapProp, heapGoes, pour, drain, glitter, topOf } from './coinheap.js';
import { coinPx } from './goldcoin.js';
import { headTop } from './ontop.js';

const naps = new WeakMap();      // the heap he's asleep on

export default {
  label: 'Gold nap',
  sleep: {
    cutShort(me) { delete me.nextClink; },
    zeds: me => { const q = headTop(me); return { x: q.x + 5 * me.s, y: q.y }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, base = me.anchor && baseOf(me.anchor);
      naps.delete(me);
      if (!heapGoes(base) || me.anchor.rest === 'hang') return;   // nowhere to heap it (on a line of text): he dozes as he is
      setShape(me, 'normal', 'front');
      p.sit = false;
      const heap = heapProp(me, base, me.x, me.s);
      naps.set(me, heap);
      // The coins pour in and heap up under him, lifting him.
      p.eyes = 'down';
      const pouring = pour(g, heap, 1100);
      pouring.catch(() => {});
      await animate(1100, g, () => { me.jump = topOf(heap); });
      await pouring;
      me.jump = topOf(heap);
      // He sits down in his gold, wriggles in, and nods off smiling.
      p.sit = true;
      pulse(me, 'squash');
      glitter(heap, 3);
      for (const k of [-1, 1]) {
        me.rotAround = 'feet';
        await animate(180, g, t => { me.rot = k * 0.05 * Math.sin(Math.PI * t); });
      }
      me.rot = 0;
      p.eyes = 'closed';
      await wait(300, g);
    },
    // A coin slides down the heap now and then with a clink, and the gold glints.
    sleeping(me, now) {
      const heap = naps.get(me);
      if (!heap || now < (me.nextClink || 0)) return;
      me.nextClink = now + rand(1800, 3600);
      const s = heap.s, side = Math.random() < 0.5 ? -1 : 1;
      fx.emit({ kind: 'sprite', art: coinPx(Math.floor(rand(0, 4))), x: heap.x + side * 3 * s, y: heap.y - topOf(heap) + s, vx: side * rand(10, 16) * s, vy: -2 * s, g: 30 * s,
        life: (heap.half / 13) * 900, scale: s, fade: 0.9 });
      glitter(heap, 1);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, heap = naps.get(me), s = me.s;
      naps.delete(me);
      if (!heap) return;
      // Up off it in a little hop, and down onto the ground as it sinks away under him.
      p.eyes = 'wide';
      p.sit = false;
      await wait(200, g);
      const h = me.jump;
      const going = drain(g, heap, 420);
      going.catch(() => {});
      await animate(420, g, t => { me.jump = h * (1 - easeOut(t)) + 4 * 4 * s * t * (1 - t); });
      me.jump = 0;
      await going;
      pulse(me, 'squash');
      setShape(me, 'normal', 'front');
    },
  },
};
