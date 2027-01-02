// Still life, the big attack of Medusa (fights.js calls ultra). She shuts her eyes, her snakes rear, and it gets darker. Then she opens them, and
// the light of her eyes runs over the ground. What it touches turns to stone: the ground, a butterfly that happens to come by (tock), and then
// the feet of whoever stands there. That one tugs at them. The stone climbs, in three goes; the arms wave, and then more and more slowly, and
// one of them is still reaching up as the stone closes over the face. A statue. A plinth comes up under it. The light goes out.
// Nothing moves, not even a snake. She slithers up to it and looks. One finger, tick. One crack runs up, and stops. And then all of it falls at
// once: the statue, the plinth, the stone on the ground, and the dark with it, and the other one drops out. She blows the dust off her finger,
// and the butterfly shakes itself and flies on.
// With several she taps the nearest one, and a splinter of it flies to each of the others. Whoever she can't get to (on a window) she hits with a
// little stone, flicked with that finger.
//
// ultra(g, targets, strike, slips): as in miss.js. What slips answers may say as well how it goes that it doesn't hit:
//   { x, y }                    it has got away: the light finds only the shadow it has left there. That turns to stone, and falls to pieces.
//   { x, y, how: 'dodged' }     it stays, and has its hands over its eyes in time. Only its shadow behind it turns to stone. ('blocked' is the same.)
//   { x, y, how: 'returned' }   it stays, and holds up something that shines (its shield, or a mirror). The light comes back, and it is she who turns
//                               to stone, from the tip of her tail up, and her snakes last, one after the other. Then the stone falls off her, and
//                               strike.back?.(me) is called.
// Of whoever stays this attack moves the arms and the eyes, so it says strike.claim?.(target) first, as always. However it ends, it puts all of that
// back itself. When the last one goes before the blow (picked up, called away), it gets light again at once, and it is over.

import { clockNow } from '../clock.js';
import { env, animate, lerp, clamp, rand, pick, hash, chance, density, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint, rigOf, spanOf, baseOf, cast, highest } from '../companion.js';
import { FLOOR, surfaceBelow } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { STONE, CHIPS, GLARE } from './stone.js';
import { petrify, stoneBlock, split, tone } from './petrify.js';
import { snakeHeads, eyesOf, hissOff } from './snakehair.js';
import { RIPPLE } from './slither.js';
import { butterfly, WINGS } from './stonebutterfly.js';
import { itemProp, shove } from './weapons.js';
import { emptyPlace, lastSeen } from './miss.js';
import { blendHex } from '../color.js';
import { colorOf } from '../pixels.js';

const RISE = 850, SWEEP = 1350, CLIMB = 2150, LIFTS = 460;          // ms: until her eyes open, the light's way, the stone's way up, and the plinth's
const LOOKS = 380, FINGER = 380, HOLDS = 420, RUNS = 430, HUSH = 330;   // ms: she looks up at it, her finger comes up, it waits; the crack runs, and nothing
const DROPS = 260, AFTER = 1500, CLEARS = 600;                       // ms: down, and until all of it has gone; until it is light again when nobody is left
const ASKS = 720;                                                   // ms before the light is there: whether it gets away
const NIGHT = '#0C1311', DARK = 0.3, AROUND = 0.1, RINGS = 3;       // the dark, how dark, how dark right round the statue, and in how many steps
const TALL = 15;                                                    // how high a plinth is, in its pixels
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA', '#B3ACA2'];
const NAIL = '#2F6B3A';
const ITS = new Set(['gorgonDark', 'gorgonLight', 'gorgonGround', 'gorgonFinger', 'gorgonTick', 'stoneDust', 'stoneBlock', 'stoneMirror', 'stoneHands', 'splinter', 'rubble', 'petrified', 'butterfly']);

const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const tallOf = me => (me.shape.bh + me.shape.leg) * me.s;
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
const baseUnder = me => (me.anchor && baseOf(me.anchor)) || FLOOR;
const dirTo = (me, o) => Math.sign(o.x - me.x) || me.face || 1;

// ---------- the dark, and her light ----------
// The dark: k (0 to 1) of it, a little less round `hole` ({ x, y, r }, r in screen pixels; hole.k: how much less). falls(x, y): it is stone as
// well, and comes down in large pieces, those near (x, y) first. They are drawn on one small sheet, so that it is nowhere darker where two of
// them cross.
const FALLS = 820;
function nightfall(me) {
  const u = 2 * me.s, block = Math.max(2, Math.ceil(env.W / u / 96)), cols = Math.ceil(env.W / u / block), rows = Math.ceil(env.H / u / block), cells = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) cells.push([c, r]);
  const { of } = split(cells, clamp(Math.round(env.W * env.H / (34 * me.s) ** 2), 7, 22), Math.floor(rand(0, 1e6)));
  let pieces = null, sheet = null, since = 0;
  const shade = (x, y) => {                                         // how dark it is there, of all the dark there is
    const { hole } = night;
    return hole?.k ? lerp(1, lerp(AROUND / DARK, 1, clamp(Math.ceil((Math.hypot(x - hole.x, y - hole.y) - hole.r) / (3 * u)) / RINGS, 0, 1)), hole.k) : 1;
  };
  function coming(ctx, W, H) {
    const ms = clockNow() - since, c = sheet.getContext('2d'), fade = 1 - part(ms, 0.3 * FALLS, FALLS);
    if (ms >= FALLS) { props.delete(night); return; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sheet.width, sheet.height); c.imageSmoothingEnabled = false;
    for (const q of pieces) {
      const t = Math.max(0, ms - q.waits) / 1000;
      c.save(); c.translate(q.x + q.vx * t, q.y + 0.5 * q.pull * t * t); c.rotate(q.turns * t * t);
      c.drawImage(q.canvas, -q.canvas.width * block / 2, -q.canvas.height * block / 2, q.canvas.width * block, q.canvas.height * block);
      c.restore();
    }
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = DARK * night.k * fade;
    ctx.drawImage(sheet, 0, 0, sheet.width * u, sheet.height * u);
  }
  const night = { kind: 'gorgonDark', owner: me, alpha: 1, k: 0, hole: null, layer: -1, draw() {
    const { k, hole } = night, { ctx, W, H } = env;
    if (k <= 0) return;
    if (pieces) { coming(ctx, W, H); return; }
    ctx.fillStyle = NIGHT;
    if (!hole?.k) { ctx.globalAlpha = DARK * k; ctx.fillRect(0, 0, W, H); return; }
    const row = (y, h, alpha, from, to) => { if (to > from) { ctx.globalAlpha = alpha; ctx.fillRect(from, y, to - from, h); } };
    const far = hole.r + 3 * RINGS * u, top = Math.floor((hole.y - far) / u) * u, bottom = Math.ceil((hole.y + far) / u) * u, on = (x, w) => clamp(Math.round((x + w) / u) * u, 0, W);
    if (top > 0) row(0, top, DARK * k, 0, W);
    if (bottom < H) row(bottom, H - bottom, DARK * k, 0, W);
    for (let y = Math.max(0, top); y < Math.min(H, bottom); y += u) {
      const h = Math.min(u, H - y);
      let l = 0, r = W;
      // (From the outermost ring inward: what lies between it and the next one.)
      for (let i = RINGS; i >= 0; i--) {
        const wide = Math.sqrt(Math.max(0, (hole.r + 3 * i * u) ** 2 - (y + u / 2 - hole.y) ** 2)), a = on(hole.x, -wide), b = on(hole.x, wide), alpha = DARK * k * lerp(1, lerp(AROUND / DARK, 1, Math.min(1, (i + 1) / RINGS)), hole.k);
        row(y, h, alpha, l, a); row(y, h, alpha, b, r);
        l = a; r = b;
      }
      row(y, h, DARK * k * lerp(1, AROUND / DARK, hole.k), l, r);
    }
  }, falls(x, y) {
    if (pieces) return;
    since = clockNow();
    sheet = document.createElement('canvas'); sheet.width = Math.ceil(env.W / u); sheet.height = Math.ceil(env.H / u);
    const groups = [];
    for (const q of cells) (groups[of.get(q[0] * 4096 + q[1])] ??= []).push(q);
    pieces = groups.filter(Boolean).map(own => {
      const c0 = Math.min(...own.map(q => q[0])), c1 = Math.max(...own.map(q => q[0])), r0 = Math.min(...own.map(q => q[1])), r1 = Math.max(...own.map(q => q[1]));
      const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), mid = { x: (c0 + c1 + 1) / 2 * block, y: (r0 + r1 + 1) / 2 * block };
      canvas.width = c1 - c0 + 1; canvas.height = r1 - r0 + 1; c.fillStyle = NIGHT;
      for (const [a, b] of own) { c.globalAlpha = shade((a + 0.5) * block * u, (b + 0.5) * block * u); c.fillRect(a - c0, b - r0, 1, 1); }
      const dx = mid.x - x / u, off = Math.hypot(dx, mid.y - y / u) / Math.hypot(sheet.width, sheet.height);
      return { canvas, ...mid, waits: 260 * off, vx: 0.25 * dx + rand(-3, 3), pull: 2 * sheet.height / 0.36 * rand(0.85, 1.2), turns: (Math.sign(dx) || 1) * rand(0.3, 1.3) };
    });
  }, get falling() { return !!pieces; } };
  props.add(night);
  return night;
}

// The corners of something flat, filled in whole squares of u, column by column: also where it is thinner than one of them nothing is missing.
function fill(points, u, ctx) {
  const left = Math.floor(Math.min(...points.map(p => p.x)) / u), right = Math.ceil(Math.max(...points.map(p => p.x)) / u);
  let from = left, top = null, bottom = null;
  const put = to => { if (top !== null && to > from) ctx.fillRect(from * u, top * u, (to - from) * u, (bottom - top) * u); from = to; };
  for (let c = left; c < right; c++) {
    const a = c * u, b = a + u;
    let t = Infinity, l = -Infinity;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], [e, f] = p.x < q.x ? [p, q] : [q, p];
      if (f.x < a || e.x > b) return;
      for (const x of [Math.max(a, e.x), Math.min(b, f.x)]) { const y = f.x - e.x < 1e-6 ? null : lerp(e.y, f.y, (x - e.x) / (f.x - e.x)); for (const v of y === null ? [e.y, f.y] : [y]) { t = Math.min(t, v); l = Math.max(l, v); } }
    });
    if (t > l) continue;
    const r0 = Math.round(t / u), r1 = Math.max(r0 + 1, Math.round(l / u));
    if (r0 !== top || r1 !== bottom) { put(c); top = r0; bottom = r1; }
  }
  put(right);
}
// The far end of a light from e that falls on `to`, at least `least` wide as it is seen from there; but never into the ground under it
// (`hangs`: into what it hangs from).
function broad(e, { a, b, hangs }, least) {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, long = Math.hypot(mid.x - e.x, mid.y - e.y) || 1, n = { x: -(mid.y - e.y) / long, y: (mid.x - e.x) / long };
  const across = (p, side) => { const d = (p.x - mid.x) * n.x + (p.y - mid.y) * n.y, more = Math.max(0, least / 2 - d * side) * side, y = p.y + n.y * more; return { x: p.x + n.x * more, y: hangs ? Math.max(Math.min(a.y, b.y), y) : Math.min(Math.max(a.y, b.y), y) }; };
  const side = (a.x - mid.x) * n.x + (a.y - mid.y) * n.y >= 0 ? 1 : -1;
  return { mid, a: across(a, side), b: across(b, -side) };
}
// Her light: from her eyes to `to` ({ a, b }: the two ends of what it falls on, points on the screen), k (0 to 1) of it. It is steady: nothing of it flickers.
function gaze(me, from = () => eyesOf(me)) {
  const light = { kind: 'gorgonLight', owner: me, alpha: 1, k: 0, glow: 0, to: null, drawFront(now) {
    const { ctx } = env, { s } = me, { k, glow, to } = light, eyes = from();
    if (to && k > 0) {
      const e = eyes.at(-1), { mid, a: a0, b: b0 } = broad(e, to, 8 * s), near = f => ({ a: { x: lerp(mid.x, a0.x, f), y: lerp(mid.y, a0.y, f) }, b: { x: lerp(mid.x, b0.x, f), y: lerp(mid.y, b0.y, f) } });
      for (const [f, alpha, color] of [[1, 0.2, GLARE[3]], [0.62, 0.2, GLARE[2]], [0.28, 0.26, GLARE[1]]]) {
        const { a, b } = near(f);
        ctx.globalAlpha = alpha * k; ctx.fillStyle = color;
        fill([{ x: e.x, y: e.y - s / 2 }, { x: e.x, y: e.y + s / 2 }, b, a], s, ctx);
      }
    }
    if (glow <= 0) return;
    const wide = 1 + Math.round(1.6 * glow + 0.4 * Math.sin(now / 420));
    const px = (x, y) => ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    for (const e of eyes) {
      ctx.globalAlpha = 0.55 * glow; ctx.fillStyle = GLARE[2];
      for (let i = 1; i <= wide; i++) { px(e.x - i * s, e.y); px(e.x + i * s, e.y); px(e.x, e.y - i * s); px(e.x, e.y + i * s); }
      ctx.globalAlpha = glow; ctx.fillStyle = GLARE[0];
      px(e.x, e.y); px(e.x, e.y - s); px(e.x, e.y + s);
    }
  } };
  props.add(light);
  return light;
}

// ---------- the ground ----------
// The ground of a surface turned to stone from `from` on towards `dir` (a distance on that surface), as far as path.to: one drawing, of which more and more
// is seen. burst(x, within) breaks it, stone by stone, outward from there, the last one after `within` ms at most.
function paving(me, base, from, dir) {
  const g0 = base.geom(), s = me.s, n = Math.round(s * density()) || 1, long = Math.max(1, Math.ceil((dir > 0 ? g0.x2 - g0.x1 - from : from) / s));
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), stones = [];
  canvas.width = long * n; canvas.height = 3 * n;
  for (let c = 0; c < long;) {
    const w = 3 + Math.floor(4 * hash(c, 3)), high = hash(c, 5) < 0.72;
    stones.push({ c, w: Math.min(w, long - c), at: 0 });
    for (let i = 0; i < w && c + i < long; i++) for (let r = high ? 0 : 1; r < 3; r++) {
      if (i === w - 1 && r < 2) continue;                        // (the gap to the next one)
      if (!r && (i === 0 || i === w - 2) && hash(c, 9) < 0.6) continue;
      ctx.fillStyle = r === 2 ? STONE[i === w - 1 ? 0 : 1] : tone((r ? 0.52 : 0.84) + 0.2 * (hash(c + i, r, 2) - 0.5)); ctx.fillRect((c + i) * n, r * n, n, n);
    }
    c += w;
  }
  const path = { kind: 'gorgonGround', owner: me, alpha: 1, to: 0, glow: 0, broken: null, draw(now) {
    const g = base.geom(), to = Math.min(long, Math.floor(path.to / s));
    if (!g || to <= 0) return;
    // (Two rows of it in the ground, or as many as there is ground to see.)
    const c = env.ctx, x0 = Math.round(g.x1 + from), y0 = Math.min(Math.round(g.y) - s, env.H - 2 * s), some = { left: false };
    c.save(); c.translate(x0, 0); c.scale(dir, 1); c.imageSmoothingEnabled = false;
    const piece = (i, w, y, alpha) => { if (w > 0) { c.globalAlpha = alpha; c.drawImage(canvas, i * n, 0, w * n, 3 * n, i * s, y, w * s, 3 * s); } };
    if (!path.broken) {
      piece(0, to, y0, 1);
      if (path.glow > 0) for (let i = 0; i < 5 && to - 1 - i >= 0; i++) { c.globalAlpha = path.glow * (1 - i / 5); c.fillStyle = GLARE[i < 2 ? 1 : 2]; c.fillRect((to - 1 - i) * s, y0 + (i ? s : 0), s, i ? s : 2 * s); }
      c.restore();
      return;
    }
    // Each of them hops up as it reaches it, and is dust when it has come down.
    for (const q of stones) {
      if (q.c >= to) break;
      const x = x0 + dir * (q.c + q.w / 2) * s, ms = now - path.broken.at - Math.abs(x - path.broken.x) / s * path.broken.each, t = ms / (300 + 120 * hash(q.c, 11));
      if (t >= 1) { if (!q.at) { q.at = 1; fx.emit({ kind: 'square', x, y: y0, vx: rand(-4, 4) * s, vy: -rand(3, 9) * s, g: 30 * s, life: 320, size: 0.8, color: pick(CHIPS), shrink: true, fade: 0.9, owner: me }); } continue; }
      some.left = true;
      piece(q.c, Math.min(q.w, to - q.c), y0 - (t > 0 ? Math.round(4 * (3 + 5 * hash(q.c, 13)) * t * (1 - t)) * s : 0), t > 0.7 ? (1 - t) / 0.3 : 1);
    }
    c.restore();
    if (!some.left) props.delete(path);
  }, burst(x, within = Infinity) { path.broken ??= { at: clockNow(), x, each: Math.min(3.4, within / (path.to / s + Math.abs(x - base.geom()?.x1 - from) / s + 1)) }; path.glow = 0; } };
  props.add(path);
  return path;
}

// Two waves of dust, rolling away from (x, y) along the ground.
function dustWave(me, x, y, s, edges) {
  const t0 = clockNow(), n = 26, sizes = [3, 4, 5, 6].map(r => disc(r)), puffs = Array.from({ length: n }, (_, i) => ({ side: i % 2 ? 1 : -1, k: (i >> 1) / (n / 2 - 1), up: rand(0, 1), of: pick(sizes), life: rand(620, 1050) }));
  const wave = { kind: 'stoneDust', owner: me, alpha: 1, draw(now) {
    const ms = now - t0, c = env.ctx, far = 54 * s * easeOut(clamp(ms / 900, 0, 1));
    let some = false;
    c.imageSmoothingEnabled = false;
    for (const p of puffs) {
      const t = ms / p.life, px = x + p.side * (5 * s + far * (0.25 + 0.75 * p.k));
      if (t >= 1) continue;
      some = true;
      if (px < edges[0] || px > edges[1]) continue;
      const size = p.of.size * s * (0.6 + 0.5 * easeOut(t)), top = y - size - (3 + 10 * p.up) * s * t * (1.2 - p.k);
      c.globalAlpha = 0.82 * (1 - t) ** 1.3;
      c.drawImage(p.of.canvas, Math.round(px - size / 2), Math.round(top), Math.round(size), Math.round(size));
    }
    if (!some) props.delete(wave);
  } };
  props.add(wave);
  return wave;
}
function disc(r) {
  const size = 2 * r + 1, n = 4, canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = canvas.height = size * n;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r + 1) { c.fillStyle = DUST[j < -r * 0.3 ? 0 : hash(i, j, r) < 0.25 ? 2 : j > r * 0.45 ? 2 : 1]; c.fillRect((i + r) * n, (j + r) * n, n, n); }
  return { canvas, size };
}

// Her finger, as long as `long` says (its pixels), out from her hand. Where its tip is: tip().
function fingerOf(me) {
  const finger = { kind: 'gorgonFinger', owner: me, alpha: 1, long: 0, drawFront(now) {
    const { s } = me, h = handPoint(me, 'R'), n = Math.round(finger.long), c = env.ctx;
    for (let i = 1; i <= n; i++) { c.fillStyle = i === n ? NAIL : me.look.color('@S', 0, 0, now); c.fillRect(Math.round(h.x + me.face * i * s - s / 2), Math.round(h.y - s / 2), s, s); }
  }, tip() { const h = handPoint(me, 'R'); return { x: h.x + me.face * (finger.long + 0.5) * me.s, y: h.y }; } };
  props.add(finger);
  return finger;
}
// A tick: a few short strokes round a point, for a moment.
function tick(me, x, y) {
  const s = me.s, t0 = clockNow(), prop = { kind: 'gorgonTick', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / 300, c = env.ctx, out = 2 + Math.round(2.5 * easeOut(Math.min(1, t)));
    if (t >= 1) { props.delete(prop); return; }
    c.globalAlpha = 1 - t * t; c.fillStyle = '#FFFFFF';
    for (const [i, j] of [[0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) for (let k = 0; k < 2 - Math.round(t); k++) c.fillRect(Math.round(x + i * (out + k) * s - s / 2), Math.round(y + j * (out + k) * s - s / 2), s, s);
  } };
  props.add(prop);
}
// A little stone in the air from a to b ({ x, y } each) in ms, in an arc: fly(t).
function splinter(me, size) {
  const s = me.s, stone = { kind: 'splinter', owner: me, alpha: 1, x: 0, y: 0, drawFront() {
    const c = env.ctx, w = Math.max(1, Math.round(size)) * s;
    c.fillStyle = STONE[3]; c.fillRect(Math.round(stone.x - w / 2), Math.round(stone.y - w / 2), w, w);
    c.fillStyle = STONE[4]; c.fillRect(Math.round(stone.x - w / 2), Math.round(stone.y - w / 2), s, s);
  } };
  props.add(stone);
  return stone;
}
const arc = (a, b, high, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - 4 * high * t * (1 - t) });

// ---------- whoever it is for ----------
// How far the stone has climbed: three goes, and between them it is held up for a moment.
const climbed = t => (t < 0.2 ? 0.27 * easeOut(t / 0.2) : t < 0.34 ? 0.27 : t < 0.52 ? lerp(0.27, 0.6, easeInOut((t - 0.34) / 0.18)) : t < 0.66 ? 0.6 : lerp(0.6, 1, easeInOut((t - 0.66) / 0.34)));

// What the attack changes of somebody, and how it is all put back: set(of, { key: value }) keeps what there was before, and back() puts that back
// wherever it is still what was set last. What somebody else has changed by then is no longer ours.
function lending() {
  const kept = new Map();
  return {
    set(of, values) { for (const [key, value] of Object.entries(values)) { if (!kept.has(key)) kept.set(key, { of, before: of[key] }); of[key] = kept.get(key).last = value; } },
    back() { for (const [key, { of, before, last }] of kept) if (of[key] === last) of[key] = before; kept.clear(); },
  };
}

function victim(me, foe, strike, beat) {
  // (Under a window it hangs by its feet: there is no plinth then, and up is down.)
  const blocks = foe.design.body.arms?.style === 'block', hangs = foe.anchor?.rest === 'hang', up = hangs ? -1 : 1, upright = hangs ? foe.rot : 0, lent = lending();
  const v = { foe, at: lastSeen(foe), side: dirTo(me, foe), base: baseUnder(foe), hangs, stone: null, since: Infinity, claimed: false, struck: false, landed: false, rows: 0, up: 0, sunk: 0, hit: null,
    get here() { return v.at().here; },
    // How far down the screen it is, k of the way up from its feet to its head, and so many screen pixels up from anywhere.
    high(k) { const at = v.at(); return at.y - at.jump - up * k * tallOf(foe); },
    above: (y, by) => y - up * by,
    // What its pieces fall on.
    ground() { const { x, y } = v.at(); return hangs ? surfaceBelow(x, y + foe.s).g.y : y; },
    sets: values => lent.set(foe, values), poses: pose => lent.set(foe.pose, pose),
    shape(name, view, face = foe.face) { lent.set(foe, { target: { ...(foe.shapes[name] ?? foe.shapes.normal), view, face } }); },
    claim() {
      if (v.claimed || !v.here) return;
      v.claimed = true;
      strike.claim?.(foe);
      v.sets({ rot: upright });
      if (foe.target.view !== 'front') v.shape('normal', 'front');
    },
    // The light is there: from now on it turns to stone.
    touched() {
      if (v.stone || !v.here) return;
      v.claim();
      v.since = clockNow();
      v.stone = petrify(foe, { owner: me, side: -v.side });
      v.gap = v.stone.gap;
    },
    // In every frame, until it falls.
    goes() {
      if (!v.stone || v.landed) return;
      if (!v.stone.on) { v.stone.off(); return; }
      const ms = (clockNow() - v.since) / beat, t = Math.min(1, ms / CLIMB), k = climbed(t);
      v.stone.level = k;
      v.sunk = v.gap * easeInOut(part(t, 0.1, 0.5));
      v.sets({ jump: up * (v.rows * v.up - v.sunk) * foe.s });
      if (t < 1 && k > 0.02 && chance(0.3)) fx.emit({ kind: 'square', x: foe.x + rand(-1, 1) * half(foe), y: v.high(k), vx: rand(-3, 3) * foe.s, vy: -rand(0, 3) * foe.s, g: 40 * foe.s, life: 420, size: 0.6, color: pick(CHIPS), fade: 1, owner: me });
      struggles(t, ms);
    },
    // (It is let go of, or has gone: as it stood before, and nothing of hers on it.)
    letGo() {
      v.stone?.off();
      for (const q of [v.held, v.hands]) if (q) props.delete(q);
      lent.back();
    },
  };
  const arm = v.side > 0 ? 'armR' : 'armL', other = v.side > 0 ? 'armL' : 'armR';
  // First it tugs at its feet, then it waves, and more and more slowly; in the end one arm is on its way up.
  function struggles(t, ms) {
    if (t >= 1) { v.sets({ rot: upright }); return; }
    const tug = t < 0.34 ? Math.sin(Math.PI * part(t, 0.12, 0.34)) : 0;
    v.sets({ rot: upright + v.side * 0.1 * tug * (0.6 + 0.4 * Math.sin(ms / 60)) });
    v.poses({ eyes: t < 0.14 ? 'wide' : t < 0.36 ? 'down' : t < 0.62 ? 'down' : 'wide' });
    if (!blocks) { const arms = t < 0.1 || (t < 0.72 && Math.floor(ms / (120 + 520 * t)) % 2) ? 'side' : 'up'; v.poses({ armL: arms, armR: arms }); return; }
    // (All of it before the stone gets to its arms: what has turned doesn't move any more.)
    const wave = Math.sin(ms / (55 + 130 * t)) * (1 - easeInOut(part(t, 0.3, 0.74))), high = easeInOut(part(t, 0.16, 0.4)), on = part(t, 0.05, 0.14);
    v.poses({ [arm]: (lerp(1.5, 2.15, high) + lerp(0.8, 0.35, high) * wave + 0.4 * easeOut(part(t, 0.5, 0.76))) * on,
      [other]: (lerp(1.5, 2.1, high) - lerp(0.8, 0.35, high) * wave - 1.3 * easeInOut(part(t, 0.46, 0.72))) * on });
  }
  return v;
}

// The way of the light over all of them: one side after the other, outward, and along the ground as far as there is some. Each part of it:
// { base, dir, from, v } along that surface to v. (x0: where she is by then.)
function wayOf(me, victims, x0) {
  const u = me.s, first = victims[0]?.side ?? (me.face || 1), own = baseUnder(me), list = [...victims].sort((a, b) => first * (b.side - a.side) || Math.abs(a.foe.x - me.x) - Math.abs(b.foe.x - me.x));
  const legs = [], last = {};
  for (const v of list) {
    const g = v.base.geom() ?? FLOOR.geom(), dir = v.side, x = v.at().x, key = `${v.base.id} ${dir}`, start = v.base.id === own.id ? x0 + dir * (half(me) + 3 * u) : x - dir * 26 * u;
    const from = last[key] ?? clamp((x - start) * dir < 2 * u ? x - dir * 2 * u : start, g.x1, g.x2);
    legs.push({ v, dir, base: v.base, from, fresh: !(key in last), long: Math.max(10, Math.abs(x - from) / u) });
    last[key] = x;
  }
  return legs;
}

// Where she goes before she opens her eyes: a step back from whoever stands too close for that, as far as there is room behind her.
function stepBack(me, victims) {
  const base = baseUnder(me), g = base.geom(), own = half(me), on = o => o !== me && o.alpha > 0.3 && !o.held && Math.abs(o.y - me.y) < 3 * me.s;
  const near = victims.filter(v => v.base.id === base.id).sort((a, b) => Math.abs(a.foe.x - me.x) - Math.abs(b.foe.x - me.x))[0];
  if (!g || !near) return me.x;
  const { foe, side } = near, far = half(foe) + own + 18 * me.s, x = foe.x - side * far;
  if (Math.abs(foe.x - me.x) >= far) return me.x;
  const behind = cast.filter(o => on(o) && o !== foe && (o.x - me.x) * side <= 0).map(o => o.x + side * (half(o) + own + 2 * me.s));
  const ends = [Math.max(g.x1, 0) + own, Math.min(g.x2, env.W) - own], back = side > 0 ? Math.max(x, ends[0], ...behind) : Math.min(x, ends[1], ...behind);
  return (me.x - back) * side > 0 ? back : me.x;
}

// Where she stands to tap on it, or null: it is on another surface, or there is no room.
function besideIt(me, v) {
  const u = me.s, base = baseUnder(me), g = base.geom(), foe = v.at();
  if (!g || v.base.id !== base.id) return null;
  const wide = half(v.foe), own = half(me);
  for (const side of [-v.side, v.side]) {
    const x = foe.x + side * (Math.max(wide, v.wide ?? 0) + own + 2 * u);
    if (x - own < g.x1 || x + own > g.x2 || x - own < 0 || x + own > env.W) continue;
    if (!cast.some(o => o !== me && o !== v.foe && o.alpha > 0.3 && Math.abs(o.y - g.y) < 3 * u && Math.abs(o.x - x) < half(o) + own)) return { x, dir: -side };
  }
  return null;
}

// ---------- and all of it ----------
// Nobody is left for it: thrown by whatever part of it is just going on.
class Nobody extends Error {}
async function stonestill(g, targets, strike, slips = () => null) {
  const me = g.me, s = me.s, p = me.pose, { eyes: eyes0, variant: look0, pace: pace0 } = p, { rot: rot0, target: target0 } = me;
  // (Whoever takes its time over its attacks takes it over this, too.)
  const beat = g.tempo ?? 1, since = t0 => (clockNow() - t0) / beat;
  const victims = targets.filter(Boolean).map(foe => victim(me, foe, strike, beat)), x0 = stepBack(me, victims), legs = wayOf(me, victims, x0), paths = [];
  const night = nightfall(me), light = gaze(me);
  let dir = legs[0]?.dir ?? (me.face || 1), fly = null, finger = null, how = null, place = null, mine = null, falling = false, shape = target0;
  const turns = (...to) => { setShape(me, ...to); shape = me.target; }, turnTo = d => { dir = d; turns('side', 'side', d); };
  const look = d => { p.eyes = d > 0 ? 'right' : 'left'; };
  // In every frame: of whoever has gone nothing stays, and where nobody is left all of it ends, unless it is falling already. (One that got out of
  // its way is gone as well, and the light finds its shadow.)
  const meets = fn => t => {
    for (const v of victims) if (!v.here) v.letGo();
    if (!falling && how !== 'away' && !victims.some(v => v.here)) throw new Nobody();
    fn(t);
    for (const v of victims) if (v.here) v.goes();
  };
  const meanwhile = (ms, fn = () => {}) => animate(ms, g, meets(fn)), slides = (x, ms, fn) => shove(g, x, ms, easeInOut, meets(fn));
  async function scene() {
    // ---- her snakes rear, her eyes are shut, and it gets darker
    turnTo(dir);
    Object.assign(p, { eyes: 'closed', variant: 'hiss' });
    fly = comesBy(me, legs[0]);
    const rises = t => {
      night.k = easeInOut(t);
      fly?.flies(t * RISE);
      if (t > 0.25 && chance(0.2)) hissOff(me);
    };
    if (x0 === me.x) await meanwhile(RISE, rises); else await slides(x0, RISE, rises);
    // ---- she opens them, and the light runs over the ground
    look(dir);
    const apart = Math.min(900, 130 * (victims.length - 1)), sum = legs.reduce((n, l) => n + l.long, 0), ms = SWEEP + apart;
    let begun = -1, asked = false;
    const t0 = clockNow();
    await meanwhile(ms, t => {
      light.glow = easeOut(Math.min(1, t * 6)); light.k = easeOut(Math.min(1, t * 5));
      let way = easeInOut(t) * 0.35 * sum + t * 0.65 * sum, i = 0;
      while (i < legs.length - 1 && way >= legs[i].long) way -= legs[i++].long;
      const leg = legs[i];
      if (!leg) return;
      for (; begun < i; begun++) { const was = legs[begun]; if (was) passes(was, 1); const next = legs[begun + 1]; if (next.dir !== dir) { turnTo(next.dir); look(dir); } if (next.fresh) next.path = ground(next); else next.path = was.path; }
      if (victims.length === 1 && !asked && ms * (1 - t) <= ASKS) {
        asked = true;
        const answers = (foe, left) => { const a = slips(foe, left); how = a ? a.how ?? 'away' : null; return a; };
        const shadow = shadowOf(victims[0].foe);
        place = emptyPlace(answers, victims[0].foe, ms * (1 - t) * beat);
        if (place) victims[0].shadow = shadow;
        if (how && how !== 'away') { victims[0].claim(); if (how === 'returned') mirrors(victims[0]); else covers(victims[0]); }
      }
      passes(leg, t < 1 ? clamp(way / leg.long, 0, 1) : 1);
      fly?.flies(since(t0) + RISE);
    });
    if (how === 'returned') return onHerself();
    if (how) return onlyItsShadow();

    // ---- it climbs
    const on = legs.at(-1)?.v;
    await meanwhile(CLIMB - 120, t => {
      if (!on?.stone) { light.k = Math.min(light.k, 1 - t * 4); return; }
      const foe = on.at(), w = half(on.foe);
      aims({ x: foe.x - dir * w, y: foe.y }, { x: foe.x + dir * 0.2 * w, y: on.high(Math.min(1, on.stone.level + 0.06)) }, on.hangs);
      reaches(on, foe.x + dir * Math.min(w, 8 * s));
      if (chance(0.08)) hissOff(me);
    });
    const there = () => victims.filter(v => v.stone?.on);
    if (!there().length) throw new Nobody();
    // ---- statues. The light goes out, and a plinth comes up under each
    for (const v of there()) {
      const { foe } = v, room = Math.floor((foe.y - highest(foe)) / foe.s) - 2 + v.gap;
      v.rows = v.hangs || room < 4 ? 0 : Math.min(TALL, room);
      if (v.rows) v.wide = v.stone.plinth(v.rows);
    }
    p.eyes = 'closed';
    await meanwhile(LIFTS, t => {
      light.k = Math.max(0, 1 - t * 3); light.glow = light.k;
      for (const v of victims) {
        if (v.stone?.on) v.up = easeInOut(t);
        if (v.rows && v.stone?.on && t < 0.9 && chance(0.6)) fx.emit({ kind: 'square', x: v.foe.x + rand(-1, 1) * v.wide, y: v.foe.y, vx: rand(-8, 8) * s, vy: -rand(2, 7) * s, g: 30 * s, life: 380, size: 0.8, color: pick(DUST), shrink: true, fade: 0.8, owner: me });
      }
    });
    Object.assign(p, { variant: null, pace: 0 });
    // ---- nothing moves. She goes up to one, and taps it. (Is that one taken away from under her finger, she goes to the next.)
    let one = null, tapped = false;
    while (!tapped) {
      one = there().filter(v => besideIt(me, v)).sort((a, b) => Math.abs(a.foe.x - me.x) - Math.abs(b.foe.x - me.x))[0] ?? there()[0];
      if (!one) throw new Nobody();
      tapped = await taps(one, besideIt(me, one));
    }
    const middle = () => ({ x: one.at().x, y: one.high(0.35) });
    // ---- and all of it falls
    const others = there().filter(v => v !== one);
    falls(one);
    const from = middle(), chips = others.map(v => ({ v, stone: splinter(me, 1.4), ms: clamp(Math.hypot(v.foe.x - from.x, v.foe.y - from.y) / s * 2.1, 220, 560) })).sort((a, b) => a.ms - b.ms);
    const breaks = clockNow();
    night.falls(from.x, from.y);
    let blown = false;
    await meanwhile(DROPS + (chips.at(-1)?.ms ?? 0) + (chips.length ? DROPS : 0), () => {
      const ms = since(breaks);
      for (const c of chips) {
        if (c.done) continue;
        const { foe } = c.v, t = ms / c.ms;
        if (t < 1) Object.assign(c.stone, arc(from, { x: foe.x, y: c.v.high(0.5) }, 12 * s, t));
        else { c.done = true; props.delete(c.stone); falls(c.v); }
      }
      comesDown();
    });
    comesDown(true);
    // ---- it is light again. She blows on her finger, and the butterfly flies on
    Object.assign(p, { pace: pace0, variant: null, eyes: 'closed' });
    const rest = AFTER;
    await meanwhile(rest, t => {
      const ms = t * rest;
      fly?.flies(since(t0) + RISE);
      p.armR = ms < 260 ? lerp(Math.PI / 2, 2.5, easeInOut(ms / 260)) : ms < 900 ? 2.5 : lerp(2.5, 0, easeInOut(part(ms, 900, 1150)));
      finger.long = 2.4 * (1 - part(ms, 860, 960));
      if (!blown && ms > 420) { blown = true; const q = finger.tip(); for (let i = 0; i < 7; i++) fx.emit({ kind: 'square', x: q.x, y: q.y - s, vx: dir * rand(8, 26) * s, vy: rand(-7, 2) * s, life: rand(340, 560), size: 0.6, color: pick(DUST), shrink: true, fade: 0.9, owner: me }); }
      if (ms > 1150) p.eyes = 'center';
    });

    // She goes up to it (spot: where she stands then, null: she can't), looks, and taps it with one finger; a crack runs up in it, and stops. Whether it is
    // still there then.
    async function taps(v, spot) {
      const { foe, stone } = v, hole = night.hole, far0 = hole?.k ?? 0;
      if (hole) await meanwhile(220, t => { hole.k = far0 * (1 - t); if (finger) { finger.long *= 0.7; p.armR = 1.5 * (1 - t); } });
      if (!stone.on) return false;
      turnTo(spot?.dir ?? v.side);
      night.hole = { x: foe.x, y: v.high(0.35), r: 26 * s, k: 0 };
      const dims = t => { night.hole.k = Math.max(night.hole.k, easeInOut(t)); };
      look(dir);
      const x0 = me.x, far = spot ? Math.abs(spot.x - x0) : 0, step = spot ? Math.sign(spot.x - x0) || dir : dir;
      if (far > s) {
        if (step !== dir) turns('side', 'side', dir);
        await slides(spot.x, clamp(far / s * 13, 320, 950), t => { p.variant = RIPPLE[Math.floor(Math.abs(me.x - x0) / (2.5 * s)) % RIPPLE.length]; dims(t); });
        p.variant = null;
      }
      await meanwhile(LOOKS, t => { dims(t); p.eyes = 'up'; me.rot = -dir * 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.1)); });
      me.rot = rot0;
      if (!stone.on) return false;
      // ---- one finger
      finger ??= fingerOf(me);
      finger.hit = null;
      look(dir);
      await meanwhile(FINGER, t => { p.armR = lerp(0, spot ? Math.PI / 2 : 2.2, easeInOut(t)); finger.long = 2.4 * part(t, 0.55, 1); });
      await meanwhile(HOLDS);
      if (!stone.on) return false;
      if (spot) {
        const l0 = finger.long, reach = Math.max(3, (Math.abs(foe.x - handPoint(me, 'R').x) - Math.max(v.wide ?? 0, v.wide ? 0 : half(foe) * 0.9)) / s - 0.5);
        await meanwhile(90, t => { finger.long = lerp(l0, reach, t * t); });
      } else {
        // (Too far away: she flicks a little stone at it.)
        const pebble = splinter(me, 1.6), a0 = p.armR, to = { x: foe.x - v.side * half(foe) * 0.5, y: v.high(0.3) };
        await meanwhile(140, () => Object.assign(pebble, finger.tip()));
        const from = finger.tip();
        await meanwhile(clamp(Math.hypot(to.x - from.x, to.y - from.y) / s * 4.5, 260, 620), t => { p.armR = lerp(a0, 1.1, easeOut(Math.min(1, t * 4))); Object.assign(pebble, arc(from, to, Math.min(0.12 * env.H, 14 * s), t)); });
        props.delete(pebble);
        finger.hit = to;
      }
      // ---- tick. A crack runs up, and stops. Nothing
      if (!stone.on) return false;
      const touch = finger.hit ?? finger.tip();
      stone.crackAt(touch.x, touch.y);
      tick(me, touch.x, touch.y);
      await meanwhile(RUNS, t => { stone.cracks = 0.5 * easeOut(t); });
      await meanwhile(HUSH);
      return stone.on;
    }
    // (What happens in it, more than once.)
    function falls(v) {
      if (!v.stone?.on) return;
      const { foe } = v, geom = v.base.geom(), edges = geom && !v.hangs ? [geom.x1, geom.x2] : undefined;
      falling = true;
      v.hit = { at: clockNow(), from: foe.jump };
      v.landed = true;
      v.stone.fall({ power: 1.5, edges });
      v.poses({ eyes: 'wide', armL: 'up', armR: 'up' });
      for (const path of paths) path.burst(foe.x);
      fly?.wakes();
    }
    function comesDown(now = false) {
      for (const v of victims) {
        if (!v.hit || v.hit.done) continue;
        const t = now ? 1 : Math.min(1, since(v.hit.at) / DROPS);
        if (!v.here) { v.hit.done = true; continue; }
        v.sets({ jump: lerp(v.hit.from, 0, t * t) });
        if (t < 1) continue;
        v.hit.done = true;
        const geom = v.base.geom(), { foe } = v;
        if (!v.hangs) dustWave(me, foe.x, foe.y, Math.max(s, foe.s), geom ? [geom.x1, geom.x2] : [0, env.W]);
        v.letGo();
        v.struck = strike(foe) !== false;
      }
    }
  }
  try {
    try { await scene(); } catch (e) { if (!(e instanceof Nobody)) throw e; await nobodyLeft(); }
  } finally {
    for (const v of victims) v.letGo();
    mine?.off();
    for (const q of [...props]) if (q.owner === me && ITS.has(q.kind)) props.delete(q);
    Object.assign(p, { eyes: eyes0, variant: look0, pace: pace0, armR: 'side', armL: 'side' });
    me.rot = rot0;
    if (me.target === shape) me.target = target0;
  }
  setShape(me, 'normal', 'front');
  pulse(me, 'stretch');

  // ---------- its parts ----------
  function aims(a, b, hangs = false) { light.to = { a, b, hangs }; }
  function ground(leg) {
    const geom = leg.base.geom();
    if (!geom || leg.v.hangs) return null;
    const path = paving(me, leg.base, leg.from - geom.x1, leg.dir);
    path.from = leg.from - geom.x1; path.dir = leg.dir; path.base = leg.base;
    paths.push(path);
    return path;
  }
  // The light is k of the way along that part. What it touches turns to stone.
  function passes(leg, k) {
    const { v } = leg, to = v.at(), geom = leg.base.geom();
    if (!geom) return;
    const x = lerp(leg.from, place?.x ?? to.x, k), wide = 7 * s;
    aims({ x: x - leg.dir * wide, y: geom.y }, { x: x + leg.dir * 2 * s, y: v.above(geom.y, 4 * s * k) }, v.hangs);
    leg.x = x;
    if (leg.path) { leg.path.to = Math.max(leg.path.to, (x - geom.x1 - leg.path.from) * leg.dir + 3 * s); leg.path.glow = 1; }
    if (fly?.along(leg, x)) fly.turns();
    if (k >= 1 && !how) v.touched();
  }
  function reaches(v, x) {
    const leg = legs.findLast(l => l.v === v), geom = leg?.base.geom();
    if (leg?.path && geom) { leg.path.to = Math.max(leg.path.to, Math.min(leg.path.to + 0.5 * s, (x - geom.x1 - leg.path.from) * leg.dir)); leg.path.glow = Math.max(0, leg.path.glow - 0.03); }
  }
  // Nobody is left (picked up, called away): it gets light again at once, and the ground is as it was. If she was turning to stone herself, she
  // isn't any more: with whoever it was the mirror and its light have gone.
  async function nobodyLeft() {
    const from = clockNow(), begun = since(from), { k: k0 } = night, { k: l0, glow: g0 } = light, a0 = typeof p.armR === 'number' ? p.armR : 0, r0 = me.rot, own = mine && [mine.level, mine.late];
    for (const q of [...props]) if (q.owner === me && (['stoneBlock', 'splinter'].includes(q.kind) || (q.kind === 'gorgonLight' && q !== light))) props.delete(q);
    for (const path of paths) path.burst(me.x, 140);
    fly?.wakes();
    p.variant = null; p.eyes = 'wide';
    if (mine) mine.cracks = 0;
    await animate(CLEARS, g, t => {
      const left = 1 - t, soon = Math.max(0, 1 - 3 * t);
      night.k = k0 * left * left; light.k = l0 * soon; light.glow = g0 * soon;
      me.rot = lerp(rot0, r0, soon);
      if (a0) p.armR = a0 * left;
      if (finger) finger.long *= 0.8;
      if (own) [mine.level, mine.late] = own.map(k => k * Math.max(0, 1 - 1.4 * t));
      if (fly) { fly.flies(begun + since(from)); fly.alpha = Math.min(fly.alpha, left); }
    });
  }

  // ---------- it doesn't hit ----------
  // It has its hands over its eyes (or only shuts them), and ducks a little away from it.
  function covers(v) {
    const { foe } = v, { arms } = foe.design.body, block = arms?.style === 'block';
    v.poses({ eyes: 'closed', ...(block ? { armL: 2.5, armR: 2.5 } : { armL: 'up', armR: 'up' }) });
    v.sets({ rot: foe.rot + v.side * 0.07 });
    if (arms && arms.style !== 'none' && foe.design.body.eyes?.at) v.hands = handsOver(v);
  }
  // A hand over each of its eyes, in the color of its arms.
  function handsOver(v) {
    const { foe } = v, { arms, eyes } = foe.design.body, w = (eyes.w ?? 2) + 1, h = (eyes.h ?? 1) + 1;
    const hands = { kind: 'stoneHands', owner: me, alpha: 1, drawFront(now) {
      const c = env.ctx, { s } = foe, own = colorOf(arms.hand ?? arms.color ?? '#8A7F78', 0, 0, now, foe.look), color = own[0] === '#' ? blendHex(own.slice(0, 7), '#3A2A20', arms.hand ? 0.08 : 0.2) : own;
      c.fillStyle = color;
      for (const q of eyesOf(foe)) for (let i = 0; i < w; i++) {
        const e = v.hangs ? { x: 2 * foe.x - q.x, y: 2 * (foe.y - foe.jump) - q.y } : q;
        const up = i % 2 ? 1 : 0;                                   // (its fingers)
        c.fillRect(Math.round(e.x + (i - w / 2) * s), Math.round(e.y - (h / 2 + up) * s), s, (h + up) * s);
      }
    } };
    props.add(hands);
    return hands;
  }
  // Only its shadow: on whatever is behind it, larger than it is, or where it stood.
  async function onlyItsShadow() {
    const [v] = victims, { shadow } = v, gone = how === 'away', at = gone ? place : v.at(), size = gone ? at.s : Math.round(at.s * 1.5);
    const wide = half(v.foe), x = gone ? at.x : at.x + v.side * (wide + shadow.half * size + 2 * s), { y } = at, ground = v.ground();
    const stone = stoneBlock(me, shadow.cells, { s: size, x, y, before: '#05080766', down: v.hangs });
    aims({ x: x - v.side * shadow.half * size, y }, { x: x + v.side * shadow.half * size, y: v.above(y, shadow.tall * size) }, v.hangs);
    await meanwhile(480, t => { stone.level = easeInOut(t); reaches(v, at.x + dir * 10 * s); });
    // The light goes out. Got it?
    p.eyes = 'closed'; p.variant = null;
    await meanwhile(220, t => { light.k = 1 - t; light.glow = light.k; });
    p.eyes = 'wide';
    const breaks = clockNow();
    if (!gone) { v.letGo(); v.poses({ eyes: v.side > 0 ? 'right' : 'left' }); }
    falling = true;
    stone.fall({ power: 0.8, lies: 120, ground });
    for (const path of paths) path.burst(x);
    fly?.wakes();
    await meanwhile(440, () => { const t = Math.min(1, since(breaks) / 420); night.k = 1 - easeInOut(t); });
  }

  // It holds up what shines: its shield, or a mirror.
  function mirrors(v) {
    const { foe } = v, { body } = foe.design, d = -v.side;
    if (body.side?.art) v.shape('side', 'side', d);
    v.poses({ eyes: 'closed' });
    v.shine = () => ({ x: v.at().x + d * (half(foe) * 0.7 + foe.s), y: v.high(0.42) });
    if (body.arms?.gripL && body.side?.variants?.noshield) { v.held = itemProp(foe, body.arms.gripL, { ...v.shine(), front: true }); v.held.owner = me; v.poses({ variant: 'noshield' }); }
    else v.held = mirrorOf(me, foe, v.shine);
  }
  function mirrorOf(me, foe, where) {
    const mirror = { kind: 'stoneMirror', owner: me, alpha: 1, drawFront() {
      const { x, y } = where(), { s } = foe, c = env.ctx;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 5; j++) {
        const d = Math.hypot(i, j), rim = d > 2.4 && d < 3.6, color = j > 3 ? (i ? null : '#C08A1C') : rim ? '#F5C842' : d <= 2.4 ? (i + j < -1 ? '#FFFFFF' : i + j > 1 ? '#A9C6CF' : '#E4F1F4') : null;
        if (color) { c.fillStyle = color; c.fillRect(Math.round(x + (i - 0.5) * s), Math.round(y + (j - 0.5) * s), s, s); }
      }
    } };
    props.add(mirror);
    return mirror;
  }
  // The light comes back, and she is the one.
  async function onHerself() {
    const [v] = victims, { foe } = v, heads = snakeHeads(me).map(h => ({ c: (h.x - me.x) / s, r: (h.y - me.y) / s })), HAIR = new Set(['@G', '@g', '@H', '@j', '@Y', '@R']);
    // (Her snakes one after the other, the ones at the back first.)
    const order = heads.map((h, i) => ({ i, c: h.c * dir, r: h.r })).sort((a, b) => a.c - b.c).map(o => o.i);
    const late = (tag, c, r) => {
      if (!HAIR.has(tag) || r > -7) return null;
      let best = 0, least = Infinity;
      heads.forEach((h, i) => { const d = Math.hypot(h.c - c, h.r - r); if (d < least) { least = d; best = i; } });
      return 0.05 + 0.9 * (order.indexOf(best) + 0.9 * (1 - clamp(least / 7, 0, 1))) / heads.length;
    };
    const back = gaze(me, () => [v.shine()]), shineAt = v.shine();
    mine = petrify(me, { owner: me, side: dir, late });
    aims({ x: shineAt.x, y: shineAt.y - 2 * s }, { x: shineAt.x, y: shineAt.y + 2 * s });
    fx.star(shineAt.x, shineAt.y, 520);
    const own = { l: me.x - dir * half(me), r: me.x + dir * half(me) };
    await meanwhile(320, t => { Object.assign(v.held, v.shine()); back.k = easeOut(t); back.to = { a: { x: own.r, y: me.y }, b: { x: own.l, y: lerp(me.y - 2 * s, me.y - 5 * s, t) } }; });
    // ---- oh
    p.eyes = 'wide';
    light.glow = 0; light.k = 0;
    await meanwhile(1500, t => {
      const k = climbed(t);
      mine.level = k;
      back.to = { a: { x: own.r, y: me.y }, b: { x: own.l, y: me.y - Math.min(1, k + 0.1) * tallOf(me) } };
      if (t < 0.34) me.rot = -dir * 0.06 * Math.sin(Math.PI * part(t, 0.1, 0.34)) * (0.7 + 0.3 * Math.sin(t * 90));
      else me.rot = rot0;
      p.armR = t < 0.1 ? 0 : t < 0.55 ? 1 + 0.6 * Math.sin(t * 40) * (1 - t) : lerp(1, 1.9, easeOut(part(t, 0.55, 0.95)));
    });
    // ---- her snakes look at each other, and then there is one less, and one less
    await meanwhile(260, t => { back.k = 1 - t; });
    await meanwhile(1250, t => { mine.late = t; if (t < 0.8 && chance(0.1)) hissOff(me); });
    mine.late = 1;
    v.poses({ eyes: v.side > 0 ? 'left' : 'right' });
    await meanwhile(620);
    // ---- a crack, and it falls off her
    const from = { x: me.x + dir * half(me) * 0.6, y: me.y - 1.5 * s };
    mine.crackAt(from.x, from.y);
    tick(me, from.x, from.y);
    await meanwhile(360, t => { mine.cracks = 0.5 * easeOut(t); });
    await meanwhile(200);
    const geom = baseUnder(me).geom();
    falling = true;
    mine.fall({ edges: geom ? [geom.x1, geom.x2] : undefined });
    for (const path of paths) path.burst(me.x);
    fly?.wakes();
    dustWave(me, me.x, me.y, s, geom ? [geom.x1, geom.x2] : [0, env.W]);
    strike.back?.(me);
    turns('squash', 'front');
    Object.assign(p, { variant: null, eyes: 'closed', armR: 'side' });
    night.falls(me.x, me.y);
    await meanwhile(950, t => { me.rot = 0.06 * Math.sin(t * 9) * (1 - t); if (t > 0.5) p.eyes = 'wide'; });
  }
}

// Somebody's shadow: its squares, with how wide (half of it) and how high it is, in its pixels. (Of one that hangs: as it hangs.)
function shadowOf(foe) {
  const rig = rigOf(foe, clockNow()), cells = new Map(), over = foe.anchor?.rest === 'hang';
  for (const [c, r] of rig.px) cells.set(c * 4096 + r, over ? [-1 - c, -1 - r, 0.45] : [c, r, 0.45]);
  const list = [...cells.values()];
  return { cells: list, half: Math.max(...list.map(([c]) => Math.abs(c + 0.5))) + 0.5, tall: 1 + Math.max(0, ...list.map(([, r]) => (over ? r : -r))) };
}

// A butterfly that happens to come by, where there is room for it between her and the first of them: flies(ms) since it came, turns() as the light is there, and wakes()
// when the stone falls off it again.
function comesBy(me, leg) {
  const s = me.s, geom = leg?.base.geom();
  if (!leg || leg.base.id !== baseUnder(me).id || leg.long < 30) return null;
  const b = butterfly(me, pick(WINGS)), x = leg.from + leg.dir * clamp(leg.long * 0.42, 12, 40) * s, y = geom.y - 13 * s, x0 = x + leg.dir * 34 * s, y0 = y - 26 * s;
  let fell = null, woke = null;
  return Object.assign(b, { x: x0, y: y0, alpha: 0,
    along: (at, now) => at === leg && !fell && (now - x) * leg.dir > -4 * s,
    flies(ms) {
      const now = clockNow();
      if (woke !== null) {
        const t = Math.min(1, (now - woke.at) / 1500);
        b.x = woke.x - leg.dir * 30 * s * t + Math.sin(t * 11) * 2 * s; b.y = woke.y - 40 * s * easeInOut(t) + Math.sin(t * 15) * 2 * s; b.alpha = clamp((1 - t) * 4, 0, 1);
      } else if (fell) {
        // Tock. It bounces once and lies there.
        const t = (now - fell.at) / 300, k = clamp(t - 1, 0, 0.5) * 2;
        b.x = fell.x + leg.dir * s * Math.min(1.5, t); b.y = Math.min(geom.y - 2 * s, lerp(fell.y, geom.y - 2 * s, Math.min(1, t) ** 2)) - (t > 1 ? 4 * 2.5 * s * k * (1 - k) : 0);
        if (t >= 1 && !fell.down) { fell.down = true; fx.burst(b.x, geom.y - s, s, CHIPS, 6, 6, 20, 300); }
      } else {
        const t = Math.min(1, ms / (RISE + 0.3 * SWEEP)), k = easeOut(t);
        b.x = lerp(x0, x, k) + Math.sin(ms / 190) * 2 * s; b.y = lerp(y0, y, k) + Math.sin(ms / 130) * 1.6 * s; b.alpha = Math.min(1, ms / 250);
      }
    },
    turns() { fell = { at: clockNow(), x: b.x, y: b.y }; b.stone = true; },
    wakes() { if (!fell || woke) return; woke = { at: clockNow() + 120, x: b.x, y: b.y }; b.stone = false; fx.burst(b.x, b.y, s, CHIPS, 8, 8, 20, 360); },
  });
}

export default {
  label: 'Still life',
  ultra: stonestill,
  // The light comes along the ground from her, and stops at the empty place: behind that is out of it, or straight up over it.
  clear: (me, foe) => [{ side: dirTo(me, foe) }, { side: 0, over: 16 * me.s, after: 420 }, { side: -dirTo(me, foe), over: 16 * me.s, after: 420 }],
};
