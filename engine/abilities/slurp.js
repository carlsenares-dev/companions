// Slurp! How an axolotl eats: side-on it sneaks its nose toward the pest, opens its huge mouth in a
// blink, and the pest is sucked in, water, air and all. Its cheeks bulge; it thinks about the taste;
// and out comes one big bubble with the pest's colors swirling in it, which floats up and pops. (In a
// duel the other one doesn't stay eaten: it's back a moment later.)
//
// Its design's looks "open" (side) and "puff" (front, its cheeks full).

import { env, wait, animate, clamp, rand, pick, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { shove, onSurface } from './weapons.js';

const WATER = ['#CFF1FF', '#9ADCF5', '#FFFFFF'];
const REACH = 13;                // from its middle to where the pull is strongest, its pixels

export default {
  label: 'Slurps it up',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    p.eyes = dir > 0 ? 'right' : 'left';
    const near = onSurface(me, mite.x - dir * (REACH + 7) * s);
    if (Math.abs(near - me.x) > s) await shove(g, near, clamp(Math.abs(near - me.x) / (22 * s), 0.25, 1.1) * 1000);
    await wait(280, g);
    // Open wide, and in it goes.
    p.variant = 'open';
    const from = { x: mite.x, y: mite.y };
    mite.hit = 1;
    const caught = mite.alive;                       // (in a duel a blow only lands in reach)
    if (caught) mite.ledge = null;
    await animate(300, g, t => {
      const m = pointOf(me, me.design.body.side.mouths[0]), k = t * t;
      if (caught) { mite.x = from.x + (m.x - from.x) * k; mite.y = from.y + (m.y + 2 * s - from.y) * k; mite.alpha = clamp((1 - t) * 4, 0, 1); }
      if (Math.random() < 0.8) {                     // a rush of water drops with it
        const far = rand(4, 12) * s;
        fx.emit({ kind: 'square', x: m.x + dir * far, y: m.y + rand(-4, 4) * s, vx: -dir * far * 4, vy: 0, life: 220, size: rand(0.4, 0.8), color: pick(WATER), fade: 0.9 });
      }
    });
    p.variant = null;
    pulse(me, 'sideSquash');
    if (caught) { mite.alive = false; props.delete(mite); }
    await wait(180, g);
    if (caught) await bubbleOut(g, mite.colors || WATER);
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(220, g);
  },
};

// Cheeks full, facing you; then up goes a bubble with the pest's colors in it, and pops.
async function bubbleOut(g, colors) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  await wait(260, g);
  p.variant = 'puff';
  for (const eyes of ['left', 'right', 'up']) { p.eyes = eyes; await wait(230, g); }
  const b = { kind: 'slurpbubble', owner: me, r: 0, rise: 0 };
  b.drawFront = now => {
    const m = pointOf(me, me.design.body.mouths[0]), ctx = env.ctx, n = Math.ceil(b.r) + 1, a0 = ctx.globalAlpha;
    const cx = m.x + Math.sin(now / 260) * s * Math.min(1, b.rise / 6), cy = m.y - (b.r + b.rise) * s;
    for (let r = -n; r < n; r++) for (let c = -n; c < n; c++) {
      const d = Math.hypot(c + 0.5, r + 0.5);
      if (d > b.r) continue;
      const rim = d > b.r - 1, swirl = !rim && (Math.floor(Math.atan2(r + 0.5, c + 0.5) * 2 + d + now / 160) % 3 === 0);
      ctx.globalAlpha = a0 * (rim ? 0.85 : swirl ? 0.6 : 0.25);
      ctx.fillStyle = rim ? (c < 0 && r < 0 ? '#FFFFFF' : WATER[1]) : swirl ? colors[0] : WATER[0];
      ctx.fillRect(Math.round(cx + c * s), Math.round(cy + r * s), s, s);
    }
    ctx.globalAlpha = a0;
  };
  props.add(b);
  try {
    await animate(380, g, t => { b.r = 4 * easeOut(t); });
    p.variant = null;
    p.eyes = 'up';
    await animate(900, g, t => { b.rise = 14 * t; });
    const m = pointOf(me, me.design.body.mouths[0]);
    fx.burst(m.x, m.y - (b.r + b.rise) * s, s, [...WATER, colors[0]], 14, 10, 30, 380);
    fx.star(m.x + 2 * s, m.y - (b.r + b.rise + 2) * s, 360);
  } finally { props.delete(b); p.variant = null; }
  await wait(260, g);
}
