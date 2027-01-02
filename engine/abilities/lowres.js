// Going low-res, a living pixel's joke (Bit): now and then its picture drops to a lower resolution,
// coarser and coarser blocks (its looks "lowres1" and "lowres2": its own drawing in blocks of 2 and
// of 3, eyes and all), holds there a moment as if it were loading, then sharpens back step by step,
// blinks, and gives a little shake as if to say: that's better.

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { turn } from './bounce.js';
import * as fx from '../particles.js';

const STEPS = ['lowres1', 'lowres2'];

export default {
  label: 'Big pixels',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.design.body.variants?.lowres2) return;
    turn(me, 0);
    setShape(me, 'normal', 'front');
    try {
      // Coarser and coarser...
      for (const look of STEPS) { p.variant = look; await wait(260, g); }
      await wait(700, g);
      // ...and sharp again, step by step.
      p.variant = STEPS[0];
      await wait(240, g);
      p.variant = null;
      fx.star(me.x + 7 * s, me.y - 14 * s, 420);
      await wait(200, g);
      p.eyes = 'closed';
      await wait(140, g);
      p.eyes = 'center';
      // A little shake: that's better.
      await animate(360, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 4) * (1 - t); });
      me.rot = 0;
      await wait(250, g);
    } finally {
      p.variant = null;
      me.rot = 0;
    }
  },
};
