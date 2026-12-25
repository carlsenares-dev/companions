// Pegasus's fight: he carries Zeus's thunder and lightning, and he has wings. Either he rears up,
// lightning gathering crackling on his fore hooves, and stamps down: the lightning runs from his
// hooves along the ground and bursts on the pest. Or he spreads his wings and beats them down
// hard, twice: a gust full of white feathers sweeps across, catches the pest up and tumbles it away.
// Never the same twice running when he can help it; the lightning more often further off.
//
// The lightning is lightning.js's, in his own colors (his mane's gold takes its "A"), the wings
// pegasusflight.js's.

import { clockNow } from '../clock.js';
import { lerp, rand, pick, wait, animate, easeOut, weighted } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, onSurfaceOf } from './weapons.js';
import { lightningOf, bolt, flash, zap, scorch, crackle } from './lightning.js';
import { wingsOf, foldUp, wingColors, REST, UP, DOWN } from './pegasusflight.js';

const REAR = 0.42;               // how far he rears up (radians)
const HIND = 5;                  // his hind hooves, this many of his pixels behind his middle
const FORE = [11, 13];           // his near fore hoof in his side view (below the drawing: his legs)
const SPEED = 85;                // how fast the gust sweeps across, his pixels per second
const BLOWN = 16;                // how far the gust blows the pest, his pixels
const AIR = ['#FFFFFF', '#EEF3FA', '#DCE6F2'];
const easeIn = t => t * t;

// Rearing `k` (0..1) of the way up, pivoting on his hind hooves (the drawing turns round its feet'
// middle, so it's lifted by as much as they'd sink).
export function rear(me, k, dir) {
  const a = REAR * k;
  me.rot = -dir * a;
  me.jump = HIND * me.s * Math.sin(a);
}
// A point of his drawing where it is now, turned with him.
function turned(me, pt) {
  const p = pointOf(me, pt), cx = me.x, cy = me.y, a = me.rot, dx = p.x - cx, dy = p.y - cy;
  return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
}

// Lightning from his hooves.
async function hoofbolt(g, mite) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1;
  const ground = () => groundOf(mite);
  setShape(me, 'side', 'side', dir);
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(200, g);
  let charge = null;
  try {
    // Up he rears, his fore hooves pawing, lightning gathering on them.
    charge = crackle(me, () => turned(me, FORE), { r: 3, every: 55, colors, sparks: 0.7 });
    await animate(520, g, t => {
      rear(me, easeOut(Math.min(1, t * 1.4)), dir);
      p.legs = Math.floor(t * 8) % 2 ? 'spread' : 'stand';
    });
    await wait(140, g);
    // He stamps down: the lightning runs from his hooves along the ground to the pest.
    await animate(110, g, t => rear(me, 1 - easeIn(t), dir));
    rear(me, 0, dir);
    p.legs = 'stand';
    charge.stop(); charge = null;
    pulse(me, 'sideSquash');
    const hoof = { x: me.x + dir * 5 * s, y: me.y };
    flash(me, hoof.x, hoof.y - s, 6, 220, colors);
    zap(me, hoof.x, hoof.y - s, 6, 12, colors);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - s) });
    bolt(me, () => hoof, target, { grow: 110, hold: 260, fade: 240, forks: 2, width: 2, jag: 1.6, step: 4, colors, tempo });
    await wait(130, g);
    const hit = target();
    flash(me, hit.x, hit.y, 10, 300, colors);
    zap(me, hit.x, hit.y, 14, 20, colors);
    fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
    scorch(me, hit.x, ground(), { wide: 4 });
    mite.hit = 1;
    killMite(mite);
    await wait(320, g);
    // A toss of his head.
    await animate(300, g, t => rear(me, 0.25 * Math.sin(Math.PI * t), dir));
  } finally {
    charge?.stop();
    me.rot = 0; me.jump = 0;
    Object.assign(p, { legs: 'stand', eyes: 'center' });
  }
}

// One beat's gust from his wings toward x: streaks of air and a few white feathers, low and high.
function gust(me, dir, x) {
  const s = me.s, x0 = me.x + dir * 4 * s, dist = Math.max(10 * s, Math.abs(x - x0) + 6 * s), feathers = wingColors(me);
  for (let n = 0; n < 20; n++) {
    const v = rand(0.8, 1.2) * SPEED * s, air = n % 5 !== 0;
    fx.emit({ kind: 'square', x: x0 + dir * rand(0, 4) * s, y: me.y - rand(2, 12) * s, vx: dir * v, vy: rand(-4, 3) * s,
      life: (dist / v) * 1000 * rand(0.9, 1.2), size: air ? rand(0.3, 0.5) : rand(0.5, 0.8), color: air ? pick(AIR) : pick(feathers), shrink: !air, fade: air ? 0.6 : 0.9 });
  }
}

// A buffet of his wings.
async function wingbuffet(g, mite) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
  setShape(me, 'side', 'side', dir);
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(200, g);
  let w = null;
  try {
    // His wings spread and raised high, rearing a little.
    w = wingsOf(me);
    p.variant = 'fly';
    await animate(380, g, t => { w.turn = lerp(REST, UP + 0.15, easeOut(t)); rear(me, 0.35 * easeOut(t), dir); });
    // Two hard beats; the second gust catches it.
    let arrive = 0;
    for (let k = 0; k < 2; k++) {
      await animate(120, g, t => { w.turn = lerp(UP + 0.15, DOWN, easeIn(t)); rear(me, lerp(0.35, 0.1, t), dir); });
      pulse(me, 'sideSquash');
      gust(me, dir, mite.x);
      arrive = clockNow() + (Math.max(0, Math.abs(mite.x - me.x) - 4 * s) / (SPEED * s)) * 1000;
      await animate(k ? 160 : 260, g, t => { w.turn = lerp(DOWN, UP + 0.15, easeOut(t)); rear(me, lerp(0.1, 0.35, t), dir); });
    }
    while (clockNow() < arrive) await wait(16, g);
    // It's caught up and tumbled away, a feather or two whirling with it.
    mite.hit = 1;
    const ground = groundOf(mite), x0 = mite.x, y0 = mite.y, x1 = onSurfaceOf(mite, x0 + dir * BLOWN * s, 4 * s);
    mite.ledge = null;
    const settle = animate(300, g, t => { w.turn = lerp(UP + 0.15, REST, easeOut(t)); rear(me, 0.35 * (1 - t), dir); });
    settle.catch(() => {});
    await animate(560, g, t => {
      mite.x = lerp(x0, x1, easeOut(t));
      mite.y = y0 - Math.sin(Math.PI * t) * 10 * s;
      mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: mite.x + rand(-3, 3) * s, y: mite.y - rand(0, 4) * s, vx: dir * rand(2, 8) * s, vy: -rand(2, 6) * s,
        life: 260, size: rand(0.4, 0.6), color: pick(AIR), shrink: true, fade: 1 });
    });
    await settle;
    mite.y = y0;
    fx.burst(mite.x, ground - s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 8, 10, 320);
    killMite(mite);
    await wait(300, g);
  } finally {
    foldUp(me, w);
    me.rot = 0; me.jump = 0;
    p.eyes = 'center';
  }
}

// A move, and after it: the pest gone for sure, and facing you again (a duel calls the moves
// themselves).
const move = (label, fn) => ({ label, async attack(g, mite) {
  await fn(g, mite);
  if (mite.alive) killMite(mite);
  setShape(g.me, 'normal', 'front');
  await wait(180, g);
} });
const AFAR = 64;
export const MOVES = [
  { id: 'hoofbolt', move: move('Lightning from his hooves', hoofbolt), near: 1, far: 2.5, duel: 2, reach: AFAR },
  { id: 'wingbuffet', move: move('A buffet of his wings', wingbuffet), near: 2, far: 1, duel: 1.5 },
];
const FAR = 24;

export default {
  label: 'Lightning from his hooves, a buffet of his wings',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
