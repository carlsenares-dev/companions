// The air around the one from Munch's painting, for its moves (silentscream, inthepainting, jarscream, recoil, blownaway,
// hushednight): the sky behind it runs in bands of orange, yellow and blue while it screams, and in quiet blue ones while it
// sleeps, and a scream goes out from it in rings that nobody hears. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, clamp, hash, easeOut } from '../core.js';
import { props } from '../stage.js';
import { mouthOf } from './anybody.js';

const DAY = ['#D9482B', '#EE7B30', '#F6A83C', '#FBD265', '#F08A33', '#E2582C', '#F4B24A', '#4B76B0', '#F29A3A', '#7FA6CF'];
const NIGHT = ['#2C437C', '#355194', '#3E5EA6', '#304A88', '#4A6FB8', '#355194', '#3B5A9E', '#5B82C6', '#304A88', '#4366AE'];

// Where a brush would be at c, r (its pixels from the middle of the sky): which band. The bands run along in slow waves.
function band(c, r, t) {
  return r * 0.55 + 2.3 * Math.sin(c * 0.13 + t * 0.9 + r * 0.07) + 0.9 * Math.sin(c * 0.31 - t * 1.3) + 40;
}

// The sky behind it: big (0: none, 1: all of it), wide and tall (from its middle to its edge, its pixels), heat (1: the sky of
// the painting, 0: night), fast (how quickly the bands run). at(): its middle on screen. It ends at the ground, unless it's in
// the air (`air`).
export function skyProp(me, { wide = 24, tall = 17, heat = 1, at = null, edge = true } = {}) {
  const o = { kind: 'paintedsky', redraw: () => o.fast > 0.7 && 'active', owner: me, layer: -1, big: 0, wide, tall, heat, fast: 1, air: false, alpha: 1, t: 0, last: clockNow() };
  o.at = at || (() => ({ x: me.x, y: me.y - me.jump - 8 * me.s }));
  o.draw = now => {
    o.t += (now - o.last) / 1000 * o.fast; o.last = now;
    if (o.big <= 0.02) return;
    const s = me.s, ctx = env.ctx, q = o.at(), X = Math.round(q.x), Y = Math.round(q.y), W = o.wide * o.big, H = o.tall * o.big, C = Math.ceil(W), low = o.air ? H : Math.min(H, (me.y - Y) / s - 1);
    ctx.save();
    for (let r = -Math.ceil(H); r <= low; r++) {
      let from = null, color = null;
      const paint = to => { if (color && from !== null) { ctx.fillStyle = color; ctx.fillRect(X + from * s, Y + r * s, (to - from) * s, s); } };
      for (let c = -C; c <= C; c++) {
        // Its edge is ragged, stroke by stroke, and lies along the bands.
        const d = edge ? Math.hypot(c / W, r / H) + 0.16 * (hash(Math.floor(c / 5 + r * 3.7), r, 5) - 0.5) + 0.05 * Math.sin(o.t * 2 + r) : 0;
        const k = Math.floor(band(c, r, o.t)) % 10, now1 = d > 1 ? null : (hash(k, 3, 9) < o.heat ? DAY : NIGHT)[k];
        if (now1 === color) continue;
        paint(c); from = c; color = now1;
      }
      paint(C + 1);
    }
    ctx.restore();
  };
  props.add(o);
  return o;
}
// It comes up around it, or goes again.
export const skyTo = (g, sky, big, ms) => { const a = sky.big; return animate(ms, g, t => { sky.big = a + (big - a) * easeOut(t); }); };

// A scream: rings that go out from from() (its mouth) as long as `on`, wavy ones. dir: only to that side (1, -1), or all around.
export function ringsProp(me, { dir = 0, far = 31, from = () => mouthOf(me), down = false } = {}) {
  const o = { kind: 'silentrings', owner: me, on: true, dir, alpha: 1, list: [] };
  let next = 0, wave = 0;
  o.drawFront = now => {
    const s = me.s, ctx = env.ctx;
    if (o.on && now > next) { next = now + 130; const q = from(); o.list.push({ ...q, t0: now, k: down ? wave++ : o.list.length }); }
    o.list = o.list.filter(q => now - q.t0 < 900);
    ctx.save();
    const a0 = ctx.globalAlpha, mouth = down && from(), floor = o.floor ?? Infinity;
    for (const q of o.list) {
      const t = (now - q.t0) / 900, r = 3 + (far - 3) * t, step = (down ? 0.8 : 1.5) / r, spread = down ? 0.78 : o.dir ? 0.62 : Math.PI;
      ctx.globalAlpha = a0 * (down ? 1 : 0.8) * (1 - t) * Math.min(1, t * 8);
      ctx.fillStyle = q.k % 2 ? '#3F6CA8' : '#E9702B';
      if (down) ctx.beginPath();
      for (let a = -spread; a < spread; a += step) {
        const w = r + 0.9 * Math.sin(a * 9 + now / 70 + q.k), x = Math.cos(a) * w * (o.dir || 1), y = Math.sin(a) * w;
        if (down) ctx.rect(Math.round(mouth.x + y * s), Math.round(Math.min(mouth.y + x * s, floor - 2 * s)), s, 2 * s);
        else ctx.fillRect(q.x + x * s, q.y + y * s, s * 0.8, s * 0.8);
      }
      if (down) ctx.fill();   // (in one piece: where two squares overlap, a see-through one would be darker)
    }
    ctx.restore();
    if (!o.on && !o.list.length) props.delete(o);
  };
  props.add(o);
  return o;
}

// It screams for `ms`: mouth wide open, trembling. each(t, gust) runs every frame, gust: how strong it is right now (0 to 1).
export async function scream(g, ms, { sky = null, dir = 0, big = 1, each = () => {} } = {}) {
  const me = g.me, p = me.pose, rings = ringsProp(me, { dir });
  p.variant = 'loud'; p.eyes = 'wide'; p.pace = 4;
  me.rotAround = 'feet';
  const b = sky?.big ?? 0;
  try {
    await animate(ms, g, t => {
      const gust = clamp(Math.min(t * 7, (1 - t) * 5), 0, 1);
      if (sky) { sky.fast = 1 + 4 * gust; sky.big = Math.max(sky.big, b + (big - b) * Math.min(1, t * 4)); }
      me.rot = 0.035 * gust * Math.sin(clockNow() / 21);
      each(t, gust);
    });
  } finally { rings.on = false; me.rot = 0; p.pace = 1; if (sky) sky.fast = 1; }
}

// Somebody who stands there askew: on the lower edge, not with it in the ground.
export function askew(F, rot) {
  F.rotAround = 'feet'; F.rot = rot;
  F.jump = Math.sin(Math.min(Math.abs(rot), 1.2)) * F.shapes.normal.bw * 0.32 * F.s;
}
// Somebody who stands in it: blown askew by `k` (0 to 1) toward `dir`. foot: footing(F), taken before.
export function blow(F, foot, dir, k, { far = 8, lean = 0.75 } = {}) {
  askew(F, dir * (lean * k + (k > 0.3 ? 0.05 * Math.sin(clockNow() / 25) : 0)));
  foot.by(dir * far * k * F.s);
}
