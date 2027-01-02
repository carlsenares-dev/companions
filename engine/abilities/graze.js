// Grazing, like a sheep in a meadow: it turns side-on, lowers its head to the ground
// at the neck, nibbles for two seconds with bits of grass flying, and looks
// up again. It needs a "neck" in the design's side view, and grazes only where it stands.

import { clockNow } from '../clock.js';
import { tick, wait, animate, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';

const GRASS = ['#5DA83A', '#7CC24F', '#4A8F2C', '#91BD59'];

export default {
  label: 'Eats grass',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.design.body.side?.neck || me.anchor?.rest !== 'stand') return;
    const face = me.view === 'side' ? me.face : Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'side', 'side', face);
    await wait(320, g);
    await animate(420, g, t => { p.nod = easeInOut(t); });
    // Its mouth is at the front of its side view, on the ground.
    const mouth = () => ({ x: me.x + face * (me.shape.bw / 2 - 1) * s, y: me.y - s });
    const t0 = clockNow();
    let next = 0;
    while (clockNow() - t0 < 2000) {
      await tick(g);
      const now = clockNow();
      p.nod = 0.9 + 0.1 * Math.cos((now - t0) / 70);                // the head bobs as it chews
      if (now > next) {
        next = now + 160;
        const m = mouth();
        fx.emit({ kind: 'square', x: m.x + (Math.random() - 0.5) * 3 * s, y: m.y, vx: face * (1 + Math.random() * 3) * s, vy: -(4 + Math.random() * 5) * s,
          g: 30 * s, life: 420, size: 0.5, color: GRASS[Math.floor(Math.random() * GRASS.length)], fade: 1 });
      }
    }
    await animate(380, g, t => { p.nod = 1 - easeInOut(t); });
    p.nod = 0;
    await wait(250, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
