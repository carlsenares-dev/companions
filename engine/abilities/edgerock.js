import { animate, easeInOut, env, wait } from '../core.js';
import { spotPoint } from '../companion.js';
import { onEdge } from './voxelcube.js';

export default {
  label: 'Edge rock',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes } = p, { rot, rotAround, jump } = me;
    const dir = me.x <= env.W / 2 ? 1 : -1;
    const tip = angle => {
      const spot = me.anchor && spotPoint(me, me.anchor);
      if (spot) onEdge(me, dir, dir * angle, spot.x, spot.y);
    };
    try {
      await wait(800, g);
      await animate(1650, g, t => tip(0.27 * easeInOut(t)));
      p.eyes = 'closed';
      await animate(5350, g, t => {
        tip(0.27 - 0.19 * Math.sin(2 * Math.PI * t) ** 2);
        if (t > 0.48 && t < 0.65) p.eyes = dir > 0 ? 'down' : 'left';
        else p.eyes = 'closed';
      });
      await wait(600, g);
      await animate(1750, g, t => tip(0.27 * (1 - easeInOut(t))));
      p.eyes = eyes;
      await wait(650, g);
    } finally {
      tip(0);
      Object.assign(me, { rot, rotAround, jump });
      p.eyes = eyes;
    }
  },
};
