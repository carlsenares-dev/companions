// Slapping and pecking, like a cross penguin (Tux): it waddles up to the pest side-on and gives
// it a slap with its flipper that knocks it back; when it comes again, it bows deep over its toes
// and pecks it with its beak (the whole body turning smoothly, its lowest point kept on the
// ground), and that finishes it.

import { wait, animate, clamp } from '../core.js';
import { flurry } from './knockback.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { walkOn, baseOf } from '../travel.js';
import { groundLift } from './roll.js';

const HIT = ['#FFFFFF', '#E9E2D8'];    // and a bit of the pest's own color
const CLOSE = 8;                 // how near the pest comes for the slap, from its middle (its pixels)
const BACK = -1.1, SLAP = 1.3;   // the flipper drawn back and slapped forward (arm angles)
const BOW = 0.95;                // how far it bows to peck (radians)
const PECK = 10;                 // where its beak comes down, from its middle (its pixels)

// Bows to angle `to` from `from` over ms, turning around its middle and lifted so its lowest point stays down.
const bow = (g, dir, from, to, ms) => animate(ms, g, t => {
  const me = g.me, a = dir * (from + (to - from) * t);
  me.rot = a; me.jump = groundLift(me, a) * me.s;
});

export default {
  label: 'Beak attack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, reach = CLOSE * s;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    me.moving = true;
    try {
      // Up to it, as it comes too.
      if (geo) {
        const x = clamp((me.x + mite.x) / 2 - dir * reach / 2, geo.x1 + 6 * s, geo.x2 - 6 * s);
        miteTo(g, mite, x + dir * reach, 600).catch(() => {});
        me.hurry = true;
        try { await walkOn(base, x, g, { stayTurned: true }); } finally { me.hurry = false; }
      }
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(150, g);
      flurry(g, mite, 220);
      // The slap: its flipper goes back, and forward onto it.
      await animate(180, g, t => { p.armR = BACK * t; });
      await animate(90, g, t => { p.armR = BACK + (SLAP - BACK) * t * t; });
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, [...HIT, mite.colors[0]], 6, 7, 30, 280);
      await miteTo(g, mite, mite.x + dir * 6 * s, 160);
      mite.hit = 0;
      await animate(160, g, t => { p.armR = SLAP * (1 - t); });
      p.armR = 'side';
      // It comes at it again: a deep bow and a peck.
      await miteTo(g, mite, me.x + dir * PECK * s, 320);
      me.rotAround = 'center';
      await bow(g, dir, 0, BOW, 120);
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, [...HIT, mite.colors[0]], 8, 8, 30, 320);
      await wait(140, g);
      killMite(mite);
      await bow(g, dir, BOW, 0, 240);
    } finally {
      me.moving = false; me.rot = 0; me.jump = 0; me.rotAround = 'feet'; p.armR = 'side';
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it fought
    }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
