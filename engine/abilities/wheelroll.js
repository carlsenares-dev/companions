// Rolling along on its one wheel, a little robot's walk (Beep): it keeps facing you, its screen on
// you and its eyes on where it's going, and leans a little into the way it rolls as it gets going,
// its wheel turning under it (robotparts.js). When it stops it rocks back and forth on its wheel a
// moment, balancing, and settles upright.

import { clockNow } from '../clock.js';
import { tick, animate, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { spin, showCharge } from './robotparts.js';

const SPEED = 13;                // its pixels per second (at pace 1)
const LEAN = 0.1;                // how far it leans into the way it rolls (radians)
const START = 300;               // ms to get up to speed

export default {
  label: 'Rolls along on its wheel',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const speed = SPEED * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'normal', 'front');
    p.eyes = dir < 0 ? 'left' : 'right';
    me.rotAround = 'feet';
    showCharge(me);
    let rolled = 0, last = clockNow();
    const t0 = last;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), up = clamp((now - t0) / START, 0.25, 1);
        last = now;
        const step = dir * Math.min(Math.abs(goal - dx), speed * up * dt);
        dx += step; rolled += Math.abs(step);
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + dx; me.y = geo.y;
        me.rot = dir * LEAN * up;
        spin(me, rolled);
      }
      // It stops: back and forth on its wheel, balancing, and still.
      await animate(650, g, t => { me.rot = dir * LEAN * Math.cos(t * Math.PI * 2.5) * (1 - t); });
    } finally {
      me.rot = 0;
      p.eyes = 'center';
    }
    return true;
  },
};
