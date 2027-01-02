import { animate, easeInOut, lerp, wait } from '../core.js';
import { groundLift, setShape, snapShape, standHere } from '../companion.js';
import { jaw } from './woodenjaw.js';

export default {
  label: 'At ease',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target, rot, rotAround, jump } = me;
    const { eyes, patch, tail, armR } = p;
    try {
      setShape(me, 'side', 'side');
      await wait(800, g);
      me.rotAround = 'center';
      const slouch = (k, open) => {
        me.rot = me.face * 0.11 * k;
        me.jump = Math.ceil(groundLift(me, me.rot) * me.s - 0.0001);
        p.armR = 0.08 - 0.4 * k;
        jaw(me, open, { paint: true });
      };
      p.eyes = 'sleep';
      await animate(2400, g, t => {
        const k = easeInOut(t);
        slouch(k, 0.5 * k);
      });
      await animate(3750, g, t => slouch(1 - 0.25 * Math.sin(Math.PI * t), 0.5 + 0.1 * Math.sin(Math.PI * t)));
      // At attention again, just in case.
      p.eyes = 'wide';
      await animate(600, g, t => {
        const k = 1 - easeInOut(t);
        slouch(k, lerp(0, 0.5, k));
      });
      p.eyes = eyes;
      await wait(650, g);
    } finally {
      Object.assign(p, { eyes, patch, tail, armR });
      Object.assign(me, { target, rot, rotAround, jump });
      snapShape(me);
    }
  },
};
