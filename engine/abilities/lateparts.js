// What the White Rabbit's moves share (hurry, bylate, downwell, fallin, herald, eatme, umbrellanap): his watch, held up so that everybody
// can read it, the hole in the ground, the well under it with the shelves on its walls, his umbrella, and how he runs. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { handPoint, onScreen, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { ceiling, FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { blit, linePx, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { timeNow, MINUTE } from './clockhands.js';
import { drawTurned, shove } from './weapons.js';
import { drawCopy } from './superposition.js';
import { turnedAbout } from './whaleparts.js';

export const DUST = ['#E9E2D8', '#D8CFC2'];
const SOIL = ['#84583A', '#6B452B', '#9A6B47'], GRASS = ['#6DBB4A', '#4E9A3A', '#8FD86A'];

// As he stands when a move is over or cut short.
export function composed(me) {
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0, sink: 0, alpha: 1 });
  Object.assign(me.pose, { variant: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', grip: null, stride: 0 });
  setShape(me, 'normal', 'front');
}

// ---------- the watch ----------
const R = 6;                     // from the middle of its face to its rim, his pixels
// What it says, as a watch without a word for morning or evening does: 2:05.
export function timeOf(me) {
  const d = new Date(timeNow(me));
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
}
// The watch, large: at() is the middle of its face on screen, `k` how large it is (0 put away, to 1), `tilt` how it is turned. The time on it
// is right. Its chain goes to his hand.
export function bigWatch(me, at) {
  const o = { kind: 'bigwatch', owner: me, at, k: 0, tilt: 0, alpha: 1 };
  o.drawFront = now => {
    if (o.k <= 0) return;
    const { x, y } = o.at(), { s } = me, { ctx } = env, r = Math.max(1, Math.round(R * o.k)), px = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j);
      if (d <= r + 0.35) px.push([i, j, d > r - 0.75 ? (i + j > 1 ? '@g' : '@G') : '@L']);
    }
    px.push([-1, -r - 1, '@G'], [0, -r - 1, '@G'], [1, -r - 1, '@g'], [0, -r - 2, '@g']);
    if (r === R) {
      for (const [i, j] of [[0, 1 - r], [r - 1, 0], [0, r - 1], [1 - r, 0]]) px.push([i - Math.sign(i), j - Math.sign(j), '@w']);
      const t = new Date(timeNow(me)), min = (t.getMinutes() * MINUTE + t.getSeconds() * 1000) / (60 * MINUTE), hour = ((t.getHours() % 12) + min) / 12;
      for (const [part, long] of [[hour, 2.4], [min, 4]]) { const a = part * 2 * Math.PI; px.push(...linePx(0, 0, Math.round(Math.sin(a) * long), Math.round(-Math.cos(a) * long), '@K')); }
    }
    // (The chain, from his hand to the crown.)
    const hand = handPoint(me, x < me.x ? 'L' : 'R'), up = (r + 2) * s, end = { x: x + Math.sin(o.tilt) * up, y: y - Math.cos(o.tilt) * up }, n = Math.ceil(Math.hypot(hand.x - end.x, hand.y - end.y) / (2 * s));
    ctx.fillStyle = me.look.color('@g', 0, 0, now);
    for (let k = 0; k <= n; k++) { const t = k / Math.max(1, n); ctx.fillRect(Math.round(lerp(end.x, hand.x, t) - s / 2), Math.round(lerp(end.y, hand.y, t) + 5 * s * t * (1 - t) - s / 2), s, s); }
    drawTurned(px, x, y, s, o.tilt, me.look, now);
  };
  props.add(o);
  return o;
}
// Which side of him has room for it, and where it is there.
export function besideHim(me, room = 17) {
  const side = me.x + room * me.s < env.W || me.x < env.W / 2 ? 1 : -1;
  return { side, at: () => ({ x: me.x + side * 11 * me.s, y: Math.max((R + 3) * me.s, me.y - me.jump - 11 * me.s) }) };
}

// ---------- running ----------
// He runs along what he stands on, to x: ears back, his coat tails behind him, and dust. Then he has to stop.
export async function dash(g, to, { speed = 58, skid = true } = {}) {
  const me = g.me, p = me.pose, { s } = me, dir = Math.sign(to - me.x) || me.face || 1, far = Math.abs(to - me.x) / s;
  if (far < 1) return;
  let last = me.x, puffs = 0;
  setShape(me, 'side', 'side', dir);
  await wait(70, g);
  try {
    Object.assign(p, { variant: 'run', legs: 'walk', eyes: 'wide' });
    await shove(g, to, clamp(far / speed, 0.16, 1.5) * 1000, t => t, () => {
      p.stride = (p.stride || 0) + Math.abs(me.x - last) / (1.5 * s); last = me.x;
      me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * 1.3 * s); me.rot = dir * 0.12;
      if (clockNow() > puffs) { puffs = clockNow() + 70; fx.emit({ kind: 'square', x: me.x - dir * 5 * s, y: me.y - 0.5 * s, vx: -dir * rand(3, 8) * s, vy: -rand(2, 6) * s, life: rand(220, 380), size: rand(0.7, 1.3), color: pick(DUST), shrink: true, fade: 0.9 }); }
    });
    Object.assign(p, { variant: null, legs: 'stand' }); me.bob = 0;
    if (skid) { fx.burst(me.x + dir * 4 * s, me.y, s, DUST, 6, 9, 0, 300); await animate(200, g, t => { me.rot = -dir * 0.2 * (1 - t); }); }
  } finally {
    Object.assign(me, { bob: 0, rot: 0 });
    Object.assign(p, { legs: 'stand', stride: 0 });
    if (p.variant === 'run') p.variant = null;
  }
}
// How far he can run on his surface, to `dir`: that place, `most` of his pixels away or less, or null where it isn't worth it.
export function runTo(me, dir, { most = 40, least = 12 } = {}) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), half = 9 * me.s;
  if (!q || q.at) return null;
  const [lo, hi] = onScreen(me, me.s, q.x1 + half, (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - half), x = clamp(me.x + dir * most * me.s, lo, hi);
  return (x - me.x) * dir >= least * me.s ? x : null;
}
// Up go his ears.
export async function gasps(g, ms = 260) {
  const me = g.me, p = me.pose;
  Object.assign(p, { variant: 'gasp', eyes: 'wide' });
  pulse(me, 'stretch');
  await animate(ms, g, t => { me.jump = 12 * me.s * t * (1 - t); });
  me.jump = 0;
}

// ---------- the hole ----------
const WIDE = 7;                  // half of it, his pixels
// A hole in the ground at at() ({ x, y } on screen), `open` 0 to 1.
export function holeProp(me, at) {
  const o = { kind: 'latehole', owner: me, open: 0, alpha: 1 }, seed = Math.floor(rand(0, 999));
  const cell = (c, r, color) => { const q = at(), { s } = me; env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(q.x) + c * s, Math.round(q.y) + r * s, s, s); };
  const width = () => Math.round(WIDE * o.open), soil = (c, r) => SOIL[Math.floor(hash(c, r, seed) * 3)];
  o.draw = () => { const w = width(); for (let c = -w; c < w; c++) cell(c, -2, Math.abs(c + 0.5) > w - 1.5 ? soil(c, 2) : '#21150F'); };
  o.drawFront = () => {
    const w = width();
    if (w < 1) return;
    for (let c = -w - 1; c <= w; c++) cell(c, -1, soil(c, 1));
    for (const [c, n] of [[-w - 2, 1], [-w - 1, 2], [w, 3], [w + 1, 1]]) for (let k = 1; k <= Math.round(n * o.open); k++) cell(c, -k, GRASS[(c + k + 30) % 3]);
  };
  props.add(o);
  return o;
}
export const holeTo = (g, o, open, ms) => { const a = o.open; return animate(ms, g, t => { o.open = lerp(a, open, easeInOut(t)); }); };
// He walks on air for a moment, as one does who has no time to look. Then he does look, and there is nothing under him.
export async function dropsIn(g) {
  const me = g.me, p = me.pose, { s } = me;
  Object.assign(p, { legs: 'spread', eyes: 'center' }); me.jump = s;
  await wait(320, g);
  p.eyes = 'down'; await wait(340, g);
  Object.assign(p, { variant: 'gasp', eyes: 'wide', armL: 'up' }); await wait(300, g);
  const j = me.jump;
  await animate(230, g, t => { me.jump = j * (1 - t); me.sink = t * t; });
  Object.assign(me, { jump: 0, sink: 1 });
}

// ---------- the well ----------
export const HALF = 11, HIGH = 36, LEAST = 25;     // half its width, how much of it one sees, and the least that is worth it (his pixels)
const DARK = '#2B1D18', DEEP = '#231610', WOOD = ['#B98A52', '#8E6539'], ROUND = [4, 2, 1];
const EVERY = 15;                // from one shelf to the next
const JAR = sprite(`
LLL
OYO
OYO
OOO`, { L: '#F3EAD3', O: '#E98A2B', Y: '#FFC765' }, -1, -4);
const THINGS = [
  sprite(`
..bbo
rrbbo
rGbGo
rrbbo`, { r: '#B24A3C', b: '#3F6B9A', o: '#6C8F4E', G: '#E8C25A' }, 0, -4),
  sprite(`
WWW.
WTWW
WWWW
.WW.`, { W: '#F3EAD3', T: '#7FA8C9' }, 0, -4),
  sprite(`
.Y.
.W.
.W.
gGg`, { Y: '#FFD866', W: '#F3EAD3', G: '#E0A32E', g: '#A87320' }, 1, -4),
  sprite(`
bb.r.
bbrrr
GbrGr
bb.rr`, { r: '#7A5AA0', b: '#4E8B7E', G: '#E8C25A' }, 0, -4),
];
// A map on a peg, with nothing under it.
const MAP = sprite(`
...n...
bbbbbbb
bSSLSSb
bSLLLSb
bSSLSSb
bbbbbbb`, { n: '#C9C4B8', b: '#8E6539', S: '#8FC1CF', L: '#9DBB73' }, -3, -3);
const LEAVES = ['#C8742E', '#A85524', '#DB9A3C', '#8E6B2E'];

// How high one can be at a place ({ x, y } on screen) on `ledge`: as high as there is room, or 0.
export function roomFor(me, at, ledge) {
  const up = Math.floor((at.y - (ceiling() ?? 0)) / me.s) - 1, room = ledge?.geom()?.room;
  const high = Math.min(HIGH, up, room == null ? HIGH : Math.floor(room / me.s));
  return high >= LEAST ? high : 0;
}
// The well, cut open so that one sees into it, standing on the ground at at(): `open` how much of it (0 to 1, from the ground), `run` how far one
// has fallen past its walls (his pixels), `heap` how much of the heap of dry leaves at the bottom is there (0 to 1). In it: `falling`, a list of
// { who, c, r (its middle, from the middle of the top), rot, pose, brolly (an umbrella over it) }, and `jar`: { n: on which shelf } or { c, r }.
export function wellProp(me, at, high = HIGH) {
  const o = { kind: 'well', owner: me, at, high, open: 0, run: 0, heap: 0, alpha: 1, falling: [], jar: null, bare: [] };
  o.draw = now => {
    const q = o.at(), { s } = me, { ctx } = env, H = Math.round(high * o.open);
    if (!q || H < 2) return;
    const x0 = Math.round(q.x), y0 = Math.round(q.y) - H * s, run = Math.round(o.run);
    const inset = r => (r < 3 ? ROUND[r] : 0), box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x0 + c * s, y0 + r * s, w * s, h * s); };
    for (let r = 0; r < H; r++) for (const side of [-1, 1]) {
      const wide = 1 + (hash(r + run, side, 5) < 0.45 ? 1 : 0) + (r < 2 ? 2 : 0), from = HALF - inset(r);
      for (let k = 0; k < wide; k++) box(side > 0 ? from - 1 - k : k - from, r, 1, 1, SOIL[Math.floor(hash(r + run, k, side) * 3)]);
    }
    ctx.save();
    ctx.beginPath();
    for (let r = 1; r < H; r++) { const w = HALF - inset(r) - 1; ctx.rect(x0 - w * s, y0 + r * s, 2 * w * s, s); }
    ctx.clip();
    box(-HALF, 0, 2 * HALF, H, DARK);
    // The stones of the wall behind, farther away, so they go by more slowly.
    const slow = Math.round(o.run * 0.6);
    for (let r = 0; r < H; r++) if ((r + slow) % 4 === 0) for (let c = -HALF; c < HALF; c++) if (hash(c, (r + slow) >> 2, 3) < 0.35) box(c, r, 1, 1, DEEP);
    for (let n = Math.floor(run / EVERY); n * EVERY - run < H + 5; n++) {
      const r = n * EVERY - run, side = n % 2 ? 1 : -1, shelf = side > 0 ? 1 : 1 - HALF;
      if (n % 4 === 2 && !o.bare.includes(n)) { blit(MAP, x0 + (side * 5 - 1) * s, y0 + r * s, s, now, null); continue; }
      box(shelf, r, HALF - 2, 1, WOOD[0]); box(shelf, r + 1, HALF - 2, 1, WOOD[1]);
      if (o.bare.includes(n)) continue;
      blit(THINGS[Math.floor(hash(n, 9, 2) * THINGS.length)], x0 + shelf * s, y0 + r * s, s, now, null);
      blit(hash(n, 4, 4) < 0.6 ? JAR : THINGS[2], x0 + (shelf + 6) * s, y0 + r * s, s, now, null);
    }
    const { jar } = o;
    if (jar) { const q = jar.n === undefined ? jar : shelfOf(o, jar.n); blit(JAR, x0 + Math.round(q.c) * s, y0 + Math.round(q.r) * s, s, now, null); }
    for (const f of o.falling) {
      const F = f.who, size = f.s ?? F.s, tall = (F.shape.bh + F.shape.leg) * size;
      turnedAbout(x0 + f.c * s, y0 + f.r * s, Math.max(tall / 2 + 12 * size, 22 * s), f.rot || 0, (x, y) => {
        if (f.brolly) drawTurned(BROLLY, x - 4 * s, y + tall / 2 - 8 * s, s, 0.16, me.look, now);
        drawCopy(F, now, { x, y: y + Math.round(tall / 2), s: size, pose: f.pose });
      });
    }
    const heap = Math.round(5 * o.heap);
    for (let r = 0; r < heap; r++) for (let c = -HALF; c < HALF; c++) if (Math.abs(c + 0.5) < HALF - r * 1.6 && hash(c, r, 6) < 0.92) box(c, H - heap + (4 - r) - (5 - heap), 1, 1, LEAVES[Math.floor(hash(c, r, 8) * 4)]);
    ctx.restore();
  };
  props.add(o);
  return o;
}
// Where the jar stands on shelf n, as things in the well are placed; and how far down one has fallen when that shelf is at row r.
export const shelfOf = (o, n) => ({ c: (n % 2 ? 1 : -1) * 6, r: n * EVERY - Math.round(o.run) });
export const pastShelf = (n, r) => n * EVERY - r;
// How large somebody is drawn in there: as they are, or as large as fits.
export function sizeIn(me, F) {
  const wide = (2 * HALF - 4) * me.s / F.shape.bw, tall = (HIGH - 16) * me.s / (F.shape.bh + F.shape.leg);
  return Math.max(1, Math.min(F.s, Math.floor(Math.min(wide, tall))));
}
export const wellTo = (g, o, open, ms) => { const a = o.open; return animate(ms, g, t => { o.open = lerp(a, open, open > a ? easeOut(t) : t * t); }); };
// Dry leaves fly up where somebody lands on them.
export function leavesUp(me, x, y, n = 12) {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-7, 7) * me.s, y: y - rand(0, 2) * me.s, vx: rand(-13, 13) * me.s, vy: -rand(8, 26) * me.s, g: 46 * me.s, life: rand(520, 950), size: rand(0.8, 1.4), color: pick(LEAVES), fade: 0.9 });
}

// ---------- the umbrella ----------
// Open, its handle at (0, 0).
const cloth = { T: '@T', t: '@t', B: '@B' };
export const BROLLY = sprite(`
........B........
......TTTTT......
....TTTtTtTTT....
..TTTTtTTTtTTTT..
.TTTTtTTTTTtTTTT.
TTTTTtTTTTTtTTTTT
T..T..t.T.t..T..T
........B........
........B........
........B........
........B........
........B........
........B........
........B........
........B........
........B........
......B.B........
......BBB........`, cloth, -8, -15);
// The other way up, its tip on the ground at (0, 0): the inside behind him, the outside in front of him.
export const BOWL = sprite(`
T...T...T...T...T
TTtTTTTtTtTTTTtTT
TTtTTTTtTtTTTTtTT
.TTtTTTtTtTTTtTT.
..TTtTTtTtTTtTT..
...TTTttTttTTT...
.....TTTTTTT.....
........B........`, cloth, -8, -7);
export const INSIDE = sprite(`
.ttttttttttttttt.
ttttttttttttttttt`, cloth, -8, -7);
export const STICK = [...linePx(0, -23, 0, -7, '@B'), [1, -24, '@B'], [2, -24, '@B'], [3, -23, '@B'], [3, -22, '@B']];
// An umbrella over his head: at() is where its handle is, `k` how far it is open (0 to 1), turn: how it is held.
export function brollyProp(me, at, { turn = 0 } = {}) {
  const o = { kind: 'brolly', owner: me, at, k: 1, turn, alpha: 1 };
  o.draw = now => {
    const { x, y } = o.at(), { ctx } = env;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(o.turn); ctx.scale(Math.max(0.12, o.k), 1);
    drawTurned(BROLLY, 0, 0, me.s, 0, me.look, now);
    ctx.restore();
  };
  props.add(o);
  return o;
}
