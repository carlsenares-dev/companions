// Streaming over bit by bit, Byte's way to somewhere far: it squashes down and pops apart into its
// eight cells, each a little Bit with two dot eyes (bitcells.js), and they hop off one after
// another, bit 0 first, each in a high arc, like bits sent down a wire, and land in their places
// over there, building it up again cell by cell. When the last one clicks in, it's whole again and
// wobbles into shape. Up, down or across.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, rand } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { CELL, cellOrigin, cellsProp } from './bitcells.js';

const SPEED = 150;               // each cell's speed on its way, its pixels per second
const GAP = 120;                 // ms from one cell leaving to the next
const POP = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

export default {
  label: 'Bit parade',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    let cells = null;
    try {
      // It faces you, squashes down and pops apart.
      turn(me, 0);
      setShape(me, 'normal', 'front');
      p.eyes = end.x < me.x ? 'left' : 'right';
      for (let k = 1; k <= 3; k++) { squish(me, k); await wait(70, g); }
      squish(me, 0);
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const fly = clamp(dist / (SPEED * s0), 0.55, 1.3) * 1000, rise = clamp(dist * 0.25, 10 * s0, 50 * s0);
      fx.burst(x0, y0 - 5 * s0, s0, POP, 12, 9, 0, 380);
      // Each cell: in its place until it leaves, then over in an arc (a bezier whose middle rises
      // above the higher end), then in its place over there.
      const t0 = clockNow(), done = 7 * GAP + fly;
      const where = (bit, now) => {
        const t = now - t0, u = clamp((t - bit * GAP) / fly, 0, 1), s = Math.max(1, Math.round(lerp(s0, s1, u)));
        const a = cellOrigin(me, bit, x0, y0, s0), b = cellOrigin(me, bit, end.x, end.y, s1);
        const cy = 2 * (Math.min(a.y, b.y) - rise) - (a.y + b.y) / 2;
        return { x: lerp(a.x, b.x, u), y: (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * cy + u * u * b.y, s, eyes: u > 0 && u < 1 ? 'wide' : 'open' };
      };
      cells = cellsProp(me, where);
      me.alpha = 0;
      // On their way, a cell glints now and then; each lands with a little click.
      let landed = 0;
      for (;;) {
        await tick(g);
        const t = clockNow() - t0;
        end = spotPoint(me, spot) || end;
        while (landed < 8 && t >= landed * GAP + fly) {
          const q = where(landed, clockNow());
          fx.burst(q.x + CELL / 2 * s1, q.y + CELL / 2 * s1, s1, POP, 4, 5, 0, 220);
          landed++;
        }
        if (t >= done) break;
        if (Math.random() < 0.3) {
          const q = where(Math.floor(rand(0, 8)), clockNow());
          fx.emit({ kind: 'square', x: q.x + CELL / 2 * q.s, y: q.y + CELL / 2 * q.s, vx: rand(-3, 3) * s0, vy: rand(-3, 3) * s0, life: 260, size: 0.5,
            color: '#FFFFFF', shrink: true, fade: 0.9 });
        }
      }
      // All there: it's whole again, with a click, and wobbles into shape.
      Object.assign(me, { x: end.x, y: end.y, s: s1, alpha: 1 });
      props.delete(cells); cells = null;
      fx.star(me.x + 8 * me.s, me.y - 10 * me.s, 420);
      squish(me, 2);
      await wait(70, g);
      await wobble(g, 2);
      p.eyes = 'center';
      await wait(120, g);
    } finally {
      if (cells) props.delete(cells);
      me.alpha = 1;
    }
  },
};
