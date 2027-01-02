// A little balcony (the player skins): it goes to the open end of what it stands on, turns its back to the open and builds itself three of
// its blocks out there, crouched, backwards, one right under its own heels after the other: the calm way of its bridge (layBridge in
// playerbridge.js). Then it turns round, stands at the edge, looks out, and leans over to look down. Quite high: it straightens up with a
// start and wobbles, both arms out. And there it stands for a while, looks about, and waves to somebody who is near, if there is one. Then it
// goes back, crouched again, and takes the blocks up on its way, one after the other.
//
// It needs a real end of an edge, with room beside it (playerbalconyroom.js), and goes wherever that goes, with its blocks. When somebody
// comes to need the place it goes back in at the next good moment. Cut short, or when the end isn't there any more, its blocks are gone at once.
// The uppermost pixels of a block can take a click for the skin standing on it, within the usual hit margin.
// Setting a block down kicks up two specks of dust, as on the bridge.

import { clockNow } from '../clock.js';
import { Cancelled, animate, tick, stoppable, isCurrent, chance, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { cast, handPoint, setShape } from '../companion.js';
import { fallDown, travelTo } from '../travel.js';
import { props } from '../stage.js';
import { findSpots, standHere } from '../acts.js';
import { HIGH, LONG, blockWork, drawBlock } from './playerblocks.js';
import { bendsAt, layBridge } from './playerbridge.js';
import { BEFORE, endOf, openEnd } from './playerbalconyroom.js';

const PACE = 1;                  // so many times as long as written here everything takes (but the building: that has its bridge's pace)
const MANY = 3;                  // blocks
const WALK = 21;                 // upright, its pixels a second
const STEP = 3.3, STEPS = 270;   // a shuffled step: how far (its pixels), and how long it takes (ms)
const FOOT = 2.4;                // from the middle of its feet to its toes, or to its heels, its pixels
const PAST = 3;                  // it stands this far past the end when it puts one under itself: its feet are over the middle of that then
const HAND = 0.6;                // how big a block is in its hand
const NEAR = 90, GREETS = 0.7;   // who is no further away than this (its pixels) is waved to, so often
const UPRIGHT = { low: 0, lean: 0, arm: 0, far: 0, hop: 0 }, CROUCH = { low: 1, lean: 0.52, arm: 0.4, far: 0, hop: 0 }, BENT = { low: 2, lean: 0.7, arm: 0.35 };

// ---------- how it stands out there ----------
// All about it in a few numbers, counted from the end, outward: r, where its feet are; face, 1 to the open, -1 home; low, 0 upright, 1 crouched,
// 2 right down; lean, how far it bends forward (radians); arm, its near arm, from hanging down, forward (from the front outward, and far the
// other one); stride, its legs one before the other; hop, how high it is off the ground; k, how many blocks are out there (layBridge's, like
// r). to(ms, goal) goes there. Whatever it does, it stays with the end of the edge, and as long as it has that under its feet, that is its
// place (me.anchor). g: the run token of the part it is in.
function poser(g, end, dir, work) {
  const me = g.me, p = me.pose, { at } = end;
  const b = { g, k: 0, r: 0, face: 1, low: 0, lean: 0, arm: 0, far: 0, stride: 0, hop: 0, front: false };
  let foot = null;
  const under = () => work.list[Math.floor((b.r + 1) / LONG)] ?? null;
  // Its feet are as high as the edge for everybody else, whatever it sinks in or bends.
  b.stood = () => {
    const { y } = at();
    b.feet = { x: me.x, y };
    foot = under();
    Object.assign(me, { bob: me.y - y, y, anchor: end.under(b.r) });
  };
  b.show = () => {
    const o = at(), s = me.s, face = dir * b.face, on = under();
    if (on !== foot) work.tread(on);                                      // (each that it steps onto gives, and it with it)
    const x = o.x + dir * b.r * s, y = o.y + work.dip(on) * s;
    if (b.front) {
      const { bw, bh, leg } = me.shapes.normal;
      Object.assign(me, { view: 'front', face, x, y, shape: { bw, bh, leg }, target: { bw, bh, leg, view: 'front', face }, rot: face * b.lean });
      p.legsTurn = -b.lean;
    } else bendsAt(me, x, y, face, b.low, b.lean);
    b.stood();
    me.jump = b.hop * s;
    p.stride = b.stride; p.legs = p.stride ? 'walk' : 'stand';
    p.armR = b.front ? b.arm : b.arm + b.lean; p.armL = b.front ? b.far : 'side';
  };
  b.to = (ms, goal = {}, also = null, ease = easeInOut) => {
    const from = { ...b };
    return animate(ms * PACE, b.g, t => {
      const e = ease(t);
      for (const k in goal) b[k] = lerp(from[k], goal[k], e);
      also?.(e, t);
      b.show();
    });
  };
  // Along to r in small steps, one foot out and the other after it, crouched like CROUCH from the first one on.
  b.shuffle = (r, also = null) => {
    const r0 = b.r, was = { ...b }, n = Math.max(1, Math.round(Math.abs(r - r0) / STEP)), way = Math.sign(r - r0) * b.face;
    return b.to(STEPS * n, {}, (_, t) => {
      const i = Math.min(n - 1, Math.floor(t * n)), e = t * n - i;
      b.r = lerp(r0, r, (i + easeInOut(e)) / n);
      b.stride = e < 1 ? way * Math.PI * e * (i % 2 ? -1 : 1) : 0;
      for (const k in CROUCH) b[k] = lerp(was[k], CROUCH[k], easeInOut(Math.min(1, t * n)));
      also?.(t);
    });
  };
  // Upright along the edge to r. (It isn't at the end yet: when that moves away it stays where it is on the edge, and walks to where the end is then.)
  b.walk = async r => {
    const { begins } = end;
    let dx = me.x - begins(), was = clockNow(), gone = 0;
    b.face = Math.sign(r - b.r) || 1;
    for (let there = false; !there;) {
      await tick(b.g);
      const { x } = at(), s = me.s, now = clockNow(), left = x + dir * r * s - begins() - dx, step = Math.min(Math.abs(left), WALK * s * (now - was) / (1000 * PACE * (g.tempo ?? 1)));
      if (!end.path(begins() + dx, x + dir * r * s)) throw new Cancelled();
      was = now; there = step === Math.abs(left);
      dx = there ? dx + left : dx + Math.sign(left) * step; gone += step / s;
      Object.assign(b, { r: there ? r : dir * (begins() + dx - x) / s, stride: there ? 0 : gone / 2.2 });
      b.arm = -0.45 * Math.sin(b.stride);
      b.show();
    }
  };
  // Round to the other side, past you.
  b.turn = async face => { if (b.face === face && !b.front) return; b.front = true; await b.to(210); b.front = false; b.face = face; };
  return b;
}

// ---------- out there ----------
async function looksOut(g, b, end, dir) {
  const me = g.me, p = me.pose;
  // There. And now for the view.
  await b.to(350);
  await b.turn(1);
  await b.to(400, { r: end - FOOT });
  await b.to(1300);
  // It leans out over the edge. And down there? ... Oh.
  await b.to(900, { lean: 0.22, arm: -0.2 });
  await b.to(700);
  await b.to(700, { lean: 0.42, arm: -0.35 });
  await b.to(1000);
  await b.to(200, { lean: -0.06, arm: 0.8, r: end - LONG / 2 }, (_, t) => { b.hop = 1.5 * Math.sin(t * Math.PI); }, easeOut);
  b.front = true;
  await b.to(1300, {}, (_, t) => {
    const swing = Math.sin(t * Math.PI * 5) * (1 - t) ** 1.2, out = Math.min(1, t * 7, (1 - t) * 3.5);
    b.lean = 0.16 * swing; b.arm = (1.55 + 0.6 * swing) * out; b.far = (1.55 - 0.6 * swing) * out;
  });
  // It's nice out here. It looks about. Is somebody there?
  await b.to(500, UPRIGHT);
  const friend = cast.filter(o => o !== me && o.alpha > 0.5 && !o.atHome && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s).sort((o, q) => Math.abs(o.x - me.x) - Math.abs(q.x - me.x))[0];
  const eyes = way => { p.eyes = way > 0 ? 'right' : way < 0 ? 'left' : 'center'; };
  if (friend && chance(GREETS)) {
    const way = Math.sign(friend.x - me.x) || 1, arm = way > 0 ? 'arm' : 'far';
    eyes(way);
    await b.to(350);
    await b.to(300, { [arm]: 2.4 });
    await b.to(1100, {}, (_, t) => { b[arm] = 2.4 + 0.35 * Math.sin(t * Math.PI * 6); });
    await b.to(300, { [arm]: 0 });
  } else {
    eyes(-dir);
    await b.to(700);
    eyes(0);
    await b.turn(-1);
    await b.to(1000);
    b.front = true;
  }
  eyes(0);
  await b.to(400);
  // And out once more, just so.
  Object.assign(b, { front: false, face: 1 });
  await b.to(2200);
}

// Its face to the open, crouched at the end, from whatever it's doing out there.
async function crouches(g, b, end) {
  g.me.pose.eyes = 'center';
  if (b.front || b.face < 0) {
    await b.to(300, { ...UPRIGHT, stride: 0 });
    await b.turn(1);
  }
  await b.to(400, { ...CROUCH, r: end - FOOT, stride: 0 });
}
// The block in its hand: { x, up: its middle, from the end; size }, and into its pocket with it, as t goes from 0 to 1.
function handful(g, end, active) {
  const me = g.me, prop = { kind: 'block', owner: me, c: null, held: false, drawFront() {
    const { c } = prop;
    if (!c || !active()) return;
    if (prop.held) Object.assign(c, prop.hand());
    const o = end.at(), s = me.s;
    drawBlock(me, o.x + c.x * s, o.y - (c.up - HIGH / 2 * c.size) * s, { size: c.size, n: c.n, kind: c.kind, of: c.of });
  } };
  prop.hand = () => { const h = handPoint(me, 'R'), o = end.at(), s = me.s; return { x: (h.x - o.x) / s, up: (o.y - h.y) / s - 1.2 }; };
  props.add(prop);
  return prop;
}
function pockets(b, held, t, arm0) {
  if (!held.c) return;
  b.arm = lerp(arm0, -0.75, easeInOut(Math.min(1, t)));
  held.c.size = HAND * (1 - clamp((t - 0.35) / 0.65, 0, 1));
  if (t >= 1) held.c = null;
}
async function takesUp(b, work, held, dir) {
  const last = b.k - 1, arm0 = b.arm, had = !!held.c;
  // Back off it; the one before goes into its pocket on the way.
  await b.shuffle(last * LONG - FOOT, t => { pockets(b, held, t / 0.45, arm0); if (had && t > 0.45) b.arm = lerp(-0.75, CROUCH.arm, easeInOut((t - 0.45) / 0.55)); });
  await b.to(330, { ...BENT, r: last * LONG - 1.2 });
  const c = held.c = { ...work.list.pop(), up: -HIGH / 2, size: 1 }, { x } = c;
  held.held = false; b.k = last;
  await b.to(130, {}, e => { c.x = x + dir * 1.2 * e; });
  await b.to(400, { ...CROUCH, arm: 0.7, r: last * LONG - FOOT }, e => { const h = held.hand(); c.x = lerp(x + dir * 1.2, h.x, e); c.up = lerp(-HIGH / 2, h.up, Math.min(1, e * 1.3)); c.size = lerp(1, HAND, e); });
  held.held = true;
}

// The whole of it, at the end `dir` (1 right, -1 left) of the edge it stands on.
export async function balcony(g, dir) {
  const me = g.me, p = me.pose, size = me.s, end = endOf(me, dir), work = blockWork(me, end.at), { draw } = work;
  const approach = end.edge();
  let along = null, held = null, needsSpot = false;
  const on = ledge => { along = me.along = ledge; }, isOut = () => me.moving && me.along === along;
  const active = () => isCurrent(g) && isOut() && me.s === size;
  // (`owner`: they are behind the same windows as it is, and gone with whatever it does next.)
  Object.assign(work, { owner: me, takes: end.takes, draw: now => { if (active()) draw(now); } });
  // Over as soon as there's no more room for it, or it has been put in another place or made another size (h), and what it can leave at any
  // moment as soon as somebody needs the place (calm).
  const h = stoppable(g, () => !active() || !end.good()
    || (along === approach && !end.path(me.x, end.at().x - dir * BEFORE * size)));
  const calm = stoppable(h, () => end.wanted(work));
  const b = poser(h, end, dir, work);
  const unlessWanted = async part => {
    b.g = calm;
    try { await part(); return true; } catch (e) { if (!(e instanceof Cancelled) || !isCurrent(h)) throw e; return false; } finally { b.g = h; }
  };
  standHere(me);
  try {
    me.moving = true;
    on(approach);
    b.feet = { x: me.x, y: me.y };
    b.r = dir * (me.x - end.at().x) / me.s;
    const begins = await unlessWanted(async () => {
      await b.to(160);
      if (Math.abs(b.r + BEFORE) > 1) await b.walk(-BEFORE);
      on(end.ledge(() => props.has(work), () => b.r));
      b.front = true;
      await b.to(210, { arm: 0 });
    });
    if (begins && !end.wanted(work)) {
      await layBridge(h, work, end.at, dir, b, () => (end.wanted(work) ? b.k : MANY) * LONG, { calm: true, past: PAST, stood: b.stood, cleanup: () => isCurrent(h) });
      Object.assign(b, { ...UPRIGHT, face: -1, front: false, stride: 0 });
    }
    if (b.k === MANY) await unlessWanted(() => looksOut(g, b, MANY * LONG, dir));
    // Back in, low again, and behind it the balcony goes.
    if (b.k) {
      held = handful(g, end, active);
      await crouches(g, b, b.k * LONG);
      while (b.k) await takesUp(b, work, held, dir);
      const arm0 = b.arm;
      await b.shuffle(-(end.home(work) ?? BEFORE), t => { pockets(b, held, t / 0.6, arm0); if (t > 0.6) b.arm = lerp(-0.75, CROUCH.arm, (t - 0.6) / 0.4); });
    }
    await b.to(450, { ...UPRIGHT, stride: 0 });
    if (b.r > 1 - BEFORE) await b.walk(-(end.home(work) ?? BEFORE));    // (somebody came before the first of them)
    b.front = true;
    await b.to(250);
    needsSpot = end.home(work, me.x) === null;
  } catch (e) {
    if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
    if (!isOut()) return;
    // No more room: it stands where it is, if there's something under its feet, also when that has just moved. In another size it's where
    // its feet were on the screen.
    if (me.s === size && (me.anchor = end.under(b.r))) { me.x = end.at().x + dir * b.r * size; me.y = end.at().y; }
    else { Object.assign(me, b.feet); me.anchor = end.support(); }
  } finally {
    props.delete(work); props.delete(held);
    const owned = isOut();
    if (me.along === along) me.along = null;
    if (owned) {
      if (!me.anchor) me.y += me.bob - me.jump;
      Object.assign(me, { rot: 0, moving: false, bob: 0, jump: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', legsTurn: 0, stride: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  }
  if (!me.anchor) await fallDown(g);
  else if (needsSpot) {
    const near = { x: me.x, y: me.y }, far = c => Math.hypot(c.x - near.x, c.y - near.y);
    const free = findSpots(me, { near }).filter(c => !c.tight).sort((a, b) => far(a) - far(b))[0];
    if (free) await travelTo(free.spot, g);
  }
}

export default {
  label: 'Builds balcony',
  size: 'medium',
  room: me => openEnd(me) !== 0,
  async idle(g) {
    const dir = openEnd(g.me);
    if (dir) await balcony(g, dir);
  },
};
