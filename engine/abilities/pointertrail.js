// Gliding along like a pointer moved across the screen (Cursor): facing you, tip up as a pointer
// always points, it slides smoothly to where it's going, picking up speed and slowing at the end,
// leaning a little into it, with faint afterimages trailing behind (the old "pointer trails").
// Its pace ("pace" in its moves) and a hurry (chasing) make it quicker.

import { clockNow } from '../clock.js';
import { tick, clamp, lerp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { leaveTrail } from './cursorshapes.js';

const SPEED = 16;                // its pixels per second at its quickest, on average (a shuffle is 12)
const LEAN = 0.1;                // radians it leans into it
const EVERY = 45;                // ms between afterimages

export default {
  label: 'Glides along, trails and all',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    const dur = clamp(Math.abs(goal - from) / (SPEED * me.s * quick), 0.25, 8) * 1000, t0 = clockNow();
    setShape(me, 'normal', 'front');
    p.eyes = dir < 0 ? 'left' : 'right';
    try {
      for (let next = 0; ;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + lerp(from, goal, easeInOut(t)); me.y = geo.y;
        me.rot = dir * LEAN * Math.sin(Math.PI * t);
        if (now > next && t > 0.05 && t < 0.95) { next = now + EVERY; leaveTrail(me); }
        if (t >= 1) break;
      }
    } finally { me.rot = 0; p.eyes = 'center'; }
    return true;
  },
};
