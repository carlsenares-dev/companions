// Flying as a folded crane (Origami), the kind that beats its wings when you pull its tail: it folds
// itself into the crane, tugs at its own tail, and the wings flap, twice on the spot and then for
// real. Up it goes over both ends of the trip, rising with every beat and sinking a little between,
// then it holds its wings out and glides down onto the spot. It stays a crane afterwards.
//
// The design draws the wings up (its crane), halfway ("flymid") and down ("flydown").

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { refoldAs, bits } from './folding.js';

const BEAT = [null, 'flymid', 'flydown', 'flymid'];
const BEAT_MS = 85;              // a quarter of a wingbeat
const SPEED = 27;                // its pixels a second

// Its wings at `now`, and how far the beat lifts it (its pixels).
export const beating = (me, now, ms = BEAT_MS) => {
  me.pose.variant = BEAT[Math.floor(now / ms) % BEAT.length];
  return 1.1 * Math.sin((now / ms / BEAT.length) * 2 * Math.PI - 1.2);
};
// A tug at its tail: it leans back into it, and the wings beat once.
export async function tug(g, dir = g.me.face || 1) {
  const me = g.me;
  for (const [look, ms, lean] of [['flymid', 70, -0.1], ['flydown', 130, -0.16], ['flymid', 70, -0.06], [null, 130, 0]]) {
    me.pose.variant = look;
    me.rot = dir * lean;
    await wait(ms, g);
  }
}

export default {
  label: 'Paper crane',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    try {
      await refoldAs(g, 'crane', 80);
      const dir = Math.sign(end.x - me.x) || me.face || 1, turned = me.face !== dir;
      setShape(me, 'normal', 'front', dir);
      if (turned) await wait(330, g);
      await tug(g, dir);
      await tug(g, dir);
      bits(me, 4, 2);
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const dur = clamp(dist / (SPEED * s0), 1.1, 6) * (me.hurry ? 500 : 1000);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.22, 6 * s0, 20 * s0), t0 = clockNow();
      me.rotAround = 'center';
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        const c = 2 * peak - (y0 + end.y) / 2, rise = 2 * (1 - k) * (c - y0) + 2 * k * (end.y - c);
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, k));
        // Wings beating until it's nearly there, then held out for the glide.
        if (t < 0.78) me.bob = beating(me, now) * me.s; else { p.variant = 'flymid'; me.bob = 0; }
        me.rot = lerp(me.rot, dir * clamp(rise / (90 * me.s), -0.2, 0.16) * Math.sin(Math.PI * t), 0.2);
        if (t >= 1) break;
      }
      me.bob = 0;
      const tilt = me.rot;
      await animate(90, g, t => { me.rot = tilt * (1 - t); });
      p.variant = null;
      pulse(me, 'squash');
      bits(me, 5, 1);
      await wait(200, g);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0 });
      p.variant = null;
    }
  },
};
