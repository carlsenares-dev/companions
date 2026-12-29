// Travelling bone by bone (a skeleton): it rattles, comes apart, and off its bones hop one after the
// other over to where it's going, its bars playing a scale on the way, and it builds itself up again
// over there from the feet, the skull coming last. That one lands the wrong way round, and gets a twist.

import { wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { bonesOf, homeOf, clack, note, whole } from './bonepieces.js';

const EACH = 95;                 // ms from one bone setting off to the next
const ORDER = [8, 5, 4, 3, 2, 6, 7, 0, 1];   // who goes when: legs, bars from the bottom, arms, the skull last

// The skull, on backwards, turns round to the front.
export async function twistSkull(g, skull, ms = 320) {
  const s = g.me.s;
  await wait(260, g);
  await animate(ms, g, t => { skull.wide = Math.abs(Math.cos(t * Math.PI)); if (t >= 0.5) skull.back = false; });
  skull.wide = 1; skull.back = false;
  clack(g.me, skull.x, skull.y + 3 * s, 3);
  await wait(120, g);
}

export default {
  label: 'Bone parade',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    // A rattle from head to foot.
    me.rotAround = 'feet';
    await animate(260, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 8); });
    me.rot = 0;
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, bones = bonesOf(me);
    try {
      const far = Math.hypot(end.x - x0, end.y - y0) / s0, flight = clamp(380 + far * 5, 460, 900), all = 8 * EACH + flight;
      const high = clamp(far * 0.16, 5, 14) + Math.max(0, (y0 - end.y) / s0) * 0.12, gone = new Set(), there = new Set();
      await animate(all, g, t => {
        const q = spotPoint(me, spot) || end;
        for (const b of bones.list) {
          const k = clamp((t * all - ORDER[b.i] * EACH) / flight, 0, 1), from = homeOf(b, x0, y0, s0), to = homeOf(b, q.x, q.y, s1);
          // Those that wait sink down as the bones under them leave.
          b.x = lerp(from.x, to.x, easeInOut(k)); b.y = lerp(from.y, to.y, easeInOut(k)) - Math.sin(k * Math.PI) * high * s0;
          b.s = lerp(s0, s1, k);
          b.rot = (b.i ? Math.sign(q.x - x0 || 1) * 2 * Math.PI * (b.i > 4 ? 2 : 1) : 0) * k;
          if (k > 0 && !gone.has(b.i)) { gone.add(b.i); clack(me, from.x, y0, 2); if (b.i >= 1 && b.i <= 4) note(me, b.i - 1, b.x, b.y - 2 * s0, { life: 900 }); }
          if (k > 0.5 && b.i === 0) b.back = true;
          if (k >= 1 && !there.has(b.i)) { there.add(b.i); clack(me, b.x, b.y, 1); if (b.i >= 1 && b.i <= 4) note(me, b.i - 1, b.x + rand(-6, 6) * s1, b.y, { life: 900 }); }
        }
      });
      const q = spotPoint(me, spot) || end;
      me.x = q.x; me.y = q.y; me.s = s1;
      for (const b of bones.list) Object.assign(b, homeOf(b, me.x, me.y, s1), { rot: 0, s: s1 });
      const skull = bones.list[0], y = skull.y;
      await animate(180, g, t => { skull.y = y + Math.sin(t * Math.PI) * 0.8 * s1 * easeOut(1 - t); });
      skull.y = y;
      await twistSkull(g, skull);
    } finally {
      whole(me, bones);
      me.rot = 0;
    }
  },
};
