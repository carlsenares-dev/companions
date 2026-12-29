// Water, for Poseidon's moves (as fire.js is for Ares's): his sea's colors, a shimmering water
// cell, drops, bubbles, a splash, a ripple running out along the ground, a column of water, a wave
// that rises, curls and breaks, a pool in the ground (calm, dark or a whirlpool), a stream of water
// along any path and a ball of water; and a few helpers his moves share (a trident's three points,
// a creature turned as it leaps, the far side of what an attack is aimed at, a curve). Not an
// ability itself.
//
// The colors come from letters F, H, A, D and N (foam, light, aqua, deep, abyss) in the colors of
// the outfit it wears (its own skin's "colors") or its palette, so each of Poseidon's outfits has
// its own sea (the Abyss's glowing deep, the Frozen Sea's ice); without them it's plain sea water.
// Turned evil, its sea is a dark storm sea.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, easeOut, density, onPixel } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';

const LETTERS = ['F', 'H', 'A', 'D', 'N'], PLAIN = ['#F2FFFF', '#A6EAF6', '#3FB9E2', '#1C77BA', '#0E3E78'];
const STORM = ['#D5E0E2', '#6D8B92', '#2D4D57', '#163038', '#08191F'];   // evil (fights.js): the sea in a rage, dark and grey
export const waterOf = me => (me.evil ? STORM : LETTERS.map((k, i) => letterColor(me, k) || PLAIN[i]));

// A shimmering water color for cell (c, r) at now: k (0 foam .. 4 abyss) and a ripple of light
// running through it, slower and smoother than a flame's flicker.
export const wet = (water, c, r, now, k = 2) => water[clamp(Math.round(k + 0.55 * Math.sin(c * 0.9 - now / 210 + r * 0.6)), 0, water.length - 1)];

// Cells drawn s screen pixels each, the cell (c, r) at (x + c * s, y + r * s): [c, r, color].
function cells(list, x, y, s) {
  const ctx = env.ctx, X = Math.round(x), Y = Math.round(y);
  for (const [c, r, color] of list) { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, s, s); }
}

// Drops thrown from (x, y): n of them, up to `speed` of its pixels per second, mostly upward
// (`up`: 0 any way, 1 straight up), falling back down.
export function drops(me, x, y, water, { n = 8, speed = 22, up = 0.7, life = 650, size = [0.55, 0.9] } = {}) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + rand(-1, 1) * Math.PI * (1 - up * 0.75), v = rand(0.45, 1) * speed * s;
    fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 70 * s, life: rand(0.7, 1) * life,
      size: rand(...size), color: pick([water[0], water[1], water[2], water[2], water[3]]), fade: 1 });
  }
}

// Little bubbles rising from (x, y), wobbling: rings of light water.
export function bubbles(me, x, y, water, n = 4, rise = 14) {
  const s = me.s, scale = Math.max(1, Math.round(s * 0.5));
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'sprite', art: [[0, -1, water[0]], [-1, 0, water[1]], [1, 0, water[2]], [0, 1, water[2]]], x: x + rand(-3, 3) * s, y: y - rand(0, 2) * s,
      vx: rand(-1, 1) * s, vy: -rand(0.6, 1) * rise * s, life: rand(600, 1000), scale, wobble: true });
  }
}

// A ripple running out along the ground from (x, y), `reach` of its pixels wide, after `delay`:
// a flat ring of foam over light water, broken here and there, fading as it goes.
export function ripple(me, x, y, water, reach = 16, delay = 0) {
  const s = me.s, t0 = clockNow() + delay;
  const prop = { kind: 'ripple', owner: me, alpha: 1, draw(now) {
    const t = (now - t0) / (450 + reach * 16);
    if (t < 0) return;
    if (t >= 1) { props.delete(prop); return; }
    const ctx = env.ctx, a = ctx.globalAlpha, rx = lerp(2, reach, easeOut(t)), ry = Math.max(1, rx * 0.22), n = Math.round(rx * 2.6), list = [];
    ctx.globalAlpha = a * (t < 0.5 ? 1 : (1 - t) / 0.5);
    for (let k = 0; k < n; k++) {
      if (k % 5 === 4) continue;                                     // broken, so it reads as water
      const ang = (k / n) * Math.PI * 2, c = Math.round(Math.cos(ang) * rx), r = Math.round(Math.sin(ang) * ry);
      list.push([c, r, water[1]], [c, r - 1, k % 3 ? water[0] : water[2]]);
    }
    cells(list, x - s / 2, y - s / 2, s);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

// A splash at (x, y), `power` times a small one: a crown of water leaping up and out and falling
// back, drops flying, a burst of foam and a ripple. Drawn in front of everyone.
export function splash(me, x, y, water, power = 1) {
  const s = me.s, t0 = clockNow(), n = 5 + 2 * Math.round(power), tall = 4 + 4 * power, ms = 380 + 120 * power;
  const jets = Array.from({ length: n }, (_, i) => ({ a: lerp(-1.05, 1.05, i / (n - 1)) + rand(-0.12, 0.12), h: tall * rand(0.6, 1) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.7) }));
  const prop = { kind: 'splash', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const list = [], k = Math.sin(Math.PI * Math.min(1, t * 1.15));
    for (const { a, h } of jets) {
      const len = h * k, spread = 1 + t * 0.6;
      for (let i = 0; i < len; i++) {
        const c = Math.round(Math.sin(a) * i * spread), r = -Math.round(Math.cos(a) * i) - 1;
        list.push([c, r, i >= len - 1.2 ? water[0] : i < len * 0.4 ? water[2] : water[1]]);
      }
    }
    cells(list, x - s / 2, y, s);
  } };
  props.add(prop);
  drops(me, x, y - s, water, { n: Math.round(8 * power), speed: 18 + 10 * power, up: 0.75 });
  fx.burst(x, y - 2 * s, s, [water[0], water[0], water[1], water[2]], Math.round(6 * power), 7 + 4 * power, 20, 360);
  ripple(me, x, y, water, 8 + 7 * power);
  return prop;
}

// A column of water standing on (x, y): `w` of its pixels either side of its middle and `h` high
// (both live: a prop to grow and shrink), its top `lean` of its pixels to the side (a column that
// carries something across), water rushing up it and foam boiling at its top. front: drawn in
// front of everyone. Returns the prop; top() is where its top is on screen.
export function column(me, x, y, water, { w = 2, h = 0, lean = 0, front = false } = {}) {
  const s = me.s;
  const prop = { kind: 'column', owner: me, alpha: 1, x, y, w, h, lean };
  prop.top = () => ({ x: prop.x + prop.lean * s, y: prop.y - prop.h * s });
  const draw = now => {
    const n = Math.round(prop.h);
    if (n <= 0) return;
    const list = [], flow = Math.floor(now / 60);
    for (let r = 0; r < n; r++) {
      const k = r / Math.max(1, n - 1), dx = Math.round(prop.lean * k * k), foot = r < 2 ? 1 : 0, head = r >= n - 2 ? 1 : 0;
      const wide = Math.round(prop.w) + foot + head;
      for (let c = -wide; c <= wide; c++) {
        const rush = (r + flow + Math.abs(c) * 3) % 7;                // light rushing up it in streaks
        let color = c === -wide ? water[3] : c === wide ? water[1] : rush < 2 ? water[1] : water[2];
        if (r >= n - 1 || (head && Math.abs(c) === wide) || (foot && Math.abs(c) === wide)) color = water[0];
        list.push([c + dx, -1 - r, color]);
      }
    }
    cells(list, prop.x - s / 2, prop.y, s);
    if (Math.random() < 0.6) { const t = prop.top(); fx.emit({ kind: 'square', x: t.x + rand(-prop.w - 1, prop.w + 1) * s, y: t.y, vx: rand(-9, 9) * s, vy: -rand(4, 14) * s, g: 60 * s,
      life: rand(320, 520), size: rand(0.5, 0.85), color: pick([water[0], water[1], water[2]]), fade: 1 }); }
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}

// How high a wave is u of the way back from its front (0) to its tail (1), as a share of its crest:
// a steep face, the crest just behind it, a long back sloping away.
const profile = u => (u < 0.14 ? 0.7 + 0.3 * Math.sin((u / 0.14) * Math.PI / 2) : Math.cos(((u - 0.14) / 0.86) * Math.PI / 2) ** 1.3);

// A wave on the ground at y, its face at x, rolling toward dir: `h` of its pixels high at the crest
// and `len` long; `curl` (0..1) throws its crest forward over its face in a lip of foam, the dark
// hollow of its face under it. All live (a prop to raise, roll, curl and break). Drawn in front of
// everyone.
export function wave(me, x, y, dir, water, { h = 0, len = 24, curl = 0, still = false } = {}) {
  const s = me.s;
  const prop = { kind: 'wave', owner: me, alpha: 1, x, y, dir, h, len, curl };
  // The top of its crest on screen.
  prop.crest = () => ({ x: prop.x - prop.dir * prop.len * 0.1 * s, y: prop.y - prop.h * s });
  prop.drawFront = now => {
    const H = prop.h, L = Math.max(4, Math.round(prop.len)), d = prop.dir, flow = still ? 0 : now / 140;
    if (H < 0.5) return;
    // Cells by how far ahead of its face they are (a: 0 is the first cell ahead, -1 the face) and
    // how high (z: 0 the bottom row).
    const cellsAt = new Map(), put = (a, z, color) => cellsAt.set(a * 1000 + z, [Math.round(d * a) - (d > 0 ? 0 : 1), -1 - z, color]);
    for (let j = 0; j < L; j++) {
      const top = Math.round(H * profile(j / L));
      for (let z = 0; z < top; z++) {
        const up = z / Math.max(1, top - 1), streak = Math.sin(j * 0.45 + z * 1.4 + flow) > 0.93 && up > 0.25 && up < 0.9;
        const bubble = z < 2 && Math.sin(j * 2.7 + flow * 1.7) > 0.85;
        put(-1 - j, z, z === top - 1 && j < L * 0.75 ? water[0] : streak || bubble ? water[1] : water[up > 0.62 ? 1 : up > 0.3 ? 2 : 3]);
      }
    }
    // The curl: a circle as high as the crest just ahead of its face, its rim a lip of foam from
    // the top over and down in front, its inside the dark hollow of the face.
    const R = prop.curl * H * 0.32;
    if (R >= 1.5) {
      const ac = -R * 0.1, zc = H - 1 - R, n = Math.ceil(R) + 1;
      for (let dz = -n; dz <= n; dz++) for (let da = -n; da <= n; da++) {
        const dist = Math.hypot(da, dz), ang = Math.atan2(dz, da);   // 0: ahead, PI/2: up, -PI/2: down
        if (dist > R + 0.45) continue;
        const a = Math.round(ac + da), z = Math.round(zc + dz);
        if (z < 0) continue;
        if (dist > R - 1.5) { if (ang > -1.1) put(a, z, dist > R - 0.5 ? water[0] : water[1]); }
        else if (a < 0 || ang > -0.2) put(a, z, dist < R * 0.45 ? water[4] : water[3]);
      }
    }
    cells([...cellsAt.values()], prop.x, prop.y, s);
    // Spray blown off its crest.
    if (H > 4 && Math.random() < 0.7) {
      const q = prop.crest();
      fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y + rand(0, 2) * s, vx: d * rand(4, 16) * s, vy: -rand(4, 12) * s, g: 50 * s,
        life: rand(300, 520), size: rand(0.5, 0.85), color: pick([water[0], water[0], water[1], water[2]]), fade: 1 });
    }
  };
  props.add(prop);
  return prop;
}

// A pool in the ground at (x, y): an ellipse `r` of its pixels across each way from its middle (live),
// in one of these looks: 'calm' (light water, rings running out), 'dark' (deep water, a way in for
// what comes up out of the deep), 'whirl' (a whirlpool: arms of foam spiralling in to a dark eye,
// turning `spin` times a second). It sits in the ground, in front of what stands behind it.
export function pool(me, x, y, water, { r = 0, look = 'calm', spin = 0.6, front = false } = {}) {
  const s = me.s, t0 = clockNow();
  const prop = { kind: 'pool', owner: me, alpha: 1, x, y, r, look, spin };
  prop[front ? 'drawFront' : 'draw'] = now => {
    const R = prop.r;
    if (R < 0.6) return;
    const ry = Math.max(1, R * 0.28), list = [], turn = ((now - t0) / 1000) * prop.spin * Math.PI * 2;
    for (let yy = -Math.ceil(ry); yy <= Math.ceil(ry); yy++) for (let xx = -Math.ceil(R); xx <= Math.ceil(R); xx++) {
      const e = Math.hypot(xx / R, yy / ry);
      if (e > 1) continue;
      let k;
      if (prop.look === 'whirl') {
        const ang = Math.atan2(yy / ry, xx / R), arm = Math.sin(ang * 3 - e * 9 + turn);
        k = e > 0.9 ? 0.6 : e < 0.22 ? 4 : arm > 0.55 ? lerp(0.3, 1.6, e) : lerp(4, 2.2, e);
      } else if (prop.look === 'dark') {
        const ring = Math.sin(e * 10 - (now - t0) / 160);
        k = e > 0.86 ? 1 : e > 0.72 && ring > 0.7 ? 1.6 : lerp(4, 3, e);
      } else if (prop.look === 'still') {
        k = e > 0.85 ? 1 : 2;
      } else {
        k = e > 0.85 ? 0.6 : Math.sin(e * 9 - (now - t0) / 200) > 0.75 ? 1 : 2;
      }
      list.push([xx, yy, water[clamp(Math.round(k), 0, water.length - 1)]]);
    }
    cells(list, prop.x - s / 2, prop.y - s / 2, s);
  };
  props.add(prop);
  return prop;
}

// A stream of water along path(t) (t from 0 to 1, screen points, read live), shown from `from` to
// `to` of the way (live: it grows ahead and falls away behind), `w` of its pixels thick: light in
// the middle, deep at the edges, glints running along it, drops falling off its underside. Drawn
// behind the companions, or in front with front: true.
export function stream(me, path, water, { from = 0, to = 0, w = 3, front = false, bright = false } = {}) {
  const s = me.s;
  const prop = { kind: 'stream', owner: me, alpha: 1, from, to, w };
  // bright: a jet, foam white down its middle and its glints racing along.
  const colorAt = bright ? (across, glint) => (glint || across < 0.3 ? water[0] : across < 0.7 ? water[1] : water[2])
    : (across, glint) => (glint ? water[0] : across > 0.75 ? water[3] : across > 0.35 ? water[2] : water[1]);
  const draw = now => {
    const a = clamp(prop.from, 0, 1), b = clamp(prop.to, 0, 1);
    if (b - a <= 0.001) return;
    const p0 = path(a), p1 = path(b), steps = Math.max(4, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / s * 2.5) + Math.round((b - a) * 40));
    const seen = new Map(), half = prop.w / 2, flow = now / (bright ? 25 : 120);
    for (let i = 0; i <= steps; i++) {
      const t = lerp(a, b, i / steps), p = path(t), q = path(Math.min(1, t + 0.004)), o = path(Math.max(0, t - 0.004));
      const len = Math.hypot(q.x - o.x, q.y - o.y) || 1, nx = -(q.y - o.y) / len, ny = (q.x - o.x) / len;
      const taper = Math.min(1, (t - a) / 0.04 + 0.4, (b - t) / 0.04 + 0.4);
      for (let k = -half; k <= half; k += 0.5) {
        const c = Math.round((p.x + nx * k * s * taper) / s), r = Math.round((p.y + ny * k * s * taper) / s), key = c * 100003 + r;
        const across = Math.abs(k) / (half || 1), glint = Math.sin(t * 60 - flow) > 0.8 && across < 0.5;
        if (!seen.has(key) || across < seen.get(key)[3]) seen.set(key, [c, r, colorAt(across, glint), across]);
      }
    }
    const ctx = env.ctx, d = density();
    for (const [c, r, color] of seen.values()) { ctx.fillStyle = color; ctx.fillRect(onPixel(c * s - s / 2, d), onPixel(r * s - s / 2, d), s, s); }
    if (Math.random() < 0.5) {                                       // drops falling off it
      const p = path(lerp(a, b, Math.random()));
      fx.emit({ kind: 'square', x: p.x, y: p.y + half * s, vx: rand(-2, 2) * s, vy: rand(0, 6) * s, g: 70 * s, life: rand(300, 520), size: rand(0.35, 0.6), color: pick([water[1], water[2]]), fade: 1 });
    }
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}

// A ball of water at at() (a screen point, read live), `r` of its pixels across (live), turning:
// foam on top, deep water underneath, a light swirl going round it. Drawn in front of everyone.
export function orb(me, at, water, { r = 0 } = {}) {
  const s = me.s;
  const prop = { kind: 'orb', owner: me, alpha: 1, r };
  prop.drawFront = now => {
    const R = prop.r;
    if (R < 0.4) return;
    const q = at(), list = [], n = Math.ceil(R), turn = now / 160;
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
      const d = Math.hypot(x, y) / (R + 0.01);
      if (d > 1.05) continue;
      const swirl = Math.sin(Math.atan2(y, x) * 2 + turn - d * 3) > 0.6;
      list.push([x, y, d < 0.4 && y < 0 ? water[0] : swirl ? water[1] : y > R * 0.35 || d > 0.85 && y > 0 ? water[3] : water[2]]);
    }
    if (R >= 1.5) list.push([-Math.round(R * 0.45), -Math.round(R * 0.45), '#FFFFFF']);   // a glint
    cells(list, q.x - s / 2, q.y - s / 2, s);
  };
  props.add(prop);
  return prop;
}

// The three points of a trident held at `from` (its fist) and pointing at screen angle `angle`,
// `reach` of its pixels long, its outer prongs `spread` either side: [left, middle, right].
export function prongs(me, from, angle, reach, spread = 2) {
  const s = me.s, tip = { x: from.x + Math.sin(angle) * reach * s, y: from.y - Math.cos(angle) * reach * s };
  return [-spread, 0, spread].map(k => ({ x: tip.x + Math.cos(angle) * k * s, y: tip.y + Math.sin(angle) * k * s }));
}

// The far side of what an attack is aimed at, seen from `dir` (the way to it): a pest's own x, or
// for another companion in a duel (its stand-in is at its near side: fights.js) its far side, so
// what rises beyond it rises clear of it.
export const farSide = (mite, dir) => mite.x + (mite.foe ? dir * Math.max(0, mite.foe.shape.bw - 4) * mite.foe.s : 0);

// A sprite's pixels ([col, row, color], facing right) turned by `angle` around its point `mid`,
// mirrored to face left when dir < 0, and laid back on the grid: a creature pitched as it leaps.
export function turnedPx(px, angle, dir, mid) {
  const cos = Math.cos(angle), sin = Math.sin(angle), out = new Map();
  for (const [c, r, color] of px) {
    const x = (c - mid[0]) * dir, y = r - mid[1];
    for (const [ox, oy] of [[0, 0], [0.5, 0.5]]) {                // (twice, offset, so no holes open up)
      const X = Math.round((x + ox) * cos - (y + oy) * sin), Y = Math.round((x + ox) * sin + (y + oy) * cos);
      out.set(X * 1000 + Y, [X, Y, color]);
    }
  }
  return [...out.values()];
}

// A point on the curve from a to d bent toward b and c (a cubic Bezier), at t.
export function bezier(a, b, c, d, t) {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y };
}
