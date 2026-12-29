// Travelling the old way (a zombie): it folds its arms, shuts its eyes and goes down into the ground
// where it stands, until only its daisy shows, and that goes too. Over at the other end the earth
// stirs. The daisy comes up and has a look, a hand comes up beside it and feels about, and then up
// out of the ground it climbs, and pats the dirt off its suit.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, chance, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, square } from '../pixels.js';
import * as fx from '../particles.js';
import { moundOf } from './burrow.js';
import { armCells } from './loosearm.js';

const DIRT = ['#B07C46', '#8A5A32', '#6A4122'], GRASS = ['#5E9A4C', '#7DB865'];
const HOLE = 10;                 // how wide the earth is dug up (its pixels)

const tall = me => me.shape.bh + me.shape.leg;
const flowerUp = me => 1 - 3.5 / tall(me);          // in the ground up to its flower

function dirt(x, y, s, n, spread = 1) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-5, 5) * s * spread, y: y - s, vx: rand(-6, 6) * s * spread, vy: -rand(6, 15) * s, g: 70 * s,
      life: rand(350, 560), size: rand(0.5, 0.9), color: pick(i % 4 ? DIRT : GRASS), fade: 1 });
  }
}

// Its hand sticking up out of the ground at x, `out` (0..1) of the arm showing, leaning by `lean`.
function handProp(me, at) {
  const cells = armCells(me).map(([j, k, t, ink]) => square(j, -k - 1, t, ink)), n = 4;          // upside down: the hand on top
  const hand = { kind: 'gravehand', owner: me, x: at.x, y: at.y, out: 0, lean: 0 };
  hand.drawFront = now => {
    if (hand.out <= 0) return;
    const ctx = env.ctx, s = me.s;
    ctx.save();
    ctx.beginPath(); ctx.rect(hand.x - 20 * s, hand.y - 20 * s, 40 * s, 20 * s); ctx.clip();
    ctx.translate(Math.round(hand.x), Math.round(hand.y + (1 - hand.out) * n * s));
    ctx.rotate(hand.lean);
    blit(cells, 0, -(n / 2) * s, s, now, me.look);
    ctx.restore();
  };
  props.add(hand);
  return hand;
}

export async function goUnder(g, mound) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x;
  setShape(me, 'normal', 'front');
  Object.assign(mound, { x: x0, y: me.y, rows: 2, crater: false });
  Object.assign(p, { armL: 'crossed', armR: 'crossed', eyes: 'closed' });
  await wait(320, g);
  let next = 0;
  await animate(760, g, t => {
    me.sink = flowerUp(me) * easeInOut(t);
    mound.w = HOLE * Math.min(1, t * 2);
    me.x = x0 + (Math.floor(t * 26) % 2 ? 0.35 : -0.35) * s;
    if (clockNow() > next) { next = clockNow() + 70; dirt(x0, me.y, s, 2); }
  });
  me.x = x0;
  await wait(260, g);                                 // pushing up a daisy
  await animate(150, g, t => { me.sink = lerp(flowerUp(me), 1, t); });
  me.sink = 1;
  await animate(200, g, t => { mound.w = HOLE * (1 - t); });
}

export async function climbOut(g, mound) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x, side = me.x < env.W / 2 ? 1 : -1;
  Object.assign(mound, { x: x0, y: me.y, rows: 2, crater: false });
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
  // The earth stirs, and up comes the daisy.
  await animate(260, g, t => { mound.w = HOLE * t; mound.x = x0 + (Math.floor(t * 18) % 2 ? 0.5 : -0.5) * s; });
  mound.x = x0;
  dirt(x0, me.y, s, 4);
  await animate(200, g, t => { me.sink = lerp(1, flowerUp(me), easeOut(t)); });
  await wait(260, g);
  // A hand feels about: here? there? It pats the ground.
  const hand = handProp(me, { x: x0 + side * 6 * s, y: me.y });
  try {
    dirt(hand.x, me.y, s, 5, 0.4);
    await animate(150, g, t => { hand.out = easeOut(t); });
    await animate(620, g, t => { hand.lean = 0.5 * Math.sin(t * Math.PI * 3); });
    await animate(140, g, t => { hand.lean = side * 1.1 * t; });
    // And up he climbs, leaning on it.
    dirt(x0, me.y, s, 9);
    p.eyes = 'wide';
    let next = 0;
    await animate(520, g, t => {
      me.sink = flowerUp(me) * (1 - easeInOut(t));
      hand.out = 1 - clamp(t * 1.6 - 0.6, 0, 1);
      me.x = x0 + (Math.floor(t * 16) % 2 ? 0.3 : -0.3) * s * (1 - t);
      if (clockNow() > next) { next = clockNow() + 60; dirt(x0, me.y, s, 2); }
    });
  } finally { props.delete(hand); }
  me.sink = 0; me.x = x0;
  // He pats his suit clean.
  p.eyes = 'down';
  p.armsFront = true;
  await animate(620, g, t => {
    const k = Math.sin(t * Math.PI * 6);
    p.armL = -0.35 + 0.25 * k; p.armR = -0.35 - 0.25 * k;
    mound.w = HOLE * (1 - t);
    if (chance(0.3)) dirt(x0, me.y - rand(2, 5) * s, s, 1, 0.6);
  });
  mound.w = 0;
}

export default {
  label: 'Underground',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    if (!spotPoint(me, spot)) return;
    const mound = moundOf(me);
    try {
      await goUnder(g, mound);
      await wait(320, g);
      const end = spotPoint(me, spot);
      if (!end) return;
      me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      await climbOut(g, mound);
    } finally {
      props.delete(mound);
      me.sink = 0;
      Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
    }
  },
};
