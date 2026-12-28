// Drying down, the water bear's way to sleep, and to live through almost anything. It pulls in its legs, two
// by two, draws in its head, and its water leaves it, drop by drop, drifting up and away. The color goes
// from it from the top down, and it shrinks, fold by fold, until there's only a little dry barrel left: a
// tun, which is what it's called and why it's called Tun. Real ones lose nearly all of their water like
// that, and can wait for years.
//
// All it takes is one drop. It swells in the air over it, a rainbow in it, and falls: plip. The water runs
// down its folds and the color comes back behind it, it fills up, taller and rounder, its legs pop out
// again, two by two, it wobbles like jelly, and for a moment there's a rainbow over it.
//
// Its design's looks "nubs2" and "nubs1" (its front legs in, then the outer ones too), "tuck1" and "tuck2"
// (its head drawn in, smaller) and "tun" (the barrel). dryUp() and plumpUp() are for its other moves too
// (dustdrift.js); how dry it is, and where, is drawn over it in its own colors faded to parchment, so any
// skin dries up.

import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, lerp, clamp, easeOut, easeInOut, onPixel } from '../core.js';
import { setShape, snapShape, drawCompanion, pulse } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const BOW = ['#FF8FA3', '#FFC38A', '#FFF09A', '#A9EBA6', '#93D2FF', '#C5B2FF'];     // its rainbow, soft
const WATER = ['#FFFFFF', '#CFEFFF', '#8FD3FF', '#5DB4F2'];
const SMALL = ['tuck1', 'tuck2', 'tun'];

// ---------- dry colors ----------
// A color dried out: faded to parchment as light as it was (a rainbow skin's are hsl(), the others hex).
const isHex = c => c[0] === '#' && c.length >= 7, isHsl = c => c.startsWith('hsl(') && !c.includes('/');
const lightOf = c => (isHex(c) ? (0.3 * parseInt(c.slice(1, 3), 16) + 0.59 * parseInt(c.slice(3, 5), 16) + 0.11 * parseInt(c.slice(5, 7), 16)) / 255
  : parseFloat(c.match(/([\d.]+)%\)$/)?.[1] ?? 60) / 100);
const parchment = c => blendHex('#6B4A22', '#F0DCA8', clamp(0.12 + lightOf(c) * 0.9, 0, 1));
const dried = c => (isHex(c) ? blendHex(c.slice(0, 7), parchment(c), 0.8) + c.slice(7) : isHsl(c) ? parchment(c) : c);
const shiny = c => (isHex(c) ? blendHex(c.slice(0, 7), '#FFFFFF', 0.6) + c.slice(7) : isHsl(c) ? '#FFFFFF' : c);

// How dry it is, drawn over it: dry from `from` down to `to` (parts of its height, 0 its top), and wet and
// shiny along the edge between them while `edge` is set. It goes by itself when it's interrupted.
export function dryness(me) {
  const o = { kind: 'dryness', redraw: 'still', owner: me, from: 0, to: 0, edge: null, drawFront(now) {
    const b = me.bbox;
    if (!b || o.to <= o.from && o.edge === null) return;
    const h = b.b - b.t, keep = { ...b }, ctx = env.ctx, tint = me.tint;
    const part = (a, z, color) => {
      if (z <= a) return;
      ctx.save(); ctx.beginPath(); ctx.rect(b.l - 60 * me.s, a, b.r - b.l + 120 * me.s, z - a); ctx.clip();
      me.tint = color; drawCompanion(me, now); me.tint = tint;
      ctx.restore();
    };
    // (Turned, in the air, it's dry all over.)
    const all = o.from <= 0 && o.to >= 1;
    part(all ? b.t - 40 * me.s : b.t + h * o.from, all ? b.b + 40 * me.s : b.t + h * o.to, dried);
    if (o.edge !== null) part(b.t + h * o.edge - me.s, b.t + h * o.edge + me.s, shiny);
    me.bbox = keep;
  } };
  props.add(o);
  return o;
}

// Shows one of its looks, growing or shrinking into its size (or at once).
export function showLook(me, look, snap = false) {
  const art = (look && me.design.body.variants[look].art) || me.design.body.art, small = SMALL.includes(look);
  Object.assign(me.pose, { variant: look, sit: false, legs: small ? 'none' : 'stand', armL: look ? 'none' : 'side', armR: look ? 'none' : 'side' });
  me.target = { bw: art[0].length, bh: art.length, leg: small ? 0 : me.shapes.normal.leg, view: 'front', face: me.face };
  if (snap) snapShape(me);
}

// Its water leaving it: a bead that comes off and drifts up, getting smaller, now and then in a color of
// the rainbow.
function evaporate(me, n = 1) {
  const s = me.s, w = me.shape.bw / 2, h = me.shape.bh + me.shape.leg;
  for (let k = 0; k < n; k++) {
    const a = rand(-1, 1);
    fx.emit({ kind: 'square', x: me.x + a * w * s, y: me.y - me.jump - h * s * (1 - 0.55 * a * a) + rand(0, 3) * s, vx: a * 3 * s, vy: -rand(5, 11) * s, g: -3 * s,
      life: rand(800, 1400), size: rand(0.5, 1), color: Math.random() < 0.25 ? pick(BOW) : pick(WATER.slice(1)), shrink: true, fade: 0.9 });
  }
}

// Drying up: returns its dryness (a prop: dry all over by now) for plumpUp(). `tempo` 0.5 is twice as quick.
export async function dryUp(g, { tempo = 1 } = {}) {
  const me = g.me, p = me.pose, s = me.s, dry = dryness(me);
  p.eyes = 'closed';
  setShape(me, 'normal', 'front');
  // Legs in, two by two.
  for (const look of ['nubs2', 'nubs1', 'tuck1']) {
    showLook(me, look);
    fx.emit({ kind: 'square', x: me.x - 6 * s, y: me.y - s, vx: -5 * s, vy: -4 * s, g: 20 * s, life: 300, size: 0.6, color: WATER[2], fade: 1 });
    fx.emit({ kind: 'square', x: me.x + 6 * s, y: me.y - s, vx: 5 * s, vy: -4 * s, g: 20 * s, life: 300, size: 0.6, color: WATER[2], fade: 1 });
    await wait(260 * tempo, g);
  }
  // The water goes, and the color with it, from the top down; it shrinks fold by fold.
  let next = 0;
  const steam = () => { if (clockNow() > next) { next = clockNow() + 70 * tempo; evaporate(me); } };
  const go = async (a, z, ms) => animate(ms * tempo, g, t => { dry.to = lerp(a, z, t); steam(); });
  await go(0, 0.3, 700);
  showLook(me, 'tuck2');
  await go(0.3, 0.7, 800);
  showLook(me, 'tun');
  await go(0.7, 1, 700);
  // The last of it: a creak, and it's still.
  for (const a of [0.05, -0.05, 0.025, 0]) { me.rot = a; await wait(70 * tempo, g); }
  fx.burst(me.x, me.y, s, ['#E7D6AE', '#CDB784'], 6, 5, 0, 320);
  return dry;
}

// ---------- the drop ----------
const DROP = ['..w..', '..w..', '.wab.', '.waB.', 'waabB', 'wabbB', '.bBB.'];
const RIM = { w: '#FFFFFF', a: '#D5F1FF', b: '#8FD3FF', B: '#5DB4F2' };

// A drop of water: at (x, y), `k` grown, with a rainbow glinting through it.
export function dropProp(me) {
  const o = { kind: 'drop', owner: me, x: me.x, y: 0, k: 0, drawFront(now) {
    if (o.k <= 0) return;
    const u = me.s * 0.8 * o.k, ctx = env.ctx;
    DROP.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'b' ? blendHex(BOW[(Math.floor(now / 110) + r + c) % BOW.length], RIM.b, 0.35) : RIM[ch];
      ctx.fillRect(o.x + (c - 2.5) * u, o.y + (r - 7) * u, u + 0.5, u + 0.5);
    }));
  } };
  props.add(o);
  return o;
}

// Where it lands: a ring that runs out, and a crown of little drops.
export function splash(me, x, y, n = 12) {
  const s = me.s;
  for (let k = 0; k < n; k++) {
    const a = -Math.PI * (0.12 + 0.76 * (k + 0.5) / n), v = rand(13, 21) * s;
    fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 52 * s, life: rand(420, 680), size: rand(0.6, 1.1), color: k % 3 ? pick(WATER) : BOW[k % 6], shrink: true, fade: 0.95 });
  }
  const t0 = clockNow(), ring = { kind: 'ring', owner: me, drawFront(now) {
    const t = (now - t0) / 380, ctx = env.ctx;
    if (t >= 1) { props.delete(ring); return; }
    ctx.save(); ctx.globalAlpha = 0.8 * (1 - t); ctx.strokeStyle = '#D5F1FF'; ctx.lineWidth = Math.max(1, s * 0.8 * (1 - t * 0.5));
    ctx.beginPath(); ctx.ellipse(x, y, (3 + 13 * easeOut(t)) * s, (1 + 3.5 * easeOut(t)) * s, 0, 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
  } };
  props.add(ring);
}

// A little rainbow over it, in the spray; it comes and goes by itself over ms.
export function mistbow(me, ms = 1900) {
  const t0 = clockNow(), s = me.s, bow = { kind: 'mistbow', owner: me, draw(now) {
    const t = (now - t0) / ms, ctx = env.ctx;
    if (t >= 1) { props.delete(bow); return; }
    ctx.save(); ctx.globalAlpha = 0.75 * Math.min(1, t * 4, (1 - t) * 2.5);
    const reach = Math.PI * easeInOut(Math.min(1, t * 2.6));
    for (let k = 0; k < BOW.length; k++) {
      ctx.fillStyle = BOW[k];
      const r = 15 - k, steps = Math.ceil(r * 3.4);
      let last = '';
      for (let i = 0; i <= steps; i++) {                         // its own pixels, in a half circle from left to right
        const a = Math.PI * i / steps;
        if (a > reach) break;
        const c = Math.round(-Math.cos(a) * r), q = Math.round(-Math.sin(a) * r), key = c + ',' + q;
        if (key !== last) ctx.fillRect(onPixel(Math.round(me.x) + c * s - s / 2), Math.round(me.y) + q * s - 3 * s, s, s);
        last = key;
      }
    }
    ctx.restore();
  } };
  props.add(bow);
}

// One drop, and it's back: `dry` is what dryUp() returned.
export async function plumpUp(g, dry, { tempo = 1, bow = true } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  dry ??= Object.assign(dryness(me), { to: 1 });
  me.rot = 0;
  // The drop: it swells, trembles, and lets go.
  const drop = dropProp(me), high = 14 * s, top = () => me.y - me.jump - (me.shape.bh + me.shape.leg) * s;
  await animate(620 * tempo, g, t => { drop.k = easeOut(t); drop.x = me.x + (t > 0.6 ? Math.sin(t * 70) * 0.35 * s : 0); drop.y = top() - high; });
  await animate(260, g, t => { drop.y = lerp(top() - high, top() + s, t * t); });
  props.delete(drop);
  splash(me, me.x, top());
  pulse(me, 'normal');
  me.shape = { ...me.target, bh: me.target.bh - 2, bw: me.target.bw + 2 };
  // It runs down it, and the color comes back behind it.
  await animate(900 * tempo, g, t => { dry.edge = dry.from = easeInOut(t); });
  dry.edge = null; dry.from = 0; dry.to = 0;
  // It fills up. Rounder, and rounder...
  for (const look of ['tuck2', 'tuck1']) {
    showLook(me, look);
    for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(3, 9) * s, vx: rand(-4, 4) * s, vy: -rand(3, 8) * s, life: rand(400, 700), size: rand(0.4, 0.7), color: pick(BOW), shrink: true, fade: 0.9 });
    await wait(300 * tempo, g);
  }
  // ...and pop, pop, pop, its legs.
  for (const look of ['nubs1', 'nubs2', null]) {
    showLook(me, look);
    me.shape.leg = me.target.leg;
    const out = look === 'nubs1' ? 3 : 6;
    for (const side of [-1, 1]) fx.burst(me.x + side * out * s, me.y - (look ? 1 : 4) * s, s, [WATER[0], WATER[1]], 4, 6, 0, 240);
    await wait(170 * tempo, g);
  }
  props.delete(dry);
  if (bow) mistbow(me);
  // It wobbles like jelly.
  p.eyes = 'wide';
  const full = me.shapes.normal, t0 = clockNow();
  await animate(760, g, t => {
    const k = Math.sin((clockNow() - t0) / 1000 * 21) * (1 - t) * 2.2;
    me.shape = { bw: full.bw + Math.round(k), bh: full.bh - Math.round(k), leg: full.leg };
    me.nextMorph = clockNow() + 45;
  });
  setShape(me, 'normal', 'front'); snapShape(me);
  p.eyes = 'center';
  for (let k = 0; k < 3; k++) laterIn(g, () => fx.star(me.x + rand(-7, 7) * s, me.y - rand(9, 17) * s, 460), k * 150);
}

// Back to itself at once, when it was interrupted.
export function backToFull(me, dry) {
  if (dry) props.delete(dry);
  Object.assign(me.pose, { variant: null, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Dries up',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      if (me.pose.sit) me.pose.sit = false;
      me.dryness = await dryUp(g);
      await wait(300, g);
    },
    // Not a z, not a breath: nothing at all.
    sleeping(me) { me.pose.breath = false; },
    zeds: () => false,
    async wakeUp(g) {
      const me = g.me;
      await plumpUp(g, me.dryness);
      me.dryness = null;
      await wait(500, g);
    },
  },
};
