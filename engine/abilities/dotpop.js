// Just a dot (Unread): when there's no room for a number, a badge is a dot. It pulls itself in to
// one, zips over in a curve with a few more dots behind it, and pops up again at the other end.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { worriesOf } from './worries.js';

const FULL = 6, DOT = 2;         // how big round it is, and as a dot (its pixels from the middle)
const SPEED = 105;               // its pixels per second
const TAIL = 5;                  // how many dots follow it

// A round of `r` pixels at (x, y) (its middle), in its color.
function round(me, x, y, r, now, alpha = 1) {
  const ctx = env.ctx, s = me.s, n = Math.round(r);
  ctx.globalAlpha *= alpha;
  for (let k = -n; k <= n; k++) {
    const half = Math.round(Math.sqrt(Math.max(0, (r + 0.4) ** 2 - k * k)));
    for (let c = -half; c <= half; c++) { ctx.fillStyle = me.look.color(k === n && n > 1 ? '@r' : '@R', c, k, now); ctx.fillRect(Math.round(x + c * s), Math.round(y + k * s), s, s); }
  }
  ctx.globalAlpha /= alpha;
}

export default {
  label: 'Flying dot',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    worriesOf(me);
    const mid = (me.shapes.normal.bh / 2 + me.shapes.normal.leg) * s, trail = [];
    const dot = { kind: 'dot', owner: me, x: me.x, y: me.y - mid, r: 0, drawFront(now) {
      if (dot.r <= 0) return;
      trail.forEach(([x, y], k) => { if (k % 3 === 0) round(me, x, y, 1, now, 0.65 * (k + 1) / trail.length); });
      round(me, dot.x, dot.y, dot.r, now);
    } };
    setShape(me, 'normal', 'front');
    props.add(dot);
    try {
      p.eyes = end.x < me.x ? 'left' : 'right';
      await wait(200, g);
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(140, g);
      me.alpha = 0;
      await animate(170, g, t => { dot.r = lerp(FULL, DOT, t * t); });
      const x0 = dot.x, y0 = dot.y;
      end = spotPoint(me, spot) || end;
      const far = Math.hypot(end.x - x0, end.y - mid - y0) / s, high = clamp(far * 0.3, 8, 26) * s;
      await animate(clamp(far / SPEED * 1000, 420, 1700), g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t);
        trail.push([dot.x, dot.y]);
        if (trail.length > TAIL * 3) trail.shift();
        dot.x = lerp(x0, end.x, k); dot.y = lerp(y0, end.y - mid, k) - high * 4 * k * (1 - k);
        me.x = dot.x; me.y = dot.y + mid;                   // (it's there, only very small)
      });
      trail.length = 0;
      me.x = end.x; me.y = end.y;
      // Pop!
      await animate(150, g, t => { dot.r = lerp(DOT, FULL + 1, easeOut(t)); });
      dot.r = 0;
      me.alpha = 1;
      pulse(me, 'squash');
      fx.burst(me.x, me.y - mid, s, [me.look.color('@R', 0, 0, 0), '#FFFFFF'], 10, 12, 0, 320);
      p.eyes = 'wide';
      await wait(260, g);
      p.eyes = 'center';
    } finally {
      props.delete(dot);
      me.alpha = 1;
    }
  },
};
