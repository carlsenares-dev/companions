// Making a wish (Spark): it looks up, and far above it a tiny shooting star streaks across the sky.
// It gasps, squeezes its eyes shut and wishes with all its might, glowing softly, a speck of
// sparkle rising off it; then a little heart pops up over it, and it opens its eyes and gives a
// happy bounce. (Whatever it wished for, it's not telling.)

import { env, wait, animate, clamp, lerp, rand, pick } from '../core.js';
import { pulse } from '../companion.js';
import * as fx from '../particles.js';
import { starlightOf } from './starlight.js';
import { BRIGHT, glowing, middleOf } from './twinkle.js';

const HIGH = 26;                 // how high above it the shooting star goes by, its pixels
const SPAN = 46;                 // how far across it streaks, its pixels

export default {
  label: 'Makes a wish on a shooting star',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, light = starlightOf(me);
    const top = me.bbox ? me.bbox.t : me.y - 20 * s, dir = Math.random() < 0.5 ? 1 : -1;
    try {
      // It looks up...
      p.eyes = 'up';
      await wait(700, g);
      // ...and a tiny shooting star streaks across, falling a little as it goes.
      const y0 = clamp(top - HIGH * s, 3 * s, env.H), x0 = clamp(me.x - dir * (SPAN / 2) * s, 0, env.W), x1 = clamp(me.x + dir * (SPAN / 2) * s, 0, env.W);
      fx.star(x0, y0, 360);
      await animate(750, g, t => {
        const x = lerp(x0, x1, t), y = y0 + t * t * 6 * s;
        fx.emit({ kind: 'square', x, y, vx: -dir * rand(1, 3) * s, vy: rand(0, 1) * s, life: 380, size: 0.8, color: t < 0.85 ? light[0] : light[1], shrink: true, fade: 1 });
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: x - dir * rand(1, 4) * s, y, life: 260, size: 0.35, color: pick(BRIGHT), shrink: true, fade: 0.9 });
        p.eyes = t < 0.4 ? (dir > 0 ? 'left' : 'right') : t > 0.6 ? (dir > 0 ? 'right' : 'left') : 'up';
      });
      fx.star(x1, y0 + 6 * s, 420);
      // A gasp...
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await wait(450, g);
      // ...and it wishes with all its might, eyes squeezed shut, glowing softly.
      p.eyes = 'closed';
      pulse(me, 'squash');
      await animate(1600, g, t => {
        me.tint = glowing(me, 0.22 * Math.sin(Math.PI * t));
        me.bob = Math.round(Math.sin(t * Math.PI * 8) * 0.4 * s);   // a little tremble, it's wishing so hard
        if (Math.random() < 0.05) { const m = middleOf(me); fx.emit({ kind: 'square', x: m.x + rand(-5, 5) * s, y: m.y, vy: -rand(4, 7) * s, life: 700, size: 0.45, color: pick(light.slice(0, 2)), shrink: true, fade: 0.85 }); }
      });
      me.tint = null; me.bob = 0;
      // A little heart, eyes open, and a happy bounce.
      fx.heart(me.x, top - 2 * s, s);
      p.eyes = 'center';
      await wait(300, g);
      await animate(320, g, t => { me.jump = 3 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      await wait(400, g);
    } finally {
      Object.assign(me, { tint: null, bob: 0, jump: 0 });
      p.eyes = 'center';
    }
  },
};
