// What the little Old One's moves share (oldonecall, oldonestars, oldonetap, oldonerise, oldonetread, oldoneshadow, oldonedream):
// feelers that come over an edge from behind it, ripples along the ground, drops and bubbles, wings that beat, and its shadow, which
// is as big as it says it is. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { tentacleProp } from './tentacle.js';

export const SEA = ['#A3DFB0', '#6DBE93', '#7FC7D9', '#D6F5EC'];
const DARK = '#2B2358', LIMB = '#41367A', BURNS = ['#FFF3B0', '#FFD24A', '#FF9B3D'];

// Everything draw() paints, cut off at the height y: below that it's behind the edge.
function above(y, draw) {
  const { ctx } = env;
  ctx.save(); ctx.beginPath(); ctx.rect(-1e5, y - 1e5, 2e5, 1e5); ctx.clip();
  try { draw(); } finally { ctx.restore(); }
}

// A feeler that comes over the edge at at() ({ x, y } on screen) from behind it. Its tip is `dx` to the right of there and `up` above
// it (its pixels; below 0: not to be seen).
export function feeler(me, at, { front = false, bend = 0.25, curl = 0.7 } = {}) {
  const f = tentacleProp(me, { front, bend, curl, from: () => { const q = at(); return q && { x: q.x, y: q.y + 3 * me.s }; },
    to: () => { const q = at(); return q && { x: q.x + f.dx * me.s, y: q.y - f.up * me.s }; } });
  const key = front ? 'drawFront' : 'draw', draw = f[key];
  Object.assign(f, { dx: 0, up: -2, reach: 1, at, [key]: now => { const q = at(); if (q) above(q.y, () => draw(now)); } });
  return f;
}
// Its tip goes there, in ms.
export function tipTo(g, f, dx, up, ms, ease = easeInOut) {
  const a = f.dx, b = f.up;
  return animate(ms, g, t => { f.dx = lerp(a, dx, ease(t)); f.up = lerp(b, up, ease(t)); });
}
// Down behind the edge, and gone.
export const slipAway = (g, f, ms = 200) => tipTo(g, f, f.dx * 0.4, -2, ms).then(() => props.delete(f), () => props.delete(f));

// Ripples that run out along the ground from its feet, as long as `on`: how far (its pixels), one every `every` ms (0: only one), and how `tall`
// each is for its width.
export function ripples(me, at, { far = 26, every = 420, ms = 1300, tall = 0.15, colors = ['#6DBE93', '#7A62B8'] } = {}) {
  const o = { kind: 'ripples', owner: me, layer: -1, alpha: 1, on: true, list: [] };
  let next = 0, n = 0;
  o.draw = now => {
    const s = me.s, q = at(), { ctx } = env;
    if (o.on && now >= next) { next = every ? now + every : Infinity; o.list.push({ t0: now, color: colors[n++ % colors.length] }); }
    o.list = o.list.filter(r => now - r.t0 < ms);
    if (q) above(q.y, () => {
      const a = ctx.globalAlpha;
      for (const r of o.list) {
        const t = easeOut((now - r.t0) / ms), R = 4 + (far - 4) * t;
        ctx.globalAlpha = a * (1 - t); ctx.fillStyle = r.color;
        for (let c = -Math.round(R); c <= R; c++) {
          const h = Math.round(Math.sqrt(Math.max(0, 1 - (c / R) ** 2)) * R * tall);
          ctx.fillRect(Math.round(q.x + (c - 0.5) * s), Math.round(q.y - (h + 1) * s), s, s);
        }
      }
      ctx.globalAlpha = a;
    });
    if ((!o.on || !every) && !o.list.length && n) props.delete(o);
  };
  props.add(o);
  return o;
}

// Drops flung off it, and bubbles that come up out of the deep.
export const drops = (me, x, y, n = 6) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * me.s, y: y - me.s, vx: rand(-9, 9) * me.s,
  vy: -rand(8, 18) * me.s, g: 60 * me.s, life: rand(380, 620), size: rand(0.5, 0.9), color: pick(SEA), fade: 1 }); };
export const bubbles = (me, x, y, n = 1) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-5, 5) * me.s, y: y - me.s, vx: rand(-1, 1) * me.s,
  vy: -rand(5, 9) * me.s, life: rand(500, 900), size: rand(0.5, 1), color: pick(SEA), fade: 0.7 }); };

// Its wings beat, for as long as this is called every frame. They hardly carry it.
export const beatWings = (me, ms = 90) => { me.pose.variant = Math.floor(clockNow() / ms) % 2 ? 'spread' : 'beat'; };

// ---------- its shadow ----------
// It stands behind it and does what it does: `k` how far it has grown (0 to 1), `eyes` how much they burn (0 to 1).
const EYE = ['O..', 'IOO', '.IO'];
const HAND = ['..DDD.', '.DDDDD', 'DDDDDD', 'DDDDDD', 'DD.DD.D', 'C..C..C'];
const key = (c, r) => (r + 200) * 1000 + c + 500, cellOf = k => [k % 1000 - 500, Math.floor(k / 1000) - 200];
// Its outline as it's drawn now: each square once (it's see-through while it grows), and no holes in it.
function outline(px) {
  const all = new Set(px.map(([c, r]) => key(c, r)));
  for (const k of [...all]) if (!all.has(k + 1) && all.has(k + 2) && all.has(k - 999) && all.has(k + 1001)) all.add(k + 1);
  return [...all].sort((a, b) => a - b).map(k => [...cellOf(k), DARK]);
}
export function shadowOf(me, { size = 3.4 } = {}) {
  const o = { kind: 'oldshadow', owner: me, layer: -1, k: 0, eyes: 1, hand: null };
  const px = () => Math.max(1, Math.round(me.s * (1 + (size - 1) * o.k)));
  // A point on it on screen, as that point is on the drawing now.
  const on = q => ({ x: me.x + (q.x - me.x) * px() / me.s, y: me.y + (q.y - me.y) * px() / me.s });
  o.draw = now => {
    if (o.k <= 0 || !me.rig) return;
    const { ctx } = env, u = px(), a = ctx.globalAlpha;
    above(me.y, () => {
      ctx.globalAlpha = a * Math.min(1, 0.4 + o.k);
      blit(outline(me.rig.px), me.x, me.y, u, now, null);
      ctx.globalAlpha = a * o.eyes;
      if (o.eyes > 0) me.design.body.eyes.at.forEach(([c, r], i) => {
        const e = pointOf(me, [c, r]), q = on({ x: e.x, y: e.y + me.jump - me.bob }), flick = Math.sin(now / 70 + i) > 0 ? 0 : 1;
        blit(EYE.flatMap((row, j) => [...row].flatMap((ch, n) => (ch === '.' ? [] : [[i ? 1 - n : n, j - 1, ch === 'O' ? BURNS[1 + flick] : BURNS[0]]]))), q.x - u / 2, q.y - u / 2, u, now, null);
      });
      ctx.globalAlpha = a;
    });
  };
  // Its hand, wherever o.hand says ({ x, y }: the palm on screen), on an arm that comes from its shoulder, up and over.
  o.drawFront = now => {
    if (!o.hand || o.k <= 0) return;
    const { ctx } = env, u = Math.max(1, Math.round(px() * 0.7)), dir = o.hand.x < me.x ? -1 : 1, from = on({ x: me.x + dir * 3.5 * me.s, y: me.y - 4.5 * me.s });
    const to = { x: o.hand.x, y: o.hand.y - 5 * u }, n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / u * 1.5), up = Math.min(from.y, to.y) - 5 * u, cells = new Map();
    for (let i = 0; i <= n; i++) {
      const t = i / n, v = 1 - t, x = v * v * from.x + 2 * v * t * (from.x + 2 * to.x) / 3 + t * t * to.x, y = v * v * from.y + 2 * v * t * up + t * t * to.y;
      for (let c = -1; c <= 0; c++) for (let r = -1; r <= 0; r++) { const k = [Math.round((x - to.x) / u) + c, Math.round((y - to.y) / u) + r]; cells.set(key(...k), [...k, LIMB]); }
    }
    HAND.forEach((row, j) => [...row].forEach((ch, c) => { if (ch !== '.') { const k = [dir * (c - 3), j - 1]; cells.set(key(...k), [...k, ch === 'C' ? '#C3EBC0' : LIMB]); } }));
    blit([...cells].sort(([a], [b]) => a - b).map(([, one]) => one), to.x - u / 2, to.y, u, now, null);
  };
  props.add(o);
  return o;
}
export const shadowTo = (g, o, k, ms) => { const a = o.k; return animate(ms, g, t => { o.k = lerp(a, k, easeInOut(t)); }); };

// How far down behind the edge it is with only its eyes over it, and its beard.
export const EYES = 0.5, BEARD = 0.4;
export const sinkTo = (g, k, ms, ease = easeInOut) => { const { me } = g, a = me.sink; return animate(ms, g, t => { me.sink = lerp(a, k, ease(t)); }); };

// As it stands when a move is over or cut short.
export function upright(me) {
  Object.assign(me, { rot: 0, jump: 0, bob: 0, sink: 0 });
  Object.assign(me.pose, { variant: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' });
  setShape(me, 'normal', 'front');
}
