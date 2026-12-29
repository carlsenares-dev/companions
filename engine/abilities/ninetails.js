// Showing its tails (the Kitsune). A kitsune grows a tail every hundred years or so, up to nine, and
// now and then this one can't help showing off how many it has: eyes shut with pride, it fans them
// out, one more rising up behind its head, then all nine wide like a peacock's; a little gold light
// tings at the tip of each in turn, left to right, one to nine, and at the ninth they all glow and
// sparkle. Then it folds them away again with a happy wiggle.
//
// Its looks "n7" and "nine" are the tails fanned (with "tips" where each tail ends: tipsOf in
// kitsunebi.js).

import { wait, animate, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { tipsOf } from './kitsunebi.js';

const GLINT = ['#FFFFFF', '#FFF3C4', '#FFD54A'];

export default {
  label: 'Nine tails',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      p.eyes = 'closed';
      await wait(300, g);
      // Out they fan: one more behind its head, then all nine.
      p.variant = 'n7';
      pulse(me, 'stretch');
      await wait(380, g);
      p.variant = 'nine';
      pulse(me, 'stretch');
      for (const t of tipsOf(me)) fx.burst(t.x, t.y, s, GLINT, 2, 4, 0, 260);
      await wait(420, g);
      // A light at the tip of each, one to nine.
      for (const t of tipsOf(me)) {
        fx.star(t.x, t.y, 420);
        fx.emit({ kind: 'square', x: t.x, y: t.y, vy: -5 * s, life: 380, size: 0.55, color: pick(GLINT), shrink: true, fade: 1 });
        await wait(150, g);
      }
      // All nine glow at once.
      for (const t of tipsOf(me)) fx.burst(t.x, t.y, s, GLINT, 4, 7, 0, 420);
      p.eyes = 'center';
      await animate(700, g, () => {
        if (Math.random() < 0.5) { const t = pick(tipsOf(me)); if (t) fx.emit({ kind: 'square', x: t.x + rand(-1, 1) * s, y: t.y, vy: -rand(3, 6) * s, life: 320, size: 0.4, color: pick(GLINT), shrink: true, fade: 1 }); }
      });
      // Folded away again, with a wiggle.
      p.variant = 'n7';
      await wait(160, g);
      p.variant = null;
      for (let k = 0; k < 2; k++) { me.rot = 0.08; await wait(110, g); me.rot = -0.08; await wait(110, g); }
      me.rot = 0;
      p.eyes = 'closed';
      await wait(350, g);
    } finally {
      Object.assign(p, { variant: null, eyes: 'center' });
      me.rot = 0;
    }
    await wait(150, g);
  },
};
