// Lightning and storm clouds, for Zeus's moves: his lightning's colors, a jagged bolt between two
// points that forks and crackles, the flash where it strikes, the ground scorched and crackling,
// sparks, little arcs crawling over something charged, and clouds (a storm cloud raining, a soft
// white one to sit on). Not an ability itself.
//
// The colors come from letters I, Q, A, C and Z (white-hot, pale, main, glow, deep) in the colors
// of the outfit it wears (its own skin's "colors") or its palette, the letters its thunderbolt is
// drawn in, so each outfit's lightning matches its bolt; without them it's plain lightning. Turned
// evil, its lightning takes its evil colors ("evil" in design.json).

import { clockNow } from '../clock.js';
import { env, lerp, rand, pick } from '../core.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { evilLook } from '../skins.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';

const LETTERS = ['I', 'Q', 'A', 'C', 'Z'], PLAIN = ['#FFFFFF', '#FFF6B0', '#FFD83A', '#6FCBFF', '#3E7BFF'];
// Its lightning: [white-hot, pale, main, glow, deep].
export function lightningOf(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  return LETTERS.map((k, i) => (letterColor(me, k) ? look.color('@' + k, 0, 0, 0) : PLAIN[i]));
}

// ---------- a bolt of lightning ----------
// A jagged path from a to b (screen points): a kink every `step` of its pixels, each pushed
// sideways, mostly the other way from the last, up to `jag` of its pixels (less near the ends, so
// it starts and ends where it should): a zigzag.
export function jagged(a, b, s, jag = 2.5, step = 3) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.round(len / (step * s)));
  const nx = -dy / len, ny = dx / len, pts = [{ x: a.x, y: a.y }];
  let side = Math.random() < 0.5 ? -1 : 1;
  for (let i = 1; i < n; i++) {
    const t = i / n, room = Math.min(1, Math.min(t, 1 - t) * 4) * jag * s;
    if (Math.random() < 0.7) side = -side;
    const off = side * rand(0.35, 1) * room;
    pts.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off });
  }
  pts.push({ x: b.x, y: b.y });
  return pts;
}

// Forks off a path: n short jagged branches from points along it, heading on the way it goes
// but turned off to one side, each `reach` of the rest of the way long, or ending at one of the
// given points `to` (the ground around where it strikes).
export function forksOf(path, s, n, { reach = 0.45, to = null, jag = 1.6 } = {}) {
  const out = [];
  for (let k = 0; k < n && path.length > 2; k++) {
    const i = Math.floor(rand(0.25, 0.8) * (path.length - 1)), a = path[i], end = path[path.length - 1];
    let b;
    if (to?.[k]) b = to[k];
    else {
      const ang = Math.atan2(end.y - a.y, end.x - a.x) + (Math.random() < 0.5 ? -1 : 1) * rand(0.45, 0.9);
      const len = Math.hypot(end.x - a.x, end.y - a.y) * reach * rand(0.6, 1);
      b = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len };
    }
    out.push(jagged(a, b, s, jag, 2.5));
  }
  return out;
}

// The cells (its pixels, from the origin o) a path runs through, side by side all the way (a
// diagonal step gets a corner cell), so its core is one unbroken line.
function cellsOf(path, o, s) {
  const cells = [];
  for (let i = 1; i < path.length; i++) {
    const c0 = Math.round((path[i - 1].x - o.x) / s), r0 = Math.round((path[i - 1].y - o.y) / s);
    const c1 = Math.round((path[i].x - o.x) / s), r1 = Math.round((path[i].y - o.y) / s);
    for (const [c, r] of linePx(c0, r0, c1, r1, '')) {
      const last = cells[cells.length - 1];
      if (last && last[0] !== c && last[1] !== r) cells.push([c, last[1]]);
      cells.push([c, r]);
    }
  }
  return cells;
}

// The rings around a path's core, by its width: which of its colors each ring is (from the core
// out), and how see-through. A thin fork is a white core in a glow; a thunderbolt has a body of
// its main color; a great one a pale ring too and a deep halo.
const RINGS = {
  1: [[0, 1], [3, 0.8]],
  2: [[0, 1], [2, 1], [4, 0.3]],
  3: [[0, 1], [1, 1], [2, 1], [4, 0.4]],
};
// Draws paths of lightning, each `widths[i]` wide (1 by default). alpha: how bright it is now.
export function drawLightning(paths, s, colors, alpha = 1, now = clockNow(), widths = []) {
  if (!paths.length) return;
  const o = paths[0][0], ctx = env.ctx, a0 = ctx.globalAlpha, near = new Map();   // each cell's brightest ring
  paths.forEach((path, i) => {
    const rings = RINGS[widths[i] || 1], R = rings.length - 1;
    for (const [c, r] of cellsOf(path, o, s)) for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
      const d = Math.abs(dc) + Math.abs(dr);
      if (d > R) continue;
      const key = (c + dc) * 65536 + (r + dr), was = near.get(key);
      if (!was || rings[d][0] < was.ring[0]) near.set(key, { c: c + dc, r: r + dr, ring: rings[d] });
    }
  });
  const layers = [];                                    // by color, the halo first and the core last
  for (const { c, r, ring: [k, a] } of near.values()) (layers[k] ||= { a, px: [] }).px.push([c, r, colors[k]]);
  const x = o.x - s / 2, y = o.y - s / 2;
  for (let k = layers.length - 1; k >= 0; k--) {
    if (!layers[k]) continue;
    ctx.globalAlpha = a0 * alpha * layers[k].a;
    blit(layers[k].px, x, y, s, now, null);
  }
  ctx.globalAlpha = a0;
}

// A bolt of lightning from from() to to() (read every frame, so both ends can move), drawn in
// front of everyone. It shoots out from its start over `grow` ms (prop.reach: how far it's got,
// 0..1), crackles (a new jagged path every `flicker` ms) with `forks` branches, holds for `hold`
// ms, and flickers out over `fade` ms; then it's gone by itself. `forkTo(k)` can say where fork k
// goes (the ground beside the strike). width: 1 thin, 2 a thunderbolt, 3 a great one (its forks one
// less). tempo: its times taken that many times as long, as the attack's (an attack in a duel is
// quicker: g.tempo, see core.js), so it lands as the attack's blow does.
export function bolt(me, from, to, { grow = 90, hold = 260, fade = 240, forks = 2, jag = 3, step = 5, width = 2, flicker = 55, forkTo = null, colors = lightningOf(me), delay = 0, tempo = 1 } = {}) {
  [grow, hold, fade, delay] = [grow, hold, fade, delay].map(ms => ms * tempo);
  const s = me.s, t0 = clockNow() + delay;
  let paths = null, next = 0;
  const prop = { kind: 'lightning', owner: me, alpha: 1, reach: 0, drawFront(now) {
    const age = now - t0;
    if (age < 0) return;
    if (age > grow + hold + fade) { props.delete(prop); return; }
    prop.reach = Math.min(1, age / grow);
    if (!paths || now >= next) {                                  // it crackles: a new jagged path
      next = now + flicker;
      const a = from(), b = to(), main = jagged(a, b, s, jag, step);
      const branches = forksOf(main, s, forks, { to: forkTo && Array.from({ length: forks }, (_, k) => forkTo(k)) });
      paths = [main, ...branches];
    }
    // While it grows only the first part shows; fading, it flickers on and off.
    const shown = paths.map(path => path.slice(0, Math.max(2, Math.ceil(path.length * prop.reach))));
    const out = age > grow + hold ? (age - grow - hold) / fade : 0;
    const alpha = out ? (1 - out) * (Math.floor(now / 45) % 2 ? 1 : 0.35) : 1;
    drawLightning(shown, s, colors, alpha, now, [width, ...shown.slice(1).map(() => Math.max(1, width - 1))]);
  } };
  props.add(prop);
  return prop;
}

// A flash of light at (x, y): a round glow `r` of its pixels wide, white in the middle, gone
// over ms. Drawn in front of everyone.
export function flash(me, x, y, r = 8, ms = 260, colors = lightningOf(me)) {
  const s = me.s, t0 = clockNow(), R = Math.ceil(r);
  const prop = { kind: 'flash', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const k = 1 - t, rr = r * (0.6 + 0.4 * t), px = [], ctx = env.ctx, a = ctx.globalAlpha;
    for (let y0 = -R; y0 <= R; y0++) for (let x0 = -R; x0 <= R; x0++) {
      const d = Math.hypot(x0, y0) / rr;
      if (d <= 1) px.push([x0, y0, d < 0.35 ? colors[0] : d < 0.7 ? colors[1] : colors[3]]);
    }
    ctx.globalAlpha = a * k * k * 0.75;
    blit(px, x - s / 2, y - s / 2, s, now, null);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

// Little sparks of lightning flying off (x, y).
export function zap(me, x, y, n = 8, speed = 14, colors = lightningOf(me)) {
  const s = me.s;
  for (let k = 0; k < n; k++) {
    const a = rand(0, Math.PI * 2), v = rand(0.4, 1) * speed * s;
    fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 20 * s, life: rand(160, 340), size: rand(0.35, 0.6), color: pick(colors.slice(0, 4)), shrink: true, fade: 1 });
  }
}

// Where lightning struck the ground at (x, y): a dark scorch mark that fades, smoke rising off it,
// and now and then a little arc of lightning crackling over it. Drawn behind the companions.
const SMOKE = ['#6E6A72', '#8C8792', '#55515A'];
export function scorch(me, x, y, { wide = 4, life = 1600 } = {}) {
  const s = me.s, t0 = clockNow(), colors = lightningOf(me);
  const marks = Array.from({ length: wide * 2 + 1 }, (_, i) => [i - wide, Math.random() < 0.35 ? -1 : 0]).filter(([c]) => Math.abs(c) < wide || Math.random() < 0.5);
  let arc = null;
  const prop = { kind: 'scorch', owner: me, alpha: 1, draw(now) {
    const k = (now - t0) / life, ctx = env.ctx, a = ctx.globalAlpha;
    if (k >= 1) { props.delete(prop); return; }
    ctx.globalAlpha = a * (1 - k * k) * 0.8;
    blit(marks.map(([c, r]) => [c, r, Math.abs(c) < wide * 0.5 ? '#2A2228' : '#4A4048']), x - s / 2, y - s / 2, s, now, null);
    ctx.globalAlpha = a;
    if (Math.random() < 0.18 * (1 - k)) fx.emit({ kind: 'square', x: x + rand(-wide, wide) * s, y: y - s, vx: rand(-1, 1) * s, vy: -rand(5, 9) * s,
      life: rand(500, 800), size: rand(0.6, 1), color: pick(SMOKE), shrink: true, fade: 0.55 });
    if (k < 0.6 && (!arc || now > arc.until) && Math.random() < 0.06) {
      const c0 = rand(-wide, wide) * s, c1 = c0 + rand(-3, 3) * s;
      arc = { until: now + 70, path: jagged({ x: x + c0, y: y - s }, { x: x + c1, y: y - rand(1, 3) * s }, s, 1, 1.5) };
    }
    if (arc && now <= arc.until) drawLightning([arc.path], s, colors, 0.9, now, []);
  } };
  props.add(prop);
  return prop;
}

// Something charged: little arcs of lightning crawling about around center() (read every frame),
// up to `r` of its pixels out, and sparks, until stop() (or `ms`). Drawn in front of everyone.
export function crackle(me, center, { r = 4, every = 70, ms = Infinity, colors = lightningOf(me), sparks = 0.35 } = {}) {
  const s = me.s, t0 = clockNow();
  let arcs = [], next = 0;
  const prop = { kind: 'crackle', owner: me, alpha: 1, stop() { props.delete(prop); }, drawFront(now) {
    if (now - t0 > ms) { props.delete(prop); return; }
    const c = center();
    if (now >= next) {
      next = now + every;
      arcs = Array.from({ length: 2 }, () => {
        const a = rand(0, Math.PI * 2), b = a + rand(0.8, 2.2), d0 = rand(0.3, 1) * r * s, d1 = rand(0.4, 1) * r * s;
        return [{ dx: Math.cos(a) * d0, dy: Math.sin(a) * d0 }, { dx: Math.cos(b) * d1, dy: Math.sin(b) * d1 }];
      });
      if (Math.random() < sparks) zap(me, c.x + rand(-r, r) * s, c.y + rand(-r, r) * s, 2, 10, colors);
    }
    drawLightning(arcs.map(([p, q]) => jagged({ x: c.x + p.dx, y: c.y + p.dy }, { x: c.x + q.dx, y: c.y + q.dy }, s, 1.2, 1.5)), s, colors, 1, now, []);
  } };
  props.add(prop);
  return prop;
}

// ---------- clouds ----------
// A cloud `w` of its pixels wide and about `h` high, as cells around its middle bottom: round puffs
// along its length (bigger in the middle, from `seed`), slowly churning, lit from above.
// colors: [light top, main, shade, dark underside].
export function cloudPx(w, h, seed, colors, now, churn = 1) {
  const puffs = [], n = Math.max(2, Math.round(w / 4.5));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), u = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453, rnd = u - Math.floor(u);
    const big = (0.55 + 0.45 * Math.sin(Math.PI * t)) * h * (0.75 + 0.35 * rnd);
    const wob = Math.sin(now / 900 * churn + i * 1.9 + seed) * 0.5;
    puffs.push({ x: lerp(-w / 2 + h * 0.45, w / 2 - h * 0.45, t) + wob, y: -big * 0.55, r: big * 0.62 });
  }
  const px = [], W = Math.ceil(w / 2) + 1, H = Math.ceil(h * 1.2) + 1;
  for (let r = -H; r <= 0; r++) for (let c = -W; c <= W; c++) {
    const x = c + 0.5, y = r + 0.5;
    let inside = false, top = Infinity;
    for (const p of puffs) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= p.r) { inside = true; top = Math.min(top, (y - (p.y - p.r)) / (2 * p.r)); }
    }
    if (!inside || y > -0.2 && Math.abs(x) > w / 2 - 1) continue;
    const k = r === 0 ? 3 : top < 0.22 ? 0 : top < 0.55 ? 1 : top < 0.8 ? 2 : 3;
    px.push([c, r, colors[k]]);
  }
  return px;
}

// The colors of a white cloud and of a storm cloud.
export const WHITE_CLOUD = ['#FFFFFF', '#F1F3F8', '#D8DDE8', '#B9C1D2'];
export const STORM_CLOUD = ['#9EA3B4', '#6F7488', '#545869', '#3C3F4D'];
const LIT = ['#FFFFFF', '#E9EDF7', '#C9D0E2', '#A6AEC4'];   // a storm cloud lit up from inside
const RAIN = '#8FB4F0';

// A cloud as a prop, its middle bottom at (x, y), `w` by `h` of its pixels at full size: `grow`
// (0..1) how big it is now, `alpha`, `rain` (0..1) how hard it rains down to ground() (read every
// frame), and `flicker` (a chance each frame) how often lightning lights it up from inside. Its
// fields can be changed as it goes. Drawn in front of everyone, or behind with front: false (a
// cloud to sit on, under its rider).
export function cloud(me, { x = 0, y = 0, w = 24, h = 7, colors = STORM_CLOUD, rain = 0, flicker = 0, grow = 1, front = true, ground = null } = {}) {
  const seed = rand(0, 100), drops = Array.from({ length: 14 }, () => ({ at: rand(-0.42, 0.42), ph: rand(0, 1), speed: rand(0.9, 1.15) }));
  let litUntil = 0;
  const prop = { kind: 'cloud', owner: me, x, y, w, h, colors, rain, flicker, grow, alpha: 1, s: me.s };
  const draw = now => {
    if (prop.grow <= 0.02) return;
    const s = prop.s, cw = Math.max(3, prop.w * prop.grow), ch = Math.max(2, prop.h * prop.grow);
    if (prop.flicker && now > litUntil && Math.random() < prop.flicker) litUntil = now + rand(50, 110);
    const lit = now < litUntil;
    // The rain under it first: streaks falling from its underside to the ground.
    if (prop.rain > 0) {
      const ctx = env.ctx, a = ctx.globalAlpha, bottom = prop.y, end = ground ? ground() : bottom + 40 * s, fall = Math.max(s, end - bottom);
      ctx.fillStyle = RAIN;
      drops.forEach((d, i) => {
        if (i / drops.length > prop.rain) return;
        const k = ((now / 1000) * d.speed * 140 * s / fall + d.ph) % 1, dy = k * fall;
        ctx.globalAlpha = a * 0.7 * Math.min(1, (1 - k) * 4);
        ctx.fillRect(Math.round(prop.x + d.at * cw * s - s / 4), Math.round(bottom + dy), Math.max(1, Math.round(s / 2)), Math.round(2 * s));
      });
      ctx.globalAlpha = a;
    }
    blit(cloudPx(cw, ch, seed, lit ? LIT : prop.colors, now), prop.x - s / 2, prop.y - s / 2, s, now, null);
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}
