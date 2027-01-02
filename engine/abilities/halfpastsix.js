import { animate, wait } from '../core.js';
import { standHere } from '../companion.js';
import { poseHands, restingTime } from './clockhands.js';

const SIX_THIRTY = [6.5 / 12, 0.5];

export default {
  label: 'Half past six',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, handTurns } = p;
    standHere(me);
    if (!me.anchor) return;
    try {
      p.eyes = 'down';
      await poseHands(g, 1900, () => SIX_THIRTY);
      p.eyes = 'sleep';
      await animate(5400, g, t => {
        const tick = 0.048 * Math.sin(4 * Math.PI * t);
        p.handTurns = [SIX_THIRTY[0], SIX_THIRTY[1] + tick];
      });
      // It takes a moment before time goes on.
      await wait(600, g);
      p.eyes = eyes;
      await poseHands(g, 2000, () => restingTime(me));
    } finally {
      p.eyes = eyes;
      if (handTurns === undefined) delete p.handTurns;
      else p.handTurns = handTurns;
    }
  },
};
