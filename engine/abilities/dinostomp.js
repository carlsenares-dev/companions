// The stomp, Dino's answer to a pest: down low, and up in one big jump with its legs together, onto
// it with both feet. The pest is squashed and flips away, dust flies, and Dino bounces off to its
// far side (or back, with no room there). In a duel it lands on the other's head and bounces off.
//
// Its height goes in me.jump the whole time (it stays on its surface), so a duel judges the blow
// where it stands: right over the other. Its drawing keeps its size, landing or not.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { topOf } from '../pests.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { headroom } from './heavyblow.js';
import { showLook } from './runner.js';
import { DUST } from './runnergame.js';

const NEAR = 20;                 // how close the pest comes before it jumps (its pixels)
const PAST = 12;                 // how far behind the pest it lands

// Along its surface to x in an arc `over` its pixels above the higher end, from height h0 to h1.
async function leap(g, x, h0, h1, over, ms) {
  const me = g.me, x0 = me.x, height = arcHeight(h0 - h1, over * me.s);
  await animate(ms, g, t => {
    me.x = lerp(x0, x, t);
    me.jump = lerp(h0, h1, t) + 4 * height * t * (1 - t);
  });
  me.x = x; me.jump = h1;
}

export default {
  label: 'Stomp',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    me.face = dir;
    showLook(me, null);
    await miteTo(g, mite, me.x + dir * NEAR * s, 500);
    me.moving = true;
    try {
      // Down low to spring, and up.
      if (me.design.body.variants?.duck) { showLook(me, 'duck'); await wait(170, g); showLook(me, null); }
      fx.burst(me.x, me.y, s, DUST, 5, 5, 0, 300);
      const on = topOf(mite);
      await leap(g, on.x, 0, on.h, clamp((headroom(me) - on.h) / s, 2, 12), 520);
      // Both feet on it.
      fx.burst(me.x, me.y - on.h, s, ['#FFFFFF', ...DUST], 12, 10, 0, 340);
      fx.star(me.x + dir * 3 * s, me.y - on.h - 2 * s, 360);
      mite.hit = 1;
      await wait(130, g);
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      // Off it again.
      const far = on.x + dir * PAST * s, lo = geo && geo.x1 + 7 * s, hi = geo && geo.x2 - 7 * s;
      const x = !geo ? far : far < lo || far > hi ? clamp(on.x - dir * PAST * s, lo, hi) : far;
      await leap(g, x, on.h, 0, 10, 560);
      fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 320);
    } finally {
      me.moving = false; me.jump = 0;
      showLook(me, null);
    }
    const q = base?.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it landed
    await wait(250, g);
    setShape(me, 'normal', 'front');
    await wait(100, g);
  },
};
