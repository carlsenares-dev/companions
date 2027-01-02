// What Clawd's and Termi's attacks are made with: a drawing kept in a canvas, to put down turned, larger or only in part;
// where whoever it goes for stands; dust; and somebody pressed flat under something heavy, who pops up again. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, clamp, density, rand } from '../core.js';
import { baseOf, heightOf } from '../companion.js';
import { blit, bounds } from '../pixels.js';
import * as fx from '../particles.js';
import { asideOf, grab, homeOf, sizeOf, throwOut } from './caught.js';
import { groundOf } from './weapons.js';

// ---------- a drawing kept ----------
// cells ([column, row, tag]) painted once, `u` screen pixels a square, in the colors `look` has now.
export function picture(cells, u, look = null) {
  const { c0, c1, r0, r1 } = bounds(cells), w = (c1 - c0 + 1) * u, h = (r1 - r0 + 1) * u, dpr = density();
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  blit(cells, -c0 * u, -r0 * u, u, clockNow(), look, null, ctx);
  return { canvas, l: c0 * u, t: r0 * u, w, h };
}
// It put down with its (0, 0) at (x, y): turned by `angle` around that, `k` times as large, and of its width only what lies from `from`
// to `to` (0 to 1).
export function stamp({ canvas, l, t, w, h }, x, y, { angle = 0, k = 1, from = 0, to = 1, alpha = 1 } = {}) {
  const ctx = env.ctx, share = to - from, a = ctx.globalAlpha;
  if (share <= 0 || k <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = a * alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (angle) ctx.rotate(angle);
  if (k !== 1) ctx.scale(k, k);
  ctx.drawImage(canvas, canvas.width * from, 0, Math.max(1, canvas.width * share), canvas.height, l + w * from, t, w * share, h);
  ctx.restore();
}

// ---------- whoever it is for ----------
// The middle of it at the ground, and how wide and high it is, in screen pixels.
export function whereIs(mite) {
  const F = mite.foe;
  if (!F) return { x: mite.x, y: mite.y, w: 9 * mite.s, h: mite.tall * mite.s };
  const { w, h } = sizeOf(F);
  return { x: F.x, y: groundOf(mite), w: w * F.s, h: h * F.s };
}
// How high it is with what it has on its head, standing (a very high thing counts in part).
export const tallness = me => clamp(me.bbox ? me.y - me.jump - me.bbox.t : 0, heightOf(me), heightOf(me) + 9 * me.s);
export const looks = dir => (dir > 0 ? 'right' : 'left');
export const sideOf = (me, mite) => Math.sign((mite.foe ?? mite).x - me.x) || me.face || 1;

// Where it has come to along its surface is its place from now on. (Once it's off that, or the host has put it on another one, nothing.)
export function staysHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor && baseOf(me.anchor) === base) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// What a heavy thing stirs up as it comes down at (x, y): along the ground to both sides, `n` squares each.
export const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];
export function dust(x, y, s, n = 7) {
  for (const way of [-1, 1]) for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + way * (2 + i) * s, y: y - s, vx: way * (9 + 5 * i) * s, vy: -rand(1, 7) * s, g: 26 * s, life: rand(300, 480), size: rand(1, 1.7), color: DUST[i % 3], shrink: true, fade: 0.95 });
  }
}

// ---------- pressed flat ----------
const flatShape = ({ shapes: { normal: n, squash }, design }) => (design.body.kind === 'block' ? { bw: n.bw + 4, bh: 2, leg: 0 }
  : design.shapes ? squash : { bw: n.bw + 3, bh: Math.max(3, Math.round(n.bh * 0.4)), leg: 0 });

// The blow, and the other one in a duel lies flat under it: { high (how high it is then, in screen pixels), hold() (it stays so, to
// call in every frame), up(g, off) (out it pops, `off` screen pixels from where it stood) }. Null when it is out of the way,
// and for a pest: the blow alone is for those.
export function pressed(mite) {
  if (!mite.foe) { mite.hit = 1; return null; }
  if (!grab(mite)) return null;
  const F = mite.foe, home = homeOf(mite), s0 = mite.s, low = flatShape(F);
  mite.still = true;
  const hold = () => {
    if (mite.mode !== 'held') return;
    F.shape = { ...low }; F.nextMorph = clockNow() + 60;
    Object.assign(F, { rot: 0, jump: 0 });
    Object.assign(F.pose, { eyes: 'closed', armL: 'side', armR: 'side', legs: 'stand' });
  };
  hold();
  return { high: (low.bh + low.leg) * F.s, hold, async up(g, off, { ms = 460, high = 9, turns = 1 } = {}) {
    F.shape = { ...F.shapes.stretch };
    Object.assign(F.pose, { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide' });
    await throwOut(g, mite, asideOf(mite, home, off), { s: s0, ms, high, turns });
    mite.down();
  } };
}
