// Scattering into its own pixels, a living pixel's way to somewhere far (Bit): it squashes down and
// comes apart into the pixels it's drawn with, and they stream over to the spot in a twinkling arc,
// a row at a time from the top, and build it back up there row by row, like a picture loading. When
// the last one clicks into place it wobbles into shape. Up, down or across.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, rand, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';

const SPEED = 170;               // each pixel's speed on its way, its pixels per second
const ROWS = 520;                // ms from the top row leaving to the bottom row leaving
const JITTER = 70;               // ms each pixel of a row may leave later than its row

export default {
  label: 'Scatters into pixels and builds itself up over there',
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
      // ...and comes apart into every pixel it's drawn with, as it is now.
      const rig = buildCompanion(me.look.design || me.design, { ...me.pose, outfit: me.outfit, eyeColors: me.look.eyes, extra: me.look.extra,
        view: me.view, face: me.face, ...me.shape }, clockNow());
      const rows = rig.px.map(q => q[1]), top = Math.min(...rows), bottom = Math.max(...rows);
      const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const fly = clamp(dist / (SPEED * s0), 0.45, 1.3) * 1000, rise = clamp(dist * 0.25, 10 * s0, 50 * s0);
      const cells = rig.px.map(([c, r, tag]) => ({ c, r, tag, leave: ((r - top) / Math.max(1, bottom - top)) * ROWS + rand(0, JITTER),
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
          blit([[q.c, q.r, q.tag]], at.x - q.c * at.size, at.y - q.r * at.size, at.size, now, look);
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
