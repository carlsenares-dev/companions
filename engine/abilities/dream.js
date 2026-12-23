// Dreaming in color, Paint's way of sleeping: it lays its brush down on the ground beside it, shuts
// its eyes, and as it sleeps little dots of paint in every color of its palette float up from it
// and drift away between the z's. Waking, it picks its brush up again.

import { wait } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const COLORS = ['#E8453C', '#F39C2B', '#F4D03F', '#4CBB5E', '#3B8FE0', '#8E5BD6'];
// The brush lying on the ground, its bristles to the right: handle, ferrule, bristles.
const LYING = [[-4, -1, '#8B4A16'], [-3, -1, '#8B4A16'], [-2, -1, '#8B4A16'], [-1, -1, '#8B4A16'], [0, -1, '#D8DCE2'], [1, -1, '#E3BE8A'], [2, -1, '#C99A5E'],
  [0, -2, '#A9B0BA'], [1, -2, '#F2DDB5'], [2, -2, '#E3BE8A']];
const naps = new WeakMap();

export default {
  label: 'Dreams in color',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      // The brush goes down beside it.
      const x = me.x + 10 * s, y = me.y, brush = { kind: 'brush', owner: me };
      brush.draw = now => blit(LYING, x, y, me.s, now, null);
      p.variant = 'nobrush'; p.armR = 'down';
      props.add(brush);
      fx.puff(x, y - s, s);
      naps.set(me, { brush, next: 0, k: 0 });
      await wait(300, g);
      p.armR = 'side'; p.eyes = 'closed';
      await wait(300, g);
    },
    // Now and then a dot of paint floats up from it, a new color each time.
    sleeping(me, now) {
      const nap = naps.get(me), b = me.bbox;
      if (!nap || !b || now < nap.next) return;
      nap.next = now + 700 + 500 * Math.random();
      const s = me.s, color = COLORS[nap.k++ % COLORS.length];
      fx.emit({ kind: 'square', x: b.l + (0.3 + 0.4 * Math.random()) * (b.r - b.l), y: b.t + s, vx: (Math.random() - 0.5) * 3 * s, vy: -5 * s,
        life: 1600, size: 0.8, color, wobble: true, fade: 0.9 });
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      p.armR = 'down';
      await wait(250, g);
      if (nap) { props.delete(nap.brush); fx.star(me.x + 9 * me.s, me.y - 3 * me.s, 400); }
      if (p.variant === 'nobrush') p.variant = null;
      p.armR = 'side';
    },
  },
};
