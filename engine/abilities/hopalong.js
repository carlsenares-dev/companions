// Hopping along on its round bottom, the way a snowman with no legs gets about: side-on, it gives
// a little bounce, plops down a step further with a puff of snow, and bounces on, its twig arms
// lifting a little with every hop. Calm, small hops at about a walking pace (its "pace" in its
// moves sets how quick). A design walks this way with "walk": "hopalong" in its moves.

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { designOf } from './weapons.js';
import { sprinkle } from './snowfall.js';

const STEP = 5;                  // its pixels per hop
const AIR = 340;                 // ms in the air per hop
const GROUND = 110;              // ms on the ground between hops
const HEIGHT = 2;                // how high it bounces, its pixels
const LIFT = 0.35;               // how far its arms lift at the top of a hop (radians)

export default {
  label: 'Hops along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1), rest = designOf(me).body.arms?.rest ?? 0;
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = AIR / quick;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * t;
          me.x = geo.x1 + dx; me.y = geo.y;
          me.jump = 4 * HEIGHT * me.s * t * (1 - t);
          p.armR = rest + LIFT * Math.sin(Math.PI * t);
          if (t >= 1) break;
        }
        // Plop: a little squash and a puff of snow.
        me.jump = 0; p.armR = 'side';
        pulse(me, 'sideSquash');
        sprinkle(me, me.x - dir * 3 * me.s, me.y - me.s, 2, 0.6);
        await wait(GROUND / quick, g);
      }
    } finally {
      me.jump = 0;
      p.armR = 'side';
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
