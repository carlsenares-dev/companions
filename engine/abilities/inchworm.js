// Creeping along like an inchworm, the way a sock gets about by itself: its toes reach out ahead while
// its heel stays put, then the heel comes after and the foot arches up, and out go the toes again. What
// touches the ground never slides: either the heel or the toes are always standing still.
//
// It needs two looks with a shape of the same name and size: "reach" (stretched out) and "arch" (drawn
// up). wear() puts any such look on at once.

import { clockNow } from '../clock.js';
import { tick } from '../core.js';

const HOLD = { reach: 150, arch: 140, middle: 75 };      // ms each part of a step is held

// One of its looks and the shape that goes with it, at once (null: as it's drawn).
export function wear(me, name, view = me.view, face = me.face) {
  const { bw, bh, leg } = me.shapes[name] || (view === 'side' ? me.shapes.side : me.shapes.normal);
  me.pose.variant = name;
  me.view = view; me.face = face;
  me.shape = { bw, bh, leg };
  me.target = { bw, bh, leg, view, face };
}

// Its columns left (its heel) and right (its toes) of its middle, in a shape.
const heel = sh => Math.floor(sh.bw / 2), toes = sh => sh.bw - Math.floor(sh.bw / 2);

export default {
  label: 'Creeps along like an inchworm',
  async walk(ledge, toX, g) {
    const me = g.me, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const { side, reach, arch } = me.shapes;
    // Every part of a step: the look, how far its middle moves on for it, how long.
    const step = [['reach', heel(reach) - heel(side), HOLD.reach], [null, toes(reach) - toes(side), HOLD.middle],
      ['arch', toes(side) - toes(arch), HOLD.arch], [null, heel(side) - heel(arch), HOLD.middle]];
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1), whole = step.reduce((sum, [, n]) => sum + n, 0) * s;
    wear(me, null, 'side', dir);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const part = Math.min(1, Math.abs(goal - dx) / whole);         // (the last step is as short as it has to be)
        for (const [look, n, ms] of step) {
          wear(me, look);
          dx += dir * n * s * part;
          const t0 = clockNow();
          do {
            geo = ledge.geom();
            if (!geo) return false;
            me.x = geo.x1 + dx; me.y = geo.y;
            await tick(g);
          } while (clockNow() - t0 < ms / quick);
        }
      }
    } finally { wear(me, null); }
    return true;
  },
};
