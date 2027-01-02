// Cushions with a place of their own (the player skins), for what they build round somebody: a hiding place (playerhide.js) and their
// beds (playerbed*.js). Each is a block of its own (playerblocks.js) that is tossed to its place, lies there and tumbles down when it is let
// go. And what two of them need to do something together. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, clamp, lerp, rand, isCurrent } from '../core.js';
import { cast, setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { HIGH, drawBlock, blockWork, kindOf, ownColor } from './playerblocks.js';
import { together, free } from './company.js';

const ASKS = 80;                 // it asks someone this far off at most (its pixels)
const FLUFF = ['#FFFDF6', '#F4EEE2', '#E6DDCD'];
const DUST = ['#E9E2D8', '#D8CFC2'];

export const meanwhile = job => { job.catch(() => {}); return job; };

// ---------- a cushion with a place of its own ----------
// One of me's, of the kind it builds with now: the how manyeth, its place (its middle: x across, up from
// the ground) and how it lies there; dx, dup and turn: how far it's off that just now. t: null, it isn't there yet; 0..1, on its way (toss).
export const cushion = (me, n, x, up, rot = 0) => ({ n, kind: kindOf(me), x, up, rot, dx: 0, dup: 0, turn: 0, flat: 0, t: null });
// Where it is now, `k` times as big, its place counted from the point at() on screen: its middle there
// (its pixels), its turn and size.
function whereIs(me, at, c, k = 1) {
  const s = me.s, o = at(), to = { x: (c.x + c.dx) * k, up: (c.up + c.dup) * k, rot: c.rot + c.turn, size: k };
  if (!(c.t < 1)) return to;
  const t = c.t, f = c.from;
  return { x: lerp((f.x - o.x) / s, to.x, t), up: lerp((o.y - f.y) / s, to.up, t) + 4 * c.over * t * (1 - t), rot: to.rot + c.spin * (1 - t), size: lerp(f.size ?? 0.6, k, clamp(t * 2, 0, 1)) };
}
export function drawCushion(me, at, c, k = 1) {
  if (c.t === null) return;
  const o = at(), q = whereIs(me, at, c, k), s = me.s;
  drawBlock(me, o.x + q.x * s, o.y - (q.up - HIGH / 2 * k) * s, { rot: q.rot, size: q.size, flat: Math.round(c.flat), n: c.n, kind: c.kind, mood: c.t < 1 ? 'falls' : 'calm' });
}
// It flies from the point `from` on screen (its middle) to its place, `over` of its pixels high.
export async function toss(g, c, from, { ms = 260, over = 6, spin = 2 * Math.PI } = {}) {
  Object.assign(c, { from, over, spin, t: 0 });
  await animate(ms, g, t => { c.t = t; });
}
// They come loose and tumble down; without their air, or big ones, they burst where they are.
export function tumble(me, at, list, k = 1) {
  const here = { ...at() }, work = k < 1.2 ? blockWork(me, () => here) : null;
  for (const c of list) {
    if (c.t === null) continue;
    const q = whereIs(me, at, c, k);
    c.t = null;
    if (!work || c.flat > 1) { fluff(me, () => here, q.x, q.up, 5); continue; }
    const b = work.put(q.x, q.up + HIGH / 2);
    work.loosen(b, { vx: Math.sign(q.x) * Math.min(22, Math.abs(q.x) * 1.6) + rand(-6, 6), vy: -rand(0, 14), spin: rand(-3, 3) });
    Object.assign(b, { rot: q.rot, n: c.n, kind: c.kind });
  }
  work?.letGo();
}
// Fluff at (x, up) from there.
function fluff(me, at, x, up, n) {
  const s = me.s, o = at();
  for (let i = 0; i < n; i++) {
    const way = i % 2 ? 1 : -1;
    fx.emit({ kind: 'square', x: o.x + (x + rand(-2, 2)) * s, y: o.y - (up + rand(-1, 1)) * s, vx: way * rand(3, 17) * s, vy: -rand(2, 12) * s, g: 14 * s,
      life: rand(420, 950), size: rand(0.7, 1.4), color: i % 6 ? FLUFF[i % 3] : ownColor(me, 'main'), wobble: true, fade: 1 });
  }
}
export function dust(me, at, x, n = 4) {
  const s = me.s, o = at();
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: o.x + (x + rand(-3, 3)) * s, y: o.y, vx: rand(-9, 9) * s, vy: -rand(1, 6) * s, g: 20 * s, life: rand(200, 340), size: rand(0.5, 0.9), color: DUST[i % 2], shrink: true, fade: 0.9 });
}
// The dark behind a gap `w` wide and `h` high, its lower edge's middle (x, up) from there, k times as
// big, and two eyes in it that look to the side `eyes` (-1..1; null: they're shut).
export function darkGap(me, at, x, up, w, h, eyes, k = 1) {
  const o = at(), u = me.s * k, ctx = env.ctx, rect = (c, l, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(o.x + x * me.s + l * u), Math.round(o.y - up * me.s - (b + h) * u), Math.round(w * u), Math.round(h * u)); };
  rect('#2A2140', -w / 2, 0, w, h);
  if (eyes === null || clockNow() % 1700 < 110) return;
  for (const d of [-1, 1]) { rect('#FFFFFF', d * 1.9 - 0.9, (h - 1.9) / 2, 1.8, 1.9); rect('#1B1630', d * 1.9 - 0.45 + 0.45 * eyes, (h - 1.9) / 2 + 0.5, 0.9, 1); }
}

// Done by two: half of the other one's width and its height, in me's pixels; both arms at once.
export const halfOf = (me, o) => o.shapes.normal.bw / 2 * o.s / me.s;
export const highOf = (me, o) => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s / me.s;
// It looks that way.
export const look = (me, d) => { me.pose.eyes = d < 0 ? 'left' : d > 0 ? 'right' : 'center'; };
export const handsOf = (me, how) => Object.assign(me.pose, { armL: how, armR: how });
// Who's asked: the nearest one that's free and that it goes with; on its own it asks nobody far off.
export function partnerFor(me, goes) {
  const far = o => Math.hypot(o.x - me.x, o.y - me.y);
  return cast.filter(o => free(me, o) && (!me.idle || far(o) < ASKS * me.s) && goes(o)).sort((a, b) => far(a) - far(b))[0];
}
// Their run tokens, each good only as long as the other's is.
export const asTwo = (a, b) => together([a, b]);
// The point a spot is at, { ledge, x }, wherever its window goes (the last one, once that's gone).
export function placeAt({ ledge, x }) {
  const q0 = ledge.geom(), dx = x - q0.x1;
  let last = { x, y: q0.y };
  return () => { const q = ledge.geom(); return q ? (last = { x: q.x1 + dx, y: q.y }) : last; };
}
// It's over, or cut short: whoever's still in it stands there as ever, and drops
// down first if it was up on something. (One that was walking is left to the runtime.)
export async function letGoOf(tokens) {
  await Promise.all(tokens.filter(isCurrent).map(async g => {
    const me = g.me, high = me.jump, base = me.anchor && baseOf(me.anchor);
    Object.assign(me.pose, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    setShape(me, 'normal', 'front');
    me.alpha = 1;
    if (me.dest || !base) return;
    try { if (high > 2) await animate(170, g, t => { me.jump = high * (1 - t * t); }); } catch { return; }
    const q = base.geom();
    Object.assign(me, { jump: 0, moving: false });
    if (q) me.anchor = { ledge: base, dx: clamp(me.x, q.x1, q.x2) - q.x1, rest: 'stand' };
  }));
}
