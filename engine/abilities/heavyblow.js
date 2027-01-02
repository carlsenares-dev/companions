// What Clawd's and Termi's attacks are made with: a drawing kept in a canvas, to put down turned, larger or only in part;
// where whoever it goes for stands, and where something lands that misses; a place of its own for each in the end; dust; and somebody
// pressed flat under something heavy, who pops up again. Not an ability itself.

import { clockNow, later } from '../clock.js';
import { env, clamp, density, putSince, rand } from '../core.js';
import { baseOf, heightOf, spanOf, spotPoint } from '../companion.js';
import { blit, bounds } from '../pixels.js';
import * as fx from '../particles.js';
import { grab, homeOf, sizeOf, throwOut } from './caught.js';
import { groundOf, ledgeOf } from './weapons.js';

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

// How far its feet may be off the ground with all of it still on the screen, and how low its middle has to stay while it turns over.
export const headroom = me => Math.max(0, me.y - tallness(me) - 2 * me.s);
export const turning = me => Math.hypot(sideways(me), heightOf(me) / 2) + 3 * me.s;
// How high the other one (or a pest) can be thrown there, of `high` of its pixels.
export const upTo = (mite, high) => { const q = whereIs(mite); return clamp((q.y - q.h) / mite.s - 2, 2, high); };

// How far it reaches to a side, with all it has there, and how far from each other two stand that don't touch.
const sideways = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
export const apartBy = (me, o) => sideways(me) + sideways(o) + 2 * env.S;

// ---------- out of its way ----------
// The other one in a duel as it is itself (getting out of the way leaves a picture of it where it was), or undefined for a pest.
export const itself = mite => (mite.mode === 'off' ? Object.getPrototypeOf(mite.foe) : mite.foe);
// Whether that one (`o`) has got out of the way: what comes now misses it.
export const missed = (mite, o) => !!o && mite.mode === 'off';
// Where something comes down then, so that nobody takes it for a hit: as near to (x, y) as what is drawn from l to r and from t to b
// around that (screen pixels) has `air` between it and the other one, beside it, or over its head, for one that ducks and where there is no
// room. (way: how that got out of the way, "up" and all below it is in the way, too.)
export function clearOf(o, { x, y }, { l, t, r, b }, air, way = null) {
  const q = o.bbox && { ...o.bbox, b: way === 'up' ? Math.max(o.bbox.b, y) : o.bbox.b };
  if (!q || x + r + air <= q.l || x + l - air >= q.r || y + b + air <= q.t || y + t - air >= q.b) return { x, y };
  const beside = way === 'under' ? [] : [q.l - air - r, q.r + air - l].filter(at => at + l >= 0 && at + r <= env.W).sort((a, c) => Math.abs(a - x) - Math.abs(c - x));
  return beside.length ? { x: beside[0], y } : { x, y: q.t - air - b };
}

// ---------- a place of its own ----------
// Where it has come to along its surface is its place from now on. (Once it's off that, or the host has put it on another one, nothing.)
export function staysHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor && baseOf(me.anchor) === base) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}
// Where it goes back to: to where it stood, or, when the other one, `o`, has come to be there meanwhile, as far as there is room beside it.
export function backTo(me, home, o) {
  const q = home(), need = o ? apartBy(me, o) : 0;
  return o && Math.abs(q.x - o.x) < need ? { x: o.x + (Math.sign(me.x - o.x) || 1) * need, y: q.y } : q;
}
// It is broken off (something else to do, the window gone): up in the air it falls, and so does the other one, `o`, in the middle of a
// leap out of its way. Whoever falls comes down beside the other, never into it: on the side it was on, or on the far one where there is
// no room for it. (dir: which way it strikes.)
export function brokenOff(g, o, dir) {
  const { me } = g;
  if (me.held || me.atHome || putSince(g)) return;
  if (me.jump > 2) Object.assign(me, { y: me.y - me.jump, jump: 0, anchor: null });
  if (!o) return;
  // (Of each only the fall that comes of this, not where it goes later.)
  const need = apartBy(me, o), until = clockNow() + 1000, falls = new Map(), sides = new Map();
  const falling = q => {
    if (q.fall && !falls.has(q)) falls.set(q, q.fall);
    return !!q.fall && falls.get(q) === q.fall && !!q.dest;
  };
  const look = () => {
    const mine = falling(me), its = falling(o);
    if (me.held || o.held || (!mine && !its && clockNow() > until)) return;
    later(look, 16);
    if (mine) comesDown(me, o, -dir); else if (its) comesDown(o, me, dir);
  };
  const comesDown = (q, by, way) => {
    const on = baseOf(q.dest).geom();
    if (!on) return;
    const x = by.fall?.x ?? (by.dest && spotPoint(by, by.dest)?.x) ?? by.x, half = Math.max(9 * q.s, sideways(q)), lo = Math.max(on.x1, 0) + half, hi = Math.min(on.x2, env.W) - half;
    if (!sides.has(q)) sides.set(q, Math.abs(q.x - x) > need / 2 ? Math.sign(q.x - x) : way);
    if (Math.abs(q.fall.x - x) >= need || !(lo < hi)) return;
    const side = sides.get(q);
    q.fall.x = [side, -side].map(to => x + to * need).find(at => at >= lo && at <= hi) ?? clamp(x + side * need, lo, hi);
  };
  look();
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
  const ledge = ledgeOf(mite);
  if (!grab(mite)) return null;
  const F = mite.foe, home = homeOf(mite), low = flatShape(F);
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
    await sentOff(g, mite, home, ledge, off, { ms, high, turns });
  } };
}
// Whoever an attack has got goes off in an arc, `off` (screen pixels) from home(), and that was it: no blow of its own. It comes down on
// its `ledge`, as far along as that goes, and never on the side it was struck from.
export async function sentOff(g, mite, home, ledge, off, { high = 9, ...how } = {}) {
  const q = ledge?.geom(), half = sideways(mite.foe), x = home().x, way = Math.sign(off);
  const far = q ? clamp(Math.abs(off), 0, Math.max(0, (way > 0 ? q.x2 - x : x - q.x1) - half)) : Math.abs(off);
  await throwOut(g, mite, () => ({ x: home().x + way * far, y: home().y }), { s: mite.s, high: upTo(mite, high), ...how });
  mite.down();
}
