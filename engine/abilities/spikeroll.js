// Rolling over its spikes: it tips over onto the next one, stands on it for a moment, tips over onto the next one. Clack, clack,
// clack. It ends up on its feet, as far as it has any.

import { clockNow } from '../clock.js';
import { tick, animate, wait, clamp } from '../core.js';
import { setShape, groundLift } from '../companion.js';
import * as fx from '../particles.js';
import { keptAt, placeOn } from './footing.js';

const STEP = Math.PI / 4;        // from one spike to the next
const LONG = 5.6, MS = 250;      // how far that is (its pixels), and how long it takes

export default {
  label: 'Rolls over its spikes',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose, s = me.s, q0 = ledge.geom();
    if (!q0) return false;
    const from = me.x - q0.x1, goal = toX - q0.x1, far = goal - from, dir = Math.sign(far) || 1;
    if (Math.abs(far) < 0.5) return true;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const steps = Math.max(1, Math.round(Math.abs(far) / (LONG * s))), ms = me.hurry ? MS * 0.55 : MS / clamp(me.design.moves?.pace ?? 1, 0.4, 2);
    me.rotAround = 'center';
    let turn = 0;
    try {
      for (let k = 0; k < steps; k++) {
        const t0 = clockNow();
        for (let t = 0; t < 1;) {
          await tick(g);
          t = Math.min(1, (clockNow() - t0) / ms);
          const q = ledge.geom();
          if (!q) return false;
          // Slowly over the tip of the spike, and quickly down.
          const e = t < 0.28 ? 0.1 * (t / 0.28) : 0.1 + 0.9 * ((t - 0.28) / 0.72) ** 1.8;
          me.x = q.x1 + from + far * (k + e) / steps; me.y = q.y;
          turn = dir * STEP * (k + e);
          me.rot = turn; me.jump = groundLift(me, turn) * s;
        }
        if (k % 2 === 0) fx.emit({ kind: 'square', x: me.x + dir * 3 * s, y: me.y, vx: dir * 3 * s, vy: -4 * s, g: 20 * s, life: 260, size: 0.6, color: '#D8CFC2', fade: 0.7 });
      }
      // The rest of the turn, on the spot (which goes along with its window).
      const there = keptAt(g, placeOn(ledge, me.x, me.y));
      const rest = ((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), to = turn + (rest > Math.PI ? 2 * Math.PI - rest : -rest);
      if (Math.abs(to - turn) > 0.01) await animate(120 + 110 * Math.abs(to - turn), there, t => { me.rot = turn + (to - turn) * t; me.jump = groundLift(me, me.rot) * s; });
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      p.eyes = 'center';
      await wait(60, there);
      return !!ledge.geom();
    } finally { Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' }); }
  },
};
