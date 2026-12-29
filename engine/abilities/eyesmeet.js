// Two eyes that never look the same way, and then they do (Kapow): one wanders in, the other wanders in, and there
// they are, looking at each other. Oh! Both look away at once. A while later, carefully, they look again.
//
// Its design has the looks "in" and "out" (its eyes at each other, and away) for this.

import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

export default {
  label: 'Crosses eyes',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    try {
      setShape(me, 'normal', 'front');
      await wait(700, g);
      p.variant = 'in';
      await wait(650, g);
      pulse(me, 'stretch');
      if (me.bbox) fx.star(me.x, me.bbox.t + 2 * s, 420);
      await wait(260, g);
      p.variant = 'out';
      await wait(1100, g);
      p.variant = null; p.eyes = 'closed'; await wait(130, g); p.eyes = 'center';
      p.variant = 'out';
      await wait(700, g);
      p.variant = 'in';
      await wait(700, g);
      if (chance(me.idle ? 0.5 : 1)) {
        if (me.bbox) fx.heart(me.x, me.bbox.t + s, s);
        await animate(900, g, t => { me.rot = 0.05 * Math.sin(t * 4 * Math.PI); });
      } else { p.variant = 'out'; await wait(600, g); }
    } finally { Object.assign(p, { variant: null, eyes: 'center' }); me.rot = 0; }
    await wait(200, g);
  },
};
