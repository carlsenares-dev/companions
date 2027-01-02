import { animate, easeInOut, env, wait } from '../core.js';
import { squish } from './bounce.js';

export default {
  label: 'Soft spread',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { shape, target } = me;
    const { eyes } = p;
    const base = me.view === 'side' ? me.shapes.side : me.shapes.normal;
    const spread = amount => {
      // (Whole squares to either side: at an odd width one side has one more than the other.)
      const room = 2 * Math.floor(Math.min(me.x, env.W - me.x) / me.s) - base.bw;
      squish(me, Math.round(amount * Math.max(0, Math.min(7, room))));
      me.shape.bh = Math.max(4, base.bh - Math.round(amount * 8));
      me.target.bh = me.shape.bh;
    };
    try {
      await wait(600, g);
      await animate(3100, g, t => {
        spread(easeInOut(t) * 0.8);
        p.eyes = t > 0.65 ? 'closed' : 'down';
      });
      await animate(3400, g, t => { spread(0.8 + 0.2 * Math.sin(Math.PI * t)); });
      await wait(550, g);
      await animate(2500, g, t => { spread(0.8 * (1 - easeInOut(t))); });
      p.eyes = eyes;
      await wait(650, g);
    } finally {
      Object.assign(me, { shape, target });
      p.eyes = eyes;
    }
  },
};
