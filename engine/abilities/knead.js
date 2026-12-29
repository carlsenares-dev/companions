// Kneading and purring (Bastet): she sits down, shuts her eyes and kneads, one front paw and then
// the other, purring away, little purrs rising off her. Then she turns to you and gives you a slow
// blink, which is how a cat tells you it loves you, and a heart floats up.

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import * as fx from '../particles.js';
import { standHere } from '../acts.js';
import { sitDown, standUp } from './sitdown.js';

// A purr: a little wave rising off her.
const PURR = [[0, 1], [1, 0], [2, 1], [3, 0]].map(([c, r]) => [c, r, '#F4E2C0']);
const purr = (me, x, y) => fx.emit({ kind: 'sprite', art: PURR, x, y, vx: rand(-1, 1) * me.s, vy: -rand(4, 6) * me.s, life: 900,
  scale: Math.max(1, Math.round(me.s * 0.5)), fade: 0.85 });

export default {
  label: 'Purrs',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (me.anchor?.rest !== 'stand') return;
    const face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    if (!await sitDown(g, face)) return;
    p.eyes = 'closed';
    const end = clockNow() + rand(3000, 4500);
    let nextPurr = 0;
    for (let k = 0; clockNow() < end; k++) {
      p.variant = ['knead', 'sit', 'knead2', 'sit'][k % 4];
      if (clockNow() > nextPurr) { purr(me, me.x + face * 3 * s, me.y - 9 * s); nextPurr = clockNow() + rand(350, 600); }
      await wait(210, g);
    }
    p.variant = 'sit';
    await wait(300, g);
    // She turns to you: a slow blink, and a heart.
    await standUp(g);
    p.eyes = 'center';
    await wait(600, g);
    p.eyes = 'closed';
    await wait(800, g);
    p.eyes = 'center';
    fx.heart(me.x, me.y - 19 * s, s);
    await wait(700, g);
  },
};
