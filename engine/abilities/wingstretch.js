// A good stretch of his wings (Pegasus): facing you, he stretches them up and out as far as they
// go (his look "stretch"), eyes shut with the pleasure of it, flaps them a few times so he lifts a
// little off his hooves, gives himself a shake, and folds them back. Now and then a feather comes
// loose and drifts down.

import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { feather, wingColors } from './pegasusflight.js';

export default {
  label: 'Stretches wings',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      await wait(200, g);
      // Up and out, eyes shut.
      pulse(me, 'squash');
      await wait(120, g);
      p.variant = 'stretch';
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(900, g);
      // A few flaps, lifting a little off his hooves.
      p.eyes = 'center';
      for (let k = 0; k < 3; k++) {
        p.variant = null;
        await animate(110, g, t => { me.jump = 2 * s * t; });
        p.variant = 'stretch';
        fx.burst(me.x, me.y, s, ['#FFFFFF', ...wingColors(me)], 3, 4, 0, 240);
        await animate(150, g, t => { me.jump = 2 * s * (1 - t); });
      }
      me.jump = 0;
      if (chance(0.7)) feather(me);
      await wait(300, g);
      // A shake, and folded back.
      p.variant = null;
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = 0;
      await wait(300, g);
    } finally {
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
