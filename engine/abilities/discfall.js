import { env, clamp } from '../core.js';
import { openUp, shutter, snapShut } from './diskparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Disk toss',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    return letDown(spot, g, from, {
      leave: g => openUp(g),
      flight({ height, fell }) {
        const duration = clamp(height / 34, 1.15, 3.8);
        const dir = me.x < env.W / 2 ? 1 : -1;
        const radius = dir * Math.min(16, height / 4);
        return { duration, at(t) {
          const u = Math.min(1, t / duration), a = u * 2 * Math.PI;
          const down = height * (t / duration + 0.32 * Math.sin(a));
          shutter(me, fell ? Math.min(3, Math.floor(t * 18)) : 3);
          return { down, across: Math.min(1, down / (height || 1)), open: 1,
            offset: radius * (1 - Math.cos(a)), rot: -dir * a };
        } };
      },
      frame() { me.rotAround = 'center'; },
      lands: snapShut,
    });
  },
};
