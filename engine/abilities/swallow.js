// Swallowing it whole, the way a bin takes a deleted file: it opens wide and lets the pest come,
// hops right up to it, and the pest is sucked up into its open top, shrinking as it goes. A
// gulp, a chew or two with its eyes shut, and a little purple burp.
//
// It needs an "open" look (its top open wide); the pest goes in where its top is.

import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { mouthOf } from './burp.js';


export default {
  label: 'Swallows it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    p.eyes = dir > 0 ? 'right' : 'left';
    p.variant = 'open';
    try {
      await miteTo(g, mite, me.x + dir * 20 * s, 700);
      // A hop right up to it.
      const x0 = me.x, x1 = geo ? clamp(mite.x - dir * 9 * s, geo.x1 + 6 * s, geo.x2 - 6 * s) : x0;
      me.moving = true;
      try {
        await animate(320, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 3 * s * t * (1 - t); });
      } finally { if (isCurrent(g)) { me.moving = false; me.jump = 0; } }
      if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
      pulse(me, 'squash');
      await wait(150, g);
      // In it goes: up off the ground in an arc into its open top, smaller and smaller.
      const from = { x: mite.x, y: mite.y }, s0 = mite.s;
      mite.ledge = null;
      await animate(480, g, t => {
        const to = mouthOf(me);
        mite.x = lerp(from.x, to.x, t);
        mite.y = lerp(from.y, to.y + 2 * s, t) - 4 * 5 * s * t * (1 - t);
        mite.s = Math.max(1, Math.round(s0 * (1 - 0.6 * t)));
        mite.face = -dir;
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: mite.x, y: mite.y - s, vx: 0, vy: 0, life: 260, size: 0.4, color: mite.colors[0], shrink: true, fade: 0.8 });
      });
      mite.alive = false;
      props.delete(mite);
      // Gulp.
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(260, g);
      for (let k = 0; k < 2; k++) { pulse(me, 'stretch'); await wait(170, g); pulse(me, 'squash'); await wait(170, g); }
      await wait(200, g);
      // A little burp, in the pest's colors.
      p.variant = 'open'; p.eyes = 'wide';
      const top = mouthOf(me);
      fx.burst(top.x, top.y - 2 * s, s, mite.colors.slice(0, 3), 8, 5, -12, 520);
      if (mite.foe) {                                   // in a duel (fights.js) the other comes back out with it, in an arc
        mite.alpha = 1;
        await animate(450, g, t => {
          mite.x = lerp(top.x, from.x + dir * 6 * s, t); mite.y = lerp(top.y, from.y, t) - 4 * 6 * s * t * (1 - t);
          mite.s = Math.max(1, Math.round(lerp(s0 * 0.4, s0, t)));
        });
      }
      await wait(320, g);
    } finally {
      if (isCurrent(g)) p.variant = null;
    }
    p.eyes = 'center';
  },
};
