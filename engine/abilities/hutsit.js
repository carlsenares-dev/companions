// Sitting on a pest (the hut on chicken legs), as a hen sits on an egg: it gives it a look, bends its
// knees, springs up high with its legs flung wide and comes down on top of it, the whole house of it.
// A wiggle to get comfortable, and a puff of smoke in the pest's colors out of the chimney. Then it
// gets up and has a look where it was.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, standHere } from '../acts.js';
import * as fx from '../particles.js';
import { hang } from './warleap.js';
import { groundOf, onSurfaceOf } from './weapons.js';
import { headroom } from './heavyblow.js';
import { legsTo, settle, getUp, wiggle, puff, LIGHT, DUST } from './hutparts.js';

export default {
  label: 'House drop',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = mite.x > me.x ? 'right' : 'left';
    try {
      // Its window goes dark with a frown, down on its knees...
      p.swap = LIGHT.low;
      await wait(260, g);
      for (const n of [3, 2]) { legsTo(me, n); await wait(100, g); }
      await wait(160, g);
      // ...and up, over it.
      const x0 = me.x, y0 = me.y, high = clamp(headroom(me) / s, 6, 15);
      let to = { x: x0, y: y0 };
      p.legs = 'spread';
      p.eyes = 'down';
      me.moving = true;                                     // (or its spot would hold it back)
      await animate(620, g, t => {
        to = { x: onSurfaceOf(mite, mite.x, 6 * s), y: groundOf(mite) };
        const u = hang(t);
        me.x = lerp(x0, to.x, clamp(u * 1.15, 0, 1)); me.y = lerp(y0, to.y, u);
        me.jump = 4 * high * s * u * (1 - u);
        legsTo(me, t < 0.75 ? 5 : 2);
      });
      me.jump = 0;
      p.legs = 'stand';
      me.x = to.x; me.y = to.y;
      const q = me.anchor?.ledge.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
      me.moving = false;
      // Whump.
      mite.hit = 1;
      await settle(g, 60);
      fx.burst(me.x, me.y - s, s, DUST, 14, 16, 12, 420);
      const colors = mite.colors;
      killMite(mite);
      p.swap = null;
      p.eyes = 'closed';
      await wait(140, g);
      await wiggle(g, 620);
      puff(me, { n: 9, colors, power: 1.6 });
      await wait(420, g);
      p.eyes = 'center';
      await getUp(g);
      p.eyes = 'down';
      await wait(360, g);
    } finally {
      me.jump = 0; me.rot = 0; me.moving = false;
      Object.assign(p, { variant: null, swap: null, legs: 'stand', eyes: 'center' });
    }
  },
};
