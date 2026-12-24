// Slinking, how a loose shadow gets about: flat on the ground, without a step. Its front slides
// ahead until it's drawn out long, then its back catches up, over and over. Onto something near it
// it goes in a flat little leap: it gathers itself, narrow and dark, slips over and spreads out where
// it lands.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { arcHeight } from './bounce.js';
import { sized } from './shadowcast.js';

const REACH = 9;                 // how far its front goes ahead, its pixels (a small one's no further than it is wide)
const STEP = 620;                // ms for a reach and a catch-up

// How far its front and its back have come in a cycle, 0..1 each.
const front = t => easeInOut(clamp(t / 0.55, 0, 1)), back = t => easeInOut(clamp((t - 0.42) / 0.58, 0, 1));

export default {
  label: 'Slinks along the ground',

  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, s = me.s, { bw, bh } = me.shapes.normal, reach = Math.min(REACH, bw);
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), len = Math.abs(goal - from);
    if (!dir) return true;
    setShape(me, 'side', 'side', dir);
    await wait(150, g);
    const n = Math.max(1, Math.round(len / (reach * s))), each = len / n;
    const step = STEP / ((me.hurry ? 1.8 : 1) * (me.design.moves?.pace ?? 1)), t0 = clockNow();
    for (;;) {
      await tick(g);
      geo = ledge.geom();
      if (!geo) return false;
      const t = (clockNow() - t0) / step;
      if (t >= n) break;
      const i = Math.floor(t), ahead = (i + front(t - i)) * each, behind = (i + back(t - i)) * each;
      const long = Math.round((ahead - behind) / s);
      sized(me, bw + long, bh - (long > 5 ? 2 : long > 2 ? 1 : 0));
      me.x = geo.x1 + from + dir * (ahead + behind) / 2; me.y = geo.y;
    }
    me.x = geo.x1 + goal; me.y = geo.y;
    sized(me, bw, bh);
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },

  async hop(target, g, toScale = g.me.s) {
    const me = g.me, { bw, bh } = me.shapes.normal, x0 = me.x, y0 = me.y, s0 = me.s;
    let end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - x0, end.y - y0), dir = Math.abs(end.x - x0) > 2 * s0 ? Math.sign(end.x - x0) : 0;
    // How much narrower it gets, how much wider it lands, and how much flatter then: less for a small one.
    const thin = bw - Math.min(8, Math.round(bw * 0.4)), wide = bw + Math.min(5, Math.round(bw / 4)), flat = bh - Math.min(3, Math.ceil(bh * 0.3));
    if (dir) { me.view = 'side'; me.face = dir; }
    await animate(170, g, t => sized(me, lerp(bw, thin, t), lerp(bh, bh + 2, t)));
    const height = arcHeight(end.y - y0, clamp(dist * 0.2, 2 * s0, 7 * s0));
    await animate(clamp(dist * 1.4, 280, 700), g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.s = t > 0.5 ? toScale : s0;
      sized(me, thin + (bw - thin) / 2 * Math.sin(Math.PI * t), bh + 2 - 3 * Math.sin(Math.PI * t));
    });
    Object.assign(me, { x: end.x, y: end.y, jump: 0, s: toScale });
    await animate(130, g, t => sized(me, lerp(thin, wide, easeOut(t)), lerp(bh, flat, easeOut(t))));
    await animate(200, g, t => sized(me, lerp(wide, bw, t), lerp(flat, bh, t)));
    if (dir) setShape(me, 'normal', 'front');
    return true;
  },
};
