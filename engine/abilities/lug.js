// Walking with a home on its back (Lodger): side-on, a quick scuttle of little steps, then a heave,
// its house bumping along behind it, and off it scuttles again.

import { clockNow } from '../clock.js';
import { tick, wait, animate, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { dust } from './homes.js';

const STRETCH = 11;              // how far it gets between two heaves, its pixels
const SPEED = 19;                // its pixels per second while it scuttles
const PULL = 0.05;               // how far it leans into a heave (radians)

export default {
  label: 'Scuttles along, house and all',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx), quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    if (Math.abs(goal - dx) < 0.5) return true;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    me.rotAround = 'feet';
    p.legs = 'walk'; p.stride = 0;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const stop = dx + Math.sign(goal - dx) * Math.min(Math.abs(goal - dx), STRETCH * me.s);
        for (let last = clockNow(); Math.abs(stop - dx) > 0.5;) {
          await tick(g);
          const now = clockNow(), step = Math.sign(stop - dx) * Math.min(Math.abs(stop - dx), SPEED * quick * me.s * Math.min(0.1, (now - last) / 1000));
          last = now;
          geo = ledge.geom();
          if (!geo) return false;
          dx += step;
          me.x = geo.x1 + dx; me.y = geo.y;
          p.stride += Math.abs(step) / (1.3 * me.s);
          me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * 0.6 * me.s);
        }
        me.bob = 0;
        if (Math.abs(goal - dx) < 3 * me.s) continue;
        // Heave!
        const from = dx;
        await animate(150 / quick, g, t => { me.rot = -dir * PULL * t; });
        dust(me, me.x - dir * 7 * me.s, me.y, 3);
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) * quick / 210);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + dir * Math.min(2 * me.s, Math.abs(goal - from)) * easeOut(t);   // (never past it, however big it gets on the way)
          me.x = geo.x1 + dx; me.y = geo.y;
          me.rot = dir * PULL * (2 * t - 1) * (t < 0.75 ? 1 : (1 - t) * 4);
          if (t >= 1) break;
        }
        me.rot = 0;
      }
    } finally {
      me.rot = 0; me.bob = 0;
      Object.assign(p, { legs: 'stand', stride: 0 });
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
