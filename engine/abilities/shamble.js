// Shambling along: side-on, a step with the good leg, a lurch over it, and the other foot dragged up
// behind, a little dust scraped up with it, one arm swinging loose.

import { clockNow } from '../clock.js';
import { tick, wait, rand, chance, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';

const STEP = 4;                  // its pixels along per step and drag
const MS = 540;                  // ...and how long both take
const STRIDE = 0.42;             // the part of it that is the step (the rest is the drag)
const LURCH = 0.09;              // how far it leans over its good leg (radians)
const DUST = ['#D8CFC2', '#C4B8A6'];

export default {
  label: 'Shambles along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx), ms = MS / ((me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1));
    if (!dir) return true;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    p.legs = 'walk';
    me.rotAround = 'feet';
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, whole = Math.min(1, Math.abs(goal - dx) / (STEP * me.s)), along = dir * whole * STEP * me.s;
        let scraped = 0;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms), step = t < STRIDE;
          const k = step ? easeOut(t / STRIDE) : easeInOut((t - STRIDE) / (1 - STRIDE));
          geo = ledge.geom();
          if (!geo) return false;
          // The good leg goes forward with most of the way, the other one catches up behind it.
          dx = from + along * (step ? 0.62 * k : 0.62 + 0.38 * k);
          me.x = geo.x1 + dx; me.y = geo.y;
          p.stride = -(Math.PI / 2) * whole * (step ? k : 1 - k);
          me.rot = dir * LURCH * whole * (step ? k : 1 - k);
          me.bob = step && t > 0.12 && t < 0.3 ? -Math.round(0.6 * me.s) : 0;
          p.armR = 0.5 * whole * Math.sin(2 * Math.PI * (t - 0.1));
          if (!step && k > scraped + 0.35 && chance(0.7)) {
            scraped = k;
            fx.emit({ kind: 'square', x: me.x - dir * 2.5 * me.s, y: me.y - 0.5 * me.s, vx: -dir * rand(2, 6) * me.s, vy: -rand(1, 4) * me.s, g: 14 * me.s,
              life: rand(260, 420), size: rand(0.5, 0.8), color: DUST[Math.floor(rand(0, 2))], fade: 1 });
          }
          if (t >= 1) break;
        }
      }
    } finally {
      Object.assign(me, { rot: 0, bob: 0 });
      Object.assign(p, { legs: 'stand', stride: 0, armR: 'side' });
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
