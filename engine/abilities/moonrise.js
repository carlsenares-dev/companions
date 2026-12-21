// The moon rises behind her while she rests: a pale full moon comes up slowly from behind her and
// stands behind her head like a halo, glowing, as little stars twinkle out around it. She looks up
// at it and about a while; then it sinks again and fades, and she looks back ahead.
//
// The moon is her outfit's light (moonlight.js): night blue for Selene, gold in gold, a blood moon
// when she turns evil.

import { clockNow } from '../clock.js';
import { wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { moonProp, glint } from './moonlight.js';

export default {
  label: 'Watches the moon rise',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, side = Math.random() < 0.5 ? -1 : 1;
    const x = me.x + side * 3 * s, low = me.y - 6 * s, high = me.y - 19 * s;
    const moon = moonProp(me, { x, y: low, r: 10, alpha: 0, glow: 0.8 });
    let next = 0;
    const stars = now => {
      if (now < next) return;
      next = now + rand(260, 520);
      glint(me, x + rand(-22, 22) * s, high + rand(-12, 8) * s, { arm: 1, life: rand(600, 1000) });
    };
    try {
      // Up it comes.
      await animate(2200, g, t => {
        const k = easeOut(t);
        moon.y = low + (high - low) * k; moon.alpha = Math.min(1, t * 2.5);
        if (t > 0.3) p.eyes = 'up';
        if (t > 0.5) stars(clockNow());
      });
      // She gazes at it a while.
      p.eyes = side > 0 ? 'right' : 'left';
      await animate(2400, g, t => { if (t > 0.3 && t < 0.7) p.eyes = 'up'; stars(clockNow()); });
      // And it sinks and fades.
      p.eyes = 'up';
      await animate(1600, g, t => { const k = easeInOut(t); moon.y = high + (low - high) * k * 0.5; moon.alpha = 1 - k; });
    } finally {
      props.delete(moon);
      p.eyes = 'center';
    }
    await wait(200, g);
  },
};

