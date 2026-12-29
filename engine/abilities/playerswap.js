// The swap (two player skins): they meet, and each has brought a block in its own colors for the other. They
// hold them out both at once: bump. Again: bump. After you. No, after you. And both at once, with a run-up:
// boing, both blocks fly up, everyone's arms go everywhere, and each comes down in the wrong pair of
// hands. Which are the right ones. Each hugs the other's block and puts it away.
//
// Later that block turns up in what it builds, for as long as both are on screen (playergift.js).

import { clockNow } from '../clock.js';
import { may, animate, wait, isCurrent, clamp, lerp, pick, easeInOut, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { HIGH, drawBlock } from './playerblocks.js';
import { exchange, giftOf } from './playergift.js';
import { bob, meet, withFriend } from './playerbows.js';

const AGAIN = 8 * 60000;         // on their own at most once in this long (ms), at normal activity
const NEAR = 90;                 // how far away the friend can be (its pixels)
const APART = 29, SIZE = 0.7;    // how far apart they stand (its pixels), and a block that's carried
let swappedAt = -Infinity;

const isSkin = o => [o.design.moves?.idle].flat().includes('playerswap');

// A block of `of`'s that `me` has in its hands (held: 'hand' on its arm toward `to`, 'chest' or 'free' in the air at x, y).
function carried(me, of, to) {
  const b = { kind: 'gift', owner: me, me, of, to, held: 'hand', size: 0, rot: 0, flat: 0, x: 0, y: 0, drawFront() {
    if (b.size <= 0.05) return;
    const q = b.held === 'free' ? b : where(b);
    drawBlock(b.me, q.x, q.y, { size: b.size, rot: b.rot + (b.held === 'free' ? 0 : b.me.rot), flat: b.flat, n: 1, of: b.of });
  } };
  props.add(b);
  return b;
}
// The middle of its lower edge on screen.
function where({ me, to, held, size }) {
  const s = me.s;
  if (held === 'chest') return { x: me.x, y: me.y - me.jump + me.bob - (me.shape.leg + 1.6) * s };
  const h = handPoint(me, to > 0 ? 'R' : 'L');
  return { x: h.x + to * 2.6 * s * size, y: h.y + HIGH / 2 * size * s };
}
const HOLD = 0.85, OUT = 1.6;     // its arm with the block, and holding it out
const arm = to => (to > 0 ? 'armR' : 'armL');

// Out of its pocket, with a little pride.
async function bring(g, b, late) {
  const me = b.me, p = me.pose, a = arm(b.to);
  await wait(late, g);
  p.eyes = 'center';
  await animate(160, g, t => { p[a] = -0.3 * Math.sin(t * Math.PI); });
  pulse(me, 'stretch');
  await animate(200, g, t => { p[a] = HOLD * easeOut(t); b.size = SIZE * (t + 0.35 * Math.sin(t * Math.PI)); });
  b.size = SIZE;
  p.eyes = b.to > 0 ? 'right' : 'left';
}
// Holds it out, with its whole body: how far (0 back, 1 bump).
function holdOut(b, k) { b.me.pose[arm(b.to)] = HOLD + (OUT - HOLD) * k; b.me.rot = b.to * 0.15 * k; }

export async function swap([ga, gb]) {
  const gA = withFriend(ga, gb), gB = withFriend(gb, ga), A = ga.me, B = gb.me;
  const calm = !may(ga, 'medium');
  const side = await meet(gA, gB, APART, calm);
  if (!side) return;
  const blocks = [], both = f => Promise.all([f(gA, blocks[0], blocks[1]), f(gB, blocks[1], blocks[0])]);
  const middle = () => ({ x: (A.x + B.x) / 2, y: Math.min(A.y, B.y) - 9 * A.s });
  try {
    for (const o of [A, B]) setShape(o, 'normal', 'front');
    A.pose.eyes = side > 0 ? 'right' : 'left'; B.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(200, gA);
    await Promise.all([bob(gA, 190, { to: side }), bob(gB, 190, { to: -side })]);
    await wait(160, gA);
    blocks.push(carried(A, A, side), carried(B, B, -side));
    await Promise.all([bring(gA, blocks[0], 0), bring(gB, blocks[1], 140)]);
    await wait(280, gA);
    if (calm) {
      // One hand above the other. The cushions pass between them.
      await both((g, b) => animate(460, g, t => {
        holdOut(b, 0.6 * easeInOut(t));
        b.me.pose[arm(b.to)] += (g === gA ? 0.75 : -0.65) * t;
      }));
      await wait(240, gA);
      await both((g, b, other) => {
        const from = where(b);
        Object.assign(b, from, { held: 'free' });
        return animate(740, g, t => {
          const k = easeInOut(t), chest = where({ ...other, held: 'chest' });
          b.x = lerp(from.x, chest.x, k);
          b.y = lerp(from.y, chest.y, Math.max(0, 2 * k - 1));
          b.me.rot = b.to * 0.09 * (1 - k);
          b.me.pose[arm(b.to)] = lerp(g === gA ? 2 : 0.65, 0.35, k);
        });
      });
    } else {
      // Here! Bump. Here! Bump.
      for (const [ms, pause] of [[230, 420], [180, 330]]) {
        await both((g, b) => animate(ms, g, t => holdOut(b, t * t)));
        const m = middle(); fx.star(m.x, m.y, 260);
        await both((g, b) => animate(210, g, t => { holdOut(b, 1 - 1.25 * Math.sin(Math.min(1, t * 1.2) * Math.PI / 2)); b.flat = 2 * Math.sin(Math.min(1, t * 2) * Math.PI); }));
        await both((g, b) => animate(90, g, t => { holdOut(b, -0.25 * (1 - t)); b.flat = 0; }));
        await wait(pause, gA);
      }
      // After you. No, after you. They wait ...
      for (const [g, b] of [[gA, blocks[0]], [gB, blocks[1]]]) {
        await bob(g, 260, { deep: 0.5, to: b.to });
        await animate(110, g, t => { b.me.pose[arm(b.to)] = HOLD * t; });
      }
      await wait(420, gA);
      for (const o of [A, B]) o.pose.eyes = 'center';
      await wait(330, gA);
      A.pose.eyes = side > 0 ? 'right' : 'left'; B.pose.eyes = side > 0 ? 'left' : 'right';
      // ... and both at once, with a run-up.
      await both((g, b) => animate(240, g, t => holdOut(b, -0.7 * easeOut(t))));
      await both((g, b) => animate(120, g, t => holdOut(b, lerp(-0.7, 1.15, t))));
      const m = middle();
      for (let k = 0; k < 3; k++) fx.star(m.x + (k - 1) * 5 * A.s, m.y - (k % 2 ? 4 : 0) * A.s, 340);
      // Up they go, over each other, and arms everywhere.
      await both((g, b, other) => {
        const me = b.me, from = where(b), late = g === gA ? 0 : 1, high = 27 + late * 5;
        b.held = 'free';
        const land = () => { const q = where({ me: other.me, to: other.to, held: 'chest' }); return { x: q.x + other.to * 3 * me.s, y: q.y - 2 * me.s }; };
        return animate(1150, g, t => {
          const q = land(), p = me.pose;
          b.x = lerp(from.x, q.x, easeInOut(t)); b.y = lerp(from.y, q.y, t) - 4 * high * me.s * t * (1 - t); b.rot = b.to * t * Math.PI * 4;
          me.rot = b.to * (-0.16 * Math.sin(Math.min(1, t * 1.5) * Math.PI) + 0.04 * Math.sin(t * 40));
          me.jump = 10 * me.s * Math.max(0, Math.min(1, t * 3.4) * (1 - Math.min(1, t * 3.4)));
          p.armL = 1.9 + 0.95 * Math.sin(t * 33 + late); p.armR = 1.9 + 0.95 * Math.cos(t * 33 + late);
          p.legs = t < 0.75 ? (Math.floor(t * 13) % 2 ? 'walkA' : 'walkB') : 'stand';
          p.eyes = t > 0.25 && t < 0.7 ? (b.to > 0 ? 'left' : 'right') : 'center';
        });
      });
    }
    // Plop, plop. Each has the other's.
    for (const b of blocks) { b.me = b.owner = b.me === A ? B : A; b.to = -b.to; b.held = 'chest'; b.rot = 0; Object.assign(b.me, { rot: 0, jump: 0 }); Object.assign(b.me.pose, { armL: 0.35, armR: 0.35, legs: 'stand', eyes: 'center' }); if (!calm) pulse(b.me, 'squash'); }
    exchange(A, B);
    blocks.reverse();                                        // (the one A has comes first again)
    if (!calm) await both((g, b) => animate(170, g, t => { b.flat = 3 * Math.sin(t * Math.PI); }));
    await wait(430, gA);
    // Oh. Oh!
    A.pose.eyes = side > 0 ? 'right' : 'left'; B.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(380, gA);
    await both((g, b) => hug(g, b));
    // Into the pocket with it, and thank you.
    await both((g, b) => stow(g, b));
    await wait(170, gA);
    await Promise.all([bob(gA, 380, { deep: 0.7, to: side }), bob(gB, 380, { deep: 0.7, to: -side })]);
    await wait(240, gA);
  } finally {
    for (const b of blocks) props.delete(b);
    for (const g of [ga, gb]) upright(g);
  }
}
async function hug(g, b) {
  const me = b.me, p = me.pose;
  p.eyes = 'closed'; p.armsFront = true;
  await animate(140, g, t => { p.armL = p.armR = lerp(0.35, -0.5, t); b.flat = 1.4 * t; });
  fx.heart(me.x, me.y - 18 * me.s, me.s);
  await animate(720, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 2); });
  me.rot = 0; b.flat = 0;
}
async function stow(g, b) {
  const me = b.me, p = me.pose, x = me.x, from = where(b);
  p.eyes = 'center'; b.held = 'free';
  await animate(260, g, t => { b.x = from.x + b.to * 4 * me.s * t + me.x - x; b.y = from.y + 2 * me.s * t; b.size = SIZE * (1 - 0.85 * t); p.armL = p.armR = lerp(-0.5, 0, t); });
  b.size = 0; p.armsFront = false; p.armL = p.armR = 'side';
  pulse(me, 'squash');
  fx.star(me.x + b.to * 4 * me.s, me.y - 4 * me.s, 300);
}
// Asked to, with nobody to swap with: it holds one out, to the left, to the right. Then it hugs it itself.
export async function alone(g) {
  const me = g.me, p = me.pose, to = pick([-1, 1]), b = carried(me, me, to);
  standHere(me);
  try {
    setShape(me, 'normal', 'front');
    await bring(g, b, 120);
    await animate(200, g, t => holdOut(b, easeOut(t)));
    await wait(620, g);
    p.eyes = to > 0 ? 'left' : 'right'; await wait(330, g); p.eyes = 'center'; await wait(420, g);
    b.held = 'chest'; me.rot = 0; p.armL = p.armR = 0.35;
    await hug(g, b);
    await stow(g, b);
    await wait(260, g);
  } finally { props.delete(b); upright(g); }
}
function upright(g) {
  const me = g.me;
  if (!isCurrent(g)) return;
  Object.assign(me, { rot: 0, jump: 0 });
  Object.assign(me.pose, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', stride: 0, armsFront: false });
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Swaps blocks',
  size: [null, 'small'],
  smallReach: { local: true, up: 19, left: 11, right: 11 },
  async idle(g) {
    const me = g.me;
    if (!me.anchor || g.together) return;
    if (!me.idle || clockNow() - swappedAt > AGAIN * gatherings().wait) {
      const near = cast.filter(o => free(me, o) && isSkin(o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s && (!me.idle || giftOf(me) !== o));
      const friend = near.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], swap)) { swappedAt = clockNow(); return; }     // together from here
    }
    if (!me.idle) await alone(g);
  },
};
