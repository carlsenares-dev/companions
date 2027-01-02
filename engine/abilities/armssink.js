import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';

const STRAIGHT = Math.PI / 2;

export default {
  label: 'Drooping arms',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face } = me;
    const { eyes, blink, armL, armR, profileArms, sit } = p;
    const lower = (near, far) => {
      p.armR = lerp(STRAIGHT, 0.9, near);
      p.armL = -lerp(STRAIGHT - 0.09, 0.73, far);
    };
    try {
      setShape(me, 'side', 'side', face || 1);
      p.sit = false;
      p.profileArms = true;
      lower(0, 0);
      await wait(850, g);
      p.eyes = 'closed';
      p.blink = false;
      await animate(4800, g, t => {
        lower(easeInOut(t), easeInOut(Math.min(1, t * 1.35)));
      });
      await wait(1250, g);
      p.eyes = 'down';
      await wait(850, g);
      await animate(1750, g, t => {
        const k = easeInOut(t);
        lower(1 - k, 1 - k * k);
      });
      p.eyes = 'center';
      await wait(950, g);
    } finally {
      Object.assign(p, { eyes, blink, armL, armR, profileArms, sit });
      Object.assign(me, { target, shape, view, face });
    }
  },
};
