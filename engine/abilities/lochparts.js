// Nessie's own little loch, in parts: the strip of water she always has with her, her humps and
// her head and neck, for her moves (gliding: lochglide.js, diving: dipaway.js, and so on). Not an
// ability itself.
//
// At rest it's all one drawing, the water as part of it (with a "cycle" of frames, so it moves).
// For a move the drawing is taken apart without anything jumping: she shows only her head and neck
// (her "neck" look), going down into the water by me.sink, and a prop draws the rest exactly where
// it was: the humps behind her and the water in front, flush with the edge she's on. So the water
// can stay behind, drain away or well up, and head and humps go under and come up one by one.
//
// What floats or comes up in the water is a "thing": { item (one of the design's "items"), at (its
// middle, in her pixels from hers, + the way she faces), up (0 under water .. 1 up), bobs }.

import { clockNow } from '../clock.js';
import { env, animate, clamp, easeInOut, easeOut, lerp, rand } from '../core.js';
import { setShape } from '../companion.js';
import { itemArt } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit, mirror } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { waterOf, splash, drops, bubbles } from './water.js';

export const DEEP = 4;            // how many rows of water there are, the crest included
const EVERY = 260, FRAMES = 4;    // the water moves in step with the design's "cycle"
export const HALF = 7;            // how far the water reaches to either side of her middle
const HEAD_ROWS = 9;              // of her head and neck, the rows that show when only her eyes look out

const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// The two humps she's drawn with.
export const HUMPS = () => [{ item: 'humplet', at: -6, up: 1 }, { item: 'hump', at: -2, up: 1 }];

// The strip of water from column l to r, `rows` deep, in frame f: a crest of foam that wanders
// along, light water under it, deep water at the edge.
function strip(l, r, rows, f) {
  const px = [];
  for (let c = l; c <= r; c++) {
    const k = (((c + 11 + 2 * f) % 8) + 8) % 8, end = Math.min(c - l, r - c);
    if (rows > 3 && end >= 2 && k < 3) px.push([c, -4, '@F']);
    if (rows > 2 && end >= 1) px.push([c, -3, k < 3 ? '@H' : '@F']);
    if (rows > 1) px.push([c, -2, end === 0 ? '@H' : k < 4 || k === 7 ? '@A' : '@H']);
    px.push([c, -1, end === 0 ? '@A' : k > 0 && k < 6 ? '@D' : '@A']);
  }
  return px;
}

// Which of its frames the water shows at a time.
export const wave = (now, pace) => Math.floor(now * pace / EVERY) % FRAMES;

// How much further before her the water has to reach for her head to go through it (her pixels): nothing while it's
// well above the water or well under it.
const wider = me => {
  const k = me.pose.variant === 'neck' ? me.sink || 0 : 0;
  return clamp(Math.min((k - 0.16) / 0.12, (1 - k) / 0.2), 0, 1) * (Math.ceil(me.shape.bw / 2) + 1 - HALF);
};

// Her loch as a prop: its water in front of everyone, its things behind her. It goes where she goes
// (x and y null) or stays at x, y; `w` (0..1) is how much of it is there, `back` and `fore` how far
// it reaches behind and before her, `pace` how fast it moves. All live.
export function lochProp(me, { things = [], ...rest } = {}) {
  const loch = { kind: 'loch', owner: me, alpha: 1, x: null, y: null, w: 1, back: HALF, fore: HALF, pace: 1, face: null, things, ...rest };
  const at = () => ({ x: loch.x ?? me.x, y: loch.y ?? me.y, face: loch.face ?? me.face });
  loch.draw = now => {
    if (!loch.things.some(t => t.up > 0) || me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, q = at(), look = lookOf(me);
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, Math.round(q.y) + 1e5); ctx.clip();
    for (const t of loch.things) {
      const art = t.up > 0 && itemArt(look.design || me.design, t.item);
      if (!art) continue;
      const deep = -Math.min(...art.px.map(p => p[1])) * (1 - t.up);
      const faces = q.face * (t.turned ? -1 : 1);
      blit(faces < 0 ? mirror(art.px) : art.px, q.x + q.face * t.at * s, q.y + deep * s - (t.bobs ? 0.45 * Math.sin(now / 260) * s : 0) - (t.lift || 0) * s, s, now, look);
    }
    ctx.restore();
  };
  loch.drawFront = now => {
    if (loch.w <= 0.02 || me.alpha <= 0) return;
    const q = at(), rows = clamp(Math.ceil(DEEP * loch.w * 1.5), 1, DEEP);
    const fore = loch.x === null ? Math.max(loch.fore, HALF + wider(me)) : loch.fore;
    const px = strip(-Math.max(1, Math.round(loch.back * loch.w)), Math.max(1, Math.round(fore * loch.w)) - 1, rows, wave(now, loch.pace));
    blit(q.face < 0 ? mirror(px) : px, q.x, q.y, me.s, now, lookOf(me));
  };
  props.add(loch);
  return loch;
}

// Taken apart: only her head and neck are drawn as her, the rest is the loch's. view: 'side' to
// look the way she goes. together() puts her back into one drawing (also from a `finally`).
export function apart(me, options) {
  me.pose.variant = 'neck';
  return lochProp(me, { things: HUMPS(), ...options });
}
export function together(me, loch) {
  if (loch) props.delete(loch);
  if (me.pose.variant === 'neck') me.pose.variant = null;
  Object.assign(me, { sink: 0, jump: 0, rot: 0, rotAround: 'feet' });
}

// Turned to the side she's going (dir), and round.
export async function turnTo(g, dir) {
  const me = g.me;
  setShape(me, 'side', 'side', dir);
  await animate(me.face === dir ? 90 : 420, g, () => {});
}

// How far she sinks for only her eyes to look out over the water, and to be gone.
export const eyesOnly = me => 1 - HEAD_ROWS / (me.shape.bh + me.shape.leg);
export const PEEK = 'peek', GONE = 'gone', UP = 'up';
const depth = (me, to) => (to === PEEK ? eyesOnly(me) : to === GONE ? 1 : to === UP ? 0 : to);

// Her head goes down or comes up: to PEEK, GONE, UP or a share of her height.
export async function headTo(g, to, ms = 420) {
  const me = g.me, a = me.sink || 0, b = depth(me, to);
  await animate(ms, g, t => { me.sink = lerp(a, b, b < a ? easeOut(t) : easeInOut(t)); });
  me.sink = b;
}

// Where something is on screen at the water (dx: her pixels before her middle).
export const waterAt = (me, dx = 0, loch = null) => ({ x: (loch?.x ?? me.x) + (loch?.face ?? me.face) * dx * me.s, y: (loch?.y ?? me.y) - (DEEP - 1) * me.s });

// Rings of bubbles coming up at dx.
export function bubble(me, dx = 0, n = 3, loch = null) {
  const q = waterAt(me, dx, loch);
  bubbles(me, q.x, q.y, waterOf(me), n, 8);
}
// Something breaks the water at dx: a few drops, or with power a real splash.
export function plop(me, dx = 0, power = 0, loch = null) {
  const q = waterAt(me, dx, loch);
  if (power) splash(me, q.x, q.y + me.s, waterOf(me), power);
  else drops(me, q.x, q.y, waterOf(me), { n: 5, speed: 14, up: 0.9, life: 480 });
}

// One of the loch's things goes under or comes up (`to`: 0..1), a plop with it.
export async function thingTo(g, loch, thing, to, ms = 300) {
  const from = thing.up;
  if (from === to) return;
  plop(g.me, thing.at, 0, loch);
  await animate(ms, g, t => { thing.up = from + (to - from) * easeInOut(t) + (to > from ? 0.16 * Math.sin(Math.PI * t) * t : 0); });
  thing.up = to;
}
// All of them, one after the other, `gap` ms apart, the ones nearest her first.
export async function thingsTo(g, loch, to, { ms = 300, gap = 130 } = {}) {
  const list = [...loch.things].sort((a, b) => Math.abs(a.at) - Math.abs(b.at));
  const from = list.map(t => t.up), all = ms + gap * (list.length - 1), started = new Set();
  await animate(all, g, t => {
    list.forEach((thing, i) => {
      const k = clamp((t * all - i * gap) / ms, 0, 1);
      if (k > 0 && !started.has(i)) { started.add(i); if (from[i] !== to) plop(g.me, thing.at, 0, loch); }
      thing.up = from[i] + (to - from[i]) * easeInOut(k) + (to > from[i] ? 0.16 * Math.sin(Math.PI * k) * k : 0);
    });
  });
  for (const t of list) t.up = to;
}

// The water wells up (to 1) or drains away (to 0).
export async function fill(g, loch, to, ms = 380) {
  const from = loch.w;
  await animate(ms, g, t => { loch.w = lerp(from, to, easeInOut(t)); });
  loch.w = to;
}

// Water left behind at (x, y): it drains away by itself.
export function leaveWater(me, x, y, { ms = 520, face = me.face } = {}) {
  const t0 = clockNow(), left = lochProp(me, { x, y, face, things: [] });
  const front = left.drawFront;
  left.drawFront = now => {
    left.w = 1 - (now - t0) / ms;
    if (left.w <= 0) { props.delete(left); return; }
    front(now);
  };
  return left;
}

// Under she goes, humps and all: her head first, the humps after it, the last one with a splash.
export async function under(g, loch, { ms = 420, power = 0.5 } = {}) {
  const me = g.me, p = me.pose;
  p.eyes = 'closed';
  const humps = thingsTo(g, loch, 0, { ms: 280, gap: 110 });
  humps.catch(() => {});
  await headTo(g, GONE, ms);
  plop(me, 3, power, loch);
  await humps;
}

// Up she comes: her eyes first, looking about, then all of her, then the humps, plop, plop.
export async function upAgain(g, loch, { peek = 600, look = true } = {}) {
  const me = g.me, p = me.pose;
  bubble(me, 2, 4, loch);
  if (peek) {
    p.eyes = 'center';
    await headTo(g, PEEK, 380);
    if (look) {
      for (const e of ['left', 'right']) { p.eyes = e; await animate(peek / 2, g, () => {}); }
      p.eyes = 'center';
    }
  }
  plop(me, 3);
  const humps = animate(160, g, () => {}).then(() => thingsTo(g, loch, 1, { ms: 340, gap: 190 }));
  humps.catch(() => {});
  p.eyes = 'center';
  await headTo(g, UP, 360);
  await humps;
}

// A drop or two running off her as she glides.
export function trickle(me, dx, back) {
  const s = me.s, q = waterAt(me, dx), [foam, light, blue] = waterOf(me);
  fx.emit({ kind: 'square', x: q.x, y: q.y + rand(-1, 1) * s, vx: back * rand(5, 12) * s, vy: -rand(5, 11) * s, g: 60 * s,
    life: rand(260, 420), size: rand(0.45, 0.8), color: [foam, light, light, blue][Math.floor(rand(0, 4))], fade: 1 });
}
