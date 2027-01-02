// Preening, like a penguin keeping its feathers in order (Tux): side-on, it bows its head and
// nibbles at its chest feathers (its design's side looks "preen", the head bent with the beak in its
// chest, and "preen2", the beak deeper in), then shakes itself out and a loose feather drifts off.

import { wait, animate, rand, chance } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';

export default {
  label: 'Cleans feathers',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, v = me.design.body.side?.variants;
    if (me.anchor?.rest !== 'stand' || !v?.preen || !v.preen2) return;
    setShape(me, 'side', 'side', me.view === 'side' ? me.face : chance(0.5) ? 1 : -1);
    await wait(300, g);
    try {
      // Two rounds of quick nibbles, a pause between.
      for (let round = 0; round < 2; round++) {
        p.variant = 'preen';
        await wait(200, g);
        for (let k = 0; k < 4; k++) {
          p.variant = 'preen2'; await wait(110, g);
          p.variant = 'preen'; await wait(130, g);
        }
        p.variant = null;
        await wait(rand(350, 600), g);
      }
      p.eyes = 'closed';
      // A shake from head to tail, and a feather drifts off.
      me.rotAround = 'feet';
      await animate(500, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 8) * (1 - t); });
      fx.emit({ kind: 'square', x: me.x - me.face * 4 * s, y: me.y - 10 * s, vx: -me.face * 5 * s, vy: 4 * s, life: 1100, size: 0.6, color: '#2A2A31', wobble: true, fade: 0.9 });
    } finally {
      p.variant = null; me.rot = 0;
    }
    p.eyes = 'center';
    await wait(300, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
