// Oozing along (a slime): it stretches out forward, long and low, then its back end lets go and catches
// up, plop, over and over, a few drops staying behind that dry up.

import { clockNow } from '../clock.js';
import { tick, wait, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { setSize } from './goo.js';

const STEP = 6;                  // its pixels along per stretch
const MS = 760;
const OUT = 0.52;                // the part of it that is the stretching out
const SHORT = [17, 15], LONG = [23, 10];

export default {
  label: 'Oozes along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx), ms = MS / ((me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1));
    if (!dir) return true;
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    me.view = 'side'; me.face = dir;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, whole = Math.min(1, Math.abs(goal - dx) / (STEP * me.s)), along = dir * whole * STEP * me.s;
        let wet = false;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms), out = t < OUT;
          const k = out ? easeInOut(t / OUT) : 1 - easeOut((t - OUT) / (1 - OUT));     // how far it's stretched
          geo = ledge.geom();
          if (!geo) return false;
          // Its front goes first while its back stays, then its back comes while its front stays.
          dx = from + along * (out ? k / 2 : 1 - k / 2);
          me.x = geo.x1 + dx; me.y = geo.y;
          setSize(me, lerp(SHORT[0], LONG[0], k * whole), lerp(SHORT[1], LONG[1], k * whole));
          p.variant = k * whole > 0.45 ? 'reach' : null;
          if (!out && !wet) {
            wet = true;
            for (let i = 0; i < 2; i++) {
              fx.emit({ kind: 'square', x: me.x - dir * rand(8, 11) * me.s, y: me.y - 0.5 * me.s, vx: 0, vy: 0, life: rand(900, 1500), size: 1,
                color: me.look.color(i ? '@g' : '@G', 0, 0, clockNow()), shrink: true, fade: 0.8 });
            }
          }
          if (t >= 1) break;
        }
      }
    } finally {
      p.variant = null;
      setShape(me, 'side', 'side', dir);
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(200, g); }
    return true;
  },
};
