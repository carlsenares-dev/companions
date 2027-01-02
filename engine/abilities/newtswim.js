// Swimming the way a newt does (the axolotl): side-on, its little legs folded away, it wriggles through
// the air as if it were its lake, its long tail beating from side to side and its body following, a
// string of bubbles behind it. It glides the last bit, puts its feet down and shakes its gills out.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait, animate, rand } from '../core.js';
import { spotPoint, spotScale, setShape, pointOf, pulse } from '../companion.js';
import { bubble } from './swim.js';

const SPEED = 24;                // its pixels per second
const WAG = 0.5;                 // how far its tail beats (radians)
const PITCH = 0.3;               // the most it noses up or down (radians)

// The beat runs along it: the tail first, the body a little behind.
export function wriggle(me, ms, strength, pitch) {
  me.pose.tail = WAG * Math.sin(ms / 95) * strength;
  me.rot = pitch + 0.06 * Math.sin(ms / 95 - 1.1) * strength;
}

export default {
  label: 'Swims in air',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1, dist = Math.hypot(end.x - x0, end.y - y0);
    setShape(me, 'side', 'side', dir);
    await wait(280, g);
    Object.assign(p, { legs: 'none', armR: 'none', armL: 'none' });
    const peak = Math.min(y0, end.y) - clamp(dist * 0.14, 3 * s0, 12 * s0), ms = clamp(dist / (SPEED * s0), 0.9, 6) * (me.hurry ? 600 : 1000);
    me.rotAround = 'center';
    let last = { x: x0, y: y0 }, pitch = 0, next = 0;
    try {
      for (const t0 = clockNow(); ;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / ms), k = easeInOut(t), soft = Math.min(1, t * 5, (1 - t) * 5);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, k);
        me.y = t < 0.5 ? lerp(y0, peak, easeInOut(t * 2)) : lerp(peak, end.y, easeInOut(t * 2 - 1));
        const dx = Math.abs(me.x - last.x), dy = me.y - last.y;
        pitch = lerp(pitch, dx + Math.abs(dy) > 0.05 ? clamp(Math.atan2(dy, dx), -PITCH, PITCH) * soft : 0, 0.15);
        last = { x: me.x, y: me.y };
        wriggle(me, now, soft, dir * pitch);
        me.s = Math.round(lerp(s0, spotScale(me, spot), clamp((t - 0.6) / 0.3, 0, 1)));
        if (now > next && t < 0.93) {
          next = now + rand(110, 230);
          const back = pointOf(me, [1, 5]);
          bubble(back.x - dir * 5 * me.s, back.y + rand(-1, 1) * me.s, me.s, Math.random() < 0.3);
        }
        if (t >= 1) break;
      }
      const r0 = me.rot, w0 = p.tail;
      await animate(150, g, t => { me.rot = r0 * (1 - t); p.tail = w0 * (1 - t); });
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      Object.assign(p, { tail: 0, legs: 'stand', armL: 'side', armR: 'side' });
    }
    pulse(me, 'sideSquash');
    await wait(140, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
