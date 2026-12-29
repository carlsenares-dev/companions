// A spook-off with Mallow (the Jack-o'-lantern): when it finds Mallow on screen and free, it hops
// over, and they face each other. It pulls its spookiest face, its candle flaring white-hot: "BOO!"
// Mallow, being a ghost, only giggles. Its face falls. Then Mallow says BOO, and it jumps out of its
// skin so hard its candle blows right out, a puff of smoke in the dark, and it trembles. A spark,
// the candle catches again, and they both have a good laugh, a heart between them. Alone (or not so
// soon again), it practises its spooky face on you, and giggles at itself.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and of Mallow only where it
// is, its eyes, and its own boo and giggle (spook.js).

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, easeOut } from '../core.js';
import { cast, setShape, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { boo, booText, giggle } from './spook.js';
import { shiver } from './scared.js';
import { light, sputter, smoke, flare } from './candlelight.js';

const FRIEND = 'ghost';
const AGAIN = 3 * 60000;           // at most once in this long (ms), at normal activity
const GAP = 16;                    // between the two of them (their pixels)

// Free to play: on screen, standing about, not busy.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping
  && !o.atHome && !o.dancing && !o.evil;

// Its spookiest face, flaring, a little jump: BOO! (dir: the side it says it to; 0: you)
async function spookyFace(g, candle, dir) {
  const me = g.me, s = me.s;
  me.pose.variant = 'spooky';
  candle.level = 'bright';
  booText(me, dir);
  const glowing = flare(g, 1000, 1).catch(() => {});
  await animate(240, g, t => { me.jump = 3 * s * easeOut(t); });
  await animate(500, g, t => { me.rot = Math.sin(t * Math.PI * 4) * 0.06 * (1 - t); });
  await animate(220, g, t => { me.jump = 3 * s * (1 - t); });
  me.jump = 0; me.rot = 0;
  candle.level = 'full';
  await glowing;
}

function meeting(A, B) {
  const s = A.s;
  const base = B.anchor && baseOf(B.anchor), q = base?.geom();
  if (!q || !fits(A, base)) return null;
  const lo = q.x1 + 12 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 12 * s;
  const from = Math.sign(A.x - B.x) || 1, side = [from, -from].find(k => B.x + k * GAP * s >= lo && B.x + k * GAP * s <= hi);
  if (!side) return null;
  return canMakeRoom([A, B, { x: B.x + side * GAP * s, y: B.y }], 14 * s) ? { base, q, side } : null;
}

// The spook-off, with both run tokens (its own first). (Exported for the gallery's strip of it.)
export async function spookOff(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s;
  standHere(A); standHere(B);
  const place = meeting(A, B);
  if (!place) return practise(gA);
  const { base, q, side } = place;
  if (hooks.makeRoom?.([A, B, { x: B.x + side * GAP * s, y: B.y }], 14 * s) === false) return practise(gA);
  B.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo({ ledge: base, dx: B.x + side * GAP * s - q.x1, rest: 'stand' }, gA);
  if (!A.anchor || baseOf(A.anchor).id !== base.id) return;      // (it couldn't get there)
  // Face to face.
  turnTo(A, -side); turnTo(B, side);
  await wait(450, gA);
  const candle = light(A);
  try {
    // Its spookiest face... and Mallow only giggles.
    await spookyFace(gA, candle, -side);
    await giggle(gB, 1100);
    A.pose.variant = 'oh';
    candle.level = 'low';
    await wait(650, gA);
    // Mallow's turn: BOO! It jumps out of its skin, and its candle blows right out.
    turnTo(A, 0);
    await Promise.all([
      boo(gB, side),
      (async () => {
        await wait(200, gA);
        candle.level = 'out';
        for (let k = 0; k < 3; k++) smoke(A, 1.2);
        await animate(380, gA, t => { A.jump = 4 * 7 * s * t * (1 - t); });
        A.jump = 0;
        await shiver(gA, 900);
      })(),
    ]);
    for (let k = 0; k < 3; k++) { smoke(A); await wait(140, gA); }
    await wait(500, gA);
    // A spark, and it catches: they both laugh.
    candle.level = sputter('ember', 'out', 0.5, 80);
    await wait(400, gA);
    candle.level = 'bright';
    A.pose.variant = 'happy';
    const glowing = flare(gA, 800, 0.8).catch(() => {});
    await Promise.all([giggle(gB, 1000), happyHop(gA, 2)]);
    candle.level = 'full';
    fx.heart((A.x + B.x) / 2, Math.min(A.y, B.y) - 16 * s, s);
    await glowing;
    await wait(700, gA);
  } finally {
    candle.done();
    A.pose.variant = null;
  }
}

// Nobody to spook: it practises its spooky face on you, and giggles at itself.
async function practise(g) {
  const me = g.me;
  standHere(me);
  setShape(me, 'normal', 'front');
  await wait(300, g);
  const candle = light(me);
  try {
    await spookyFace(g, candle, 0);
    me.pose.variant = 'happy';
    await giggle(g, 900);
  } finally {
    candle.done();
    me.pose.variant = null;
  }
}

export default {
  label: 'Scares Mallow',
  size: 'medium',
  // Who it does this with (Show me brings Mallow on screen when it isn't: runtime/showme.js).
  roomForPair: meeting,
  partners: [FRIEND],
  async idle(g) {
    const me = g.me;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.spookOffAt ?? -Infinity) > AGAIN * gatherings().wait;
    const ghost = due && me.anchor ? cast.find(o => o.design.id === FRIEND && free(me, o)) : null;
    if (ghost && (!modeOf(me) || meeting(me, ghost)) && hooks.playWith?.(me, [ghost], ([gA, gB]) => spookOff(gA, gB))) { me.spookOffAt = clockNow(); return; }
    await practise(g);
  },
};
