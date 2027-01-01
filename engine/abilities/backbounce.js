// The soft side of a panda is apparently the back.
import { animate, paced, wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { strike } from './catposes.js';
import { rockUp } from './topple.js';
import { letDown, freeFall } from './letdown.js';

export default {
  label: 'Back bounce',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    return letDown(spot, g, from, {
      flight: freeFall,
      frame({ u }) {
        p.swap = { W: 'w' };
        me.rotAround = 'center';
        p.eyes = 'wide';
        if (u < 0.72) {
          p.armL = p.armR = 'up';
          me.rot = me.face * (1.4 * (u / 0.72) ** 2 - 0.24 * Math.sin(u * 9));
        } else {
          strike(me, 'napin');
          me.rot = me.face * 0.28 * (u - 1);
        }
      },
      async lands(g) {
        strike(me, 'nap');
        me.rotAround = 'center';
        const bounce = (ms, high) => animate(ms, g, t => {
          me.jump = 4 * high * me.s * t * (1 - t);
          me.rot = me.face * 0.025 * high * Math.sin(2 * Math.PI * t);
          p.variant = t > 0.1 && t < 0.9 ? 'napin' : 'nap';
        });
        await bounce(490, 10);
        await bounce(260, 3);
        me.rot = 0;
        if (!g.duel && !me.hurry) {
          await wait(340, g);
          p.variant = 'napin';
          await wait(460, g);
        }
        p.variant = null; p.legs = 'stand';
        setShape(me, 'normal');
        snapShape(me);
        me.rot = me.face * Math.PI / 2;
        await rockUp(paced(g, 0.48), me.face);
      },
    });
  },
};
