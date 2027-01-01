import { animate, wait } from '../core.js';
import { blendRing, ringAt } from './chromeparts.js';

export default {
  label: 'Pinwheel',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, swap } = p, { veil } = me;
    let step = 0, mix = 0;
    try {
      await wait(600, g);
      me.veil = blendRing(me, () => ({ step, mix }));
      await animate(11100, g, t => {
        const turn = t - Math.sin(2 * Math.PI * t) / (8 * Math.PI);
        step = Math.floor(turn * 12);
        mix = turn * 12 - step;
        ringAt(me, step / 12);
      });
      await wait(850, g);
    } finally {
      me.veil = veil;
      Object.assign(p, { variant, swap });
    }
  },
};
