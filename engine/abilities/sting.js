// Uses if present: front or side look "angry" (the size of the drawing it stands for).
//
// Stinging: it gets angry (its "angry" look), buzzes, turns to the pest, backs off a little and
// darts at it. The sting works: the pest flashes, little sparks flying off it, and it's gone. It
// goes back to its spot meanwhile.

import { wait, animate, lerp, easeInOut, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { floats } from './anybody.js';

const SPARKS = ['#FFFFFF', '#FFF3A0'];   // and the pest's own color

// It darts along over ms, its x from x0 to x1 and lifted by `arc` of its pixels at the middle.
async function dash(g, x0, x1, arc, ms) {
  const me = g.me;
  await animate(ms, g, t => {
    me.x = lerp(x0, x1, easeInOut(t));
    me.jump = Math.sin(t * Math.PI) * arc * me.s;
  });
}

export default {
  label: 'Stings',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, x0 = me.x;
    if (me.design.body.variants?.angry) p.variant = 'angry';
    p.pace = 1.5;                                       // an angry buzz
    try {
      await wait(450, g);
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      const half = (me.shapes.side.bw / 2) * s, at = mite.x - dir * (half + s);
      me.moving = true;                                 // off its spot for a moment
      await dash(g, x0, x0 - dir * 3 * s, 2, 180);      // it backs off and rises a little...
      await dash(g, me.x, at, floats(me) ? -1 : 1, 230);   // ...and darts in (dipping, if it's in the air)
      pulse(me, 'sideSquash');
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, SPARKS, 5, 6, 0, 200);
      await wait(120, g);
      await dash(g, me.x, x0, 3, 420);                  // back to where it was
      me.x = x0;
    } finally {
      me.moving = false; me.jump = 0; p.pace = 1;
      if (p.variant === 'angry') p.variant = null;
    }
    // The sting works: the pest flashes, sparks rising off it, then it's gone.
    const colors = [...SPARKS, mite.colors[0]];
    await animate(700, g, t => {
      mite.hit = Math.floor(t * 8) % 2;
      if (Math.random() < 0.4) {
        fx.emit({ kind: 'square', x: mite.x + rand(-3, 3) * s, y: mite.y - rand(0, 3) * s, vx: rand(-1, 1) * s, vy: -rand(4, 8) * s,
          life: 500, size: rand(0.4, 0.7), color: pick(colors), shrink: true, fade: 0.9 });
      }
    });
    killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
