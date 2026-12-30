// Spears as tall as the sky, for the wrath of Ares: each comes out of the clouds over a foe and down into the ground, through
// whatever is between. Fire bursts up around it and races along the ground both ways, slabs of rock break out of the ground, and in
// the end it burns away to embers. Not an ability itself: wrath.js says when what happens. They wear the outfit of the one they
// belong to, and their size goes by the screen's.

import { clockNow } from '../clock.js';
import { env, density, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit, bounds } from '../pixels.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';
import { slam } from './warleap.js';
import { lastSeen, room } from './miss.js';

const LEAN = 0.16;                     // how far the great spears lean toward where it hovers (radians)
const FASTER = 1.7;                    // how much faster it all is over around one that hits nobody
export const ASH = ['#2A2226', '#3D3337', '#54484C', '#76686C'];   // clouds of ash and smoke, dark to light
const STONE = ['#54484C', '#6E5F51', '#8C7B6B', '#A89584'];

export const bell = v => Math.exp(-v * v);
// Something small that flies: from (x, y), vx and vy of its pixels a second, for about `life` ms, about `size` big, in one of the colors.
export const bit = (s, x, y, vx, vy, life, size, colors, more) => fx.emit({ kind: 'square', x, y, vx: vx * s, vy: vy * s, life: rand(0.7, 1.25) * life, size: rand(0.7, 1.3) * size, color: pick(colors), shrink: true, fade: 1, ...more });

// How big it all is on this screen, in squares of u screen pixels: `rows` of them from the ground to the top of the screen. The blade is
// `blade` long and `half` wide to either side, and `sunk` of it goes into the ground. With `many` foes they are slimmer, and break less.
function measure(u, many) {
  const rows = floorY() / u, blade = Math.round(clamp(rows * 0.36, 12, 44) * (many ? 0.85 : 1));
  return { u, rows, many, blade, half: Math.max(3, Math.round(blade * (many ? 0.2 : 0.24))), sunk: Math.round(blade * 0.3) };
}

// A drawing kept on a canvas of its own, its squares u screen pixels big: made once and then only placed, its (0, 0) at (x, y),
// turned `angle` around it (`flip`: mirrored). wipe(c, r) takes a square out of it.
const MOST = 3e6;                      // pixels a canvas has at most, however large and sharp the screen
function kept(px, u) {
  const b = bounds(px), w = b.c1 - b.c0 + 1, h = b.r1 - b.r0 + 1, n = Math.max(1, Math.floor(Math.min(u * density(), Math.sqrt(MOST / (w * h)))));   // (n: a square on it, in whole pixels, so none shows a seam)
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = w * n; canvas.height = h * n;
  blit(px, -b.c0 * n, -b.r0 * n, n, 0, null, null, ctx);
  return { px, tall: h * u, wipe: (c, r) => ctx.clearRect((c - b.c0) * n, (r - b.r0) * n, n, n), draw(x, y, angle, flip) {
    const to = env.ctx;
    to.save(); to.translate(x, y); to.rotate(angle);
    if (flip) to.scale(-1, 1);
    to.imageSmoothingEnabled = true;
    to.drawImage(canvas, (b.c0 - 0.5) * u, (b.r0 - 0.5) * u, w * u, h * u);
    to.restore();
  } };
}

// A great spear pointing down, its point at (0, 0): a broad blade of bronze with a burning edge and ridge, wings of gold where it
// ends, red horsehair like its crest's streaming up from there, and a shaft of dark bronze, embers glowing in it, with gold rings,
// that goes on out of the top of the screen.
const PLAIN = { H: '#FFF1C1', h: '#F3C66B', B: '#D99A3F', b: '#A8692A', d: '#6E3F1A', R: '#D12A2A', r: '#931A22', P: '#FF6B57', G: '#FFD54A', g: '#C98A12' };
function greatSpear(me, fire, { rows, blade, half, sunk }) {
  const of = Object.fromEntries(Object.entries(PLAIN).map(([k, plain]) => [k, letterColor(me, k) || plain])), px = [];
  const thick = Math.max(1, Math.round(half * 0.36)), long = Math.ceil(rows / Math.cos(LEAN)) + sunk + 4, wide = 0.74 * blade, hair = Math.round(blade * 0.8);
  const row = (q, side, color) => { for (let c = -side; c <= side; c++) { const it = color(c, Math.abs(c)); if (it) px.push([c, -q, of[it] ?? it]); } };
  const shaft = (c, q) => { const h = hash(c, q, 9); return c === -thick ? 'h' : c === thick ? 'd' : h < 0.1 ? fire[2] : h < 0.24 ? fire[3] : c < 0 ? 'B' : 'b'; };
  for (let q = 0; q < long; q++) {
    const up = q - blade - 4;
    if (q < blade) {                                               // the blade: straight and broad up to its shoulders, the light from the left
      const side = Math.round(q < wide ? half * (q / wide) ** 0.9 : lerp(half, thick, Math.min(1, (q - wide) / (blade - wide) * 1.25)));
      row(q, side, (c, d) => (d === side ? fire[q % 5 ? 2 : 1] : !d ? fire[q % 7 < 5 ? 0 : 1] : d === 1 ? 'H' : d < side / 2 ? (c < 0 ? 'h' : 'B') : c < 0 ? 'B' : 'b'));
    } else if (up < 0) row(q, up === -4 ? thick + 1 : up === -1 ? half + 1 : half, (c, d) => (up === -1 && d < half && d > thick ? null : up === -3 || d > half ? 'g' : c < 0 ? 'H' : 'G'));
    else row(q, Math.max(thick + 1, Math.round(lerp(thick, half + 1, Math.sqrt(Math.min(1, up / hair * 2))))), (c, d) => {
      const strand = up / hair / (0.4 + 0.6 * hash(c, 3, 7));      // how far along the hair of this column it is (past its end: over 1)
      if (strand < 1 && (d > thick || up < hair * 0.3)) return strand > 0.8 ? 'P' : strand < 0.3 || hash(c, 1, 5) < 0.3 ? 'r' : 'R';
      return up > hair && up % 13 < 2 && d <= thick + 1 ? (up % 13 ? 'g' : 'G') : d > thick ? null : shaft(c, q);
    });
  }
  return px;
}

// A slab of rock broken out of the ground, its foot at (0, 0), `h` high: a light face and a dark one that meet in an edge, still glowing
// at its foot and along that edge.
function slab(h, fire) {
  const px = [], w = Math.max(3, Math.round(h * 0.62)), peak = 0.32;
  for (let q = h - 1; q >= 0; q--) for (let c = 0; c < w; c++) {
    const v = c / (w - 1), k = q / h, top = h * (v < peak ? 0.6 + 0.4 * v / peak : 1 - 0.7 * (v - peak) / (1 - peak)) - hash(c >> 1, w, 4), edge = Math.round((peak + 0.2 * (1 - k)) * (w - 1));
    if (q < top) px.push([c - (w >> 1), -q, k < 0.2 ? fire[k < 0.1 ? 2 : 3] : c === edge && k < 0.6 ? fire[k < 0.4 ? 3 : 4] : c < edge ? STONE[q >= top - 1 || !c ? 3 : 2] : STONE[c === w - 1 || hash(c, q, 6) < 0.12 ? 0 : 1]]);
  }
  return px;
}
// Where they stand to either side of a spear: [how far off (on a screen of 90 rows), which of the three, how far it leans away].
const SLABS = [[12, 0, 0.2], [24, 1, 0.44], [18, 2, 0.05], [33, 2, 0.68]];

// Tongues of fire standing on the ground at (x, y), out to `n` squares of u to either side, high(c) of them high and `wide` across:
// white-hot at the root, deep red at the tip. They sway from one height to the next: as tall as the screen, they'd flash if they jumped.
const BANDS = [0.14, 0.36, 0.62, 0.85, 1], SWAYS = 240;           // (ms from one height to the next)
function tongues(x, y, u, n, high, fire, now, wide = 1) {
  const ctx = env.ctx, beat = Math.floor(now / SWAYS), on = easeInOut(now / SWAYS - beat), to = (c, a, b, k) => { ctx.fillStyle = fire[k]; ctx.fillRect(Math.round(x + (c - wide / 2) * u), y - b * u, u * wide, (b - a) * u); };
  for (let c = -Math.ceil(n / wide) * wide; c <= n; c += wide) if (x + (c + wide) * u > 0 && x + (c - wide) * u < env.W) {
    const h = high(c, Math.abs(c)) * (0.86 + 0.14 * Math.sin(c * 0.9 + now / 150) + 0.34 * (lerp(hash(c, beat, 3), hash(c, beat + 1, 3), on) - 0.5));
    let from = 0;
    BANDS.forEach((part, k) => { const end = Math.round(h * part); if (end > from) { to(c, from, end, k); from = end; } });
    if (from > 3 && hash(c, beat, 5) < 0.3) to(c, from + 1, from + 2, 2);     // a lick that has come off
  }
}

// The great spear for one foe (`seen`, foe(): where that one is, lastSeen in miss.js): `k` (0..1) how far the clouds have torn open over it, `peek` how far its point is out of them, `fall`
// how far it has fallen, `sink` how far the rocks are back in the ground. It goes through where the foe stands and on down to the
// bottom of the screen. `made`: the drawings all of them share. `reach`: how far the fire races along the ground.
// misses(place): its foe is gone, and it goes down on the empty place (emptyPlace in miss.js).
function greatBlow(me, seen, fire, size, made, reach) {
  const { u, rows, blade, half, sunk, many } = size, s = me.s;
  const blow = { kind: 'greatSpear', owner: me, alpha: 1, k: 0, peek: 0, fall: 0, sink: 0, struck: false, missed: false, landed: null, foe: seen, x: seen().x, angle: 0, floor: floorY() };
  const age = now => (blow.landed === null ? -1 : (now - blow.landed) * (blow.missed ? FASTER : 1)), whole = () => blow.floor / Math.cos(blow.angle);   // (from the ground to the top of the screen, along it)
  // Where it will be: leaning toward where Ares hovers, unless its end or its point would be off the screen then.
  const aim = () => {
    const foe = blow.foe(), side = Math.sign(me.x - foe.x) || -me.face, floor = blow.floor = floorY();
    const slant = Math.tan(side * LEAN), x = foe.x - Math.max(0, floor - foe.y) * slant, end = x + floor * slant;
    const leans = Math.min(x, end) > half * u && Math.max(x, end) < env.W - half * u;
    blow.x = leans ? x : foe.x; blow.angle = leans ? Math.atan(slant) : 0;
  };
  // How far its point is from the ground, along itself, and a place on it so far up. (Before it falls, the point waits over the foe's
  // head, however high up that one is.)
  const waits = () => { const { y, s, shape } = blow.foe(); return clamp((blow.floor - y + (shape.bh + shape.leg + 2) * s) / Math.cos(blow.angle), whole() - 0.62 * blade * u, whole() + u); };
  const left = () => {
    if (!blow.fall) blow.out = waits();
    const out = blow.out ?? waits();
    return blow.fall ? lerp(out, -sunk * u, blow.fall ** 2) : lerp(whole() + u, out, blow.peek);
  };
  blow.at = q => ({ x: blow.x + Math.sin(blow.angle) * q, y: blow.floor - Math.cos(blow.angle) * q });
  blow.point = () => blow.at(left());
  blow.passed = () => blow.point().y >= blow.foe().y || blow.fall >= 1;
  blow.misses = place => { blow.foe = lastSeen(place); blow.missed = true; reach = Math.min(reach, room() / u); };
  // The fire that bursts up as it lands: a pillar, and a crown thrown outward, that fall back again.
  const burst = now => {
    const t = age(now), up = Math.min(1, t / 130), falls = (from, ms) => up * rows * Math.min(1, Math.exp((from - t) / ms));
    const pillar = falls(400, 260) * 0.8, crown = falls(340, 300) * (many ? 0.7 : 1), out = rows * (0.07 + 0.19 * easeOut(Math.min(1, t / 420))), rest = 5 * up * clamp((1700 - t) / 900, 0, 1);
    tongues(blow.x, blow.floor, u, Math.ceil(rows * 0.44), (c, d) => pillar * bell(d / half / 0.85) + crown * (0.42 * bell((d - out) / rows / 0.07) + 0.3 * bell(d / rows / 0.14)) + rest * bell(d / rows / 0.2), fire, now, many ? 2 : 1);
  };
  // The light that falls on the foe, narrower and narrower (not drawn by itself: it belongs behind the clouds).
  blow.light = a => {
    const ctx = env.ctx;
    if (blow.fall) return;
    aim();
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, blow.floor + 1e5); ctx.clip();
    ctx.translate(blow.x, blow.floor); ctx.rotate(blow.angle); ctx.fillStyle = fire[1];
    for (const wide of [3.6, 2.7, 1.9, 1.2]) { const w = (2 * half + 1) * u * wide * (1 - blow.k / 2); ctx.globalAlpha = a * 0.075 * blow.k; ctx.fillRect(-w / 2, -whole() - 9 * u, w, whole() + 18 * u); }
    ctx.restore();
  };
  blow.draw = now => {
    const t = age(now), ctx = env.ctx, a = ctx.globalAlpha;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, blow.floor + 1e5); ctx.clip();   // (what is in the ground doesn't show)
    if (t >= 0) SLABS.slice(0, blow.missed ? 1 : many ? 2 : 4).forEach(([off, which, tilt], i) => {
      const it = made.slabs[which], out = easeOut(clamp((t - 30 - i * 40) / 140, 0, 1)) * (1 - blow.sink ** 2);
      if (out > 0) for (const side of [-1, 1]) it.draw(blow.x + side * (half / 2 + off * rows / 90) * u, blow.floor + 2 * u + (1 - out) * it.tall * 1.1, side * tilt, side < 0);
    });
    if (blow.peek > 0) { const { x, y } = blow.at(left()); made.spear.draw(x, y, blow.angle + (t < 0 ? 0 : 0.016 * Math.sin(t / 36) * Math.exp(-t / 300))); }
    ctx.restore();
    if (t >= 300 && t < 1700) burst(now);                          // (behind the foe by now: it's to be seen going down)
    if (blow.k > 0) {
      ctx.globalAlpha = a * Math.min(1, blow.k * 1.5);
      made.gate(blow.at(whole()).x, now, blow.k);
      ctx.globalAlpha = a;
    }
  };
  blow.drawFront = now => {
    const t = age(now), far = reach * t / 620;
    if (t < 0) return;
    if (far < reach) tongues(blow.x, blow.floor, u, Math.ceil(far) + 3, (c, d) => rows * 0.17 * (1 - 0.6 * far / reach) * Math.exp(d > far ? (far - d) / 1.2 : (d - far) / 6), fire, now, many ? 2 : 1);   // the wave along the ground
    if (t < 300) burst(now);                                       // (over the wave: their fires would flicker in each other)
  };
  // It has landed: the ground shakes and breaks, rocks and sparks fly.
  blow.land = () => {
    const { x, floor } = blow, foe = blow.foe(), n = many || blow.missed ? 8 : 24, far = floor / s;
    blow.landed = clockNow();
    slam(me, x, floor, blow.missed ? 0.5 : many ? 1.1 : 1.45, true);
    if (blow.struck && floor - foe.y > 3 * u) slam(me, foe.x, foe.y, blow.missed ? 0.5 : 1, true);    // (and what the foe stands on, further up)
    for (let i = 0; i < n; i++) {
      bit(s, x + rand(-half, half) * u, floor - s, rand(-0.45, 0.45) * far, -rand(0.5, 1.5) * far, 1250, 3.4, STONE, { g: 2.2 * far * s, shrink: false });
      bit(s, x + rand(-half, half) * u, floor - rand(0, 10) * u, rand(-0.5, 0.5) * far, -rand(0.2, 0.9) * far, 900, 1.8, fire.slice(0, 3), { g: 0.9 * far * s });
      if (i % 4 === 0) fx.star(x + rand(-0.3, 0.3) * rows * u, floor - rand(0.08, 0.6) * rows * u, rand(500, 900), { color: fire[1], unit: Math.max(1, Math.round(s)) });
    }
  };
  // While it stands there: smoke off the ground and sparks off the shaft.
  blow.smolder = k => {
    const { x, y } = blow.at(rand(0, 1) * whole());
    if (Math.random() < 0.5 * k) bit(s, blow.x + rand(-0.2, 0.2) * rows * u, blow.floor - rand(0, 4) * u, rand(-3, 3), -rand(14, 34), 1050, 2.8, ASH, { shrink: false, fade: 0.55 });
    if (Math.random() < 0.8 * k) bit(s, x + rand(-2, 2) * u, y, rand(-4, 4), -rand(10, 34), 650, 1.7, fire.slice(0, 4));
  };
  props.add(blow);
  return blow;
}

// A spear for each of the foes (all: where each of them is, lastSeen in miss.js), their squares u screen pixels big. gate(x, now, k): draws the clouds one comes out of, k of the way
// torn open. Returns { blows: one for each foe, as greatBlow says, half: how wide a blade is to either side, in squares, burn(part):
// burns them away, from the end down, so far (0..1) }.
export function skySpears(me, all, { fire, u, many, gate }) {
  const size = measure(u, many), { rows, half, sunk } = size;
  const spear = kept(greatSpear(me, fire, size), u), slabs = [0.23, 0.15, 0.085].map(k => kept(slab(Math.max(4, Math.round(rows * k * (many ? 0.65 : 1))), fire), u));
  const blows = all.map(seen => greatBlow(me, seen, fire, size, { spear, slabs, gate }, env.W / u / (many ? 4 : 1.6)));
  const n = spear.px.length, goes = spear.px.map(([c, r], i) => [c, r, 0.8 * (1 - i / n) + 0.2 * hash(c, r, 2)]).sort((a, b) => a[2] - b[2]);
  let gone = 0;
  return { blows, half, burn(part) {
    for (; gone < n && goes[gone][2] <= part; gone++) {
      const [c, r] = goes[gone];
      spear.wipe(c, r);
      if (-r > sunk && gone % (many ? 40 : 9) === 0) for (const blow of blows) { const q = blow.at((-r - sunk) * u); bit(me.s, q.x + c * u, q.y, rand(-6, 6), -rand(4, 22), 600, 1.2, fire.slice(0, 4)); }
    }
  } };
}
