// Shy (Mallow): it notices you looking, gives a little start and blushes deep pink (its "shy"
// look), eyes down, and slowly turns see-through until there's hardly anything of it left. It
// fidgets there a while, peeks up at you once, looks away again, and bit by bit comes back, with
// a little wave and a heart.

import { wait, animate, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const FAINT = 0.28;              // how solid it is at its shyest

export default {
  label: 'Gets shy',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      // Oh! Someone's looking.
      p.eyes = 'center';
      await wait(500, g);
      pulse(me, 'stretch');
      Object.assign(p, { variant: 'shy', eyes: 'down', armL: 'down', armR: 'down' });
      await wait(450, g);
      // It fades away, fidgeting.
      await animate(1300, g, t => { me.alpha = 1 - (1 - FAINT) * easeInOut(t); me.rot = Math.sin(t * Math.PI * 3) * 0.04; });
      await animate(1000, g, t => { me.rot = Math.sin(t * Math.PI * 2) * 0.04; });
      // A peek up at you... and away again.
      p.eyes = 'center';
      await wait(600, g);
      p.eyes = 'down';
      await wait(700, g);
      // Bit by bit it comes back, with a little wave.
      await animate(1200, g, t => { me.alpha = FAINT + (1 - FAINT) * easeInOut(t); });
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side' });
      for (let k = 0; k < 2; k++) { p.armR = 'up'; await wait(180, g); p.armR = 'side'; await wait(160, g); }
      fx.heart(me.x + 6 * s, me.y - 12 * s, s);
    } finally {
      Object.assign(me, { alpha: 1, rot: 0 });
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(300, g);
  },
};
