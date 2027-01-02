// What the weapons of the player skins have in common (playermace.js, playerarcher.js, playerrod.js, playertower.js). They all come out
// of a sewing box: a pincushion on a stick, a needle with a thread on it, a spool on a rod, cushions. Cloth and thread are in its
// own colors, as its cushions are (playerblocks.js); the rest is steel and wood.
//
// Not an ability itself. Each weapon is a blow as in engine/blows.js: ready(k, ms) and strike(k, ms), k from engine/fights.js.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, animate, easeOut, isCurrent } from '../core.js';
import { handPoint, setShape, snapShape, sunkBy } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';

export const STEEL = ['#F4F6F8', '#CDD3DB', '#8E98A5'], WOOD = ['#B98452', '#84552F', '#573619'];
export const AIR = ['#FFFFFF', '#DCE6F0', '#A9BED3'], DUST = ['#EFE8DD', '#D8CFC2', '#C4B9A9'];
export const LIT = 'rgba(255,255,255,0.34)', SHADE = 'rgba(0,0,0,0.2)', DARK = 'rgba(0,0,0,0.36)';
export const TAU = 2 * Math.PI;

export const high = me => (me.shape.bh + me.shape.leg) * me.s;
export const tall = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;   // (standing up straight)
export const easeIn = t => t * t;
export const smooth = t => t * t * (3 - 2 * t);
// How far between a and b t is, 0 to 1.
export const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
// The two colors its threads are twisted of.
export const threadOf = (me, n = 0) => [ownColor(me, 'bright', n), ownColor(me, 'main', n)];

// ---------- drawing ----------
// Paints around a point of the screen, turned by `angle` (clockwise): box(left, top, width, height, color), u screen pixels each.
export function paint(x, y, angle, u, draw) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  try { draw((l, t, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(l * u, t * u, w * u, h * u); }, ctx); } finally { ctx.restore(); }
}
// A thread along p(t), t from 0 to 1: `u` thick, its two colors taking turns.
export function thread(p, u, colors, n = 24) {
  const { ctx } = env;
  let was = p(0), run = 0;
  for (let i = 1; i <= n; i++) {
    const q = p(i / n), far = Math.hypot(q.x - was.x, q.y - was.y), m = Math.ceil(far / (0.7 * u)) || 1;
    if (m > 400) return;
    for (let j = 1; j <= m; j++) {
      run += far / m;
      ctx.fillStyle = colors[Math.floor(run / (2.4 * u)) % colors.length];
      ctx.fillRect(lerp(was.x, q.x, j / m) - u / 2, lerp(was.y, q.y, j / m) - u / 2, u, u);
    }
    was = q;
  }
}
// From a to b, hanging down so far in the middle (screen pixels), and waving across so far.
export function hanging(a, b, sag, wave = 0, turns = 2) {
  const far = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / far, ny = (b.x - a.x) / far;
  return t => { const w = wave * Math.sin(Math.PI * t) * Math.sin(TAU * turns * t + clockNow() / 60); return { x: lerp(a.x, b.x, t) + nx * w, y: lerp(a.y, b.y, t) + ny * w + 4 * sag * t * (1 - t) }; };
}

// ---------- in its hand ----------
// How the other one got out of the way of this blow (engine/fights.js), once it has; null as long as it stands there.
export const gone = k => (k.S.mode === 'off' ? k.way ?? 'back' : null);
// Something in its right hand, and its fist over the handle. draw(hand, angle, u): paints it there, u screen pixels to one of its own.
// tilt: where it points, from straight up toward the other one (facing you: to the right), going along with its body. size: so much of it has come out yet.
// It is there as long as the attack is (g).
export function inHand(g, draw) {
  const { me } = g, held = { kind: 'weapon', owner: me, x: me.x, y: me.y, tilt: 0, size: 0, shown: true, drawFront() {
    if (!isCurrent(g)) { props.delete(held); return; }
    if (!held.shown || me.alpha < 0.5) return;
    const hand = handPoint(me, 'R'), sunk = sunkBy(me), { ctx } = env;
    // (As long as it comes up out of something, that is as deep in there as its hand, and no more to be seen than that.)
    if (sunk) { ctx.save(); ctx.beginPath(); ctx.rect(me.x - 60 * me.s, me.y - 90 * me.s, 120 * me.s, 90 * me.s); ctx.clip(); ctx.translate(0, sunk); }
    try {
      draw(hand, pointing(me, held.tilt), me.s * held.size);
      if (!held.stuck) fist(me, hand);
    } finally { if (sunk) ctx.restore(); }
  } };
  props.add(held);
  return held;
}
export const pointing = (me, tilt) => me.rot + (me.view === 'side' ? me.face : 1) * tilt;
// Its arm turned so far out from hanging down toward the other one (half a turn: straight up), and what is in that hand to `tilt`.
export const hold = (me, held, out, tilt) => { me.pose.armR = out; held.tilt = tilt; };
function fist(me, hand) {
  const arm = me.rig?.layers?.map(({ limb, of = limb }) => of).find(l => l?.kind === 'arm' && l.which === 'R');
  if (!arm) return;
  const now = clockNow(), from = arm.n - 2, out = typeof me.pose.armR === 'number' ? me.pose.armR : 0;
  paint(hand.x, hand.y, pointing(me, Math.PI - out), me.s, box => {
    for (const [j, k, tag, ink] of arm.px) if (k >= from) box((me.face > 0 ? arm.w - 1 - j : j) - arm.w / 2, arm.n - 1.5 - k, 1.04, 1.04, me.look.color(tag, j, k, now, ink));
  });
}
// Out it comes, or it is put away again, with a twinkle.
export async function comesOut(g, held, ms, each) { await animate(ms, g, t => { held.size = 0.3 + 0.7 * easeOut(t) + 0.18 * Math.sin(Math.PI * t); each?.(t); }); held.size = 1; }
export async function putAway(g, held, ms = 130) {
  const from = held.size;
  await animate(ms, g, t => { held.size = from * (1 - 0.8 * t * t); });
  if (!props.delete(held)) return;
  const h = handPoint(g.me, 'R');
  fx.star(h.x, h.y, 260);
}

// ---------- its body ----------
// Side-on to the other one (way -1: its back to it), at once.
export function turned(k, way = 1) {
  setShape(k.me, 'side', 'side', k.dir * way);
  snapShape(k.me);
  k.go(0);
  k.me.pose.eyes = k.dir * way > 0 ? 'right' : 'left';
}
// So many pixels lower and wider, at once (below 0: taller), and it stays like that.
export function press(me, k) {
  const base = me.view === 'side' ? me.shapes.side : me.shapes.normal;
  me.shape = { bw: Math.max(4, base.bw + Math.round(k * 0.6)), bh: Math.max(3, base.bh - k), leg: base.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
// Down on its bottom, facing you, eyes wide.
export function sits(me) {
  const sh = me.shapes.normal, low = { bw: sh.bw + 1, bh: sh.bh - 2, leg: 0 };
  Object.assign(me, { view: 'front', shape: { ...low }, target: { ...low, view: 'front', face: me.face }, rot: 0, rotAround: 'feet' });
  Object.assign(me.pose, { sit: true, legs: 'none', armL: 0.7, armR: 0.7, eyes: 'wide' });
}
export function getsUp(me) {
  Object.assign(me.pose, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
  setShape(me, 'normal', 'front'); snapShape(me);
}
// Sitting there for so long: a blink, its eyes to one side and the other, and stars going round over its head.
export async function sitsThere(g, ms, each) {
  const me = g.me, s = me.s;
  let star = 0;
  await animate(ms, g, t => {
    me.pose.eyes = t < 0.3 ? 'wide' : t < 0.38 ? 'closed' : t < 0.6 ? 'left' : t < 0.82 ? 'right' : 'closed';
    if (t * ms > star * 85) { const a = star++ * 1.1; fx.star(me.x + Math.cos(a) * 6 * s, me.y - me.jump - high(me) - 2 * s + Math.sin(a) * 1.5 * s, 250); }
    each?.(t);
  });
}
// How far it can go that way on what it stands on (its pixels).
export function roomOf(me, way) {
  const q = me.anchor && baseOf(me.anchor).geom();
  return q ? Math.max(0, (way > 0 ? Math.min(q.x2, env.W) - me.x : me.x - Math.max(q.x1, 0)) / me.s - 6) : 0;
}

// ---------- air and dust ----------
// Dust to both sides of a place on the ground, as if something heavy had come down there: how hard, 1 and more.
export function pound(x, y, s, power) {
  const n = Math.round(9 * power);
  for (const way of [-1, 1]) for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + way * rand(0, 5) * s, y: y - rand(0, 1.5) * s, vx: way * rand(8, 20 + 26 * power) * s, vy: -rand(1, 6 + 9 * power) * s, g: 46 * s,
    life: rand(320, 420 + 200 * power), size: rand(0.9, 1.6 + 0.5 * power), color: DUST[i % 3], shrink: true, fade: 1 });
}
// What it raises and what doesn't fall down at once again: a low cloud that hangs there.
export function cloud(x, y, s, wide = 13, n = 26) {
  for (let i = 0; i < n; i++) {
    const way = i % 2 ? 1 : -1, far = rand(0.05, 1) ** 0.8;
    fx.emit({ kind: 'square', x: x + way * far * wide * 0.5 * s, y: y - rand(0.5, 5.5 * (1.15 - far)) * s, vx: way * far * wide * 0.9 * s, vy: -rand(0.5, 3) * s, life: rand(700, 1300), size: rand(2, 3.6), color: DUST[i % 3], shrink: true, fade: 0.8 });
  }
}
// Wind that goes up from a place in rings, the wider the higher. Gives the thing that draws it.
export function gust(me, x, y, power = 1) {
  const born = clockNow(), s = me.s, life = 460;
  const prop = { kind: 'gust', owner: null, x, y, drawFront(now) {
    const age = (now - born) / life;
    if (age >= 1) { props.delete(prop); return; }
    const { ctx } = env;
    for (let ring = 0; ring < 3; ring++) {
      const t = clamp(age * 1.35 - 0.16 * ring, 0, 1);
      if (!t || t === 1) continue;
      const r = lerp(3, 17 + 5 * ring, easeOut(t)) * power, up = (3 + 8 * ring) * power * easeOut(t), n = 30;
      for (let i = 0; i < n; i++) {
        if ((i + 4 * ring) % 10 > 6) continue;                         // (three pieces of a ring, going round)
        const a = TAU * i / n + t * 2.4 + ring, front = Math.sin(a), size = (front > 0 ? 1.3 : 0.8) * (1 - 0.5 * t);
        ctx.globalAlpha = (1 - t) * (front > 0 ? 0.95 : 0.55);
        ctx.fillStyle = AIR[(i + ring) % 3];
        ctx.fillRect(x + Math.cos(a) * r * s - size * s / 2, y - up * s + front * r * 0.3 * s - size * s / 2, size * s * 1.5, size * s);
      }
    }
    ctx.globalAlpha = 1;
  } };
  props.add(prop, me);
  return prop;
}
// Wind going round its feet, faster and faster (t from 0 to 1).
export function swirl(me, t) {
  const s = me.s, a = 26 * t * t + 4 * t;
  for (let j = 0; j < 3; j++) {
    const at = a + j * TAU / 3, r = (5 + 3 * t) * s;
    fx.emit({ kind: 'square', x: me.x + Math.cos(at) * r, y: me.y - (1.5 + 2.2 * j * t) * s + Math.sin(at) * 0.3 * r, life: 170, size: 0.8 + 0.4 * t, color: AIR[j], fade: 0.9 });
  }
}
// Streaks that something fast leaves behind, which goes that way (dx, dy): from this place on back, so far to either side of it (from, to).
export function rush(x, y, s, from, to, dx = 0, dy = 1) {
  for (let i = 0; i < 2; i++) {
    const off = rand(from, to) * (Math.random() < 0.5 ? -1 : 1), back = rand(0, 6);
    for (let j = 0; j < 6; j++) fx.emit({ kind: 'square', x: x + (dy * off - dx * (back + j)) * s, y: y + (dx * off - dy * (back + j)) * s, life: 180 - 18 * j, size: 0.6, color: AIR[Math.min(2, j >> 1)], fade: 0.85 });
  }
}
