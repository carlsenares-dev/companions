import { animate, easeInOut, lerp, wait } from '../core.js';
import { groundLift } from '../companion.js';
import { SLANT } from './formatted.js';

export default {
  label: 'Goes italic',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const { rot, rotAround, jump } = me, { eyes, blink } = p;
    const lean = angle => {
      me.rot = angle;
      me.jump = jump + Math.max(0, Math.ceil(groundLift(me, angle))) * me.s;
    };
    try {
      me.rotAround = 'center';
      await wait(600, g);
      await animate(1600, g, t => lean(lerp(rot, SLANT * 1.65, easeInOut(t))));
      p.eyes = 'closed';
      p.blink = false;
      await wait(900, g);
      await animate(3900, g, t => lean(SLANT * (1.65 + 0.45 * Math.sin(Math.PI * t) ** 2)));
      await wait(850, g);
      p.eyes = eyes;
      await animate(1700, g, t => lean(lerp(SLANT * 1.65, rot, easeInOut(t))));
    } finally {
      Object.assign(p, { eyes, blink });
      Object.assign(me, { rot, rotAround, jump });
    }
  },
};
