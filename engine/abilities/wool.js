// Wool, for the spider that knits: its colors, a ball of it, a strand through the air, and which sock
// is on which of its legs. Not an ability itself.
//
// Its eight socks are letters '1' to '8' of its palette, one on each leg ("art" in its legs, a drawing
// per leg). Their colors are its skin's.

import { env } from '../core.js';

export const SOCKS = ['1', '2', '3', '4', '5', '6', '7', '8'];
export const sockColor = (me, k) => me.look.color('@' + SOCKS[k % SOCKS.length], 0, 0, 0);
export const allColors = me => SOCKS.map((_, k) => sockColor(me, k));

// A ball of wool, `r` of its pixels in radius, its middle at (x, y), turned by `turn`: wound in
// stripes of its socks' colors.
export function drawBall(me, x, y, r, turn = 0, s = me.s) {
  const ctx = env.ctx, n = Math.ceil(r), colors = allColors(me);
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
    const a = i + 0.5, b = j + 0.5;
    if (Math.hypot(a, b) > r) continue;
    const u = a * Math.cos(turn) + b * Math.sin(turn);
    ctx.fillStyle = colors[((Math.floor((u + r) / (2 * r) * 5) % 8) + 8) % 8];
    ctx.fillRect(Math.round(x + i * s), Math.round(y + j * s), s, s);
  }
}

// A strand along points [{ x, y }, ...], one of its pixels thick, in the colors of all its socks.
export function drawStrand(me, points, alpha = 1, s = me.s) {
  const ctx = env.ctx, colors = allColors(me), a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * alpha;
  let k = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / s));
    for (let j = 0; j < n; j++, k++) {
      ctx.fillStyle = colors[Math.floor(k / 3) % colors.length];
      ctx.fillRect(Math.round((p.x + (q.x - p.x) * j / n) / s) * s, Math.round((p.y + (q.y - p.y) * j / n) / s) * s, s, s);
    }
  }
  ctx.globalAlpha = a0;
}
