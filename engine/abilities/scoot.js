// Scooting along in squishy little springs, a living pixel's walk (Bit): facing you, its eyes on
// where it's going, it squashes down, springs a step along stretched tall, plops down a little
// squashed and settles, and again, like a soft square jelly getting about. Its pace ("pace" in its
// moves) sets how quick.

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { squish, turn } from './bounce.js';

const STEP = 5;                  // its pixels per spring
const GATHER = 90;               // ms squashing down for it
const AIR = 230;                 // ms springing along
const HEIGHT = 1.2;              // how high it springs, its pixels

export default {
  label: 'Scoots along, squishy',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    turn(me, 0);                                               // facing you, whichever way it was
    p.eyes = dir < 0 ? 'left' : 'right';
    try {
      while (Math.abs(goal - dx) > 0.5) {
        // Down it squashes...
        squish(me, 1); await wait(GATHER / quick / 2, g);
        squish(me, 2); await wait(GATHER / quick / 2, g);
        // ...and springs a step along, stretched tall.
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = AIR / quick;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * t;
          me.x = geo.x1 + dx; me.y = geo.y;
          me.jump = 4 * HEIGHT * me.s * t * (1 - t);
          squish(me, t < 0.7 ? -1 : 0);
          if (t >= 1) break;
        }
        // Plop: a little squash, and back into shape.
        me.jump = 0;
        squish(me, 1); await wait(60 / quick, g);
        squish(me, 0); await wait(40 / quick, g);
      }
    } finally {
      me.jump = 0;
      squish(me, 0);
      p.eyes = 'center';
    }
    return true;
  },
};
