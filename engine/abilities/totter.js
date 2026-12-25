// Tottering along on its corners, a sticky note's walk (Memo): facing you, its eyes on where it's
// going, it tips up onto one bottom corner, swings a little way along and sets down, then onto the
// other corner, like a box being walked across the floor. Each tip turns the whole drawing around
// the corner it stands on, so that corner stays on the ground and the other one lifts. When the
// corner with its curl lifts, the curl flips up (its "lift1" look).

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';

const STEP = 3.2;                // its pixels along per tip
const TIP = 0.17;                // how far it tips onto a corner (radians)
const MS = 300;                  // per tip

// Tipped by `rot` onto its corner on `side` (-1 left, 1 right), that corner kept at (x, y).
function onCorner(me, side, rot, x, y) {
  const c = side * (me.shape.bw / 2) * me.s;
  me.rotAround = 'feet';
  me.rot = rot;
  me.x = x + c * (1 - Math.cos(rot));
  me.y = y;
  me.jump = c * Math.sin(rot);
}

export default {
  label: 'Totters on its corners',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'normal', 'front');
    p.eyes = dir < 0 ? 'left' : 'right';
    let side = dir;                                        // it tips onto its front corner first
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = MS / quick;
        // A right corner on the ground lifts the left one: a turn the right way round (and back).
        const lean = side * TIP * Math.min(1, Math.abs(step) / (STEP * me.s) + 0.4);
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * t;
          onCorner(me, side, lean * Math.sin(Math.PI * t), geo.x1 + dx, geo.y);
          p.variant = side < 0 && t > 0.3 && t < 0.7 ? 'lift1' : null;   // (its curl is on its right)
          if (t >= 1) break;
        }
        side = -side;
      }
    } finally {
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      p.variant = null;
      p.eyes = 'center';
    }
    await wait(60, g);
    return true;
  },
};
