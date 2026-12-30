// The moon rises behind her while she rests: a pale full moon comes up slowly from behind her and
// stands behind her head like a halo, glowing, as little stars twinkle out around it. She looks up
// at it and about a while; then it sinks again and fades, and she looks back ahead.
//
// The moon is her outfit's light (moonlight.js): night blue for Selene, gold in gold, a blood moon
// when she turns evil.

import { clockNow } from '../clock.js';
import { may, wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { blendHex } from '../color.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { moonProp, glint } from './moonlight.js';
import { fitted } from './anybody.js';

// A little moon rises from behind her head, lingers, then sinks again.
async function quiet(g) {
  const me = g.me, p = me.pose, { bw, bh, leg } = me.shapes.normal, high = bh + leg + 2;
  standHere(me);
  if (!me.anchor) return;
  const r = Math.min(4, Math.floor((bw - 2) / 2));
  const moon = moonProp(me, { x: me.x, y: me.y, r, alpha: 0, glow: 0 });
  const [, pale, color, shade, deep] = moon.light;
  moon.light = [pale, color, blendHex(shade, deep, 0.4), shade, deep];            // so small it needs a rim one can see on white
  const place = (up, alpha) => {
    moon.x = me.x + me.s / 2;
    moon.y = me.y - (high - up - 0.5) * me.s;
    moon.alpha = alpha;
  };
  try {
    p.eyes = 'up';
    await animate(2700, g, t => { place(Math.round(9 * (1 - easeInOut(t))), Math.min(1, t * 3)); });
    await animate(2100, g, () => { place(0, 1); });
    await animate(2500, g, t => { place(Math.round(9 * easeInOut(t)), Math.min(1, 2 * (1 - t))); });
  } finally {
    props.delete(moon);
    p.eyes = 'center';
  }
}

export default {
  label: 'Watches moon',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, s = me.s, p = me.pose, side = Math.random() < 0.5 ? -1 : 1;
    // Its middle comes up to the top of the head, and it's a good deal wider than that, for any size of body.
    const { bw, bh, leg } = me.shapes.normal, up = fitted(19, bh + leg, 19, 23), r = Math.round(Math.min(fitted(10, bw, 13, 18), up));
    const x = me.x + side * 3 * s, low = me.y - fitted(6, bh + leg, 19, 23) * s, high = me.y - up * s;
    const moon = moonProp(me, { x, y: low, r, alpha: 0, glow: 0.8 });
    let next = 0;
    const stars = now => {
      if (now < next) return;
      next = now + rand(260, 520);
      glint(me, x + rand(-2.2, 2.2) * r * s, high + rand(-1.2, 0.8) * r * s, { arm: 1, life: rand(600, 1000) });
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

