import { env, animate, easeInOut, lerp, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { sized } from './shadowcast.js';
import { endsOf } from './endsof.js';

export default {
  label: 'Evening rest',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes } = p;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { bw, bh } = me.shapes.normal;
    const stretch = () => {
      const edge = endsOf(me);   // (its window may be moved or made narrower meanwhile)
      const room = Math.min(me.x - (edge?.x1 ?? 0), (edge?.x2 ?? env.W) - me.x) / me.s;
      return Math.max(bw, Math.min(bw + 10, 2 * Math.floor(room)));
    };
    try {
      setShape(me, 'normal', 'front');
      await wait(550, g);
      if (!me.anchor) return;
      const lay = t => sized(me, lerp(bw, stretch(), t), lerp(bh, 4, t));
      await animate(1950, g, t => {
        lay(easeInOut(t));
        if (t > 0.55) p.eyes = 'sleep';
      });
      // It stretches just a little farther when it thinks nobody's looking.
      await animate(2200, g, t => sized(me, stretch(), 4 + Math.sin(Math.PI * t)));
      await wait(3300, g);
      await animate(1850, g, t => {
        lay(1 - easeInOut(t));
        if (t > 0.55) p.eyes = eyes;
      });
    } finally {
      p.eyes = eyes;
      me.target = target;
      snapShape(me);
    }
  },
};
