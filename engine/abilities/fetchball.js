// Fetch, all this dog ever wants: it has a red ball, and somebody ought to throw it.
//
// With a friend standing about, it trots over with the ball in its mouth, puts it down at their
// feet, sits and looks up at them, its tail sweeping the ground. They throw it, it tears off after
// it, legs a blur, and brings it back. The next throw is a trick: the arm goes up, the dog is off,
// and the ball never left. It looks for it everywhere, looks back, its head on one side... and then
// it's thrown after all. Alone, it bats the ball off itself and runs after it.
//
// With the person's pointer (pointer.js): it brings the ball to the pointer, puts it down, sits
// and looks up. A little nudge of the pointer throws it, and it fetches it and brings it back,
// again and again, until the pointer rests too long or the person has work to do. Any drawing can play that:
// it carries the ball at its mouth, and wags all of itself while it waits.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, clamp, lerp, rand, chance } from '../core.js';
import { cast, setShape, pulse, reachOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { target, chase, eyesOn } from '../pointer-moves.js';
import { calm } from '../pointer.js';
import { drawTurned } from './weapons.js';
import { free, beside, sameSurface } from './company.js';
import { cellPoint } from './heads.js';
import { mouthOf, inFront, ownLookOf } from './anybody.js';
import { sitDown, standUp } from './sitdown.js';
import { onFeet, strike } from './catposes.js';
import { wag } from './wag.js';
import { tilt } from './headtilt.js';
import { dash, skid } from './zoomies.js';

const AGAIN = 3 * 60000;         // a friend throws it at most once in this long (ms), at normal activity
const FAR = 46;                  // how far a throw goes, its pixels, where there's room
const ROOM = 18;                 // the shortest throw worth running after
const ROUNDS = 5;                // throws of the pointer's before it has had enough
const PATIENCE = 14000;          // ms it sits looking up at a pointer that doesn't move
const NUDGE = 5;                 // its pixels the pointer moves to throw the ball

// The ball, its bottom middle at (0, 0): 4 wide, a gold band around it.
export const BALL = ['.hr.', 'hrrr', 'yyyy', '.dd.'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - 4, { r: '#E5383B', h: '#FF7A70', y: '#FFC93C', d: '#B3242D' }[ch]]])));

// Whether it has the dog's drawings (sitting, a bow, a mouth in each). A mouth alone says nothing: a painted one can have that.
const isDog = me => ownLookOf(me, 'bow') !== null;

// Its mouth on screen, in the look it has on: its side view's "mouths", or that look's own.
const mouth = me => {
  if (!isDog(me)) return mouthOf(me);
  const side = me.design.body.side, cell = (side.variants?.[me.pose.variant]?.mouths || side.mouths)[0];
  return cellPoint(me, me.view === 'side' ? cell : me.design.body.mouths[0]);
};

// How many of its pixels one of the ball's is: a large one gets a larger ball.
const ballSize = me => (isDog(me) ? 1 : Math.max(1, Math.round(me.shapes.normal.bh / 16)));

// Its ball: in its mouth (held), or at x, y (its bottom), turned by `spin`.
export function ballProp(me, held = true) {
  const big = ballSize(me);
  const b = { kind: 'ball', owner: me, held, x: me.x, y: me.y, spin: 0, alpha: 1, drawFront(now) {
    const s = me.s * big, ctx = env.ctx, a = ctx.globalAlpha;
    if (b.held) {
      const m = mouth(me);
      // (Under the eyes of one without a mouth, but not into the ground.)
      b.x = m.x + (me.view === 'side' ? me.face * s : 0); b.y = isDog(me) ? m.y + 2.4 * s : Math.min(m.y + 3.5 * s, me.y - me.jump); b.spin = 0;
    }
    ctx.globalAlpha = a * b.alpha * me.alpha;
    // Turned around its own middle, two pixels up.
    const lift = 2 * s;
    drawTurned(BALL.map(([c, r, color]) => [c, r + 2, color]), b.x, b.y - lift, s, b.spin, null, now);
    ctx.globalAlpha = a;
  } };
  props.add(b);
  return b;
}

const base = me => (me.anchor ? baseOf(me.anchor) : null);
// The stretch it may run on: [left, right] of its surface, inside the ends.
function reach(me) {
  const b = base(me), q = b?.geom(), s = me.s;
  const edge = (isDog(me) ? 9 : Math.max(11, reachOf(me) + 1)) * s;
  return q ? [q.x1 + edge, (b === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - edge] : null;
}
// Where a throw comes down from x, `dir`-wards if there's room that way, else the other way; null without room.
function landing(me, x, dir, far = FAR) {
  const r = reach(me);
  if (!r) return null;
  for (const d of [dir, -dir]) {
    const to = clamp(x + d * far * me.s, r[0], r[1]);
    if (Math.abs(to - x) >= ROOM * me.s) return to;
  }
  return null;
}

// The ball in the air to x, bouncing on past where it first came down, and rolling to a stop.
// (On the run token of whoever threw it or runs after it.)
export async function throwBall(g, b, toX, floorY, { high = 16, ms = 620 } = {}) {
  const s = g.me.s, dir = Math.sign(toX - b.x) || 1, x0 = b.x, y0 = b.y;
  b.held = false;
  const hops = [[0, 0.68, high, ms], [0.68, 0.88, high * 0.35, ms * 0.45], [0.88, 1, high * 0.1, ms * 0.3]];
  for (const [k, [from, to, up, time]] of hops.entries()) {
    await animate(time, g, t => {
      b.x = lerp(x0, toX, lerp(from, to, t));
      b.y = (k ? floorY : lerp(y0, floorY, t)) - 4 * up * s * t * (1 - t);
      b.spin += dir * 0.22;
    });
    b.y = floorY;
  }
}

// After it, and it's in its mouth: the last bit is a pounce. `onto`: its surface.
async function fetchIt(g, b, onto) {
  const me = g.me, s = me.s, dir = Math.sign(b.x - me.x) || 1;
  if (!await dash(g, onto, b.x - dir * (isDog(me) ? 7.5 : inFront(me, 5)) * s)) return false;
  skid(me, dir, 5);
  if (isDog(me)) strike(me, 'bow', dir); else pulse(me, 'sideSquash');   // down it goes, and got it
  await wait(140, g);
  b.held = true;
  onFeet(me, dir);
  await animate(180, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t); });
  me.jump = 0;
  return true;
}

// How high the ground under it is (one that floats is above it).
const groundOf = me => (isDog(me) ? me.y : base(me)?.geom()?.y ?? me.y);

// Puts the ball down in front of it.
async function drop(g, b) {
  const me = g.me, s = me.s, m = mouth(me), x = m.x + me.face * 2 * ballSize(me) * s, y0 = b.y, ground = groundOf(me);
  b.held = false;
  await animate(190, g, t => { b.x = x; b.y = lerp(y0, ground, t * t); });
  await animate(150, g, t => { b.x = x; b.y = ground - 1.6 * s * 4 * t * (1 - t); });
  b.y = ground;
}

// Stays where it ran to: its place on its surface is where it is now.
function stay(me, onto) {
  const q = onto.geom();
  if (q) me.anchor = { ledge: onto, dx: me.x - q.x1, rest: 'stand' };
}

// Fetch with a friend: gD its own run token, gF theirs.
export async function fetchWith(gD, gF) {
  const D = gD.me, F = gF.me, s = D.s, p = D.pose;
  standHere(D); standHere(F);
  const b = ballProp(D);
  try {
    await travelTo(beside(F, Math.sign(D.x - F.x) || 1), gD);
    if (!sameSurface(D, F)) return;
    const onto = base(D), face = Math.sign(F.x - D.x) || 1;
    // At their feet, please.
    setShape(F, 'normal', 'front'); F.pose.eyes = face > 0 ? 'left' : 'right';
    if (!await sitDown(gD, face)) return;
    await drop(gD, b);
    await wag(gD, 900, 0.35);
    // Which way there's room to throw: past the dog, or behind the friend.
    const to = landing(D, F.x, -face);
    if (to === null || !sameSurface(D, F)) { await wag(gD, 900, 0.35); fx.heart(D.x, (D.bbox?.t ?? D.y - 14 * s) - 2 * s, s); return; }
    const out = Math.sign(to - F.x) || 1;
    // The thrower picks it up: it's up beside them, on the side it will fly to.
    const pick = async () => {
      const x0 = b.x, y0 = b.y, top = F.shapes.normal.bh + F.shapes.normal.leg;   // (up by their head, however tall they are)
      F.pose.armL = F.pose.armR = 'side';
      await animate(260, gF, t => { b.x = lerp(x0, F.x + out * (F.shapes.normal.bw / 2 + 1) * F.s, t); b.y = lerp(y0, F.y - 0.6 * top * F.s, t) - 4 * 4 * s * t * (1 - t); });
      F.pose[out > 0 ? 'armR' : 'armL'] = 'up';
      await animate(260, gF, t => { b.y = F.y - (0.6 + 0.4 * t) * top * F.s; });
    };
    const heave = () => animate(240, gF, t => { F.jump = 3 * F.s * Math.sin(Math.PI * t); }).then(() => { F.jump = 0; F.pose.armL = F.pose.armR = 'side'; });
    const back = async () => {
      if (!await fetchIt(gD, b, onto)) return false;
      const home = F.x - face * 14 * s;
      if (!await dash(gD, onto, home, { speed: 60 })) return false;
      stay(D, onto);
      return sitDown(gD, face);
    };
    const go = async (tricked = false) => {
      D.moving = true;
      onFeet(D, out);
      if (!tricked) {
        const flight = Promise.all([heave(), throwBall(gF, b, to, D.y)]);
        flight.catch(() => {});
        await wait(160, gD);
        const ok = await back();
        await flight;
        return ok;
      }
      // The trick: the arm swings, and off it runs after nothing.
      heave().catch(() => {});
      if (!await dash(gD, onto, lerp(D.x, to, 0.75))) return false;
      skid(D, out);
      for (const k of [-1, 1, -1]) { setShape(D, 'side', 'side', k * out); await wait(330, gD); }
      // ...hm?
      setShape(D, 'normal', 'front');
      p.eyes = F.x < D.x ? 'left' : 'right';
      await wait(280, gD);
      await tilt(gD, F.x < D.x ? -1 : 1);
      await wait(650, gD);
      await tilt(gD, 0, 160);
      p.eyes = 'center';
      // All right, here it is, right over its head.
      F.pose[out > 0 ? 'armR' : 'armL'] = 'up';
      const flight = Promise.all([heave(), throwBall(gF, b, to, D.y, { high: 20 })]);
      flight.catch(() => {});
      await wait(220, gD);
      const ok = await back();
      await flight;
      return ok;
    };
    await pick();
    p.tail = 0;
    if (!await go()) return;
    await drop(gD, b);
    await wag(gD, 700, 0.4);
    await pick();
    if (!await go(true)) return;
    await drop(gD, b);
    // Best friends.
    fx.heart(D.x, (D.bbox?.t ?? D.y - 14 * s) - 2 * s, s);
    fx.heart(F.x, (F.bbox?.t ?? F.y - 14 * s) - 2 * s, s);
    await wag(gD, 1300, 0.45);
  } finally {
    D.moving = false; D.jump = 0; p.nod = 0; p.tail = 0; F.jump = 0;
    Object.assign(F.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    props.delete(b);
  }
}

// Nobody to throw it: it does that itself, a bat of the paw and off after it, twice, and lies down
// with it, keeping an eye out for somebody.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const onto = base(me);
  if (!onto) return;
  const b = ballProp(me);
  try {
    let dir = chance(0.5) ? 1 : -1;
    onFeet(me, dir);
    await wait(300, g);
    for (let k = 0; k < 2; k++) {
      await drop(g, b);
      const to = landing(me, b.x, dir, 30);
      if (to === null) break;
      dir = Math.sign(to - me.x) || dir;
      // Down in front of it, rump in the air... and a bat.
      strike(me, 'bow', dir);
      await animate(520, g, t => { p.tail = 0.4 * Math.sin(t * 30); });
      p.tail = 0;
      me.moving = true;
      onFeet(me, dir);
      const roll = throwBall(g, b, to, me.y, { high: 7, ms: 420 });
      roll.catch(() => {});
      await wait(120, g);
      if (!await fetchIt(g, b, onto)) return;
      await roll;
      stay(me, onto); me.moving = false;
      await wait(200, g);
    }
    // It lies down with it: any moment now somebody will come.
    await drop(g, b);
    strike(me, 'rest', me.face);
    for (let k = 0; k < 3; k++) { p.tail = 0; await wait(rand(500, 900), g); await wag(g, 420, 0.2); }
    onFeet(me);
    b.held = true;
    await wait(250, g);
  } finally { me.moving = false; me.jump = 0; p.tail = 0; props.delete(b); }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// Down in front of the pointer to wait: sitting, a dog. False when it can't.
async function settle(g, face) {
  if (isDog(g.me)) return sitDown(g, face);
  onFeet(g.me, face);
  await wait(300, g);
  return true;
}

// It sits in front of the ball looking up at the pointer until the pointer gives it a nudge: the
// way it went (-1, 1), or 0 when it rested too long, left, or the person started working.
async function nudged(g, shown) {
  const me = g.me, p = me.pose, end = clockNow() + (shown ? 1800 : PATIENCE);
  let from = target(me, shown);
  while (from && clockNow() < end) {
    await tick(g);
    if (!shown && !calm()) return 0;
    const q = target(me, shown);
    if (!q) return 0;
    eyesOn(me, q);
    p.tail = 0.3 * Math.sin(clockNow() / 60);
    if (!isDog(me)) me.rot = 0.05 * Math.sin(clockNow() / 90);
    if (Math.hypot(q.x - from.x, q.y - from.y) > NUDGE * me.s) return Math.sign(q.x - from.x) || 1;
  }
  return shown ? (chance(0.5) ? 1 : -1) : 0;                 // (Show me with the pointer still: thrown anyway)
}

async function play(g, { shown }) {
  const me = g.me, p = me.pose;
  const b = ballProp(me);
  try {
    for (let round = 0; round < (shown ? 2 : ROUNDS); round++) {
      // To the pointer with it, and down it goes.
      if (!await chase(g, { shown, far: !round })) break;
      const at = target(me, shown);
      if (!at || !me.anchor) break;
      if (!await settle(g, Math.sign(at.x - me.x) || me.face)) break;
      await drop(g, b);
      const way = await nudged(g, shown);
      p.tail = 0; p.eyes = 'center'; me.rot = 0;
      const onto = base(me), to = way && onto ? landing(me, b.x, way) : null;
      if (to === null) { b.held = true; break; }
      me.moving = true;
      onFeet(me, Math.sign(to - me.x) || 1);
      const flight = throwBall(g, b, to, groundOf(me));
      flight.catch(() => {});
      await wait(140, g);
      const got = await fetchIt(g, b, onto);
      await flight;
      if (!got) return;
      stay(me, onto); me.moving = false;
    }
    if (p.variant === 'sit') await standUp(g);
  } finally { me.moving = false; me.jump = 0; me.rot = 0; p.tail = 0; p.eyes = 'center'; props.delete(b); }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Plays fetch',
  size: 'medium',
  // The pointer throws it too, from anywhere on its screen.
  pointer: { size: 'medium', reach: 'screen', again: [40, 110], play },
  async idle(g) {
    const me = g.me;
    // A friend now and then (less often, or never, as the screen's pace for getting together says);
    // asked to, whenever one is free.
    const due = !me.idle || clockNow() - (me.fetchedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && !me.evil ? cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], ([gD, gF]) => fetchWith(gD, gF))) { me.fetchedAt = clockNow(); return; }
    await alone(g);
  },
};
