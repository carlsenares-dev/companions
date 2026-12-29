// Bamboo for a red panda: only the leaves. It sits down on its bottom, pulls up a sprig in one paw (it has
// an extra "thumb" for that) and nibbles off leaf after leaf, eyes shut, until there's nothing left but the
// bare stalk. It looks at that from both sides, and throws it over its shoulder.
//
// With Domino the panda about, who likes the stalk best, nothing goes to waste: it's tossed over to Domino,
// who sits down with it and crunches it up. sharing() is that part, with both run tokens (its own first),
// for the gallery; it needs the host's hooks.playWith (runtime/index.js).
//
// Its design's looks "sit" (on its bottom, soles to you) and "chew" (the same, its mouth full).

import { clockNow } from '../clock.js';
import { may, env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pointOf, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { free, sameSurface } from './company.js';

const AGAIN = 4 * 60000;         // Domino gets a stalk at most once in this long (ms), at normal activity
const NEAR = 170;                // how far it can throw one (its pixels)
const GREEN = { stalk: '#8FC75F', joint: '#4C8F45', leaf: '#62AE52', light: '#9BD46C' };
const TALL = 11;                 // the stalk, its pixels
// Its leaves, from the top: where each sits on the stalk, and to which side.
const LEAVES = [[10, 1], [9, -1], [7, 1], [6, -1], [4, 1]];

// The sprig, its lower end at (0, 0), with its first `gone` leaves off it and `eaten` of its stalk from the top.
function sprig(gone, eaten, firstLeaf = 1) {
  const px = [];
  for (let k = 0; k < TALL - eaten; k++) px.push([0, -k, k % 4 === 3 ? GREEN.joint : GREEN.stalk]);
  LEAVES.slice(gone).forEach(([k, side], i) => {
    for (const [c, r, t] of [[1, 0, 'leaf'], [2, 0, 'leaf'], [2, -1, 'light'], [3, 0, 'leaf'], [3, -1, 'light'], [4, 1, 'leaf'], [4, 0, 'leaf']]) px.push(firstLeaf === 1 || i ? [side * c, -k + r, GREEN[t]] : [side * c, -k + r, GREEN[t], firstLeaf]);
  });
  return px;
}

// The sprig as a prop: held at at(), a point read as it's drawn, turned by `turn`.
function sprigProp(me, at, scale = 1) {
  const o = { kind: 'sprig', owner: me, gone: 0, eaten: 0, at, turn: 0, up: 0, alpha: 1, drawFront(now) {
    const q = o.at(), ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y + (1 - o.up) * 8 * me.s)); ctx.rotate(o.turn);
    if (scale === 1) blit(sprig(o.gone, o.eaten), -me.s / 2, 0, me.s, now, null);
    else {
      ctx.scale(scale, scale);
      const px = sprig(o.gone, o.eaten, o.leaf);
      blit(px.filter(q => q.length === 3), -me.s / 2, 0, me.s, now, null);
      const leaf = px.filter(q => q.length === 4);
      if (leaf.length) {
        ctx.globalAlpha *= o.leaf;
        blit(leaf.map(([c, r, color]) => [c, r, color]), -me.s / 2, 0, me.s, now, null);
      }
    }
    ctx.restore();
  } };
  if (scale !== 1) o.leaf = 1;
  props.add(o);
  return o;
}

function crumbs(x, y, s) {
  for (let k = 0; k < 5; k++) fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: rand(-10, 10) * s, vy: -rand(3, 10) * s, g: 60 * s, life: rand(300, 460), size: rand(0.35, 0.6), color: pick([GREEN.leaf, GREEN.light, GREEN.joint]), fade: 1 });
}

// Down onto its bottom, facing you, in a look ("sit") without legs of its own.
export function sitDown(me, dust = true) {
  Object.assign(me.pose, { variant: 'sit', legs: 'none', eyes: 'center' });
  const shape = { ...me.shapes.normal, bh: me.design.body.variants.sit.art.length, leg: 0 };
  if (dust) me.shape = shape;
  me.target = { ...shape, view: 'front', face: me.face };
  if (dust) fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 280);
}
function getUp(me) {
  Object.assign(me.pose, { variant: null, legs: 'stand', armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
  setShape(me, 'normal', 'front');
}

// Leaf by leaf, down to the stalk; returns the bare stalk, still in its paw.
async function nibble(g) {
  const me = g.me, p = me.pose, s = me.s;
  sitDown(me);
  await wait(320, g);
  const mouth = () => pointOf(me, me.design.body.mouths[0]);
  const o = sprigProp(me, () => ({ x: me.x + 8 * s, y: me.y - 2 * s }));
  o.turn = 0.15;
  Object.assign(p, { armR: 0.5, armsFront: true, eyes: 'right' });
  await animate(280, g, t => { o.up = easeOut(t); });
  fx.star(me.x + 7 * s, mouth().y - 8 * s, 380);
  await wait(420, g);
  while (o.gone < LEAVES.length) {
    // The next leaf comes up to its mouth, the sprig held across like a flute...
    const [k, side] = LEAVES[o.gone], a = o.at(), turn = o.turn, turnTo = side > 0 ? -1.5 : -1.72;
    const end = () => ({ x: mouth().x + (1 - k * Math.sin(turnTo)) * s, y: mouth().y + (k * Math.cos(turnTo) - 1) * s });
    await animate(240, g, t => { const e = end(), q = easeOut(t); o.at = () => ({ x: lerp(a.x, e.x, q), y: lerp(a.y, e.y, q) }); o.turn = lerp(turn, turnTo, q); });
    o.at = end;
    p.variant = 'chew';
    await wait(120, g);
    // ...and it's gone, and it chews on it with its eyes shut.
    o.gone++;
    crumbs(mouth().x, mouth().y, s);
    p.eyes = 'closed';
    for (let i = 0; i < 3; i++) { p.variant = 'sit'; await wait(105, g); p.variant = 'chew'; await wait(105, g); }
    p.variant = 'sit';
    await wait(rand(120, 320), g);
    p.eyes = 'right';
  }
  // Nothing left but the stalk. It turns it round. Still nothing.
  const b = o.at(), t1 = o.turn;
  await animate(260, g, t => { o.at = () => ({ x: lerp(b.x, me.x + 8 * s, easeOut(t)), y: lerp(b.y, me.y - 3 * s, easeOut(t)) }); o.turn = lerp(t1, 0.1, t); });
  await wait(380, g);
  return o;
}

// The bare stalk, thrown: it leaves its paw in an arc to `to()` over ms, `spins` times round.
async function toss(g, o, to, ms, high, spins) {
  const a = o.at(), turn = o.turn;
  g.me.pose.armR = 2.3;
  await animate(ms, g, t => { const e = to(); o.at = () => ({ x: lerp(a.x, e.x, t), y: lerp(a.y, e.y, t) - 4 * high * g.me.s * t * (1 - t) }); o.turn = turn + spins * Math.PI * 2 * t; });
  g.me.pose.armR = 'side';
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, o = await nibble(g);
  p.eyes = 'closed';
  const x = me.x - 20 * s, y = me.y;
  await toss(g, o, () => ({ x, y }), 620, 13, -1.25);
  fx.burst(x, y, s, ['#E9E2D8', '#D8CFC2'], 4, 4, 0, 260);
  if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * s, s);
  await animate(700, g, t => { o.alpha = 1 - t; });
  props.delete(o);
}

export async function sharing(g, gF) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose, looks = F.design.body.variants || {};
  if (!sameSurface(me, F)) return;
  try {
    const side = Math.sign(F.x - me.x) || 1;
    q.eyes = side > 0 ? 'left' : 'right';
    const o = await nibble(g);
    // Nothing for her, but she knows somebody. Over it goes.
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(300, g);
    Object.assign(q, { armL: 'up', armR: 'up', eyes: 'up' });
    const mouth = () => pointOf(F, F.design.body.mouths?.[0] || [F.shapes.normal.bw / 2, F.shapes.normal.bh / 2]);
    const held = () => ({ x: mouth().x, y: Math.min(F.y - F.s, mouth().y + (TALL - 1 - o.eaten) * F.s) });   // upright before it, its top at its mouth once it's short
    await toss(g, o, held, 760, 16, 1);
    o.turn = 0;
    o.at = held;
    // Domino sits down with it and crunches it up (any other friend just holds on to it, and thanks her).
    if (looks.sit && looks.chew) {
      Object.assign(q, { variant: 'sit', legs: 'none' });
      F.shape = { ...F.shapes.normal, leg: 0 }; F.target = { ...F.shape, view: 'front', face: F.face };
    }
    Object.assign(q, { armL: -1.1, armR: -1.1, armsFront: true, eyes: 'center' });
    await wait(300, gF);
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    const crunch = (async () => {
      const t0 = clockNow();
      while (clockNow() - t0 < 2200) {
        if (looks.chew) q.variant = 'chew';
        crumbs(mouth().x, mouth().y, F.s);
        await wait(130, gF);
        if (looks.sit) q.variant = 'sit';
        q.eyes = 'closed';
        o.eaten = Math.min(TALL, Math.round(TALL * (clockNow() - t0) / 2000));       // eaten from the top
        await wait(210, gF);
      }
    })();
    crunch.catch(() => {});
    p.eyes = 'closed';
    if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * me.s, me.s);
    await crunch;
    props.delete(o);
  } finally {
    getUp(me);
    Object.assign(q, { variant: null, legs: 'stand', armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
    setShape(F, 'normal', 'front');
  }
}

// It sits with a sprig, nibbles all five leaves and tucks the stalk away.
async function quiet(g) {
  const me = g.me, p = me.pose, { variant, eyes, legs, armR, armsFront } = p, { target, view, face } = me;
  if (!me.anchor) return;
  const shape = { ...me.shape };
  setShape(me, 'normal', 'front');
  let o;
  try {
    await wait(700, g);
    sitDown(me, false);
    const mouth = () => cellPoint(me, me.design.body.mouths[0]);
    const scale = 0.55;
    let dx = 4, dy = 1;
    o = sprigProp(me, () => { const q = mouth(); return { x: q.x + dx * me.s, y: q.y + dy * me.s }; }, scale);
    o.alpha = 0;
    o.up = 1;
    p.eyes = 'right'; p.armsFront = true;
    await animate(1000, g, t => {
      const q = easeInOut(t);
      o.alpha = q; dy = lerp(3, 1, q); p.armR = -0.65 * q;
    });
    for (const [k, side] of LEAVES) {
      const from = { x: dx, y: dy, turn: o.turn }, angle = side > 0 ? -1.05 : -1.65;
      const x = scale * (-k * Math.sin(angle) - side * 2 * Math.cos(angle));
      const y = scale * (k * Math.cos(angle) - side * 2 * Math.sin(angle));
      await animate(800, g, t => {
        const q = easeInOut(t);
        dx = lerp(from.x, x, q); dy = lerp(from.y, y, q); o.turn = lerp(from.turn, angle, q);
      });
      p.variant = 'chew'; p.eyes = 'closed';
      await animate(700, g, t => { o.leaf = 1 - easeInOut(t); });
      o.gone++; o.leaf = 1; p.variant = 'sit'; p.eyes = 'right';
      await wait(300, g);
    }
    const from = { x: dx, y: dy, turn: o.turn };
    await animate(1350, g, t => {
      const q = easeInOut(t);
      dx = lerp(from.x, 3, q); dy = lerp(from.y, 3, q); o.turn = lerp(from.turn, 0.2, q);
      p.armR = -0.65 * (1 - q); o.alpha = 1 - q;
    });
    p.eyes = 'closed';
    await wait(450, g);
  } finally {
    if (o) props.delete(o);
    Object.assign(p, { variant, eyes, legs, armR, armsFront });
    Object.assign(me, { target, shape, view, face });
  }
}

export default {
  label: 'Eats leaves',
  size: ['small', 'medium'],
  partners: ['panda'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, due = !me.idle || clockNow() - (me.sharedAt ?? -Infinity) > AGAIN * gatherings().wait;
    standHere(me);
    if (!me.anchor) return;
    const friend = due && cast.find(o => o.design.id === 'panda' && free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s);
    if (friend && hooks.playWith?.(me, [friend], ([gG, gF]) => sharing(gG, gF))) { me.sharedAt = clockNow(); return; }   // together from here
    setShape(me, 'normal', 'front');
    await wait(160, g);
    try { await alone(g); } finally { getUp(me); }
    pulse(me, 'stretch');
    await wait(200, g);
  },
};
