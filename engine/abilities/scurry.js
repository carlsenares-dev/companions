// Scurrying, the way a squirrel gets along the ground: a dash, dead still for a moment with a flick of
// its tail, and a dash again. In a dash it runs low, its body rising and falling with every bound and
// its tail streaming out behind; stopped, the tail stands up over its back.
//
// "walk" in its moves. It needs a side view with a "tail" that stands up at rest.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, rand, clamp, chance } from '../core.js';
import { setShape } from '../companion.js';

const SPEED = 30;                    // in a dash, its pixels a second
const DASH = [16, 30];               // how far it dashes at a time (its pixels)
const STILL = [170, 420];            // how long it stops between two dashes (ms)
export const STREAM = -1.05;         // its tail streaming behind (pose.tail, from standing up)

// Its tail flicks: up and down twice, quickly.
export async function flick(g, times = 2) {
  const p = g.me.pose;
  await animate(140 * times, g, t => { p.tail = -0.4 * Math.abs(Math.sin(t * Math.PI * times)); });
  p.tail = 0;
}

export default {
  label: 'Scurries along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (Math.abs(goal - dx) < 0.5) return true;
    setShape(me, 'side', 'side', dir);
    await wait(140, g);
    const speed = SPEED * me.s * (me.hurry ? 1.5 : 1) * (me.design.moves?.pace ?? 1);
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const left = Math.abs(goal - dx), dash = me.hurry || left < DASH[1] * me.s ? left : rand(...DASH) * me.s;
        const from = dx, to = dx + dir * dash;
        p.legs = 'walk';
        for (let last = clockNow(); Math.abs(to - dx) > 0.5;) {
          await tick(g);
          const now = clockNow(), step = Math.min(Math.abs(to - dx), speed * Math.min(0.1, (now - last) / 1000));
          last = now;
          dx += dir * step;
          geo = ledge.geom();
          if (!geo) return false;
          me.x = geo.x1 + dx; me.y = geo.y;
          p.stride = Math.abs(dx - from) / (2 * me.s);
          me.bob = -Math.round(Math.abs(Math.sin(p.stride * 0.6)) * 1.6 * me.s);
          const on = clamp(Math.min(Math.abs(dx - from), Math.abs(to - dx)) / (4 * me.s), 0, 1);
          p.tail = lerp(p.tail, STREAM * on + 0.12 * Math.sin(p.stride), 0.4);
        }
        Object.assign(p, { legs: 'stand', stride: 0, tail: 0 });
        me.bob = 0;
        if (Math.abs(goal - dx) > 0.5) {                     // dead still, a flick, a look
          await flick(g);
          if (chance(0.4)) p.eyes = 'up';
          await wait(rand(...STILL), g);
          p.eyes = 'center';
        }
      }
    } finally {
      me.bob = 0;
      Object.assign(p, { legs: 'stand', stride: 0, tail: 0, eyes: 'center' });
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(150, g); }
    return true;
  },
};
