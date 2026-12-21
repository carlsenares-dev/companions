// Tumbling over its edges, a cube's walk (Voxel): facing you, its eyes on where it's going, it tips
// over its front bottom edge, slowly at first and then quicker as it falls over, and lands a whole
// cube further on with a little bump, then the next. Each roll turns the whole drawing about the
// edge it rolls over (rollOver in voxelcube.js). What's left over that isn't a whole roll it shuffles
// first, tipped a little onto its front corner, like a box nudged along. Its pace ("pace" in its
// moves) sets how quick.

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { squish, turn } from './bounce.js';
import { cubeOf, onEdge, rollOver } from './voxelcube.js';

const ROLL = 380;                // ms a roll takes
const REST = 110;                // ms it rests between rolls
const NUDGE = 260;               // ms it shuffles the bit that isn't a whole roll
const TIP = 0.12;                // how far it tips onto its corner shuffling (radians)

export default {
  label: 'Tumbles over its edges',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    const goal = toX - geo.x1, dir = Math.sign(goal - (me.x - geo.x1));
    if (!dir) return true;
    const quick = (me.hurry ? 1.8 : 1) * (me.design.moves?.pace ?? 1);
    turn(me, 0);
    p.eyes = dir < 0 ? 'left' : 'right';
    try {
      const step = cubeOf(me).F * me.s, far = Math.abs(goal - (me.x - geo.x1));
      const rolls = Math.floor(far / step), part = far - rolls * step;
      // The bit that isn't a whole roll: a shuffle, tipped onto its front corner.
      if (part > 0.5) {
        const from = me.x - geo.x1;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / (NUDGE / quick));
          geo = ledge.geom();
          if (!geo) return false;
          onEdge(me, dir, dir * TIP * Math.sin(Math.PI * t), geo.x1 + from + dir * part * t, geo.y);
          if (t >= 1) break;
        }
        me.rot = 0; me.jump = 0;
        await wait(REST / quick, g);
      }
      // Then over and over, a whole cube at a time.
      for (let k = 0; k < rolls; k++) {
        if (!(await rollOver(g, dir, ROLL / quick, ledge))) return false;
        squish(me, 1);
        await wait(60 / quick, g);
        squish(me, 0);
        await wait(REST / quick, g);
      }
      geo = ledge.geom();
      if (geo) me.x = geo.x1 + goal;
    } finally {
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      squish(me, 0);
      p.eyes = 'center';
    }
    return true;
  },
};
