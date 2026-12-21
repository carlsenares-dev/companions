// Floating off in a soap bubble, like a rubber duck in the bath: a bubble swells up around it,
// shimmering in every color of the rainbow, lifts it off and drifts over to the spot, wobbling, the
// duck rocking gently inside. Over the spot it sinks down until it touches, and pops: a ring of
// droplets and sparkles, and the duck drops the last bit and lands with a squeak (see squeak.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, tick, animate, easeInOut, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squeeze } from './squeak.js';

const SPEED = 18;                // how fast it drifts, its pixels per second
const DROPS = ['#FFFFFF', '#DDF3FF', '#BFE6FF'];
const SHEEN = ['#FF9AD5', '#FFE27A', '#8FF0C8', '#8FCBFF', '#C9A2FF'];

// The bubble as a prop in front of it: b = { r (its radius in its pixels, 0 while it's not there) },
// around the middle of its body. A ring that shimmers through the rainbow and wobbles, a faint
// sheen inside and a bright highlight at its upper left.
function bubbleOf(me) {
  const b = { kind: 'bubble', owner: me, r: 0 };
  b.drawFront = now => {
    if (b.r < 1) return;
    const ctx = env.ctx, s = me.s, cx = me.x, cy = me.y - me.jump - (me.shape.bh + me.shape.leg) / 2 * s, R = b.r, n = Math.ceil(R) + 1;
    for (let r = -n; r < n; r++) for (let c = -n; c < n; c++) {
      const x = c + 0.5, y = r + 0.5, d = Math.hypot(x, y), a = Math.atan2(y, x);
      const edge = R + 0.35 * Math.sin(3 * a + now / 160) + 0.25 * Math.sin(2 * a - now / 230);   // it wobbles
      if (d > edge + 0.5) continue;
      const rim = d > edge - 0.6, glint = rim && a < -1.7 && a > -2.6;
      if (rim) {
        ctx.globalAlpha = glint ? 0.95 : 0.7;
        ctx.fillStyle = glint ? '#FFFFFF' : `hsl(${Math.round((a * 180 / Math.PI + now * 0.12) % 360 + 360) % 360} 90% 78%)`;
      } else {
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = '#E8F6FF';
      }
      ctx.fillRect(Math.round(cx + c * s), Math.round(cy + r * s), s, s);
    }
    ctx.globalAlpha = 1;
  };
  props.add(b);
  return b;
}

// Pop: droplets flying off all round, a few sparkles in the rainbow's colors.
function pop(me, b) {
  const s = me.s, cx = me.x, cy = me.y - (me.shape.bh + me.shape.leg) / 2 * s;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 2 * Math.PI;
    fx.emit({ kind: 'square', x: cx + Math.cos(a) * b.r * s, y: cy + Math.sin(a) * b.r * s, vx: Math.cos(a) * rand(10, 18) * s, vy: Math.sin(a) * rand(10, 18) * s,
      g: 40 * s, life: rand(300, 500), size: rand(0.4, 0.7), color: i % 3 ? pick(DROPS) : pick(SHEEN), fade: 0.9 });
  }
  fx.star(cx - b.r * 0.6 * s, cy - b.r * 0.6 * s, 450);
}

export default {
  label: 'Floats off in a soap bubble',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, R = Math.max(me.shapes.normal.bw, me.shapes.normal.bh + me.shapes.normal.leg) / 2 + 2;
    const b = bubbleOf(me);
    setShape(me, 'normal', 'front');
    try {
      // It blows up around it, lifting it as it grows.
      const ya = me.y, half = (me.shape.bh + me.shape.leg) / 2;
      p.eyes = 'up';
      await animate(550, g, t => { b.r = R * easeOut(t); me.y = ya - Math.max(0, b.r - half) * s0; });
      // Up and over, the duck rocking inside, and down until it touches.
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const down = end.y > y0 + 10 * s0;                    // going down it barely rises first
      const peak = Math.min(y0, end.y) - (down ? 4 * s0 : clamp(dist * 0.3, 8 * s0, 36 * s0)), above = 2 * s0;
      const dur = clamp(dist / (SPEED * s0), 1.6, 7) * 1000;
      me.rotAround = 'center';
      for (const t0 = clockNow(); ;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        const goal = end.y - above;
        me.x = lerp(x0, end.x, k) + Math.sin(t * Math.PI * 3) * 2 * s0 * Math.sin(t * Math.PI);
        me.y = down ? lerp(y0, goal, easeInOut(t)) - Math.sin(t * Math.PI) * (y0 - peak)   // drifting down all the way
          : t < 0.5 ? lerp(y0, peak, easeOut(t * 2)) : lerp(peak, goal, easeInOut((t - 0.5) * 2));
        me.rot = 0.08 * Math.sin(now / 420);
        me.s = Math.round(lerp(s0, spotScale(me, spot), clamp((t - 0.6) / 0.3, 0, 1)));
        if (t >= 1) break;
      }
      me.rot = 0; me.rotAround = 'feet';
      // Pop! and down the last bit.
      pop(me, b);
      b.r = 0;
      p.eyes = 'wide';
      const y1 = me.y;
      await animate(140, g, t => { const q = spotPoint(me, spot) || end; me.x = q.x; me.y = lerp(y1, q.y, t * t); });
      p.eyes = 'center';
      await squeeze(g, 0.8);
    } finally {
      props.delete(b);
      me.rot = 0; me.rotAround = 'feet';
    }
  },
};
