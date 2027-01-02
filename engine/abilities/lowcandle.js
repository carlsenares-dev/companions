import { animate, easeInOut, lerp, wait } from '../core.js';
import { standHere } from '../companion.js';
import { layOver, takeOff } from '../look-over.js';
import { candleDim } from './candlelight.js';

export default {
  label: 'Low candle',
  size: 'small',
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!me.anchor) return;
    let dim = 0;
    const glow = candleDim(() => dim, { steady: true });
    try {
      layOver(me, glow);
      await animate(1500, g, t => { dim = 0.62 * easeInOut(t); });
      for (const deepest of [0.83, 0.96]) {
        await animate(1500, g, t => { dim = lerp(0.62, deepest, easeInOut(t)); });
        if (deepest > 0.9) await wait(650, g);
        await animate(1500, g, t => { dim = lerp(deepest, 0.62, easeInOut(t)); });
      }
      await animate(1500, g, t => { dim = 0.62 * (1 - easeInOut(t)); });
    } finally {
      takeOff(me, glow);
    }
  },
};
