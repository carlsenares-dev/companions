// The underworld, for Hades's moves (as fire.js is for Ares's): souls of the dead (little wisps of
// his fire flitting about with a trail behind them), a pool of shadow on the ground that something
// sinks into or rises out of, and a crack in the earth glowing with his fire. Not an ability itself.
//
// Everything burns in its fire's colors (fireOf in fire.js), so each of his outfits has its own
// underworld: blue-green, gold for the Lord of Riches, red for Tartarus.

import { env, rand, pick, hash } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { fireOf, flame } from './fire.js';

// ---------- souls ----------
// The pixel size souls are drawn at: a little finer than its own pixels.
export const soulPx = me => Math.max(1, Math.round(me.s * 0.6));

// One soul at (x, y), its pixels k screen pixels: a little flame with a bright core and two dark
// eyes, in a soft glow, its trail (the places it just was, oldest first) fading behind it.
const SOUL = ['.O.', 'eIe', 'OIO', '.A.'], SOUL_FIRE = { I: 0, O: 1, A: 2 };
export function drawSoul(soul, k, fire, now) {
  const ctx = env.ctx, a = ctx.globalAlpha, al = soul.alpha ?? 1;
  if (al <= 0) return;
  const trail = soul.trail || [];
  trail.forEach((q, i) => {
    const t = (i + 1) / (trail.length + 1), w = t > 0.6 ? 2 : 1;
    ctx.globalAlpha = a * al * t * 0.8;
    ctx.fillStyle = fire[Math.min(fire.length - 1, 1 + Math.round((1 - t) * 3))];
    ctx.fillRect(Math.round(q.x - (w * k) / 2), Math.round(q.y - (w * k) / 2), w * k, w * k);
  });
  const x = Math.round(soul.x - k * 1.5), y = Math.round(soul.y - k * 2), flick = Math.sin(now / 80 + (soul.ph || 0)) > 0.3;
  ctx.globalAlpha = a * al * 0.35;
  blit([[-1, 1], [3, 1], [-1, 2], [3, 2], [1, -1], [0, 4], [2, 4]].map(([c, r]) => [c, r, fire[2]]), x, y, k, now, null);
  ctx.globalAlpha = a * al;
  const px = [];
  SOUL.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    px.push([c, r, ch === 'e' ? (soul.eyes === false ? fire[0] : '#0B0A12') : fire[SOUL_FIRE[ch]]]);
  }));
  if (flick) px.push([1, -1, fire[1]]);
  blit(px, x, y, k, now, null);
  ctx.globalAlpha = a;
}

// Souls as one prop, drawn in front of everyone (or behind with back: true). Each soul is
// { x, y, alpha, face, eyes, ph }; moving one leaves a trail. Returns the prop, its souls in .souls.
export function soulsProp(me, n, { back = false } = {}) {
  const souls = Array.from({ length: n }, (_, i) => ({ x: me.x, y: me.y, alpha: 0, face: 1, ph: i * 1.9, trail: [] }));
  const fire = fireOf(me);
  const prop = { kind: 'souls', owner: me, alpha: 1, souls };
  const draw = now => {
    const k = soulPx(me);
    for (const soul of souls) {
      const last = soul.trail[soul.trail.length - 1];
      if (!last || Math.hypot(soul.x - last.x, soul.y - last.y) > k) soul.trail = [...soul.trail, { x: soul.x, y: soul.y }].slice(-5);
      else if (soul.trail.length && Math.random() < 0.3) soul.trail = soul.trail.slice(1);
      drawSoul(soul, k, fire, now);
    }
  };
  if (back) prop.draw = draw; else prop.drawFront = draw;
  props.add(prop);
  return prop;
}

// A soul bursting into little sparks of its fire.
export function soulBurst(me, x, y, n = 6) {
  const fire = fireOf(me), s = me.s;
  fx.burst(x, y, s, fire.slice(0, 3), n, 8, -6, 380);
}

// ---------- a pool of shadow ----------
// A pool of shadow on the surface at (x, y): black in the middle with a rim glowing in its fire,
// `w` of its pixels either side of the middle (set it to grow or shrink it), wisps of smoke and
// sparks rising off it while it's open. Drawn in front of everyone, so whatever sinks into it is
// hidden where it goes under. On a surface (ledge and dx) it moves with its window.
const SHADOW = ['#07060B', '#120F1C', '#1E1A2C'];
export function shadowPool(me, x, y, { ledge = null } = {}) {
  const fire = fireOf(me);
  const pool = { kind: 'shadowPool', owner: me, alpha: 1, x, y, w: 0, glow: 1 };
  if (ledge?.geom()) { pool.ledge = ledge; pool.dx = x - ledge.geom().x1; }
  pool.drawFront = now => {
    const s = me.s, W = pool.w;
    if (W < 0.6) return;
    const R = Math.ceil(W), px = [];
    // Three rows: just above the surface (narrower), on it (full width, its rim glowing), and below.
    for (const [dr, wide] of [[-1, W - 1.2], [0, W], [1, W - 1.6]]) {
      const half = Math.max(0, wide);
      for (let c = -Math.round(half); c <= Math.round(half); c++) {
        const edge = Math.round(half) - Math.abs(c);
        let col = SHADOW[dr === -1 || edge > 2 ? 0 : edge > 0 ? 1 : 2];
        if (edge === 0 && dr === 0) col = flame(fire, c, dr, now, 1.6);
        else if (edge === 0 && pool.glow > 0.5) col = flame(fire, c, dr, now, 2.6);
        px.push([c, dr, col]);
      }
    }
    blit(px, pool.x - s / 2, pool.y - s, s, now, null);
    // Smoke and sparks rising off it.
    if (Math.random() < 0.35 * Math.min(1, W / 6)) fx.emit({ kind: 'square', x: pool.x + rand(-W, W) * s, y: pool.y - s, vx: rand(-2, 2) * s, vy: -rand(5, 11) * s,
      life: rand(400, 700), size: rand(0.5, 0.9), color: pick(SHADOW.concat(SHADOW)), shrink: true, fade: 0.7 });
    if (Math.random() < 0.25 * pool.glow * Math.min(1, W / 6)) fx.emit({ kind: 'square', x: pool.x + rand(-W, W) * s, y: pool.y - s, vx: rand(-2, 2) * s, vy: -rand(6, 14) * s,
      life: rand(300, 600), size: rand(0.3, 0.55), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
  };
  props.add(pool);
  return pool;
}

// ---------- a crack in the earth ----------
// A crack in the surface at (x, y) running `len` of its pixels each way (or one way: way 1 or
// -1), jagged and glowing with its fire inside. Set `open` (0..1) to open and close it; fire
// licks up out of it while it's open. On a surface it moves with its window.
export function crackProp(me, x, y, { len = 8, way = 0, ledge = null, seed = rand(0, 1000) } = {}) {
  const fire = fireOf(me);
  const crack = { kind: 'crack', owner: me, alpha: 1, x, y, open: 0, len };
  if (ledge?.geom()) { crack.ledge = ledge; crack.dx = x - ledge.geom().x1; }
  // Its zigzag: for each column, how deep it goes.
  const cols = [];
  for (let c = way > 0 ? 0 : -len; c <= (way < 0 ? 0 : len); c++) cols.push([c, 1 + Math.round(hash(c, 3, seed) * 1.6) - (Math.abs(c) > len * 0.7 ? 1 : 0)]);
  crack.drawFront = now => {
    const s = me.s, k = crack.open;
    if (k <= 0.02) return;
    const shown = cols.filter(([c]) => Math.abs(c) <= crack.len * Math.min(1, k * 1.6)), px = [];
    for (const [c, deep] of shown) {
      const d = Math.max(1, Math.round(deep * Math.min(1, k * 1.4)));
      for (let r = 0; r < d; r++) px.push([c, r, r === d - 1 ? '#0B0910' : flame(fire, c, r, now, 0.6 + r)]);
      if (k > 0.5 && hash(c, 9, seed) < 0.5) px.push([c, -1, flame(fire, c, -1, now, 1.8)]);   // fire licking up out of it
    }
    blit(px, crack.x - s / 2, crack.y, s, now, null);
    if (Math.random() < 0.5 * k) {
      const [c] = pick(shown) || [0];
      fx.emit({ kind: 'square', x: crack.x + c * s, y: crack.y - s, vx: rand(-2, 2) * s, vy: -rand(8, 18) * s, life: rand(250, 450), size: rand(0.35, 0.65),
        color: pick(fire.slice(0, 3)), shrink: true, fade: 0.95 });
    }
  };
  props.add(crack);
  return crack;
}

// Smoke puffing off something: n dark squares around (x, y), drifting up.
export function smoke(me, x, y, n = 6, spread = 4) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-spread, spread) * s, y: y + rand(-spread, spread) * s * 0.6, vx: rand(-3, 3) * s, vy: -rand(3, 9) * s,
    life: rand(450, 800), size: rand(0.6, 1.1), color: pick(SHADOW), shrink: true, fade: 0.75 });
}

// Its run token, quicker in a duel: its waits and animations take `tempo` of the time there (a
// slow, majestic way about is too slow when someone's fighting it), else the token itself.
export const hurried = (g, tempo = 0.5) => (g.duel ? { me: g.me, duel: true, tempo, get n() { return g.n; } } : g);
