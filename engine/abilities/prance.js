// Prancing: side-on, he springs up in a few bouncy hops on the spot, legs kicked out and tucked in,
// turning round in the air halfway, a sparkle of snow off his hooves each time he lands.

import { wait, animate, rand, pick, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const SNOW = ['#FFFFFF', '#F2F7FF', '#DCE8F8'];

export default {
  label: 'Happy jumps',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    let dir = chance(0.5) ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(220, g);
    try {
      const hops = 4;
      for (let k = 0; k < hops; k++) {
        pulse(me, 'sideSquash');
        await wait(90, g);
        await animate(300, g, t => {
          me.jump = 4 * (k === hops - 1 ? 5 : 3.5) * s * t * (1 - t);
          p.legs = t < 0.55 ? 'spread' : 'stand';
        });
        me.jump = 0;
        p.legs = 'stand';
        for (let j = 0; j < 5; j++) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - s, vx: rand(-5, 5) * s, vy: -rand(3, 8) * s, g: 40 * s,
          life: rand(280, 460), size: rand(0.35, 0.6), color: pick(SNOW), fade: 1 });
        if (k === 1) { dir = -dir; setShape(me, 'side', 'side', dir); p.eyes = dir > 0 ? 'right' : 'left'; }
      }
      pulse(me, 'sideSquash');
      await wait(250, g);
    } finally {
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      me.jump = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
