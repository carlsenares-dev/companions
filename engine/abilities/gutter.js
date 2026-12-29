// Its candle gutters (the Jack-o'-lantern): the light in its face starts to flicker hard, burns low
// and sputters, and it looks worried; smoke curls out of its top, the flame shrinks to a red ember,
// it trembles... and goes out. A breathless moment in the dark. Then the ember glows again, the
// flame catches with a whoosh and flares up bright, sparks flying, and it's burning as before:
// relieved, a happy hop.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { light, sputter, smoke, flare } from './candlelight.js';
import { shiver } from './scared.js';

export default {
  label: 'Weak candle',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const candle = light(me);
    try {
      // Flickering hard, then low.
      candle.level = sputter(null, 'low', 0.55, 90);
      await wait(1000, g);
      p.variant = 'oh';
      candle.level = sputter('low', 'ember', 0.5, 80);
      smoke(me, 0.7);
      await wait(900, g);
      // Down to an ember, trembling... and out.
      candle.level = sputter('ember', 'out', 0.4, 100);
      await shiver(g, 800);
      candle.level = 'out';
      for (let k = 0; k < 3; k++) { smoke(me); await wait(120, g); }
      await wait(700, g);
      // The ember glows again, and whoosh: it flares up.
      candle.level = 'ember';
      await wait(280, g);
      candle.level = 'bright';
      p.variant = null;
      await flare(g, 950, 1);
      // Phew.
      candle.level = 'full';
      p.variant = 'happy';
      await happyHop(g, 1);
      await wait(500, g);
    } finally {
      candle.done();
      p.variant = null;
    }
  },
};
