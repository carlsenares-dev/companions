// Saved (Clack): it saves a friend. Four corners close round them, click, clack, and that's that. The friend walks
// off. Clack looks after them. That's not where they were! It loads them: line by line they're gone over there and
// back here. The friend walks off again, faster. Loaded. The friend looks at Clack. Clack looks somewhere else. The
// friend takes one very small step, a shutter goes click, and they take it back.
//
// With nobody about it saves itself before it tries something: a jump with a turn. It lands on its nose, loads, and
// tries again.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its
// eyes). saved() is the scene with both run tokens, its own first.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, still } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf, arrive } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { openUp, snapShut, shutter, squaresOf, takeIn, corners, savedSpot, load } from './diskparts.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 130;                // how far it goes for one (its pixels)
const WAY = 26, LEAST = 11;      // how far the friend walks off, at most and at least (its pixels)

// How far `o` can walk from (its pixels away) `from` to that side, `most` at most.
function roomFor(o, side, most = WAY) {
  const base = o.anchor && baseOf(o.anchor), q = base?.geom(), s = o.s, edge = (o.shapes.normal.bw / 2 + 2) * s;
  if (!q || q.at) return 0;
  const lo = q.x1 + edge, hi = (base === FLOOR ? castleLeft() : q.x2) - edge;
  return Math.max(0, Math.min(most, (side > 0 ? hi - o.x : o.x - lo) / s));
}
const stepTo = (o, side, n) => { const base = o.anchor && baseOf(o.anchor), q = base?.geom(); return q ? { ledge: base, dx: o.x + side * n * o.s - q.x1, rest: 'stand' } : null; };

// Four corners round `o`, click, clack: saved. The marks on the ground stay until they're taken away.
async function save(g, o) {
  const me = g.me, at = o.x, y = o.y, w = o.bbox ? o.bbox.r - o.bbox.l : o.shapes.normal.bw * o.s, h = o.bbox ? y - o.bbox.t : o.shapes.normal.bh * o.s;
  const spot = savedSpot(o), marks = corners(me, () => { const q = spot?.ledge.geom(); return q && { x: q.x1 + spot.dx, y: q.y ?? y, w, h }; });
  await openUp(g, 180);
  await animate(260, g, t => { marks.on = t; });
  if (o !== me) takeIn(me, squaresOf(o), 420);
  await wait(o === me ? 260 : 760, g);
  await snapShut(g);
  fx.star(at, y - h - 3 * me.s, 260);
  marks.stay = true;
  return { spot, marks };
}

export async function saved([g, gF]) {
  const me = g.me, p = me.pose, F = gF.me;
  standHere(me);
  if (!me.anchor) return;
  let marks = null;
  try {
    const side = Math.sign(F.x - me.x) || 1;
    const spot = beside(F, -side, me);
    if (spot) await travelTo(spot, g, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    const away = Math.sign(F.x - me.x) || 1, to = away > 0 ? 'right' : 'left', far = roomFor(F, away);
    p.eyes = to;
    await wait(350, g);
    const slot = await save(g, F);
    marks = slot.marks;
    await say(g, 'Saved.', 800);
    F.pose.eyes = away > 0 ? 'left' : 'right';
    await wait(350, g);
    F.pose.eyes = 'center';
    if (!slot.spot || far < LEAST) { p.eyes = 'closed'; fx.heart(F.x, (F.bbox?.t ?? F.y) - 2 * me.s, me.s); await wait(700, g); return; }

    // Off they go, and here they are. Twice.
    for (const [k, quick] of [[0, false], [1, true]]) {
      F.hurry = quick;
      const goal = stepTo(F, away, far);
      if (goal) await travelTo(goal, gF, 'walk');
      F.hurry = false;
      if (!sameSurface(me, F)) return;
      setShape(F, 'normal', 'front');
      if (k === 0) { await wait(260, g); p.eyes = 'wide'; await wait(420, g); }
      p.eyes = to;
      shutter(me, 1);
      if (!await load(g, F, slot.spot, { ms: k ? 420 : 760, each: n => shutter(me, n % 2 ? 1 : 2) })) return;
      shutter(me, 0);
      F.pose.eyes = 'wide';
      await wait(k ? 380 : 600, g);
      F.pose.eyes = 'center';
      if (k === 0) { for (const eyes of ['left', 'right', 'center']) { F.pose.eyes = eyes; await wait(230, g); } }
    }
    // A long look at each other. It wasn't me.
    F.pose.eyes = away > 0 ? 'left' : 'right';
    await wait(520, g);
    p.eyes = away > 0 ? 'left' : 'right';
    await wait(700, g);
    F.pose.eyes = 'center';
    // One very small step.
    const small = stepTo(F, away, 4), back = slot.spot;
    if (small) await travelTo(small, gF, 'walk');
    if (!sameSurface(me, F)) return;
    setShape(F, 'normal', 'front');
    p.eyes = to; shutter(me, 1);
    F.pose.eyes = 'wide';
    await wait(620, g);
    await travelTo(back, gF, 'walk');
    if (!isCurrent(gF) || !sameSurface(me, F)) return;
    setShape(F, 'normal', 'front');
    F.pose.eyes = 'closed';
    await snapShut(g);
    p.eyes = 'closed';
    fx.heart(me.x, me.y - 13 * me.s, me.s);
    await wait(700, g);
  } finally {
    marks?.done();
    F.hurry = false;
    if (isCurrent(g)) { shutter(me, 0); p.eyes = 'center'; }
    if (isCurrent(gF)) F.pose.eyes = 'center';
  }
}

// Up it goes with a turn (in full turns) and `n` of its pixels along, and down.
async function spinJump(g, n, turn, high, ms) {
  const me = g.me, x0 = me.x, s = me.s;
  me.moving = true; me.rotAround = 'center';
  await animate(ms, g, t => { me.x = x0 + n * s * t; me.jump = 4 * high * s * t * (1 - t); me.rot = turn * Math.PI * 2 * t; });
  me.jump = turn % 1 ? Math.max(0, (me.shape.bw - me.shape.bh) / 2) * s : 0;      // (on its side it's as high as it's wide)
}

async function tryOut(g) {
  const me = g.me, p = me.pose, s = me.s, side = [1, -1].find(d => roomFor(me, d, 14) >= 14) ?? 0, to = side < 0 ? 'left' : side ? 'right' : 'up';
  setShape(me, 'normal', 'front');
  let marks = null, slot = null;
  try {
    // It looks at where it wants to land, and thinks. Better save first.
    p.eyes = to; await wait(500, g);
    p.eyes = 'up'; await wait(420, g);
    p.eyes = 'center';
    slot = await save(g, me);
    marks = slot.marks;
    if (!slot.spot) return;
    await say(g, 'Saved.', 700);
    p.eyes = to;
    await animate(260, g, t => { me.jump = -Math.round(Math.sin(t * Math.PI)) * s; });
    p.eyes = 'wide';
    // Three quarters of a turn aren't enough.
    await spinJump(g, side * 14, (side || 1) * 0.75, 12, 620);
    p.eyes = 'closed';
    fx.puff(me.x, me.y, s);
    for (const d of [-1, 0, 1]) fx.star(me.x + d * 5 * s, me.y - (15 - Math.abs(d) * 2) * s, 700);
    await wait(900, g);
    p.eyes = 'center'; await wait(420, g);
    shutter(me, 1); await wait(120, g);
    if (!await load(g, me, slot.spot, { ms: 620 })) return;
    me.rot = 0; me.jump = 0; me.rotAround = 'feet';
    shutter(me, 0);
    await wait(420, g);
    // Once more. It knows now where it went wrong.
    p.eyes = to; await wait(300, g);
    await animate(200, g, t => { me.jump = -Math.round(Math.sin(t * Math.PI)) * s; });
    p.eyes = 'closed';
    await spinJump(g, side * 14, side || 1, 14, 640);
    me.rot = 0; me.rotAround = 'feet';
    const there = stepTo(me, 0, 0);
    if (there) arrive(me, there);
    marks.done();
    fx.puff(me.x, me.y, s);
    await wait(140, g);
    p.eyes = 'wide'; await wait(260, g);
    // That one it keeps.
    marks = (await save(g, me)).marks;
    p.eyes = 'closed';
    await animate(240, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
    me.jump = 0;
    await wait(420, g);
  } finally {
    marks?.done();
    me.rot = 0; me.jump = 0; me.rotAround = 'feet';
    if (isCurrent(g)) { shutter(me, 0); p.eyes = 'center'; if (me.moving && slot?.spot) arrive(me, slot.spot); }
  }
}

export default {
  label: 'Saves a friend, and puts them back',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to
    // (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.savedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const near = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x));
      const friend = near.find(o => roomFor(o, Math.sign(o.x - me.x) || 1) >= LEAST);
      if (friend && hooks.playWith?.(me, [friend], saved)) { me.savedAt = clockNow(); return; }      // together from here
    }
    await tryOut(g);
  },
};
