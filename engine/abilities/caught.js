// Whoever an attack has got in a duel (fights.js), seen all the while: it looks out of an envelope, kicks in a basket, is
// stuck in a mouth, and comes out again in an arc, onto its feet where it stood. Whoever watches knows at any time where it
// is and what happens to it. Not an ability itself.
//
//   if (grab(mite)) {                                      // the blow, and it has hold of the other
//     const home = homeOf(mite), it = inside(me, mite, () => ({ x, y, s, clip }));      // it itself isn't seen meanwhile
//     ...
//     props.delete(it);
//     await throwOut(g, mite, home);                       // back out, onto its feet
//   }

import { env, animate, lerp, clamp, easeOut } from '../core.js';
import { drawCompanion } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ledgeOf, pinned } from './weapons.js';
import { eyeSpots } from './shadowcast.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const KICKS = { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide' };

export const has = mite => mite.mode === 'held';
// The blow, and with it takes hold of the other, unless that one is out of the way. Whether it has it.
export function grab(mite) {
  mite.hit = 1;
  if (mite.mode === 'on') mite.x = mite.x;
  mite.hit = 0;
  return has(mite);
}
// Where it stands (its feet), and stays: its window can be moved. Asked for before it is taken anywhere.
export const homeOf = mite => pinned(mite, mite.foe.x);
// A place `off` (screen pixels) beside where it stood, on what it stood on: to the other side where there is no room for it.
export function asideOf(mite, home, off) {
  const q = ledgeOf(mite)?.geom(), half = (sizeOf(mite.foe).w / 2) * mite.s, room = x => !q || (x > q.x1 + half && x < q.x2 - half);
  const way = room(home().x + off) || !room(home().x - off) ? off : -off;
  return () => ({ x: home().x + way, y: home().y });
}
// How wide and how high it is as it stands, its pixels.
export const sizeOf = ({ shape }) => ({ w: shape.bw, h: shape.bh + shape.leg });
// How high somebody can be thrown, of `high` of its pixels (`s` each), and all of it stays under the top of the screen: it stands `tall` high (screen
// pixels) on a ground at y.
export const roomFor = (high, y, tall, s) => clamp((y - tall) / s - 2, Math.min(2, high), high);

// Whether it's so flat that more of it is seen standing on end, where only its upper part looks out of something.
export const isFlat = F => { const { w, h } = sizeOf(F); return w > h * 1.2; };

// Puts it somewhere: its feet at x, y, `s` its scale, turned by `rot` around its middle. Never lower than the ground it stood on, not
// even lying down: when the attack is cut short, it falls from there, and would fall right through its window.
export function put(mite, { x, y, s = mite.s, rot = 0 }) {
  if (!has(mite)) return;
  const F = mite.foe, ground = ledgeOf(mite)?.geom()?.y ?? Infinity;
  mite.s = s;
  mite.x += x - F.x; mite.y += Math.min(y, ground) - F.y;
  Object.assign(F, { rot, rotAround: 'center' });
}

// It in something, in front of everybody, as it looks now, kicking: at(now) gives { x, y (its middle), s, rot, clip ({ l, t, r, b },
// where it can be seen), alpha, pose }, or null. It itself isn't seen as long as the prop is there.
export function inside(owner, mite, at) {
  const copy = {}, prop = { kind: 'caught', owner, drawFront(now) {
    const q = has(mite) && at(now);
    if (!q) return;
    const F = mite.foe, ctx = env.ctx, s = Math.max(1, Math.round(q.s ?? F.s)), { l, t, r, b } = q.clip ?? {};
    ctx.save();
    if (q.clip) { ctx.beginPath(); ctx.rect(l, t, r - l, b - t); ctx.clip(); }
    Object.assign(copy, F, { x: q.x, y: q.y + (sizeOf(F).h / 2) * s, s, rot: q.rot ?? 0, rotAround: 'center', alpha: q.alpha ?? 1, jump: 0, bob: 0, sink: 0, chute: 0, think: false, pose: { ...F.pose, ...KICKS, ...q.pose } });
    drawCompanion(copy, now);
    ctx.restore();
  } };
  props.add(prop);
  mite.alpha = 0;
  return prop;
}

// It stuck in the end of a trunk at tip(), `dir` the way that points, two thirds as big as it is (prop.s): feet first, so that its head looks out
// (a flat one with one end of it). prop.deep: how far it's in there, from 0 to 1, up to its eyes.
export function stuckIn(owner, mite, tip, dir, s = Math.max(1, Math.round(mite.foe.s * 0.67))) {
  const F = mite.foe, { w, h } = sizeOf(F), flat = isFlat(F), long = (flat ? w : h) * s, most = flat ? 0.35 : Math.min(0.6, -eyeRows(F)[1] / h);
  const prop = inside(owner, mite, now => {
    const q = tip();
    return { x: q.x + dir * (0.5 - most * prop.deep) * long, y: q.y, s, rot: (flat ? 0 : dir * Math.PI / 2) + 0.16 * Math.sin(now / 55), clip: { l: dir > 0 ? q.x : -1e5, t: -1e5, r: dir > 0 ? 1e5 : q.x, b: 1e5 } };
  });
  Object.assign(prop, { s, deep: 0.5 });
  return prop;
}

// The rows of its drawing its eyes are in, with one more above and below ([from, to], counted from its feet, up is less).
export function eyeRows(F) {
  const rows = eyeSpots(F).map(q => Math.floor((q[1] - (F.y - F.jump + F.bob)) / F.s));
  return [Math.min(...rows) - 1, Math.max(...rows) + 1];
}
// How many of its rows go in where it still looks out over the rim (of a low one fewer, or hardly anything of it would be left).
export const upToEyes = F => -eyeRows(F)[1] - (sizeOf(F).h < 10 ? 2 : 0);
// What it looks out with where something is round all of it: those rows of its own face, over all that. It looks about for help.
export function peeking(owner, mite) {
  const copy = {}, prop = { kind: 'peeking', owner, drawFront(now) {
    const F = mite.foe;
    if (!has(mite) || F.alpha <= 0) return;
    const ctx = env.ctx, k = F.s, { w, h } = sizeOf(F), [above, below] = eyeRows(F), [from, to] = h < 10 ? [above + 1, below - 1] : [above, below];      // (of a low one only its eyes)
    ctx.save();
    ctx.beginPath(); ctx.rect(Math.round(F.x) - (Math.floor(w / 2) - 1) * k, Math.round(F.y) + from * k, (w - 2) * k, (to - from + 1) * k); ctx.clip();
    drawCompanion(Object.assign(copy, F, { pose: { ...F.pose, eyes: Math.floor(now / 190) % 2 ? 'left' : 'right' } }), now);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// Out it comes, from where it is or `from` ({ x, y } its middle, s, rot: how it was stuck there), in an arc `high` of its pixels, turning on
// from there and over `turns` times, down onto its feet at to(), at its own size `s`, with a puff of dust.
export async function throwOut(g, mite, to, { from = null, s = mite.s, ms = 420, high = 8, turns = 1 } = {}) {
  if (!has(mite)) return;
  const F = mite.foe, { h } = sizeOf(F), a = from ? { x: from.x, y: from.y + (h / 2) * (from.s ?? s), s: from.s ?? s, rot: from.rot ?? 0 } : { x: F.x, y: F.y, s: mite.s, rot: 0 };
  const dir = Math.sign(to().x - a.x) || Math.sign(F.x - g.me.x) || 1;
  put(mite, a);
  mite.alpha = 1;
  const up = roomFor(high, to().y, h * s, s);
  await animate(ms, g, t => {
    const b = to();
    put(mite, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - 4 * up * s * t * (1 - t), s: lerp(a.s, s, clamp(2.5 * t, 0, 1)), rot: t < 1 ? lerp(a.rot, dir * turns * 2 * Math.PI, easeOut(t)) : 0 });
  });
  const b = to();
  for (const way of [-1, 1]) fx.burst(b.x + way * 3 * s, b.y, s, DUST, 4, 6, 8, 260);
}
