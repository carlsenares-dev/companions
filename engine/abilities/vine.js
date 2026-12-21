// A hanging vine, leaves and all, for climbing and swinging on (the sloth's two: liana.js). Not an
// ability itself.

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { props } from '../stage.js';

const VINE = ['#3E8C2E', '#2F6E22'];       // its two greens, in turn along it
const LEAF = ['#6CC24A', '#4FA33A'];

// The vine from (top) down to its end (bottom, read every frame), with leaves along it on
// alternate sides, swaying a little while it hangs free. Held, its loose end hangs down below
// the grip. In front of the companion, so its hand is on it.
export function vineProp(me, top, bottom) {
  const s = me.s, t0 = clockNow(), u = Math.max(1, Math.round(s * 0.9));
  const dot = (ctx, x, y, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x - u / 2), Math.round(y - u / 2), u, u); };
  const v = { kind: 'vine', owner: me, alpha: 1, free: true, drawFront(now) {
    const b = bottom(), dx = b.x - top.x, dy = b.y - top.y, len = Math.hypot(dx, dy), n = Math.max(1, Math.round(len / s));
    const sway = v.free ? Math.sin((now - t0) / 380) * 1.2 * s : 0, ctx = env.ctx;
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = top.x + dx * k + sway * k * k, y = top.y + dy * k;
      dot(ctx, x, y, VINE[Math.floor(i / 2) % 2]);
      if (i % 5 === 3) {                                  // a leaf
        const side = Math.floor(i / 5) % 2 ? 1 : -1;
        dot(ctx, x + side * s, y, LEAF[0]);
        dot(ctx, x + side * 2 * s, y - s, LEAF[1]);
      }
    }
    if (!v.free) for (let k = 1; k <= 4; k++) dot(ctx, b.x + Math.sin(now / 200 + k) * 0.3 * s, b.y + k * s, VINE[k % 2]);
  } };
  props.add(v);
  return v;
}
