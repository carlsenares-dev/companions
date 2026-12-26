// Walking in halves (Matryoshka): first its lid goes up, then the rest jumps after it, clack, and down it comes a
// little further on. With every step you see the one inside for a moment, coming along.

import { clockNow } from '../clock.js';
import { tick } from '../core.js';
import { setShape } from '../companion.js';

const STEP = 5, FRAME = 46;               // its pixels along per hop, and ms for each of these: [how high it is, how far its lid is up]
const HOP = [[0, 1], [0, 3], [0, 4], [1, 4], [2, 3], [3, 1], [3, 0], [2, 0], [1, 0], [0, 0]];

// Its lid n rows up (0 to 4), the next one looking out of the gap.
export function gape(me, n) {
  const shape = me.shapes[n ? `gap${n}` : 'normal'];
  me.pose.variant = n ? `gap${n}` : null;
  me.shape = { ...shape };
  me.target = { ...me.target, ...shape };
}

export default {
  label: 'Walks in halves',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, quick = (me.hurry ? 1.7 : 1) * (me.design.moves?.pace ?? 1);
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    setShape(me, 'side', 'side', dir);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = HOP.length * FRAME / quick;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms), [up, lid] = HOP[Math.min(HOP.length - 1, Math.floor(t * HOP.length))];
          geo = ledge.geom();
          if (!geo) return false;
          // (It only gets along while it's in the air.)
          dx = from + step * Math.min(1, Math.max(0, (t - 0.25) / 0.7));
          me.x = geo.x1 + dx; me.y = geo.y; me.jump = up * me.s;
          gape(me, lid);
          if (t >= 1) break;
        }
      }
    } finally {
      me.jump = 0;
      gape(me, 0);
      if (!stayTurned) setShape(me, 'normal', 'front');
    }
    return true;
  },
};
