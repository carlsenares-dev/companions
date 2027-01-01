// Scattering into its own pixels, a living pixel's way to somewhere far (Bit): it squashes down and
// comes apart into the pixels it's drawn with, and they stream over to the spot in a twinkling arc,
// a row at a time from the top, and build it back up there row by row, like a picture loading. When
// the last one clicks into place it wobbles into shape. Up, down or across.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand, easeInOut } from '../core.js';
import { rigOf, setShape, spotPoint, spotScale } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { goalOrShow } from '../travel.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { archTo } from './highjump.js';

const SPEED = 170;               // each pixel's speed on its way, its pixels per second
const ROWS = 520;                // ms from the top row leaving to the bottom row leaving
const JITTER = 70;               // ms each pixel of a row may leave later than its row

// Its quiet way up: its pixels come loose and go round in a calm swirl, narrow at the bottom like a little whirlwind, which
// carries it up and over, turning once, and it's whole again as the turn ends. Every pixel goes along, the face too.
async function swirl(spot, g) {
  const me = g.me, alpha = me.alpha, s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y;
  let end = spotPoint(me, spot);
  if (!end) return;
  turn(me, 0);
  setShape(me, 'normal', 'front');
  await wait(160, g);
  const rig = rigOf(me, clockNow()), tall = Math.max(1, ...rig.px.map(q => -q[1]));
  const half = new Map();                                       // how wide it is in each row
  for (const [c, r] of rig.px) half.set(r, Math.max(half.get(r) ?? 1, Math.abs(c + 0.5)));
  // Each pixel goes round on a ring as wide as its row. Loose, the pixels of a row share out into two bands, and the bands wind
  // upward: that is the swirl one sees.
  const cells = rig.px.map(([c, r, tag, ink]) => {
    const near = Math.asin(clamp((c + 0.5) / half.get(r), -1, 1)), up = -r / tall, band = (c + r) & 1;
    const angle = band ? near : Math.PI - near, to = band * Math.PI + near * 0.62 + up * 3.4;
    return { px: [[0, 0, tag, ink]], r, wide: half.get(r), up, angle, on: Math.atan2(Math.sin(to - angle), Math.cos(to - angle)), late: rand(-0.5, 0.5), in: 1 - 0.6 * Math.random() ** 1.6 };
  });
  const far = Math.hypot(end.x - x0, end.y - y0) / s0, ms = clamp(900 + 22 * far, 1500, 2700), turns = Math.max(1, Math.round(ms / 1900));
  let loose = 0, angle = 0;
  const wind = { kind: 'swirl', owner: me, draw(now) {
    const s = me.s, placed = cells.map(q => {
      // A small whirlwind: a thin foot, wider toward the top, swaying a little, taller than Bit.
      const wide = lerp(q.wide, (1.4 + 6.4 * q.up ** 0.9) * q.in, loose), a = q.angle + q.on * loose + angle, depth = Math.cos(a) * loose;
      const sway = Math.sin(now / 420 + q.up * 2.6) * 0.9 * q.up * loose;
      return { q, depth, x: me.x + (Math.sin(a) * wide + sway - 0.5) * s, y: me.y + (q.r * (1 + 0.3 * loose) + depth * wide * 0.16 + q.late * 0.8 * loose) * s };
    }).sort((a, b) => a.depth - b.depth);
    const ctx = env.ctx, was = ctx.globalAlpha;
    for (const { q, depth, x, y } of placed) {
      ctx.globalAlpha = was * (depth < 0 ? 1 + 0.45 * depth : 1);
      blit(q.px, x, y, s, now, me.look);
    }
    ctx.globalAlpha = was;
  } };
  try {
    props.add(wind);
    me.alpha = 0;
    await animate(ms, g, t => {
      end = goalOrShow(me, spot) || end;
      loose = easeInOut(clamp(Math.min(t / 0.24, (1 - t) / 0.2), 0, 1));
      angle = turns * 2 * Math.PI * easeInOut(t);
      const at = archTo(x0, y0, end, 5 * s0, easeInOut(clamp((t - 0.14) / 0.74, 0, 1)));
      me.x = at.x; me.y = at.y;
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.5) / 0.3, 0, 1)));
    });
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
  } finally { props.delete(wind); me.alpha = alpha; }
  await wobble(g, 1);
}

export default {
  label: 'Pixel cloud',
  size: 'big',
  calm: swirl,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    let stream = null;
    try {
      // It faces you and squashes down...
      turn(me, 0);
      setShape(me, 'normal', 'front');
      p.eyes = end.x < me.x ? 'left' : 'right';
      for (let k = 1; k <= 3; k++) { squish(me, k); await wait(70, g); }
      squish(me, 0);
      await wait(60, g);
      // ...and comes apart into every pixel it's drawn with, as it was last drawn.
      const { rig } = me, rows = rig.px.map(q => q[1]), top = Math.min(...rows), bottom = Math.max(...rows);
      const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const fly = clamp(dist / (SPEED * s0), 0.45, 1.3) * 1000, rise = clamp(dist * 0.25, 10 * s0, 50 * s0);
      const cells = rig.px.map(([c, r, tag, ink]) => ({ c, r, tag, ink, leave: ((r - top) / Math.max(1, bottom - top)) * ROWS + rand(0, JITTER),
        fly: fly * rand(0.9, 1.1), lift: rand(0.8, 1.25) }));
      const done = Math.max(...cells.map(q => q.leave + q.fly)), t0 = clockNow(), look = me.look;
      // Where a pixel is at t ms (u: how far along, 0 before it leaves, 1 once it's there) and how
      // big: over a high arc, a bezier whose middle rises above the higher end.
      const where = (q, t) => {
        const u = clamp((t - q.leave) / q.fly, 0, 1), k = easeInOut(u), size = Math.max(1, Math.round(lerp(s0, s1, k)));
        const ax = x0 + q.c * s0, ay = y0 + q.r * s0, bx = end.x + q.c * s1, by = end.y + q.r * s1;
        const cy = 2 * (Math.min(ay, by) - rise * q.lift) - (ay + by) / 2;
        return { u, size, x: lerp(ax, bx, k), y: (1 - k) * (1 - k) * ay + 2 * (1 - k) * k * cy + k * k * by };
      };
      stream = { kind: 'pixelstream', owner: me, draw(now) {
        for (const q of cells) {
          const at = where(q, now - t0);
          blit([[q.c, q.r, q.tag, q.ink]], at.x - q.c * at.size, at.y - q.r * at.size, at.size, now, look);
        }
      } };
      props.add(stream);
      me.alpha = 0;
      // On their way, a pixel glints now and then.
      for (;;) {
        await tick(g);
        const t = clockNow() - t0;
        end = spotPoint(me, spot) || end;
        if (t >= done) break;
        const q = cells[Math.floor(Math.random() * cells.length)], at = where(q, t);
        if (at.u > 0.1 && at.u < 0.9 && Math.random() < 0.4) {
          fx.emit({ kind: 'square', x: at.x + at.size / 2, y: at.y + at.size / 2, vx: rand(-3, 3) * s0, vy: rand(-3, 3) * s0, life: 260, size: 0.5,
            color: '#FFFFFF', shrink: true, fade: 0.9 });
        }
      }
      // All there: it's whole again, with a click, and wobbles into shape.
      Object.assign(me, { x: end.x, y: end.y, s: s1, alpha: 1 });
      props.delete(stream);
      stream = null;
      fx.star(me.x + 7 * me.s, me.y - 14 * me.s, 420);
      squish(me, 2);
      await wait(70, g);
      await wobble(g, 2);
      p.eyes = 'center';
      await wait(120, g);
    } finally {
      if (stream) props.delete(stream);
      me.alpha = 1;
    }
  },
};
