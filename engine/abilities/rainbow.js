// Painting a rainbow: now and then Paint takes its brush and paints a big rainbow in the air, one
// sweep from left to right over its head, seven bands from red to violet appearing behind the brush.
// It looks up at it, pleased; the rainbow twinkles a moment and fades away.

import { env, wait, animate, rand, easeInOut, isCurrent } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { takeBrush, tipOf } from './paintover.js';
import { fitted } from './anybody.js';

const BANDS = ['#E8453C', '#F39C2B', '#F4D03F', '#4CBB5E', '#3B8FE0', '#5B5BD6', '#8E5BD6'];
const R = 20;                       // the outer band's radius, in its pixels, for a body 13 to 18 wide

// The outer band's radius for this one: over its head, too.
function radiusOf(me) {
  const { bw, bh, leg } = me.shapes.normal;
  return Math.round(Math.max(fitted(R, bw, 13, 18), Math.hypot(bw / 2, bh + leg) + 4));
}

// The rainbow's cells as [col, row, color, angle], around (0, 0) on the ground under its middle;
// angle runs from pi (its left end) to 0 (its right end).
function cellsOf(r) {
  const cells = [];
  for (let y = -r; y < 0; y++) for (let x = -r; x < r; x++) {
    const cx = x + 0.5, cy = y + 0.5, band = Math.floor(r - Math.hypot(cx, cy));
    if (band >= 0 && band < BANDS.length) cells.push([x, y, BANDS[band], Math.atan2(-cy, cx)]);
  }
  return cells;
}

// The rainbow as a prop behind its painter, `shown` of the way across (0..1).
function rainbowProp(me) {
  const cells = cellsOf(radiusOf(me)), bow = { kind: 'rainbow', owner: me, x: me.x, y: me.y, shown: 0, alpha: 1 };
  bow.draw = () => {
    const ctx = env.ctx, s = me.s, from = Math.PI * (1 - bow.shown);
    for (const [c, r, color, a] of cells) {
      if (a < from) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(bow.x) + c * s, Math.round(bow.y) + r * s, s, s);
    }
  };
  return bow;
}

export default {
  label: 'Paints rainbow',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    const bow = rainbowProp(me), R = radiusOf(me);
    p.eyes = 'up';
    const brush = await takeBrush(g, 'R');
    props.add(bow);
    try {
      // One sweep, left to right, the brush following the rainbow's leading end.
      await animate(1500, g, t => {
        const k = easeInOut(t), a = Math.PI * (1 - k);
        bow.shown = k;
        brush.angle = -1.25 + 2.5 * k;
        p.eyes = k < 0.35 ? 'left' : k > 0.65 ? 'right' : 'up';
        if (Math.random() < 0.35) {
          const r = R - rand(0, BANDS.length);
          fx.emit({ kind: 'square', x: bow.x + Math.cos(a) * r * s, y: bow.y - Math.sin(a) * r * s, vx: rand(-3, 3) * s, vy: rand(-3, 3) * s,
            life: 350, size: rand(0.4, 0.7), color: BANDS[Math.floor(rand(0, BANDS.length))], shrink: true, fade: 0.9 });
        }
        if (Math.random() < 0.05) { const q = tipOf(me, brush); fx.star(q.x, q.y, 380); }
      });
      // It admires it, the rainbow twinkling.
      p.eyes = 'up';
      brush.angle = 0;
      for (let k = 0; k < 5; k++) {
        const a = rand(0.2, Math.PI - 0.2), r = R - rand(0, BANDS.length);
        fx.star(bow.x + Math.cos(a) * r * s, bow.y - Math.sin(a) * r * s, 520);
        await wait(240, g);
        if (k === 2) p.eyes = 'closed';
      }
      p.eyes = 'up';
      await animate(700, g, t => { bow.alpha = 1 - t; });
      await brush.put();
    } finally {
      props.delete(bow);
      props.delete(brush);
      if (isCurrent(g) && p.variant === 'nobrush') p.variant = null;   // (a new action has its own look)
    }
    p.eyes = 'center';
  },
};
