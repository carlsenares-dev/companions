// Lights out (the Jack-o'-lantern's sleep): it gives a big yawn, its candle burns lower and lower,
// sputters, and goes out with a little "pff": its carved face goes dark and a curl of smoke rises out
// of its top. It sleeps dark, and now and then its candle's last ember glows faintly in its face as
// it breathes. Waking, a spark: the candle sputters back to life, catches and flares up bright, and
// it's lit again.

import { wait, hash } from '../core.js';
import { setShape } from '../companion.js';
import { changesBy } from '../changes.js';
import * as fx from '../particles.js';
import { light, sputter, smoke, flare, wickOf } from './candlelight.js';

const naps = new WeakMap();       // me -> its candle while it sleeps
const glows = now => (Math.sin(now / 1400) > 0.82 && hash(Math.floor(now / 160), 5, 2) < 0.8 ? 'ember' : 'out');

export default {
  label: 'Lights out',
  sleep: {
    cutShort(me) { naps.get(me)?.done(); naps.delete(me); },
    zeds: me => { const q = wickOf(me); return { x: q.x + 4 * me.s, y: q.y - 6 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      const candle = light(me, 'full');
      naps.set(me, candle);
      // A big yawn (its mouth wide, its eyes shut)...
      p.eyes = 'closed';
      p.variant = 'oh';
      await wait(700, g);
      p.variant = null;
      // ...and lower and lower, a sputter, and out: pff, and a curl of smoke.
      candle.level = 'low';
      await wait(700, g);
      candle.level = sputter('low', 'ember', 0.5);
      await wait(600, g);
      candle.level = sputter('ember', 'out', 0.6, 90);
      await wait(500, g);
      candle.level = 'out';
      for (let k = 0; k < 6; k++) { smoke(me, 1 - k * 0.08); await wait(110, g); }
      await wait(300, g);
      changesBy(candle, glows);
    },
    // Asleep in the dark; its ember glows faintly now and then, as it breathes.
    sleeping(me, now) {
      const candle = naps.get(me);
      if (candle) candle.level = glows(now);
    },
    async wakeUp(g) {
      const me = g.me, candle = naps.get(me) || light(me, 'out');
      naps.delete(me);
      try {
        // A spark, a sputter, and it catches.
        candle.level = 'out';
        await wait(250, g);
        fx.star(wickOf(me).x, wickOf(me).y, 380);
        candle.level = sputter('ember', 'out', 0.5, 80);
        await wait(420, g);
        candle.level = sputter('low', 'ember', 0.6, 70);
        await wait(380, g);
        candle.level = 'bright';
        await flare(g, 700, 0.9);
      } finally { candle.done(); }
    },
  },
};
