// Building its own way (the player skins), out of blocks of its own, cushions sewn from its own
// clothes (playerblocks.js). Across a gap it goes backwards into thin air and puts the ground under its own
// heels: the first ones with care, bent over, its toes on the last one, then faster and faster,
// until it's running backwards and has a hand free to wave at you. Now and then that's exactly when it
// fumbles one, and runs on over nothing at all: there it hangs, waving both arms at you, perfectly
// happy, until it notices. Then down it goes, and saves itself just above the ground
// (playerplunge.js). It stacks blocks under its own feet, a jump for each, back up into the hole it
// fell through, and finishes the bridge very, very carefully, with a rubber duck on its head.
//
// Somewhere higher it stacks itself up first and bridges the rest; far below, it bridges out over the
// spot and hops off. Behind it the whole thing comes down, block after block. Picked up in the
// middle, it leaves the blocks to fall by themselves.
//
// cross() is the trip with a say in whether it slips, for the gallery, and in how calm it is: then it lays every
// block crouched and with the same care, at one slow pace, and never slips.

import { modeOf } from '../modes.js';
import { doing } from '../records.js';
import { clockNow } from '../clock.js';
import { animate, wait, tick, stoppable, clamp, lerp, rand, chance, easeInOut, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse, fits } from '../companion.js';
import { baseOf, groundFor } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { LONG, stackOf, blockWork, blockInHand } from './playerblocks.js';
import { plunge, duckOff } from './playerplunge.js';
import { sweat } from './scared.js';
import { startle } from './warcry.js';

const SLIPS = 0.22;              // how often it slips where it could, but never twice in a row
const SAFE = 34;                 // it only slips this high above the ground at least, its pixels
const NEAR = 5;                  // going up it leaves at most this many blocks to bridge
const STEP = 12;                 // higher than this (its pixels) isn't a hop any more: it stacks itself up
export const DROP = 26;          // deeper than this it drops instead of hopping
const CLEAR = 8;                 // it drops this far past the end of its bridge, so it's clear of them
const FASTEST = 64;              // running backwards, its pixels per second
const RUNS_ON = 260, WIGGLES = 780, NOTICES = 270;   // ms over nothing: still running, only waving its arms, and seeing it
const SWING = 235;               // ms an arm takes up and down again there
const LOW = 0.52, SLOWLY = 45;   // calm: how far it bends forward (radians), and ms for each of its pixels backwards
const DUST = ['#E9E2D8', '#D8CFC2'];

const puffAt = (x, y, s, n = 3) => { for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y, vx: rand(-9, 9) * s, vy: -rand(1, 6) * s, g: 20 * s, life: rand(180, 300), size: rand(0.5, 0.8), color: DUST[k % 2], shrink: true, fade: 0.9 }); };

// ---------- getting along ----------
// A jump to at() (a screen point, read live), `over` of its pixels high, side-on.
async function leap(g, at, { over = 6, ms = 320, scale = g.me.s, dust = true } = {}) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x, y0 = me.y;
  let end = at() || { x: x0, y: y0 };
  Object.assign(p, { legs: 'walk', stride: 1.1, armR: 0.9 });
  await animate(ms, g, t => {
    end = at() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * over * s * t * (1 - t);
    p.stride = lerp(1.1, -0.6, t); p.armR = lerp(1, 0.2, t);
    me.s = Math.round(lerp(s, scale, clamp((t - 0.35) / 0.3, 0, 1)));
  });
  me.jump = 0;
  Object.assign(p, { legs: 'stand', stride: 0, armR: 'side' });
  if (dust) puffAt(me.x, me.y, me.s);
}
// Along a surface to x (screen) in long running jumps.
async function bound(g, ledge, x) {
  const me = g.me, geom = () => ledge.geom(), dir = Math.sign(x - me.x) || 1, first = geom();
  if (!first || Math.abs(x - me.x) < me.s) return;
  setShape(me, 'side', 'side', dir);
  await wait(150, g);
  const from = me.x - first.x1, goal = x - first.x1, n = Math.max(1, Math.round(Math.abs(goal - from) / (21 * me.s)));
  for (let k = 1; k <= n; k++) {
    const to = lerp(from, goal, k / n), far = Math.abs(goal - from) / n / me.s;
    await leap(g, () => { const q = geom(); return q && { x: q.x1 + to, y: q.y }; }, { over: 1.5 + far * 0.2, ms: 150 + far * 9 });
  }
}

// ---------- up: a jump, and a block under its own feet ----------
// Stacks itself `rise` of its pixels up on `work`, at x (its pixels from where the work stands). The
// lowest block makes up the difference, so the top comes out exactly there.
async function stackUp(g, work, at, x, rise, calm = false) {
  const me = g.me, p = me.pose, s = me.s, stack = stackOf(rise);
  setShape(me, 'normal', 'front');
  let under = null;
  for (const [k, { top, low: room }] of stack.entries()) {
    const low = top - room;
    const ms = calm ? 360 : Math.max(88, 310 * 0.82 ** k), hand = k % 2 ? 'armL' : 'armR', rest = k % 2 ? 'armR' : 'armL';
    if (ms > 200) { pulse(me, 'squash'); await animate(ms * 0.3, g, () => { const o = at(); me.x = o.x + (x + work.swayAt(low)) * s; me.y = o.y - (low - work.dip(under)) * s; }); setShape(me, 'stretch'); }
    let block = null;
    await animate(ms, g, t => {
      const o = at(), up = lerp(low, top, t) + 4 * (ms > 150 ? 6 : 4) * t * (1 - t);
      if (!block && up >= top - 0.5) { block = work.put(x, top, { low: room }); if (ms > 130) puffAt(o.x + x * s, o.y - low * s, s, 2); }
      me.x = o.x + (x + work.swayAt(up)) * s; me.y = o.y - up * s;
      p[hand] = block ? lerp(0.2, 1, t) : 2.2 - 2 * t; p[rest] = 0.35 + 0.8 * Math.sin(t * Math.PI);
      p.legs = t > 0.15 && t < 0.85 ? 'spread' : 'stand';
    });
    if (ms > 200) setShape(me, 'normal');
    pulse(me, 'squash');
    work.tread(under = block);
    work.sway = calm ? 0 : clamp((k - 4) / 5, 0, 1);
  }
  // Up there: a wobble, arms out, and it stands.
  const sway = work.sway;
  Object.assign(p, { legs: 'stand' });
  await animate(sway ? 360 : 140, g, t => {
    const o = at();
    work.sway = sway * (1 - t);
    me.x = o.x + (x + work.swayAt(rise)) * s; me.y = o.y - (rise - work.dip(under)) * s;
    p.armL = 1.5 + 0.5 * sway * Math.sin(t * 16) * (1 - t); p.armR = 1.5 - 0.5 * sway * Math.sin(t * 16) * (1 - t);
  });
  Object.assign(p, { armL: 'side', armR: 'side' });
}

// Side-on and bent at the hips, its feet at x, y (a screen point): its legs stay upright. low: how far its knees are
// bent (1 crouched, 2 right down); lean: how far it bends forward (radians), to the side it faces.
export function bendsAt(me, x, y, face, low, lean) {
  const up = me.shapes.side, down = Math.round(low), leg = up.leg - down;
  Object.assign(me, { view: 'side', face, shape: { bw: up.bw, bh: up.bh - (down ? 1 : 0), leg }, rot: face * lean });
  me.target = { ...me.shape, view: 'side', face };
  me.x = x - face * leg * Math.sin(lean) * me.s; me.y = y - leg * (1 - Math.cos(lean)) * me.s;
  me.pose.legsTurn = -lean;
}

// ---------- across: backwards, the ground under its own heels ----------
// The bridge starts at an edge (at(): the screen point; x = 0) and goes `dir`; b is { k: blocks laid,
// r: where it stands, from the edge }. room(): how far the bridge has to go in all, its pixels, live.
// careful: this many it lays bent over; slip: the one it fumbles; calm: all of them slowly, crouched; past: how far past the
// end its feet are when it puts one of those under them; stood: called whenever it has been put where it stands. Returns
// 'slipped' or 'over'.
export async function layBridge(g, work, at, dir, b, room, { careful = 3, slip = -1, calm = false, lookDown = false, past = 2, stood = null, cleanup = () => true } = {}) {
  const me = g.me, p = me.pose, s = me.s, more = () => room() - b.k * LONG >= LONG - 1;
  // Each block it steps onto gives, and it with it.
  const laid = [], first = b.k;
  let foot = null, low = 0;        // (low: how far down it is, crouched at 1)
  const stand = () => { const o = at(), c = laid[Math.floor((b.r + 1) / LONG) - first]; if (c && c !== foot) work.tread(foot = c); me.x = o.x + dir * b.r * s; me.y = o.y + work.dip(c) * s; if (low) bendsAt(me, me.x, me.y, -dir, low, LOW * low); stood?.(); };
  const lay = () => { laid.push(work.put(dir * (b.k + 0.5) * LONG, 0)); b.k++; };
  const lean = -dir * 0.15;
  setShape(me, 'side', 'side', -dir);
  await animate(170, g, stand);
  const held = blockInHand(me);
  held.shown = false;
  try {
    if (calm) await animate(420, g, t => { low = easeInOut(t); stand(); });
    // With care: back until only its toes are on, bent over; a look; and down goes the block.
    for (let i = 0; (calm || i < careful) && more(); i++) {
      const r0 = b.r, r1 = b.k * LONG + past;
      p.legs = 'walk'; p.armR = 0.55; held.shown = true;
      await animate(Math.max(120, Math.abs(r1 - r0) * (calm ? SLOWLY : 28)), g, t => { b.r = lerp(r0, r1, t); p.stride = -(b.r - r0) / 2.2; me.rot = lerp(me.rot, lean, 0.2); stand(); });
      p.legs = 'stand'; p.stride = 0;
      await animate(calm || !i ? 170 : 45, g, t => { stand(); p.armR = 0.55 + 0.45 * t; });
      held.shown = false;
      await animate(calm ? 260 : 100, g, t => { stand(); p.armR = lerp(1, -0.55, easeOut(t)); if (t >= 0.5 && b.k * LONG < r1 + 1) { lay(); puffAt(me.x + dir * 3 * s, me.y, s, 2); } });
    }
    // Then it has the hang of it.
    let v = 22, from = b.k, now = clockNow(), swung = -Infinity, waving = false;
    while (more()) {
      await tick(g);
      const t = clockNow(), dt = Math.min(0.05, (t - now) / 1000), done = b.k - from;
      now = t;
      v = Math.min(FASTEST, v + 62 * dt);
      b.r += v * dt;
      p.legs = 'walk'; p.stride = -b.r / 2.2;
      me.bob = -Math.round(Math.abs(Math.sin(b.r / 4)) * 0.8 * s);
      if (!waving && done >= 1 && (slip >= 0 ? b.k >= slip - 4 : room() - b.k * LONG > 3 * LONG)) { waving = true; setShape(me, 'normal', 'front'); }
      me.rot = waving ? dir * 0.07 : lerp(me.rot, lean * 0.6, 0.15);
      if (b.r >= b.k * LONG + 1.5) {
        swung = t;
        if (b.k === slip) { await fumble(); return 'slipped'; }
        lay();
      }
      const swing = clamp((t - swung) / 110, 0, 1), near = lerp(1, -0.4, swing);
      if (waving) { p[dir > 0 ? 'armR' : 'armL'] = lerp(1.1, 0.3, swing); p[dir > 0 ? 'armL' : 'armR'] = 2.55 + 0.4 * Math.sin(t / 55); }
      else p.armR = near;
      stand();
    }
    // The last one: it comes to a stop on it.
    me.bob = 0;
    const r0 = b.r, r1 = Math.max(b.r, b.k * LONG - 2.5);
    await animate(Math.max(60, (r1 - r0) * (calm ? SLOWLY : 22)), g, t => { b.r = lerp(r0, r1, t); p.stride = -b.r / 2.2; me.rot *= 0.85; stand(); });
    if (lookDown) {
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'down' });
      await animate(540, g, stand);
      p.eyes = 'center';
    }
    if (calm) { Object.assign(p, { legs: 'stand', stride: 0 }); await animate(420, g, t => { low = 1 - easeInOut(t); stand(); }); }
    return 'over';
  } finally {
    props.delete(held);
    if (cleanup()) {
      Object.assign(me, { rot: 0, bob: 0 });
      Object.assign(p, { legs: 'stand', legsTurn: 0, stride: 0, armL: 'side', armR: 'side' });
    }
  }

  // Oops: that one slips out of its hand and falls, and it runs on over nothing. There it hangs,
  // beaming at you, and nothing moves but its arms, up and down in turn, as wide as they go (any
  // higher and they'd be behind its head). The others see it first. Then its arms slow down, it looks
  // where the bridge should be, and at you.
  async function fumble() {
    const near = dir > 0 ? 'armR' : 'armL', free = dir > 0 ? 'armL' : 'armR', r0 = b.r, r1 = (b.k + 0.5) * LONG + 2, still = RUNS_ON + WIGGLES;
    work.loosen(work.put(dir * (b.k + 0.5) * LONG, -1), { vx: -dir * 38, vy: 20, spin: -dir * 7 });
    let turns = 0.25, seen = false, last = clockNow();         // (turns: how often each arm has been up and down; the free one is up already)
    await animate(still + NOTICES, g, t => {
      const now = clockNow(), ms = t * (still + NOTICES), run = Math.min(1, ms / RUNS_ON), o = at();
      turns += (now - last) / SWING * (1 - clamp((ms - still) / 120, 0, 1)); last = now;
      const swing = 0.85 * Math.sin(turns * Math.PI * 2);
      p[free] = 1.6 + swing; p[near] = 1.6 - swing;
      b.r = lerp(r0, r1, easeOut(run)); me.x = o.x + dir * b.r * s; me.y = o.y;
      if (run < 1) { p.stride = -(b.r + run * 9) / 2.2; me.rot *= 0.8; me.bob = -Math.round(Math.abs(Math.sin(run * 7)) * 0.8 * s); }
      else { Object.assign(me, { rot: 0, bob: 0 }); Object.assign(p, { legs: 'stand', stride: 0 }); }
      if (!seen && ms > RUNS_ON + WIGGLES * 0.55) { seen = true; startle(me, 110); }
      if (ms > still) p.eyes = ms < still + NOTICES * 0.6 ? (dir > 0 ? 'left' : 'right') : 'center';
    });
  }
}

// ---------- the trip ----------
// slip: true (it does, if it can), false (it doesn't) or null (now and then); calm: see layBridge (it never slips).
export async function cross(spot, g, from, { slip = null, calm = false } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  let end = spotPoint(me, spot);
  if (!end) return;
  const live = () => (end = spotPoint(me, spot) || end);
  if (!from?.geom()) return duckOff(g, await plunge(g, live));
  const target = baseOf(spot), own = from.geom(), there = target.geom() || { x1: end.x, x2: end.x };
  const far = end.y - me.y > DROP * s, high = me.y - end.y > STEP * s;
  // Where the bridge goes: to the target's nearer end, or (far below) out over the spot itself.
  const goal = far ? end.x : clamp(me.x, there.x1, there.x2), dir = Math.sign(goal - me.x) || Math.sign(end.x - me.x) || 1;
  const edge = dir > 0 ? own.x2 : own.x1;
  // How far along its own surface it goes first: right to the end, or, if it stacks itself up anyway,
  // until the rest isn't far.
  const straight = far && dir * (end.x - edge) < (LONG + CLEAR) * s;   // (no need for a bridge)
  const start = straight ? me.x + dir * Math.max(0, Math.min(dir * (end.x - me.x), dir * (edge - me.x) - 2 * s)) : high ? me.x + dir * clamp(dir * (goal - me.x) - (NEAR * LONG + LONG / 2) * s, 0, Math.max(0, dir * (edge - me.x) - 5 * s)) : edge - dir * 3 * s;
  const stacks = [], bridges = [];
  let duck = null;                 // on its head, after a fall
  const build = (at, list) => {
    const work = blockWork(me, at, { on: calm ? from : null });
    list.push(work);
    return work;
  };
  let landed = false;
  if (calm) g = stoppable(g, () => !target.geom() || !landed && !from.geom());
  try {
    // Right over it or under it and only a hop away: no blocks for that.
    if (goal === me.x && !far && !high) return await over();
    if (Math.abs(start - me.x) > 3 * s) await bound(g, from, start);
    if (straight) return await dropFrom();
    p.eyes = dir > 0 ? 'right' : 'left';
    setShape(me, 'normal', 'front');
    await wait(170, g);
    p.eyes = 'center';
    // Where its work stands: on its own surface, moving along with it.
    const dx = (high ? me.x : edge) - own.x1;
    let o = { x: own.x1 + dx, y: me.y };
    const ground = () => { const q = from.geom(); if (q) o = { x: q.x1 + dx, y: q.y }; return o; };
    let rise = 0;
    if (high) {
      rise = (ground().y - live().y) / s;
      await stackUp(g, build(ground, stacks), ground, 0, rise, calm);
      if (goal === me.x || Math.abs(goal - me.x) < LONG * s) return await over();
    }
    // The bridge: from the edge, or from the side of its stack.
    const at = () => { const q = ground(); return { x: q.x + (high ? dir * (LONG / 2) * s : 0), y: q.y - rise * s }; };
    const near = () => { const q = target.geom(); return far ? live().x - dir * CLEAR * s : q ? (dir > 0 ? q.x1 : q.x2) : live().x; };
    const room = () => dir * (near() - at().x) / s;
    const bridge = build(at, bridges), b = { k: 0, r: dir * (me.x - at().x) / s }, blocks = Math.floor((room() + 1) / LONG);
    if (blocks < 1) return far ? await dropFrom() : await over();
    const miss = blocks >= 7 ? Math.min(blocks - 2, 6 + Math.floor(Math.random() * 2)) : -1, under = miss < 0 ? null : groundUnder((miss + 0.5) * LONG);
    const slips = !calm && !!under && (slip ?? (!me.slipped && chance(SLIPS)));
    me.slipped = slips;
    if (await layBridge(g, bridge, at, dir, b, room, { careful: high ? 1 : 2, slip: slips ? miss : -1, calm, lookDown: calm && !high }) === 'slipped') {
      // Down, splash, and up again into the hole it left.
      const gap = b.k, hole = () => ({ x: at().x + dir * (gap + 0.5) * LONG * s, y: under.ledge.geom()?.y ?? under.y });
      duck = await plunge(g, hole);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(160, g);
      p.eyes = 'center';
      await stackUp(g, build(hole, stacks), hole, 0, (hole().y - at().y) / s);
      b.r = (gap + 0.5) * LONG; b.k = gap + 1;
      await layBridge(g, bridge, at, dir, b, room, { careful: 3 });
      await over();
      Object.assign(p, { armR: 'head', eyes: 'closed' });      // Phew.
      sweat(me);
      await wait(420, g);
      Object.assign(p, { armR: 'side', eyes: 'center' });
      await wait(200, g);
      return await duckOff(g, duck);
    }
    if (far) return await dropFrom();
    await over();
  } finally {
    if (calm) for (const work of [...bridges, ...stacks]) work.clear();
    else comesDown();
    if (duck && !duck.on) props.delete(duck);                  // (a friend who has it keeps it)
    Object.assign(me, { rot: 0, bob: 0, jump: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
    if (calm) setShape(me, 'normal', 'front');                 // (its crouch is a shape of its own)
  }

  // Behind it, it all comes down: the bridge from where it began, the stacks from the top.
  function comesDown() {
    if (calm) {
      let until = 0;
      for (const work of bridges) until = Math.max(until, work.letGo({ shrink: true, every: 110 }));
      for (const work of stacks) until = Math.max(until, work.letGo({ shrink: true, backward: true }));
      return until;
    }
    for (const work of bridges) work.letGo({ every: 48, after: 60 });
    for (const work of stacks) work.letGo({ every: 38, after: 240, backward: true });
  }
  // The ground under a place on the bridge, if it's deep enough and there's room for it.
  function groundUnder(along) {
    const x = (high ? me.x + dir * (LONG / 2) * s : edge) + dir * along * s, y = high ? live().y : me.y;
    const below = groundFor(me, x, y + 2 * s, l => fits(me, l)), q = below.g;
    if (!q || q.y - y < SAFE * s || x < q.x1 + 6 * s || x > q.x2 - 6 * s) return null;
    return { ledge: below.ledge, y: q.y };
  }
  // Off its blocks, onto the target, and on to the spot.
  async function over() {
    const x0 = me.x, way = Math.sign(live().x - x0) || dir, short = Math.abs(end.x - x0) < 26 * s;
    setShape(me, 'side', 'side', way);
    await wait(130, g);
    const to = () => { const l = live(), e = target.geom(); return short || !e ? l : { x: clamp(x0 + way * 8 * s, Math.min(e.x1 + 6 * s, l.x), Math.max(e.x2 - 6 * s, l.x)), y: e.y }; };
    const t = to(), d = Math.hypot(t.x - me.x, t.y - me.y) / s;
    await leap(g, to, { over: 4 + d * 0.15, ms: 210 + d * 8, scale: spotScale(me, spot), dust: !calm });
    landed = true;
    const gone = comesDown();
    if (!short) await bound(g, target, live().x);
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    if (calm) {
      const end = Math.max(gone, clockNow() + 260);
      while (clockNow() < end && from.geom()) {
        await tick(g);
        Object.assign(me, live());
      }
    } else await wait(260, g);
  }
  // Far below: it turns to you, steps off and drops.
  async function dropFrom() {
    setShape(me, 'normal', 'front');
    await wait(230, g);
    pulse(me, 'squash');
    await wait(110, g);
    if (calm) comesDown();
    await duckOff(g, await plunge(g, live, { calm: true }));
  }
}

export const quietTrip = me => ['ambient', 'relaxed'].includes(modeOf(me)) && !doing(me)?.asked;

export default {
  label: 'Builds bridge',
  size: 'big',
  smallTrip: (me, dx, dy) => Math.abs(dx) <= 40 * me.s && Math.abs(dy) <= STEP * me.s,
  needs: { across: true },
  travel: (spot, g, from) => cross(spot, g, from, { calm: quietTrip(g.me) }),
};

export { leap, bound, stackUp };   // (for its other ways up: playertree.js, playerfirework.js)
