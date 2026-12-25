// A skeleton in pieces: its skull, its four bars with the bit of spine under each, its arms and its
// legs, taken from its own drawing as it would stand (so they wear its skin and its hat), each one
// drawn on its own, moved and turned. Not an ability itself: it falls apart, hops over bone by
// bone (bonehop.js), sleeps in a heap (boneheap.js).
//
//   const bones = bonesOf(me);          // a prop; me itself isn't drawn meanwhile
//   bones.list                          // skull, bar 0 (top) .. bar 3, armL, armR, legL, legR
//   await fallApart(g, bones)           // down in a clatter, each where it comes to lie (bone.heap)
//   await pullTogether(g, bones)        // and back, from the feet up, the skull last
//   bones.done()                        // whole again
//
// And its bars as an instrument: barColor(me, k), note(me, k, x, y) (a note in that bar's color
// floats up).

import { clockNow } from '../clock.js';
import { env, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { pulse, snapShape, setShape } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { inked } from '../ink.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { knowsLetters } from './fire.js';

export const BARS = ['R', 'Y', 'G', 'U'];                // its bars, from the top, in its palette's letters
export const LIT = ['r', 'y', 'g', 'u'];                 // ...and lit up
const CHIPS = ['#FFF9E8', '#EFE2C4', '#C9B68F'];

const PLAIN = ['#F2668B', '#F2B134', '#4FB56B', '#4E9BE6'];   // the same for one without bars

export const barColor = (me, k) => (knowsLetters(me.design) ? me.look.color('@' + BARS[k % 4], 0, 0, clockNow()) : PLAIN[k % 4]);

// A note in bar k's color, up from (x, y).
export function note(me, k, x, y, { vx = rand(-3, 3), vy = -8, life = 1200 } = {}) {
  const color = barColor(me, k), s = me.s;
  fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, color]), x, y, vx: vx * s, vy: vy * s, life,
    scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
}

// The face taken off a skull: what it looks like from behind.
const FACE = new Set(['@K', '@N', '@p', '@1', '@2']);

// Where each bone comes to lie in the heap (its middle, from its feet, in its pixels), and how it's
// turned: skull, bars, arms, legs.
const HEAP = [[0.5, -9, 0], [-1.5, -3.5, 0.05], [-0.5, -2.5, -0.04], [2.5, -1.5, 0.03], [1, -0.8, 0], [-6, -1.2, 1.4], [6, -1.2, -1.5], [-4, -0.6, 1.6], [5, -0.6, 1.5]];

export function bonesOf(me) {
  const now = clockNow(), shape = me.shapes.normal, look = me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, variant: null, armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', sit: false, hold: null, nod: 0,
    outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...shape }, now);
  const limbs = rig.layers.filter(l => l.limb || l.px.length).map(l => l.px || []), whole = limbs.reduce((a, b) => (b.length > a.length ? b : a));
  const top = -(shape.leg + shape.bh), rows = (a, b) => whole.filter(([, r]) => r >= top + a && r <= top + b);
  const sides = limbs.filter(px => px !== whole && px.length);
  const parts = [whole.filter(([, r]) => r <= top + 9), rows(10, 11), rows(12, 13), rows(14, 15), rows(16, 17),
    ...sides.sort((a, b) => Math.min(...a.map(q => q[1])) - Math.min(...b.map(q => q[1])) || a[0][0] - b[0][0]).slice(0, 4)];
  const list = parts.map((px, i) => {
    const cs = px.map(q => q[0]), rs = px.map(q => q[1]);
    const cx = (Math.min(...cs) + Math.max(...cs) + 1) / 2, cy = (Math.min(...rs) + Math.max(...rs) + 1) / 2;
    return { i, px: px.map(([c, r, t, ink]) => [c - cx, r - cy, t, ink]), home: { x: cx, y: cy }, heap: HEAP[i], x: me.x + cx * me.s, y: me.y + cy * me.s, rot: 0, s: me.s, wide: 1, back: false };
  });
  const bones = { kind: 'bones', owner: me, list, drawFront(t) {
    const ctx = env.ctx;
    // The skull is the last one drawn: it lies on top.
    for (const b of [...list.slice(1), list[0]]) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      if (b.wide !== 1) ctx.scale(Math.max(0.05, b.wide), 1);
      blit(b.back ? b.px.map(([c, r, tag, ink]) => (FACE.has(tag) || tag[0] !== '@' ? [c, r, '@B', inked(ink, false)] : [c, r, tag, ink])) : b.px, 0, 0, b.s, t, me.look);
      ctx.restore();
    }
  } };
  bones.done = () => { props.delete(bones); me.alpha = 1; };
  props.add(bones);
  me.alpha = 0;
  return bones;
}

// Chips and dust where a bone lands.
export function clack(me, x, y, n = 2) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-1, 1) * me.s, y: y - 0.5 * me.s, vx: rand(-6, 6) * me.s, vy: -rand(3, 7) * me.s, g: 50 * me.s,
      life: rand(220, 380), size: rand(0.4, 0.7), color: CHIPS[i % 3], fade: 1 });
  }
}

// Where a bone belongs with its feet at (x, y), its size s.
export const homeOf = (b, x, y, s) => ({ x: x + b.home.x * s, y: y + b.home.y * s });

// Down it comes in a clatter, from the feet up, every bar sounding as it lands.
export async function fallApart(g, bones, ms = 620) {
  const me = g.me, s = me.s, from = bones.list.map(b => ({ x: b.x, y: b.y })), landed = new Set();
  const order = [3, 2.4, 1.8, 1.2, 0.6, 1.5, 1.7, 0, 0.2];                    // when each one goes
  await animate(ms, g, t => {
    for (const b of bones.list) {
      const k = clamp((t * ms - order[b.i] * 70) / (ms - 3 * 70), 0, 1), fall = k < 0.6 ? (k / 0.6) ** 2 : 1, hop = k < 0.6 ? 0 : Math.sin((k - 0.6) / 0.4 * Math.PI);
      const [hx, hy, rot] = b.heap;
      b.x = lerp(from[b.i].x, me.x + hx * s, easeOut(k)); b.y = lerp(from[b.i].y, me.y + hy * s, fall) - hop * 1.6 * s;
      b.rot = rot * easeOut(k) + hop * 0.15 * (b.i % 2 ? 1 : -1);
      if (k >= 0.6 && !landed.has(b.i)) {
        landed.add(b.i);
        clack(me, b.x, b.y);
        if (b.i >= 1 && b.i <= 4) note(me, b.i - 1, b.x + rand(-4, 4) * s, b.y - 3 * s, { life: 800 });
      }
    }
  });
}

// Back together from the feet up, bone by bone, a clack each; the skull drops on last.
export async function pullTogether(g, bones, { each = 90 } = {}) {
  const me = g.me, s = me.s, from = bones.list.map(b => ({ x: b.x, y: b.y, rot: b.rot })), set = new Set();
  const order = [8, 5, 4, 3, 2, 6, 7, 0, 1], flight = 300, all = 8 * each + flight;
  await animate(all, g, t => {
    for (const b of bones.list) {
      const k = clamp((t * all - order[b.i] * each) / flight, 0, 1), to = homeOf(b, me.x, me.y, s), f = from[b.i];
      b.x = lerp(f.x, to.x, easeInOut(k)); b.y = lerp(f.y, to.y, easeInOut(k)) - Math.sin(k * Math.PI) * (b.i ? 4 : 7) * s;
      b.rot = f.rot * (1 - easeOut(k));
      if (k >= 1 && !set.has(b.i)) {
        set.add(b.i);
        clack(me, b.x, b.y, 1);
        if (b.i >= 1 && b.i <= 4) note(me, b.i - 1, b.x + rand(-5, 5) * s, b.y, { life: 800 });
      }
    }
  });
}

// Whole again on its feet, facing you.
export function whole(me, bones) {
  bones.done();
  setShape(me, 'normal', 'front'); snapShape(me);
  Object.assign(me.pose, { variant: null, armL: 'side', armR: 'side', legs: 'stand' });
  pulse(me, 'squash');
}
