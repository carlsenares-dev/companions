// A pounce, like a cat on a mouse: it turns
// side-on, crouches low with its legs splaying out, leaps at the pest in an arc and lands
// right in front of it, pinning it under its front legs, and bites it twice.

import { wait, animate, lerp, clamp } from '../core.js';
import { flurry } from './knockback.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { baseOf } from '../travel.js';

const BITE = ['#FFFFFF', '#E9E2D8', '#B31515'];

export default {
  label: 'Jump attack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, side = me.shapes.side;
    setShape(me, 'side', 'side', dir);
    await wait(250, g);
    // Down low, ready to spring.
    me.target = { ...side, leg: Math.max(0, side.leg - 2), view: 'side', face: dir };
    await wait(420, g);
    // The leap: an arc that lands it with its head just short of the pest.
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    const x0 = me.x, half = (side.bw / 2) * s;
    const x1 = geo ? clamp(mite.x - dir * (half + 2 * s), geo.x1 + half, geo.x2 - half) : x0;
    const height = clamp(Math.abs(x1 - x0) * 0.35, 4 * s, 10 * s);
    me.target = { ...side, view: 'side', face: dir };
    me.moving = true; p.legs = 'spread';
    try {
      await animate(clamp(Math.abs(x1 - x0) / (60 * s), 0.3, 0.6) * 1000, g, t => {
        me.x = lerp(x0, x1, t);
        me.jump = 4 * height * t * (1 - t);
      });
    } finally { me.moving = false; me.jump = 0; p.legs = 'stand'; }
    if (base?.geom() && me.anchor) me.anchor = { ...me.anchor, dx: me.x - base.geom().x1 };
    pulse(me, 'sideSquash');
    // Two bites: its head dips at it (snapping down at the neck, if it has one), and the second
    // one finishes it.
    const snap = !!me.design.body.side?.neck;
    flurry(g, mite, 240, 0.5);
    for (let k = 0; k < 2 && mite.alive; k++) {
      await wait(200, g);
      me.target = { ...side, leg: Math.max(0, side.leg - 1), view: 'side', face: dir };
      if (snap) p.nod = 1;
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, BITE, 5, 6, 20, 260);
      await wait(140, g);
      me.target = { ...side, view: 'side', face: dir };
      p.nod = 0;
      mite.hit = 0;
      if (k === 1) killMite(mite);
    }
    await wait(250, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
