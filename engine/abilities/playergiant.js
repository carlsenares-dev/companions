// The giant (the player skins). All its blocks fly out of its pockets and together into a giant copy
// of itself (playergiantbody.js). The giant opens its eyes. It waves; the giant waves back, a beat late.
// It hops for joy, and only then sees what that means: a beat later the giant hops too. It comes down so
// hard that everyone's thrown into the air, on one foot, arms going round and round, this way, that way,
// a moment of nothing at all, and over it goes, onto its builder. There's a heap where it was. Out of the
// top comes its builder, and everyone on screen jumps in. It waves at you from up there, and a beat
// later a giant arm comes up out of the heap and waves too.
//
// On its own now and then: it's a get-together of the whole screen, so it's paced for all of them
// (gatherings() in activity.js). It looks for room first, and with none for a proper giant it does
// something else. As an ultra ("ultra" in a design's "fight": fights.js) it isn't an attack at all: the
// giant waves at the other one, hops, and falls on it. Whoever watches is hit by the blocks that fly.
//
// show() is the whole thing with every run token, for the gallery.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, arrive, baseOf, fallDown } from '../travel.js';
import { FLOOR, castleLeft, discoverLedges, floorRest, restsOnFloor, openAir, visibleOn, surfaceBelow } from '../world.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings, keepsStill } from '../activity.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { burst } from './playerblocks.js';
import { takeApart, giantOf } from './playergiantbody.js';

const AGAIN = 12 * 60000;              // at most one giant in this long (ms), at normal activity
const TALLEST = 0.66;                  // of the room above the ground it stands on
const SMALLEST = 3;                    // times as tall as its builder at least, else it isn't one
const OVER = 156;                      // the room it needs on the side it falls to (its pixels)
const HEAP_AT = 62, FOE_AT = 98;       // where the heap is, and in a duel the other one, from between its feet
const TIPS = 1.2;                      // turned so far (radians) it hits the ground
const HOP = 22;                        // how high it hops
const DUST = ['#E9E2D8', '#D8CFC2', '#F7F2EA'];
let last = -Infinity;                  // when there last was one, whoever built it

const heightOf = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s;
const wide = (t, ms = 235) => 0.85 * Math.sin(t / ms * Math.PI * 2);   // an arm up and down as wide as it goes

// ---------- room ----------
// Where the giant stands: { ledge, dx (between its feet, from the surface's left end), u (its
// pixels' size on screen), dir (the way it falls), mine (where its builder stands, from its feet) }:
// on its builder's surface, the floor or another window's top, the first with room, there as big as
// fits and as near as it can; else null. In a duel (to: the other one) it's always here, whatever the
// size, and it falls on the other one.
export function stageFor(me, made, to = null) {
  const own = me.anchor ? baseOf(me.anchor) : surfaceBelow(me.x, me.y - 1).ledge;
  if (to) return stageOn(own, me, made, to);
  for (const ledge of new Set([own, FLOOR, ...discoverLedges()])) {
    const stage = ['floor', 'edge'].includes(ledge?.kind) && stageOn(ledge, me, made);
    if (stage) return stage;
  }
  return null;
}
function stageOn(ledge, me, { half, tall }, to = null) {
  const q = ledge?.geom(), s = me.s;
  if (!q || (!to && q.at)) return null;
  const lo = Math.max(0, q.x1), hi = Math.min(env.W, ledge === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2);
  const least = to ? 1 : SMALLEST * heightOf(me) / tall, high = Math.min(q.y, q.room ?? Infinity) * TALLEST;
  const dirs = to ? [Math.sign(to.x - me.x) || 1] : me.x - lo > hi - me.x ? [-1, 1] : [1, -1];
  for (let u = Math.max(to ? 1 : 0, Math.min(s, Math.floor(high / tall))); u >= least; u--) for (const dir of dirs) {
    const mine = (half + 9) * u + 4 * s, before = (half + 10) * u, after = OVER * u;   // (its room behind it, and on the side it falls to)
    const from = lo + (dir > 0 ? before : after), end = hi - (dir > 0 ? after : before), at = x => ({ ledge, dx: x - q.x1, u, dir, mine });
    if (to) {
      const want = to.x - dir * FOE_AT * u;
      if (from <= end) return at(clamp(want, from, end));
      if (u <= 2) return at(clamp(want, Math.min(lo + 8 * u, hi), Math.max(hi - 8 * u, lo)));   // (what's past the ends falls off)
      continue;
    }
    if (from > end) continue;
    const want = clamp(me.x - dir * mine, from, end), places = [want, ...Array.from({ length: 9 }, (_, k) => lerp(from, end, k / 8))].sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
    const x = places.find(c => shows(ledge, q, c, dir, u, before, after, tall));
    if (x !== undefined) return at(x);
  }
  return null;
}
// No window in front of it, nowhere it may not stay (floorRest: a page), no text under it there.
function shows(ledge, q, x, dir, u, before, after, tall) {
  const l = x - (dir > 0 ? before : after), r = x + (dir > 0 ? after : before);
  for (let k = 0; k <= 6; k++) if (!visibleOn(ledge, clamp(lerp(l, r, k / 6), 1, env.W - 1), q.y, u)) return false;
  if (ledge !== FLOOR) return true;
  return restsOnFloor(l, r) && (!floorRest() || openAir({ l, r, t: q.y - tall * u, b: q.y }));
}

// ---------- everyone ----------
// Into the heap from wherever it is, at `spot` of its width (-1 to 1): a run-up if it's far off on the
// same ground, and a long leap. It sinks in, fluff flies, and it sits there until the heap is gone.
async function joinIn(gg, show, spot, after) {
  const o = gg.me, p = o.pose, s = o.s, { giant, ground } = show;
  standHere(o);
  // It watches: the way it looks follows the giant, and the ground shaking throws it into the air.
  let shook = false;
  while (!show.open) {
    await tick(gg);
    if (show.over) return;
    p.eyes = show.falling ? 'wide' : ground().x > o.x ? 'right' : 'left';
    if (show.shook && !shook) { shook = true; await thrownUp(gg, clamp(17 - Math.abs(o.x - ground().x) / o.s / 14, 7, 14)); }
  }
  await wait(60 + after, gg);
  if (!giant.heap || show.ending) return;                      // (too late)
  const at = () => { const h = giant.heap; return h ? ground().x + (h.x + spot * h.wide) * giant.u : o.x; };
  const from = baseOf(o.anchor ?? { ledge: FLOOR }), dir = Math.sign(at() - o.x) || 1;
  Object.assign(o, { anchor: null, moving: true });
  o.dest = show.landing(at());
  // The run-up.
  const far = Math.abs(at() - o.x) / s, same = from === show.ledge, run = same && far > 60 && from.geom() ? Math.min(46, far - 48) : 0;
  const side = !!o.design.body.side && o.design.moves?.walk === 'profile';
  if (side) setShape(o, 'side', 'side', dir);
  if (run) {
    const x0 = o.x;
    await animate(run * 14, gg, t => { o.x = x0 + dir * run * s * t; p.legs = side ? 'walk' : Math.floor(t * run / 5) % 2 ? 'walkA' : 'walkB'; p.stride = t * run / 2.2; o.bob = -Math.round(Math.abs(Math.sin(t * run / 5)) * 0.9 * s); });
    o.bob = 0; p.stride = 0;
  } else { pulse(o, 'squash'); await wait(110, gg); }
  // And in it goes, arms and legs out.
  setShape(o, 'stretch', 'front');
  Object.assign(p, { legs: 'spread', eyes: 'center' });
  const x0 = o.x, y0 = o.y, d = Math.hypot(at() - x0, ground().y - y0) / s, high = clamp(d * 0.22, 12, 34), turn = Math.random() < 0.4 ? dir * Math.PI * 2 : 0;
  o.rotAround = 'center';
  await animate(clamp(360 + d * 3.2, 420, 980), gg, t => {
    const x = at();
    o.x = lerp(x0, x, t); o.y = lerp(y0, ground().y - seat(show, o, x), t); o.jump = 4 * high * s * t * (1 - t);
    o.rot = turn * easeInOut(t); p.armL = 2 + 0.5 * Math.sin(t * 22); p.armR = 2 - 0.5 * Math.sin(t * 22);
  });
  Object.assign(o, { jump: 0, rot: 0, rotAround: 'feet' });
  Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up' });
  setShape(o, 'normal', 'front');
  plop(o);
  await sitIn(gg, show, at, 0);
}
// How far up in the heap it is at x (screen pixels): deep enough that its lower half is in it.
const seat = ({ giant }, o, x, up = 0) => { const { high, front } = giant.level(x); return Math.max(0, lerp(front - Math.min(0.3 * heightOf(o), 4 * o.s), high - 0.12 * heightOf(o), up)); };
// It landed in it: the heap gives, fluff flies, and it bobs.
function plop(o) {
  for (const dx of [-5, 0, 5]) burst(o, { x: o.x + dx * o.s, y: o.y - 0.4 * heightOf(o) }, 4);
  o.plopped = clockNow();
  pulse(o, 'squash');
}
// Sits in it (up: 1 on top of it) until it's gone, going down with it, happy.
async function sitIn(gg, show, at, up, busy = null) {
  const o = gg.me, p = o.pose, s = o.s, t0 = clockNow(), beat = rand(420, 620);
  while (show.giant.heap && !show.over) {
    await tick(gg);
    if (!show.ledge.geom()) return;
    const now = clockNow(), age = (now - (o.plopped ?? t0)) / 1000, x = at();
    o.x = x; o.y = ground0(show) - seat(show, o, x, up) + 5 * s * Math.exp(-4 * age) * Math.sin(age * 13);
    if (busy?.(now)) continue;
    const k = now - t0;
    if (k > 700 && !show.ending) { p.eyes = Math.floor(k / beat) % 4 === 3 ? 'closed' : 'center'; p.armL = p.armR = 1.9 + 0.45 * Math.sin(k / beat * Math.PI * 2); }
    if (show.ending) Object.assign(p, { armL: 1.5, armR: 1.5, eyes: 'center' });
  }
}
const ground0 = show => show.ground().y;
// The ground shakes: up in the air it goes, arms and legs everywhere.
async function thrownUp(gg, high) {
  const o = gg.me, p = o.pose;
  Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'wide' });
  await animate(300 + high * 16, gg, t => { o.jump = 4 * high * o.s * t * (1 - t); });
  o.jump = 0;
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  pulse(o, 'squash');
}

// ---------- the show ----------
// g: its builder's run token; friends: those of everyone who jumps in; stage: stageFor(). In a duel:
// foes (the first is the other fighter) and strike(foe) as they're hit.
export async function show(g, friends, stage, { made = takeApart(g.me), foes = null, strike = () => {} } = {}) {
  const me = g.me, p = me.pose, s = me.s, { ledge, u, dir } = stage;
  let here = { x: me.x, y: me.y };
  const ground = () => { const q = ledge.geom(); if (q) here = { x: q.x1 + stage.dx, y: q.y }; return here; };
  const ends = () => { const q = ledge.geom(); return q ? [q.x1, ledge === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2] : [here.x - 1e4, here.x + 1e4]; };
  const landing = x => { const q = ledge.geom(), [l, r] = ends(); return q && { ledge, dx: clamp(x, Math.min(l + 9 * s, r), Math.max(r - 9 * s, l)) - q.x1, rest: 'stand' }; };
  const giant = giantOf(me, ground, u, dir, made), P = giant.pose, toward = dir > 0 ? 'left' : 'right';   // (toward: the giant, from where its builder is)
  const S = { giant, ground, ledge, landing, open: false, shook: false, falling: false, ending: false, over: false };
  const near = dir > 0 ? 'armL' : 'armR', its = dir > 0 ? 'armR' : 'armL', others = friends.map((gg, i) => joinIn(gg, S, seats(friends, i, ground().x), i * Math.min(120, 1000 / friends.length)).then(() => home(gg)));
  for (const q of others) q.catch(() => {});
  try {
    // Out of its pockets they come.
    if (me.anchor?.rest !== 'stand') standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    pulse(me, 'squash');
    if (foes) await clearOfIt();
    await wait(100, g);
    setShape(me, 'stretch');
    while (!giant.built()) {
      await tick(g);
      const t = clockNow();
      p.armL = 2.35 + 0.3 * Math.sin(t / 45); p.armR = 2.35 - 0.3 * Math.sin(t / 45);
      me.bob = -Math.round(Math.abs(Math.sin(t / 70)) * s);
    }
    me.bob = 0;
    setShape(me, 'normal');
    Object.assign(p, { armL: 'side', armR: 'side', eyes: toward });
    await animate(200, g, t => { P.squash = 0.06 * Math.sin(t * Math.PI); });
    // It opens its eyes.
    P.eyes = 'center'; await wait(150, g); P.eyes = 'closed'; await wait(90, g); P.eyes = toward === 'left' ? 'right' : 'left';
    await wait(150, g);
    // It waves...
    await animate(520, g, t => { p[near] = 1.75 + 0.6 * Math.sin(t * 18.5) * Math.min(1, t * 6); });
    p[near] = 'side';
    await wait(270, g);
    // ...and the giant waves back, a beat late.
    await animate(890, g, t => { P[its] = 1.75 * easeInOut(clamp(t * 4.5, 0, 1)) * easeInOut(clamp((1 - t) * 6, 0, 1)) + 0.5 * Math.sin(t * 17) * clamp(t * 4 - 0.8, 0, 1) * clamp((1 - t) * 6, 0, 1); });
    P[its] = 0;
    // It hops for joy.
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
    for (let k = 0; k < 2; k++) await animate(180, g, t => { me.jump = 4 * 5 * s * t * (1 - t); });
    me.jump = 0;
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    await wait(170, g);
    // Oh. No, no, no.
    p.eyes = toward;
    await animate(420, g, t => { P.crouch = 7 * easeOut(t); P.squash = 0.05 * t; P.armL = P.armR = 0.5 * t; if (t > 0.3) { const w = wide(t * 420, 170); p.armL = 1.6 + w; p.armR = 1.6 - w; } });
    P.eyes = 'closed';
    await animate(540, g, t => { P.lift = 4 * HOP * t * (1 - t); P.crouch = 7 * Math.max(0, 1 - t * 6); P.squash = -0.04 * Math.sin(t * Math.PI); P.armL = P.armR = 0.5 + 1.5 * Math.sin(t * Math.PI); P.legL = P.legR = 0.35 * Math.sin(t * Math.PI); p.armL = p.armR = 2.2; });
    P.lift = 0; P.legL = P.legR = 0;
    // Everyone's thrown into the air, and it's on one foot.
    S.shook = true;
    P.eyes = 'center';
    const o = ground();
    for (const d of [-1, 1]) for (let k = 0; k < 12; k++) fx.emit({ kind: 'square', x: o.x + d * rand(10, 40) * u, y: o.y - rand(0, 2) * u, vx: d * rand(14, 40) * s, vy: -rand(2, 13) * s, g: 34 * s, life: rand(380, 700), size: rand(0.8, 1.7), color: DUST[k % 3], shrink: true, fade: 0.9 });
    const up = dir > 0 ? 'legL' : 'legR', step = dir > 0 ? 'stepL' : 'stepR', x0 = me.x, high = 9;
    const tilt = t => dir * (0.055 + 0.13 * t) * -Math.cos(t * Math.PI * 5) * (t < 0.04 ? t / 0.04 : 1);
    await animate(1400, g, t => {
      const now = t * 1400, w = 0.9 * Math.sin(now / 300 * Math.PI * 2);
      P.squash = 0.09 * Math.exp(-t * 9) * Math.cos(t * 30); P.crouch = 3 * Math.exp(-t * 8);
      P.rot = tilt(t); P.armL = 1.55 + w; P.armR = 1.55 - w; P[up] = 0.7 * Math.min(1, t * 7) + 0.16 * Math.sin(now / 90); P[step] = 9 * Math.min(1, t * 7);
      P.eyes = P.rot > 0 ? 'right' : 'left';
      // Down there its builder runs to wherever it won't fall, this way, that way.
      const j = now / 420;
      if (j < 1) { me.jump = 4 * high * s * j * (1 - j); Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'center' }); return; }
      me.jump = 0;
      const to = x0 - 5 * s * Math.sign(P.rot) * Math.min(1, Math.abs(P.rot) * 14), go = to - me.x, v = wide(now, 210);
      me.x += go * 0.2; me.bob = Math.abs(go) > s ? -Math.round(Math.abs(Math.sin(now / 45)) * s) : 0;
      Object.assign(p, { legs: Math.abs(go) > s ? (Math.floor(now / 70) % 2 ? 'walkA' : 'walkB') : 'stand', armL: 1.6 + v, armR: 1.6 - v, eyes: go > s ? 'right' : go < -s ? 'left' : toward });
    });
    // A moment of nothing at all.
    const tipped = P.rot, x1 = me.x;
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    me.bob = 0; P.eyes = 'center';
    await animate(430, g, t => { P.rot = tipped + dir * 0.035 * t; P.armL = lerp(P.armL, 1.7, 0.2); P.armR = lerp(P.armR, 1.7, 0.2); me.x = lerp(x1, x0, t); });
    // And over it goes.
    S.falling = true;
    p.eyes = 'closed'; P.eyes = 'closed';
    const from = P.rot;
    await animate(470, g, t => {
      P.rot = lerp(from, dir * TIPS, t ** 2.3); P.armL = P.armR = 1.7 + 0.8 * t;
      if (t > 0.6) { p.armL = p.armR = 'head'; me.sink = 0.3 * (t - 0.6) / 0.4; }
    });
    giant.crumble(dir * HEAP_AT, ends);
    me.sink = 1.3;                                            // (somewhere down there, hat and all)
    const c = ground();
    fx.burst(c.x + dir * HEAP_AT * u, c.y - 10 * u, s, DUST, 34, 30, 20, 760);
    if (foes) await hitThem();
    me.anchor = null; me.moving = true;
    const top = () => ground().x + dir * HEAP_AT * u;
    me.dest = landing(top());
    await wait(500, g);
    // Quiet. Then out of the top comes its builder.
    me.sink = 0; me.x = top();
    S.open = true;
    burst(me, { x: me.x, y: ground().y - giant.level(me.x).high }, 9);
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'closed' });
    setShape(me, 'stretch', 'front');
    await animate(430, g, t => { me.x = top(); me.y = ground().y - lerp(0.2, 1, Math.min(1, t * 3)) * seat(S, me, me.x, 1); me.jump = 4 * 13 * s * t * (1 - t); });
    me.jump = 0; p.legs = 'stand'; p.eyes = 'center';
    setShape(me, 'normal', 'front');
    plop(me);
    // Up there it cheers them in, then waves at you; a beat later so does somebody else.
    const cheers = foes ? 200 : 280 + friends.length * 40, waves = 540, late = 350, t2 = clockNow(), hand = { x: -dir * 0.52 * giant.heap.wide, up: 0, wave: 0 };
    let seen = false;
    const acting = now => {
      const k = now - t2 - cheers;
      if (k < 0) { p.armL = 2 + 0.4 * Math.sin(now / 80); p.armR = 2 - 0.4 * Math.sin(now / 80); p.eyes = 'center'; return true; }
      if (k < waves) { p.armL = 'side'; p.armR = 1.8 + 0.6 * Math.sin(k / 33); return true; }
      const a = k - waves - late;
      if (a < 0) { Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); return true; }
      giant.hand = hand;
      hand.up = easeOut(clamp(a / 260, 0, 1)) * (1 - easeInOut(clamp((a - 1000) / 200, 0, 1)));
      hand.wave = 0.42 * Math.sin(a / 105) * clamp((a - 200) / 200, 0, 1) * clamp((1000 - a) / 160, 0, 1);
      if (a > 330 && !seen) { seen = true; pulse(me, 'stretch'); }
      p.eyes = a > 330 && a < 850 ? (hand.x < 0 ? 'left' : 'right') : 'center';
      if (a > 850) { p.armL = p.armR = 2; }
      if (a > 1040 && !S.ending) { S.ending = true; giant.fluff(740); }
      if (a > 1210) giant.hand = null;
      return true;
    };
    await sitIn(g, S, top, 1, acting);
    await home(g);
    await Promise.allSettled(others);
    for (const gg of [g, ...friends]) if (isCurrent(gg)) fx.heart(gg.me.x, gg.me.y - heightOf(gg.me) - 2 * gg.me.s, gg.me.s);
    await wait(300, g);
  } finally {
    S.over = true;
    giant.letGo();
    Object.assign(me, { jump: 0, bob: 0, sink: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
  }

  // Down on the ground again, where the heap was (or, if the ground's gone, wherever it falls).
  async function home(gg) {
    const o = gg.me, spot = landing(o.x);
    Object.assign(o, { jump: 0, rot: 0, bob: 0 });
    if (!spot) { o.anchor = null; await fallDown(gg); return; }
    if (o.anchor && !o.moving) return;                         // (it never got in)
    arrive(o, spot);
    setShape(o, 'normal', 'front');
    pulse(o, 'squash');
  }
  // In a duel it's wherever the fight left it: a hop to where the giant will not stand on it.
  async function clearOfIt() {
    const spot = landing(ground().x + dir * stage.mine), from = me.x;
    if (!spot || !me.anchor || baseOf(me.anchor) !== ledge || Math.abs(ledge.geom().x1 + spot.dx - from) < 2 * s) return;
    Object.assign(me, { anchor: null, moving: true, dest: spot });
    p.legs = 'spread';
    await animate(300, g, t => { const q = ledge.geom(); if (q) { me.x = lerp(from, q.x1 + spot.dx, t); me.y = q.y; } me.jump = 4 * 9 * s * t * (1 - t); });
    me.jump = 0; p.legs = 'stand';
    arrive(me, spot);
  }
  // In a duel: whoever it fell on is struck at once; blocks fly at the others.
  async function hitThem() {
    const c = ground().x + dir * HEAP_AT * u, y = ground().y;
    const under = foes.filter(f => Math.abs(f.x - c) < 70 * u && Math.abs(f.y - y) < 30 * u), rest = foes.filter(f => !under.includes(f));
    under.forEach(strike);
    rest.forEach(f => giant.fling(f, 480));
    if (rest.length) { await wait(480, g); rest.forEach(strike); }
  }
}

// Where in the heap friend i sits: side by side in the order they stand in, the middle left free.
function seats(friends, i, x) {
  const line = friends.map(gg => gg.me.x).map((v, k) => [v, k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k), n = friends.length, at = line.indexOf(i);
  const half = Math.ceil(n / 2), left = n === 1 ? friends[0].me.x < x : at < half;
  const k = left ? half - 1 - at : at - (n === 1 ? 0 : half), many = Math.max(1, left ? half : n - half);
  return (left ? -1 : 1) * lerp(0.36, 0.84, many > 1 ? k / (many - 1) : 0.3);
}

export default {
  label: 'Builds a giant of itself',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const made = takeApart(me), due = !me.idle || clockNow() - last > AGAIN * gatherings().wait, stage = due && stageFor(me, made);
    if (!stage) { await lookAround(g); return; }
    const q = stage.ledge.geom();
    await travelTo({ ledge: stage.ledge, dx: stage.dx + stage.dir * stage.mine, rest: 'stand' }, g);
    if (!me.anchor || baseOf(me.anchor) !== stage.ledge || !q) return;
    last = clockNow();
    const friends = cast.filter(o => free(me, o) && o.idle && !keepsStill(o));
    const play = list => list.length && hooks.playWith?.(me, list, ([gg, ...gs]) => show(gg, gs, stage, { made }));
    if (play(friends) || friends.length > 1 && friends.some(o => play(friends.filter(f => f !== o)))) return;   // together from here
    await show(g, [], stage, { made });
  },
  async ultra(g, targets, strike) {
    const me = g.me, made = takeApart(me), foes = targets.filter(Boolean);
    standHere(me);
    await show(g, [], stageFor(me, made, foes[0] || { x: me.x + (me.face || 1) }), { made, foes, strike });
  },
};
