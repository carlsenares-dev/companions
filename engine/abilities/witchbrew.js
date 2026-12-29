// Something's cooking (the hut on chicken legs; the witch is in): the light in its window turns
// green, then pink, then blue, smoke of the same color bubbles out of the chimney, and the hut
// rattles harder and harder. Poof! A big ring of smoke, sparkles, its eyes wide. And then it's only
// a hut again.

import { clockNow } from '../clock.js';
import { tick, wait, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { chimneyOf, puff, patterFeet } from './hutparts.js';
import { smokeRing } from './smokering.js';

// The window's light and the smoke for each: as letters of its palette, and as colors.
const BREWS = [
  { light: { G: 'a', g: 'A', H: 'a' }, smoke: ['#A8EE6E', '#5DBF45', '#D2F7AE', '#7FD85A'] },
  { light: { G: 'b', g: 'B', H: 'b' }, smoke: ['#F9A8E4', '#D55FC0', '#FDD6F3', '#E884D3'] },
  { light: { G: 'c', g: 'C', H: 'c' }, smoke: ['#9BE0FF', '#4FA3E8', '#D3F2FF', '#74C3F5'] },
];

export default {
  label: 'Magic cooking',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    me.rotAround = 'feet';
    try {
      p.eyes = 'up';
      await wait(350, g);
      for (const [i, brew] of BREWS.entries()) {
        p.swap = brew.light;
        const t0 = clockNow(), long = 900 - i * 120;
        let next = 0;
        while (clockNow() - t0 < long) {
          await tick(g);
          const now = clockNow();
          me.rot = (0.012 + i * 0.016) * Math.sin(now / (46 - i * 7));
          if (now > next) { next = now + 230 - i * 55; puff(me, { n: 2, colors: brew.smoke, power: 1 + i * 0.25 }); }
        }
        me.rot = 0;
      }
      // Poof.
      const q = chimneyOf(me), s = me.s, last = BREWS[2].smoke;
      smokeRing(me, q.x, q.y - s, { rise: 13, colors: last });
      for (const { smoke } of BREWS) puff(me, { n: 7, colors: smoke, power: 2.2 });
      for (let k = 0; k < 5; k++) fx.star(q.x + rand(-9, 9) * s, q.y - rand(0, 9) * s, rand(350, 750));
      for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-14, 14) * s, vy: -rand(10, 22) * s, g: 26 * s, life: 700, size: 0.5, color: pick(['#FFE27A', '#FFF6CF']), shrink: true, fade: 1 });
      p.eyes = 'wide';
      me.shape = { ...me.shapes.squash };                       // it jumps with the bang; the morph brings it back
      await patterFeet(g, 380);
      p.swap = null;
      await wait(700, g);
      p.eyes = 'closed';
      await wait(200, g);
    } finally {
      me.rot = 0;
      Object.assign(p, { swap: null, eyes: 'center', legs: 'stand' });
    }
    await wait(250, g);
  },
};
