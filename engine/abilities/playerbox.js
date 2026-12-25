// Boxed in (the player skins' attack), from where it stands: it throws a cushion of its own
// (playerblocks.js) behind the pest, one to its left, one to its right, one in front and one on top,
// hops up and sits down on it. Two eyes look out through the gap under the lid. The box gives a bump,
// and a bigger one. The eyes shut. Nothing. Then all the air goes out of it, and it's sitting on the
// ground on five flat cushions. It gets off and lifts one up: only fluff.
//
// In a duel the first cushion is the blow, and where it lands on the other, the other is held and the
// rest of the box goes up round it, as big as it has to be. Too far off, or on another surface, it
// watches from where it is. Whenever it's cut short the box tumbles down.

import { clockNow } from '../clock.js';
import { env, animate, wait, clamp, lerp, rand, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse, spotPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere, miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { HIGH, LONG, drawBlock, blockWork, kindOf, ownColor } from './playerblocks.js';
import { arcHeight } from './bounce.js';
import { pinned } from './weapons.js';
import { free } from './company.js';

// All in its pixels, from the middle of the box's floor (times the box's size).
const IN = 4;                    // the side walls' inner sides
const WIDE = IN + HIGH;          // ... and their outer ones
const LID = LONG;                // how high the lid lies
const NEXT = 18;                 // how far from the box it stands
const BIGGEST = 2.6;             // the box for a big companion, at most this many times as big
const HOP = 72;                  // it hops onto a box this far away at most (screen-size pixels)
const ASKS = 80;                 // it asks someone this far off at most
const FLAT = HIGH - 3;           // how much flatter a cushion is without its air
const FLUFF = ['#FFFDF6', '#F4EEE2', '#E6DDCD'];
const DUST = ['#E9E2D8', '#D8CFC2'];

export const meanwhile = job => { job.catch(() => {}); return job; };

// ---------- for playerbed.js and playerhide.js too: cushions with a place of their own ----------
// One of me's, of the kind it builds with now: the how manyeth, its place (its middle: x across, up from
// the ground) and how it lies there; dx, dup and turn: how far it's off that just now. t: null, it isn't there yet; 0..1, on its way (toss).
export const cushion = (me, n, x, up, rot = 0) => ({ n, kind: kindOf(me), x, up, rot, dx: 0, dup: 0, turn: 0, flat: 0, t: null });
// Where it is now, `k` times as big, its place counted from the point at() on screen: its middle there
// (its pixels), its turn and size.
function whereIs(me, at, c, k = 1) {
  const s = me.s, o = at(), to = { x: (c.x + c.dx) * k, up: (c.up + c.dup) * k, rot: c.rot + c.turn, size: k };
  if (!(c.t < 1)) return to;
  const t = c.t, f = c.from;
  return { x: lerp((f.x - o.x) / s, to.x, t), up: lerp((o.y - f.y) / s, to.up, t) + 4 * c.over * t * (1 - t), rot: to.rot + c.spin * (1 - t), size: lerp(f.size ?? 0.6, k, clamp(t * 2, 0, 1)) };
}
export function drawCushion(me, at, c, k = 1) {
  if (c.t === null) return;
  const o = at(), q = whereIs(me, at, c, k), s = me.s;
  drawBlock(me, o.x + q.x * s, o.y - (q.up - HIGH / 2 * k) * s, { rot: q.rot, size: q.size, flat: Math.round(c.flat), n: c.n, kind: c.kind, mood: c.t < 1 ? 'falls' : 'calm' });
}
// It flies from the point `from` on screen (its middle) to its place, `over` of its pixels high.
export async function toss(g, c, from, { ms = 260, over = 6, spin = 2 * Math.PI } = {}) {
  Object.assign(c, { from, over, spin, t: 0 });
  await animate(ms, g, t => { c.t = t; });
}
// It's put somewhere else (x, up): it flies there from where it is.
export function carry(g, me, at, c, x, up, how) {
  const o = at(), q = whereIs(me, at, c), from = { x: o.x + q.x * me.s, y: o.y - q.up * me.s, size: q.size };
  Object.assign(c, { x, up, rot: 0, dx: 0, dup: 0, turn: 0 });
  return toss(g, c, from, { spin: 0, ...how });
}
// They come loose and tumble down; without their air, or big ones, they burst where they are.
export function tumble(me, at, list, k = 1) {
  const here = { ...at() }, work = k < 1.2 ? blockWork(me, () => here) : null;
  for (const c of list) {
    if (c.t === null) continue;
    const q = whereIs(me, at, c, k);
    c.t = null;
    if (!work || c.flat > 1) { fluff(me, () => here, q.x, q.up, 5); continue; }
    const b = work.put(q.x, q.up + HIGH / 2);
    work.loosen(b, { vx: Math.sign(q.x) * Math.min(22, Math.abs(q.x) * 1.6) + rand(-6, 6), vy: -rand(0, 14), spin: rand(-3, 3) });
    Object.assign(b, { rot: q.rot, n: c.n, kind: c.kind });
  }
  work?.letGo();
}
// Fluff at (x, up) from there, flying to the side `d` (0: all around).
export function fluff(me, at, x, up, n, { d = 0, fast = 1 } = {}) {
  const s = me.s, o = at();
  for (let i = 0; i < n; i++) {
    const way = d || (i % 2 ? 1 : -1);
    fx.emit({ kind: 'square', x: o.x + (x + rand(-2, 2)) * s, y: o.y - (up + rand(-1, 1)) * s, vx: way * rand(3, 17) * fast * s, vy: -rand(2, 12) * s, g: 14 * s,
      life: rand(420, 950), size: rand(0.7, 1.4), color: i % 6 ? FLUFF[i % 3] : ownColor(me, 'main'), wobble: true, fade: 1 });
  }
}
export function dust(me, at, x, n = 4) {
  const s = me.s, o = at();
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: o.x + (x + rand(-3, 3)) * s, y: o.y, vx: rand(-9, 9) * s, vy: -rand(1, 6) * s, g: 20 * s, life: rand(200, 340), size: rand(0.5, 0.9), color: DUST[i % 2], shrink: true, fade: 0.9 });
}
// The dark behind a gap `w` wide and `h` high, its lower edge's middle (x, up) from there, k times as
// big, and two eyes in it that look to the side `eyes` (-1..1; null: they're shut).
export function darkGap(me, at, x, up, w, h, eyes, k = 1) {
  const o = at(), u = me.s * k, ctx = env.ctx, rect = (c, l, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(o.x + x * me.s + l * u), Math.round(o.y - up * me.s - (b + h) * u), Math.round(w * u), Math.round(h * u)); };
  rect('#2A2140', -w / 2, 0, w, h);
  if (eyes === null || clockNow() % 1700 < 110) return;
  for (const d of [-1, 1]) { rect('#FFFFFF', d * 1.9 - 0.9, (h - 1.9) / 2, 1.8, 1.9); rect('#1B1630', d * 1.9 - 0.45 + 0.45 * eyes, (h - 1.9) / 2 + 0.5, 0.9, 1); }
}

// Done by two: half of the other one's width and its height, in me's pixels; both arms at once.
export const halfOf = (me, o) => o.shapes.normal.bw / 2 * o.s / me.s;
export const highOf = (me, o) => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s / me.s;
export const handsOf = (me, how) => Object.assign(me.pose, { armL: how, armR: how });
// Who's asked: the nearest one that's free and that it goes with; on its own it asks nobody far off.
export function partnerFor(me, goes) {
  const far = o => Math.hypot(o.x - me.x, o.y - me.y);
  return cast.filter(o => free(me, o) && (!me.idle || far(o) < ASKS * me.s) && goes(o)).sort((a, b) => far(a) - far(b))[0];
}
// Their run tokens, each good only as long as the other's is.
export const asTwo = (a, b) => [[a, b], [b, a]].map(([g, other]) => ({ me: g.me, get n() { return isCurrent(other) ? g.n : -1; } }));
// The point a spot is at, { ledge, x }, wherever its window goes (the last one, once that's gone).
export function placeAt({ ledge, x }) {
  const q0 = ledge.geom(), dx = x - q0.x1;
  let last = { x, y: q0.y };
  return () => { const q = ledge.geom(); return q ? (last = { x: q.x1 + dx, y: q.y }) : last; };
}
// It's over, or cut short: whoever's still in it stands there as ever, and drops
// down first if it was up on something. (One that was walking is left to the runtime.)
export async function letGoOf(tokens) {
  await Promise.all(tokens.filter(isCurrent).map(async g => {
    const me = g.me, high = me.jump, base = me.anchor && baseOf(me.anchor);
    Object.assign(me.pose, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    setShape(me, 'normal', 'front');
    me.alpha = 1;
    if (me.dest || !base) return;
    try { if (high > 2) await animate(170, g, t => { me.jump = high * (1 - t * t); }); } catch { return; }
    const q = base.geom();
    Object.assign(me, { jump: 0, moving: false });
    if (q) me.anchor = { ledge: base, dx: clamp(me.x, q.x1, q.x2) - q.x1, rest: 'stand' };
  }));
}

// ---------- the box ----------
// Standing on the point at() on screen, k times as big. Its cushions: behind, left, right, in front,
// the lid; each flies to its place first.
function boxProp(me, at, k) {
  const parts = [cushion(me, 0, 0, HIGH / 2), cushion(me, 1, -IN - HIGH / 2, LONG / 2, Math.PI / 2), cushion(me, 2, IN + HIGH / 2, LONG / 2, -Math.PI / 2), cushion(me, 3, 0, HIGH / 2), cushion(me, 4, 0, LID + HIGH / 2)];
  const box = { kind: 'cushionbox', owner: null, me, parts, shut: false, at, k, eyes: null };
  const [back, , , front, lid] = parts, slab = c => drawCushion(me, at, c, k);
  // The dark in there, through the gap under the lid, and its eyes.
  const gap = () => {
    const low = front.up + front.dup + HIGH / 2, high = LID + lid.dup - low;
    if (high > 0 && !front.flat && front.t >= 1 && lid.t >= 1) darkGap(me, at, 0, (low - 1) * k, 2 * IN + 1, high + 1, box.eyes, k);
  };
  // Behind whatever is in it, and in front of it; shut, all of it is behind whoever sits on it.
  box.draw = () => { slab(back); gap(); if (box.shut) for (const c of [...parts.slice(1, 3), lid, front]) slab(c); };
  box.drawFront = () => { if (!box.shut) for (const c of [...parts.slice(1, 3), lid, front]) slab(c); };
  // How high the lid's upper side is now.
  box.top = () => (lid.up + lid.dup + HIGH / 2 - lid.flat) * k;
  box.falls = () => {
    if (!props.has(box)) return;
    props.delete(box);
    tumble(me, at, parts, k);
  };
  props.add(box);
  return box;
}
export const look = (me, d) => { me.pose.eyes = d < 0 ? 'left' : d > 0 ? 'right' : 'center'; };

// A throw: one arm up and over, and off goes cushion c of the box.
async function throws(g, box, c, dir, { ms, over, done }) {
  const me = g.me, p = me.pose, arm = c.n % 2 ? (dir > 0 ? 'armL' : 'armR') : (dir > 0 ? 'armR' : 'armL');
  p[arm] = 2.7;
  await wait(50, g);
  const o = { x: me.x + (arm === 'armR' ? 4 : -4) * me.s, y: me.y - 14 * me.s };
  const fly = meanwhile(toss(g, c, o, { ms, over, spin: -dir * 2 * Math.PI }).then(() => done(c)));
  await animate(90, g, t => { p[arm] = lerp(2.7, 0.5, easeOut(t)); });
  p[arm] = 'side';
  return fly;
}

// The box round it: true once it's shut in there. A miss in a duel: false.
async function boxIn(g, mite, box, dir) {
  const me = g.me, duel = !!mite.foe, [back, left, right, front, lid] = box.parts, far = Math.abs(box.at().x - me.x) / me.s;
  const ms = clamp(far * 9, 260, 620), over = clamp(far * 0.35, 6, 16);
  const down = c => { pulse(me, 'squash'); dust(me, box.at, c.x * box.k); if (!duel && mite.alive) mite.face = c.x ? Math.sign(c.x) : -mite.face; };
  const flights = [];
  if (duel) {
    // The first one hits. It has the other then, or it hasn't.
    await (await throws(g, box, back, dir, { ms, over, done: down }));
    mite.hit = 1;
    mite.still = true;
    mite.x = mite.x;                                      // (takes hold of it, if it's there)
    mite.hit = 0;
    if (mite.mode !== 'held') return false;
    const o = box.at(), foe = mite.foe, dx = o.x - foe.x, dy = o.y - foe.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { const x = mite.x, y = mite.y; await animate(110, g, t => { mite.x = x + dx * t; mite.y = y + dy * t; }); }
    if (foe.pose) Object.assign(foe.pose, { eyes: 'wide', armL: 'side', armR: 'side' });
  }
  for (const c of duel ? [left, right, front, lid] : [back, left, right, front, lid]) {
    const late = c === front || c === lid;
    flights.push(await throws(g, box, c, dir, { ms: ms * 0.9, over: over + (late ? 2 : 0), done: q => { down(q); if (q === front) mite.alpha = 0; } }));
    await wait(duel ? 15 : c === right ? 330 : c === front ? 130 : 60, g);     // (it looks out at the front, one last time)
  }
  for (const f of flights) await f;
  box.shut = true;
  box.eyes = 0;
  return true;
}

// A bump from inside: the box jumps and rocks, the lid higher than the rest, and so does whoever's on it.
async function bump(g, box, much, ms) {
  const me = g.me, [back, left, right, front, lid] = box.parts, side = Math.random() < 0.5 ? -1 : 1;
  for (const d of [-1, 1]) dust(me, box.at, d * WIDE * box.k);
  if (much > 2) fluff(me, box.at, 0, LID * box.k, 5);
  await animate(ms, g, t => {
    const up = Math.abs(Math.sin(t * Math.PI * 2)) * (t < 0.5 ? 1 : 0.35) * much, lean = Math.sin(t * Math.PI * 4) * (1 - t) * 0.05 * much;
    Object.assign(left, { dup: up * 0.3, turn: -Math.abs(lean), dx: -Math.abs(lean) * 5 });
    Object.assign(right, { dup: up * 0.3, turn: Math.abs(lean), dx: Math.abs(lean) * 5 });
    front.dup = back.dup = up * 0.45; front.dx = lean * 4;
    Object.assign(lid, { dup: up, turn: lean * side });
  });
  for (const c of box.parts) Object.assign(c, { dup: 0, dx: 0, turn: 0 });
}
// All the air goes out: the walls lie down beside it and everything's flat.
async function goesFlat(g, box, onFrame) {
  const [back, left, right, front, lid] = box.parts, was = box.parts.map(c => ({ ...c }));
  let next = 0;
  await animate(420, g, t => {
    const e = easeInOut(t), flutter = Math.sin(t * 46) * (1 - t) * 0.5;
    for (const [i, c] of box.parts.entries()) c.flat = FLAT * easeOut(clamp(t * 1.25 - 0.02 * i, 0, 1));
    // (A cushion's lower edge is HIGH / 2 below `up`, however flat it is.)
    for (const c of [back, front]) c.up = HIGH / 2;
    lid.up = lerp(was[4].up, HIGH / 2 + 3, easeInOut(clamp(t * 1.6, 0, 1))) + flutter;
    for (const [c, d, i] of [[left, -1, 1], [right, 1, 2]]) {
      const rot = Math.PI / 2 * (1 - e);                   // (lying down, its lowest corner stays on the ground)
      Object.assign(c, { rot: -d * rot, x: lerp(was[i].x, d * 9.4, e), up: LONG / 2 * Math.sin(rot) + HIGH / 2 * Math.cos(rot) });
    }
    if (t > next) { next += 0.09; for (const d of [-1, 1]) fluff(g.me, box.at, d * WIDE * 0.9 * box.k, 2, 3, { d, fast: 1.5 }); }
    onFrame();
  });
}

// In an arc from where it is onto the point to() on screen, h1 of its pixels above it, starting h0
// above its own ground.
async function hop(g, to, h0, h1, over, ms) {
  const me = g.me, s = me.s, x0 = me.x, y0 = me.y, height = arcHeight((h0 - h1) * s, over * s);
  await animate(ms, g, t => {
    const o = to();
    me.x = lerp(x0, o.x, t); me.y = lerp(y0, o.y, t);
    me.jump = lerp(h0, h1, t) * s + 4 * height * t * (1 - t);
  });
}
const sits = me => { Object.assign(me.pose, { sit: true, legs: 'stand', armL: 'side', armR: 'side' }); pulse(me, 'squash'); };
const stands = me => { Object.assign(me.pose, { sit: false, legs: 'stand', stride: 0, armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); };

// Up onto the box, and what happens there.
async function sitOnIt(g, mite, box, home) {
  const me = g.me, s = me.s, p = me.pose, duel = !!mite.foe, on = () => { const o = box.at(); me.x = o.x; me.y = o.y; me.jump = box.top() * s; };
  me.moving = true;
  pulse(me, 'squash');
  await wait(110, g);
  Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread' });
  const far = Math.abs(box.at().x - me.x) / s;
  await hop(g, box.at, 0, box.top(), clamp(far * 0.15, 5, 9), clamp(far * 11, 380, 620));
  // Down on it with all its weight. So. That's that.
  sits(me);
  for (const d of [-1, 1]) dust(me, box.at, d * WIDE * box.k);
  const still = ms => animate(ms, g, on);
  await animate(170, g, t => { box.parts[4].flat = 2 * Math.sin(t * Math.PI); on(); });
  box.parts[4].flat = 0;
  p.eyes = 'closed';
  await still(duel ? 140 : 420);
  box.eyes = -1;
  look(me, 0);
  await still(duel ? 60 : 220);
  // A bump. Its arms go out. A bigger one, and it holds on, arms going.
  const rides = (much, ms) => Promise.all([bump(g, box, much, ms), animate(ms, g, t => { on(); me.jump += Math.abs(Math.sin(t * Math.PI * 2)) * (t < 0.5 ? 1 : 0.35) * much * 0.7 * s; const w = 0.25 * Math.sin(t * 40); p.armL = 1.5 + w * much * 0.35; p.armR = 1.5 - w * much * 0.35; })]);
  await rides(1.6, 300);
  look(me, -1);
  await still(duel ? 120 : 330);
  box.eyes = 1;
  if (!duel) { p.armL = p.armR = 0.5; look(me, 1); await still(300); }
  await rides(4, 440);
  // Nothing more. It looks one way, and the other. It's still sitting there with both arms out.
  box.eyes = null;
  look(me, 0);
  for (const d of duel ? [0] : [0, -1, 1, 0]) { look(me, d); await still(duel ? 180 : 260); }
  // And down.
  mite.alive = false;                                     // (in a duel: taken away a moment)
  if (!duel) props.delete(mite);
  await goesFlat(g, box, () => { on(); p.armL = p.armR = 2.4; });
  for (const d of [-1, 1]) dust(me, box.at, d * WIDE * box.k);
  pulse(me, 'squash');
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  if (duel) await still(160);
  else for (const [ms, eyes] of [[420, 'center'], [90, 'closed'], [130, 'center'], [90, 'closed'], [240, 'center']]) { p.eyes = eyes; await still(ms); }
  // Off it, back to where it stood.
  p.sit = false;
  Object.assign(p, { armL: 'hold', armR: 'hold', legs: 'spread' });
  await hop(g, home, box.top(), 0, 5, clamp(far * 11, 320, 560));
  me.jump = 0; me.moving = false;
  stands(me);
  pulse(me, 'squash');
}

// It lifts the cushion nearest to it: a tuft of fluff comes out, floats up past its nose, and down.
async function peeks(g, box, dir) {
  const me = g.me, s = me.s, p = me.pose, near = box.parts[dir > 0 ? 1 : 2], x0 = near.x, up0 = near.up, d = -dir, arm = 'armR';
  setShape(me, 'side', 'side', dir);
  look(me, dir);
  await wait(200, g);
  // Lifted by its outer edge: it turns on its inner one.
  const lift = a => { const w = LONG / 2; Object.assign(near, { turn: -d * a, x: x0 - d * w * (1 - Math.cos(a)), up: up0 + w * Math.sin(a) }); p[arm] = 0.55 + a * 0.75; };
  await animate(130, g, t => { p[arm] = lerp(0, 0.55, t); });
  await animate(260, g, t => lift(0.75 * easeOut(t)));
  await wait(180, g);
  // Only fluff.
  const tuft = { kind: 'tuft', owner: me, x: 0, up: 0, drawFront: () => {
    const o = box.at(), ctx = env.ctx, x = o.x + tuft.x * s, y = o.y - tuft.up * s, box1 = (c, l, t, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x + l * s), Math.round(y - t * s), Math.round(w * s), Math.round(h * s)); };
    box1(FLUFF[2], -1.5, 1, 3, 2); box1(FLUFF[0], -1, 2, 2, 2.6); box1(FLUFF[0], -1.5, 1.4, 2.6, 1.6);
  } };
  props.add(tuft);
  try {
    const x1 = d * (LONG + 1), x2 = d * (NEXT - 5.5);
    await animate(700, g, t => { const e = easeOut(t); tuft.x = lerp(x1 - d * 3, x2, e) + Math.sin(t * 9) * 0.8; tuft.up = lerp(1.5, 13, e); lift(0.75 + 0.04 * Math.sin(t * 9)); });
    look(me, 0);                                          // Did you see that?
    setShape(me, 'normal', 'front');
    p[arm] = 'side';
    const a0 = 0.75;
    await animate(110, g, t => { const a = a0 * (1 - t); const w = LONG / 2; Object.assign(near, { turn: -d * a, x: x0 - d * w * (1 - Math.cos(a)), up: up0 + w * Math.sin(a) }); tuft.x = x2 + d * 2 * t; });
    fluff(me, box.at, near.x, 1, 4);
    // It comes down on its head.
    const from = { x: tuft.x, up: tuft.up }, head = () => ({ x: (me.x - box.at().x) / s, up: me.shape.bh + me.shape.leg + 1 });
    await animate(620, g, t => { const h = head(); tuft.x = lerp(from.x, h.x, easeInOut(t)) + Math.sin(t * 7) * (1 - t); tuft.up = lerp(from.up, h.up, t) + 5 * Math.sin(t * Math.PI); look(me, t < 0.6 ? dir : 0); });
    pulse(me, 'squash');
    await wait(320, g);
    p.eyes = 'closed'; await wait(100, g); look(me, 0);
    await wait(160, g);
    const h = head(), o = box.at();
    for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: o.x + (h.x + rand(-1, 1)) * s, y: o.y - (h.up + 1) * s, vx: rand(-7, 7) * s, vy: -rand(2, 7) * s, g: 10 * s, life: rand(400, 700), size: rand(0.6, 1.1), color: FLUFF[i % 3], wobble: true, fade: 1 });
  } finally { props.delete(tuft); }
}

export default {
  label: 'Puts it in a box of cushions',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    setShape(me, 'normal', 'front');
    look(me, dir);
    let box = null;
    try {
      await wait(duel ? 60 : 180, g);
      let x = mite.x;
      if (!duel) {
        // It lets it come. (With room for the box, and for itself beside it.)
        const q = mite.ledge?.geom();
        x = me.x + dir * NEXT * s;
        if (q) x = clamp(x, q.x1 + WIDE * s, q.x2 - WIDE * s);
        await miteTo(g, mite, x, 620);
        x = mite.x;
      }
      const foe = mite.foe, sh = foe?.shapes.normal, k = foe ? clamp(Math.max(sh.bw * foe.s / (2 * IN * s), (sh.bh + sh.leg) * foe.s / ((LID + 2) * s)), 1, BIGGEST) : 1;
      const at = pinned(mite, x);
      box = boxProp(me, at, k);
      if (!duel) { props.delete(mite); props.add(mite); }   // (in front of the cushion behind it)
      if (!await boxIn(g, mite, box, dir)) { await wait(120, g); return; }
      look(me, dir);
      const spot = me.anchor && { ...me.anchor }, home = () => (spot && spotPoint(me, spot)) || { x: me.x, y: me.y };
      const o = at(), base = me.anchor && baseOf(me.anchor), room = base?.geom()?.room, tall = box.top() + 27;
      if (Math.abs(o.y - me.y) < 5 * s && Math.abs(o.x - me.x) < HOP * env.S && o.y > tall * s && (room == null || room > tall * s)) {
        await wait(duel ? 40 : 160, g);
        await sitOnIt(g, mite, box, home);
      } else {
        // From here, then: it dusts off its hands and watches it.
        for (let i = 0; i < 2; i++) { p.armL = p.armR = 'hold'; await wait(90, g); p.armL = p.armR = 'side'; await wait(80, g); }
        await bump(g, box, 1.6, 300);
        await wait(duel ? 120 : 420, g);
        await bump(g, box, 4, 440);
        box.eyes = null;
        await wait(duel ? 180 : 620, g);
        mite.alive = false;
        if (!duel) props.delete(mite);
        await goesFlat(g, box, () => {});
        await wait(200, g);
      }
      if (!duel && Math.abs(at().x - me.x) < (NEXT + 4) * s && Math.abs(at().x - me.x) > (NEXT - 5) * s) await peeks(g, box, dir);
      box.falls();
      box = null;
      look(me, 0);
      if (!duel) await wait(300, g);
    } finally {
      box?.falls();
      if (mite.alive && !duel) mite.alpha = 1;
      if (me.moving) { me.moving = false; me.jump = 0; }
      stands(me);
      p.eyes = 'center';
    }
  },
};
