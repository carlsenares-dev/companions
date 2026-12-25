// Asleep under its own tail, as red pandas sleep: it turns round once on the spot, lies down and wraps its
// ringed tail about itself, the tip over its nose. Now and then the tip slips off; its nose goes cold, and
// back it goes. On an edge it doesn't curl up but drapes itself over it like over a branch, flat on its
// belly, legs and tail hanging down, as they do when it's warm. (Not where the edge is only for standing:
// a website's line of text has letters under it.)
//
// Its design's looks "curl" (its tail over its nose), "curlout" (the tip slipped off) and "drape".

import { wait, animate, rand } from '../core.js';
import { setShape, snapShape, pulse, standOnly } from '../companion.js';
import { FLOOR } from '../world.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';

const OVER = 5;                  // rows of its "drape" look that hang below the edge

// Shows a look at its own size.
function show(me, look) {
  const art = me.design.body.variants[look].art;
  Object.assign(me.pose, { variant: look, sit: false, legs: 'none', armL: 'none', armR: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  me.view = 'front';
  snapShape(me);
}

export default {
  label: 'Sleeps under its tail',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, a = me.anchor, base = a && baseOf(a);
      const drapes = base && base !== FLOOR && !standOnly(a) && base.geom()?.x2 - base.geom()?.x1 > 22 * me.s;
      p.eyes = 'closed';
      if (drapes) {
        // Flat onto its belly, and everything it has hangs down.
        pulse(me, 'squash');
        await wait(160, g);
        show(me, 'drape');
        await animate(420, g, t => { me.jump = -OVER * me.s * Math.min(1, t * 1.6) ** 2; });
        me.jump = -OVER * me.s;
        await wait(300, g);
        return;
      }
      if (a?.rest === 'sit') p.sit = false;
      // Once round on the spot, and down.
      for (const dir of [1, -1]) { turnTo(me, dir); p.legs = 'walk'; await animate(330, g, t => { p.stride = t * Math.PI * 2; }); }
      p.legs = 'stand'; p.stride = 0;
      show(me, 'curlout');
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 280);
      await wait(650, g);
      p.variant = 'curl';
      me.tailSlips = 0;
      await wait(350, g);
    },
    // Its tail's tip slips off its nose now and then, and goes back.
    sleeping(me, now) {
      const p = me.pose;
      if (p.variant === 'drape') return;
      if (!me.tailSlips) me.tailSlips = now + rand(5000, 9000);
      const t = now - me.tailSlips;
      p.variant = t > 0 && t < 1100 ? 'curlout' : 'curl';
      if (t >= 1100) me.tailSlips = now + rand(7000, 14000);
    },
    zeds: me => ({ x: me.x + 7 * me.s, y: (me.bbox ? me.bbox.t : me.y - 10 * me.s) }),
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      if (p.variant === 'drape') await animate(260, g, t => { me.jump = -OVER * me.s * (1 - t); });
      else { p.variant = 'curlout'; await wait(300, g); }
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      me.jump = 0;
      setShape(me, 'normal', 'front');
      snapShape(me);
      pulse(me, 'squash');
    },
  },
};
