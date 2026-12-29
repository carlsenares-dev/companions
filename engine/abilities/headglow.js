// Where a point on a head is in any look, and a soft round glow of see-through pixels around a point
// (a sleeping star's gold, a candle's light). Not an ability itself.

import { env } from '../core.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';

// Where a point on a head is on screen now, in any look (front, side-on, turned, its head lowered at
// the neck): [col, row] under `key` in the design's body and side view ("nose", or the Unicorn's
// "horn"; its middle when there's none), turned down with its head when it lowers it at the neck,
// and with any turn of it.
export function headPoint(me, key) {
  const body = me.design.body, side = me.view === 'side' && body.side;
  let [c, r] = (side ? body.side[key] : body[key]) || [body.art[0].length / 2, body.art.length / 2];
  const nk = side && body.side.neck;
  if (nk && me.pose.nod) {
    const a = me.pose.nod * nk.turn * Math.PI / 180, [px, py] = nk.pivot, dx = c - px, dy = r - py;
    c = px + dx * Math.cos(a) - dy * Math.sin(a);
    r = py + dx * Math.sin(a) + dy * Math.cos(a) + me.pose.nod * nk.drop;
  }
  return bodyPoint(me, [c, r]);
}

// How see-through a square of light is: in a few steps, like the rest of the pixel art.
const inSteps = a => (a <= 0.02 ? 0 : Math.ceil(Math.min(1, a) * 10) / 10);

// A soft round glow around `at()`, behind its owner: `power` (0..1, more for a flash) how bright and
// how far (`r` of its pixels at full power), pulsing a little (`pulse`), in `colors` ([middle, around
// it]). Change power as it goes; take it away with props.delete.
export function glowProp(me, { power, r, pulse, at, colors }) {
  const glow = { kind: 'glow', owner: me, power, r, pulse, alpha: 1 };
  glow.draw = now => {
    const q = at(), s = me.s, k = glow.power * (1 + glow.pulse * Math.sin(now / 240)), R = glow.r * Math.min(1.6, k);
    if (R < 1) return;
    const ctx = env.ctx, base = ctx.globalAlpha, n = Math.ceil(R);
    const left = Math.round(q.x - s / 2), top = Math.round(q.y - s / 2);
    // Row by row, those alike beside each other in one piece (there can be a thousand of them).
    for (let y = -n; y <= n; y++) for (let x = -n, from = x, was = 0, color = null; x <= n + 1; x++) {
      const d = Math.hypot(x, y) / R, a = d < 1 && x <= n ? inSteps(Math.min(0.75, k) * (1 - d) * (1 - d) * 0.6) : 0, its = a ? colors[d < 0.35 ? 0 : 1] : null;
      if (a === was && its === color) continue;
      if (was) { ctx.globalAlpha = base * was; ctx.fillStyle = color; ctx.fillRect(left + from * s, top + y * s, (x - from) * s, s); }
      from = x; was = a; color = its;
    }
    ctx.globalAlpha = base;
  };
  props.add(glow);
  return glow;
}
