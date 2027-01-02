// Slurp! How an axolotl eats: side-on it sneaks its nose toward the pest, opens its huge mouth in a
// blink, and the pest is sucked in, water, air and all. Its cheeks bulge; it thinks about the taste;
// and out comes one big bubble with the pest's colors swirling in it, which floats up and pops. (In a
// duel the other one doesn't stay eaten: it looks out of the mouth and kicks, then it's in that bubble,
// and out again where it was.)
//
// Its design's looks "open" (side) and "puff" (front, its cheeks full).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { shove, onSurface, nearSide } from './weapons.js';
import { tumble } from './knockback.js';
import { grab, homeOf, isFlat, put, sizeOf, stuckIn } from './caught.js';

const WATER = ['#CFF1FF', '#9ADCF5', '#FFFFFF'];
const REACH = 9;                 // from its middle to where the pull is strongest, its pixels

export default {
  label: 'Slurp',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    p.eyes = dir > 0 ? 'right' : 'left';
    // (In a duel its nose comes right up to the other.)
    const nose = mite.foe && me.bbox ? (dir > 0 ? me.bbox.r - me.x : me.x - me.bbox.l) + s : 0;
    const near = onSurface(me, nose ? nearSide(mite, dir) - dir * nose : mite.x - dir * (REACH + 7) * s);
    if (Math.abs(near - me.x) > s) await shove(g, near, (mite.foe ? clamp(Math.abs(near - me.x) / (70 * s), 0.12, 0.5) : clamp(Math.abs(near - me.x) / (22 * s), 0.25, 1.1)) * 1000);
    await wait(mite.foe ? 80 : 280, g);
    // Open wide, and in it goes.
    p.variant = 'open';
    const from = { x: mite.x, y: mite.y, s: mite.s };
    const home = mite.foe ? homeOf(mite) : null;
    if (!home) mite.hit = 1;
    const caught = home ? grab(mite) : mite.alive;   // (in a duel a blow only lands in reach)
    if (caught && !home) mite.ledge = null;
    await animate(300, g, t => {
      const m = pointOf(me, me.design.body.side.mouths[0]), k = t * t;
      if (home) suckedIn(mite, home(), m, dir, from.s, t);
      else if (caught) { mite.x = from.x + (m.x - from.x) * k; mite.y = from.y + (m.y + 2 * s - from.y) * k; mite.alpha = clamp((1 - t) * 4, 0, 1); }
      if (Math.random() < 0.8) {                     // a rush of water drops with it
        const far = (mite.missed && mite.way === 'back' ? rand(1, 4) : rand(4, 12)) * s;
        fx.emit({ kind: 'square', x: m.x + dir * far, y: m.y + rand(-4, 4) * s, vx: -dir * far * 4, vy: 0, life: 220, size: rand(0.4, 0.8), color: pick(WATER), fade: 0.9 });
      }
    });
    p.variant = null;
    pulse(me, 'sideSquash');
    if (caught && !mite.foe) { mite.alive = false; props.delete(mite); }
    const stuck = caught && home ? stuckIn(me, mite, () => pointOf(me, me.design.body.side.mouths[0]), dir, sizeInMouth(mite.foe, from.s)) : null;
    try {
      await wait(mite.foe ? 60 : 180, g);
      if (caught) await bubbleOut(g, mite.colors || WATER, stuck && { mite, dir, from, stuck });
    } finally { if (stuck) props.delete(stuck); }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(mite.foe ? 60 : 220, g);
  },
};

// How much of its size the other one keeps in its bubble in a duel, and how big it is in its mouth.
const roomFor = foe => Math.min(1, 9 / foe.shape.bw, 9 / (foe.shape.bh + foe.shape.leg));
const sizeInMouth = (foe, size) => Math.max(1, Math.round(size * Math.max(0.6, roomFor(foe))));
// On its way there, feet first and smaller and smaller: from where it stood to its mouth.
function suckedIn(mite, home, mouth, dir, size, t) {
  const { w, h } = sizeOf(mite.foe), k = t * t, s = lerp(size, sizeInMouth(mite.foe, size), k), flat = isFlat(mite.foe);
  put(mite, { x: lerp(home.x, mouth.x + dir * 0.4 * (flat ? w : h) * s, k), y: lerp(home.y, mouth.y + h / 2 * s, k), s, rot: flat ? -dir * 0.5 * Math.sin(Math.PI * t) : dir * Math.PI / 2 * easeOut(t) });
}

// Cheeks full, facing you; then up goes a bubble with the pest's colors in it, and pops. In a duel (mite, where it was: from,
// and which way that is) the other one is in it, small as it is in there, goes back over with it and falls out.
async function bubbleOut(g, colors, duel) {
  const me = g.me, p = me.pose, s = me.s;
  if (duel) {                                         // (its mouth is full: two gulps, still from the side, and it won't go down)
    for (let i = 0; i < 2; i++) { pulse(me, 'sideSquash'); await animate(160, g, t => { duel.stuck.deep = 0.5 + 0.5 * Math.sin(Math.PI * t); }); }
    props.delete(duel.stuck);
    setShape(me, 'normal', 'front');
    p.variant = 'puff';
  } else {
    setShape(me, 'normal', 'front');
    await wait(260, g);
    p.variant = 'puff';
    for (const eyes of ['left', 'right', 'up']) { p.eyes = eyes; await wait(230, g); }
  }
  const b = { kind: 'slurpbubble', owner: me, r: 0, rise: 0, over: 0 };
  const middle = now => { const m = pointOf(me, me.design.body.mouths[0]); return { x: m.x + Math.sin(now / 260) * s * Math.min(1, b.rise / 6) + b.over, y: m.y - (b.r + b.rise) * s }; };
  b.drawFront = now => {
    const ctx = env.ctx, n = Math.ceil(b.r) + 1, a0 = ctx.globalAlpha, { x: cx, y: cy } = middle(now);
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
    if (duel) { await carryBack(g, b, middle, duel); return; }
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

// The other one in its bubble, blown back to where it was: there it pops, and down it comes at its own size.
async function carryBack(g, b, middle, { mite, dir, from }) {
  const me = g.me, p = me.pose, s = me.s, { foe } = mite, size = from.s, small = roomFor(foe) * size;
  const ride = () => { const q = middle(clockNow()); Object.assign(mite, { x: q.x - dir * Math.max(0, foe.shape.bw / 2 - 2) * foe.s, y: q.y, alpha: 1 }); tumble(mite, 0.02 * Math.sin(clockNow() / 90)); };   // (rocking in there)
  await animate(220, g, t => { b.r = 7 * easeOut(t); mite.s = Math.max(1, small * (0.5 + t / 2)); ride(); });   // (never tiny: let go of just then, it comes down as big as it is)
  p.variant = null;
  p.eyes = dir > 0 ? 'right' : 'left';
  const way = Math.max(16 * s, Math.abs(from.x - me.x) + foe.shape.bw / 2 * size) * dir;
  await animate(420, g, t => { b.rise = 7 * easeOut(t); b.over = way * easeInOut(t); ride(); });
  const q = middle(clockNow());
  fx.burst(q.x, q.y, s, [...WATER, ...mite.colors.slice(0, 1)], 14, 12, 30, 380);
  fx.star(q.x + 2 * s, q.y - 2 * s, 360);
  props.delete(b);
  mite.s = size; ride();
  tumble(mite, 1);
  mite.down();
}
