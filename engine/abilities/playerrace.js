// A race over two bridges (the player skins). It gives a friend a staircase of its blocks, and off they
// go from the edge of a window, each on a bridge of its own, the friend's above. The friend puts down
// one block, hops onto it, puts down the next, and looks neither left nor right. It itself runs
// backwards, faster and faster, far ahead before long, and has a hand free to wave at the one behind. So
// it's there that a block slips out of its hand, and it runs on over nothing at all, waving, while the
// friend hops by overhead, one block after the other (playerbridge.js, playerplunge.js). The friend's
// first. Down there, out of the pool, it waves up at the winner. The winner lifts its arm to wave
// back. And thinks better of it.
//
// The friend can be anyone who's free, with or without arms. It's a thing for two, so it's paced for
// the whole screen (gatherings() in activity.js); alone, or with no open place beside a window's
// top, it does something else.
//
// race() is all of it with both run tokens, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, arrive, baseOf, fallDown } from '../travel.js';
import { FLOOR, castleLeft, discoverLedges, restsOnFloor, showsAt, surfaceBelow, visibleOn } from '../world.js';
import { hooks, lookAround } from '../acts.js';
import { gatherings, keepsStill } from '../activity.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { LONG, HIGH, blockWork } from './playerblocks.js';
import { layBridge } from './playerbridge.js';
import { plunge, duckOff, landingAt } from './playerplunge.js';

const AGAIN = 7 * 60000;         // at most one in this long (ms), whoever starts it, at normal activity
const LONGEST = 14, SHORTEST = 9;   // the race, in blocks from the edge
const LEFT = 3;                  // it fumbles with so many to go
const LANE = 4 * HIGH;           // the friend's bridge is this high above the other one
const STAIRS = [[-31, 2], [-21, 4]];   // the way up to it: [from the edge, blocks high]
const FIRST = -16;               // where the friend's bridge begins, from the edge
const WAITS = 47, STARTS = 9;    // where the friend stands before it, from the edge, and where it does itself
const DEEP = 34, FAR = 110;      // the fall under the fumble at least; from the finish down to what's there at most
const HOP = 185, HESITATES = 250;   // ms the friend's hop onto the next block takes, and how long until the first
let last = -Infinity;

const heightOf = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s;
const profile = o => !!o.design.body.side && o.design.moves?.walk === 'profile';

// ---------- where ----------
// The edge of a window's top with open air beside it: { ledge, dir, n (blocks), pool, finish }, the
// last two { ledge, dx } on what's below; the one it's on first, then its friend's, then the nearest.
export function trackFor(me, friend) {
  const near = [me, friend].map(o => o.anchor && baseOf(o.anchor)), far = l => { const q = l.geom(); return q ? Math.abs(q.y - me.y) + Math.abs((q.x1 + q.x2) / 2 - me.x) : Infinity; };
  const others = discoverLedges().filter(l => l.kind === 'edge').sort((a, b) => far(a) - far(b));
  for (const ledge of new Set([...near, ...others])) {
    const q = ledge?.kind === 'edge' && ledge.geom();
    if (!q || q.at || q.y < heightOf(friend) + (LANE + 8) * me.s) continue;
    // Rather over to another window than down to the floor.
    const tracks = (me.x - q.x1 < q.x2 - me.x ? [-1, 1] : [1, -1]).flatMap(dir => Array.from({ length: LONGEST - SHORTEST + 1 }, (_, k) => trackAt(ledge, q, dir, SHORTEST + k, me, friend)).filter(Boolean));
    if (tracks.length) return tracks.sort((a, b) => a.finish.y - b.finish.y || Math.abs(a.n - 10) - Math.abs(b.n - 10))[0];
  }
  return null;
}
function trackAt(ledge, q, dir, n, me, friend) {
  const s = me.s, edge = dir > 0 ? q.x2 : q.x1, at = r => edge + dir * r * s, half = friend.shapes.normal.bw / 2;
  if (q.x2 - q.x1 < (WAITS + half + 4) * s) return null;
  if (![3, WAITS].every(r => visibleOn(ledge, at(-r), q.y, s) && at(-r) > 6 * s && at(-r) < env.W - 6 * s)) return null;
  // Nothing in front of the bridges (the lower one ends where it fumbles).
  for (let k = 0; k <= n; k++) if ([-LANE - 10, HIGH - LANE, ...(k <= n - LEFT + 1 ? [4] : [])].some(up => !showsAt(ledge, clamp(at(k * LONG), 1, env.W - 1), q.y + up * s))) return null;
  const under = (r, y) => {
    const x = at(r), { ledge: below, g } = surfaceBelow(x, y), hi = below === FLOOR ? Math.min(g.x2, castleLeft()) : g.x2;
    return x >= Math.max(0, g.x1) + 9 * s && x <= Math.min(env.W, hi) - 9 * s && visibleOn(below, x, g.y, s) && (below !== FLOOR || restsOnFloor(x - 9 * s, x + 9 * s)) ? { ledge: below, dx: x - g.x1, y: g.y } : null;
  };
  const pool = under((n - LEFT + 0.5) * LONG, q.y + 2 * s), finish = under(n * LONG + 12, q.y - (LANE - 4) * s);
  if (!pool || !finish || pool.y - q.y < DEEP * s || finish.y - q.y > FAR * s) return null;
  return { ledge, dir, n, pool, finish };
}

// ---------- the race ----------
class Off extends Error {}       // the other one's been taken away, or the window's gone

export async function race([gA, gB], track) {
  const A = gA.me, B = gB.me, s = A.s, a = A.pose, b = B.pose, { ledge, dir, n, pool, finish } = track;
  const ahead = dir > 0 ? 'right' : 'left', behind = dir > 0 ? 'left' : 'right', up = dir > 0 ? 'armL' : 'armR';
  const spot = r => { const q = ledge.geom(); return q && { ledge, dx: (dir > 0 ? q.x2 : q.x1) - dir * r * s - q.x1, rest: 'stand' }; };
  let o = { x: A.x, y: A.y };
  const base = () => { const q = ledge.geom(); if (q) o = { x: dir > 0 ? q.x2 : q.x1, y: q.y }; return o; };   // (the edge; the last there was)
  const landing = to => ({ ledge: to.ledge, dx: to.dx, rest: 'stand' });
  const lower = blockWork(A, base), upper = blockWork(A, base);
  const slip = n - LEFT, state = { go: false, out: false, off: false };   // (off: the friend's out of it)
  // The friend, from the edge and above it, its builder's pixels.
  const at = { r: -WAITS, h: 0 };
  let under = null;
  const place = () => {
    if (!ledge.geom() || !isCurrent(gA)) throw new Off();
    const q = base();
    B.x = q.x + dir * at.r * s; B.y = q.y - (at.h - upper.dip(under)) * s;
  };
  // A hop to (r, h), `over` of its pixels high; block: what it lands on.
  const hop = async (r, h, over, ms, block = null) => {
    const r0 = at.r, h0 = at.h;
    under = null; b.legs = 'spread';
    await animate(ms, gB, t => { at.r = lerp(r0, r, t); at.h = lerp(h0, h, t); B.jump = 4 * over * s * t * (1 - t); place(); });
    B.jump = 0; b.legs = 'stand';
    upper.tread(under = block);
  };
  const rest = ms => animate(ms, gB, place);

  // It's fast (layBridge: a start with care, then up to its full speed), and the friend's blocks come
  // at the one pace that has it hop by overhead just before it notices.
  const way = slip * LONG - 0.5, gets = 580 + (way < 29 ? 1000 * (Math.sqrt(22 * 22 + 2 * 62 * way) - 22) / 62 : 677 + (way - 29) / 64 * 1000);
  const beat = Math.max(HOP + 40, (gets + 1160 - HESITATES) / (slip + 1.4 - FIRST / LONG));

  async function friendRuns(stairs) {
    // Up the stairs, and one block after the other.
    await hop(STAIRS[0][0], STAIRS[0][1] * HIGH, 9, 270, stairs[0]);
    await rest(60);
    await hop(STAIRS[1][0], LANE, 9, 270, stairs[1]);
    b.eyes = ahead;
    while (!state.go) await rest(16);
    if (profile(B)) setShape(B, 'side', 'side', dir);
    await rest(HESITATES);
    const many = Math.round((n * LONG - FIRST) / LONG);
    for (let k = 0; k < many; k++) {
      const x = FIRST + (k + 0.5) * LONG, block = upper.put(dir * x, LANE);
      await rest(beat - HOP);
      await hop(x, LANE, 3.5, HOP, block);
    }
    // First! Down onto whatever's there.
    B.dest = landing(finish);
    const x0 = B.x, y0 = B.y, end = () => { const q = finish.ledge.geom(); if (!q) throw new Off(); return { x: q.x1 + finish.dx, y: q.y }; }, deep = Math.max(0, end().y - y0) / s;
    b.legs = 'spread';
    await animate(260 + deep * 5, gB, t => { const e = end(); B.x = lerp(x0, e.x, t); B.y = lerp(y0, e.y, t * t); B.jump = 4 * 6 * s * t * (1 - t); });
    B.jump = 0; b.legs = 'stand';
    arrive(B, landing(finish));
    upper.letGo({ every: 38, after: 120 });
    setShape(B, 'normal', 'front'); pulse(B, 'squash');
    for (let k = 0; k < 4; k++) fx.star(B.x + (k - 1.5) * 6 * s, B.y - heightOf(B) - (3 + (k % 2) * 4) * s, 480 + k * 110);
    Object.assign(b, { eyes: 'closed', armL: 'up', armR: 'up' });
    for (let k = 0; k < 2; k++) await animate(240, gB, t => { B.jump = 4 * 5 * s * t * (1 - t); });
    B.jump = 0;
    Object.assign(b, { eyes: behind, armL: 'side', armR: 'side' });
    // It's waved at. It lifts its arm... no.
    while (!state.out) { if (!isCurrent(gA)) return; await wait(30, gB); }
    await wait(430, gB);
    b[up] = 2; pulse(B, 'stretch');
    await wait(330, gB);
    b.eyes = 'wide';
    await wait(170, gB);
    Object.assign(b, { [up]: 'side', eyes: 'center' }); pulse(B, 'squash');
    await wait(500, gB);
  }

  async function itRuns() {
    // To the edge, its back to where it's going, and wait for the friend.
    a.eyes = behind;
    const x0 = A.x;
    await animate(240, gA, t => { const q = base(); A.x = lerp(x0, q.x - dir * 3 * s, t); A.y = q.y; A.jump = 2 * s * Math.abs(Math.sin(t * Math.PI * 2)); });
    A.jump = 0;
    const stand = () => { const q = base(); A.x = q.x - dir * 3 * s; A.y = q.y; };
    while (isCurrent(gB) && !state.off && at.h < LANE) await animate(16, gA, stand);
    if (!ledge.geom()) { Object.assign(A, { jump: 0, rot: 0, anchor: null }); await fallDown(gA); return; }   // (its window's gone from under it)
    // Ready...
    await animate(150, gA, stand);
    a.eyes = 'center'; pulse(A, 'squash'); if (isCurrent(gB)) pulse(B, 'squash');
    await animate(230, gA, stand);
    state.go = true;
    const on = { k: 0, r: -3 };
    await layBridge(gA, lower, base, dir, on, () => n * LONG, { careful: 1, slip });
    lower.letGo({ every: 45, after: 200 });
    // (Down it goes.)
    A.dest = landing(pool);
    const duck = await plunge(gA, landingAt(A, pool));
    if (pool.ledge.geom()) arrive(A, landing(pool));
    // Well done, up there!
    a.eyes = ahead; state.out = true;
    const arm = dir > 0 ? 'armR' : 'armL';
    await animate(760, gA, t => { a[arm] = 1.9 + 0.55 * Math.sin(t * 24) * Math.min(1, t * 5); });
    a[arm] = 'side'; a.eyes = 'center';
    await wait(420, gA);
    await duckOff(gA, duck);
  }

  try {
    // Up to the window's edge, each its own way.
    await Promise.all([travelTo(spot(STARTS), gA), travelTo(spot(WAITS), gB).catch(() => {})]);
    const there = me => me.anchor && baseOf(me.anchor) === ledge;
    // (Either may have been picked up while the other was still on its way, and dropped back here.)
    if (!ledge.geom() || !isCurrent(gA) || !isCurrent(gB) || !there(A) || !there(B)) return;
    // This way! And it throws down a staircase.
    for (const [me, r] of [[A, STARTS], [B, WAITS]]) { Object.assign(me, { dest: spot(r), anchor: null, moving: true }); setShape(me, 'normal', 'front'); }
    a.eyes = behind; b.eyes = ahead;
    const still = ms => animate(ms, gA, () => { const q = base(); A.x = q.x - dir * STARTS * s; A.y = q.y; if (isCurrent(gB)) place(); });
    a[up] = 1.6;
    const stairs = [];
    for (const [x, high] of STAIRS) { let block; for (let k = 1; k <= high; k++) { block = upper.put(dir * x, k * HIGH); await still(55); } stairs.push(block); }
    a[up] = 'side';
    await still(120);
    const runs = await Promise.allSettled([itRuns(), friendRuns(stairs).catch(async e => {
      state.off = true;
      if (!(e instanceof Off) || !isCurrent(gB)) throw e;
      Object.assign(B, { jump: 0, rot: 0, anchor: null });
      await fallDown(gB);
    }).finally(() => upper.letGo({ every: 40, after: 60 }))]);
    if (runs[0].status === 'rejected') throw runs[0].reason;
  } catch (e) {
    if (!(e instanceof Off)) throw e;                  // (no window any more: that's it)
  } finally {
    lower.letGo({ every: 45 }); upper.letGo({ every: 40 });
    for (const g of [gA, gB]) if (isCurrent(g)) {
      Object.assign(g.me, { rot: 0, jump: 0, bob: 0, sink: 0 });
      Object.assign(g.me.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', stride: 0 });
      setShape(g.me, 'normal', 'front');
    }
  }
  await Promise.allSettled([gA, gB].map(async g => { if (isCurrent(g) && !g.me.anchor) await fallDown(g); }));
}

export default {
  label: 'Bridge race',
  size: [null, 'big'],
  partners: ['cat', 'clawd', 'bit', 'duck', 'fox'],
  // (floor: from the edge the shortest race and what is free past its finish, and on the other side the window.)
  needs: { up: DEEP + 2, sky: LANE + 8 + 24, ledge: WAITS + 17, floor: SHORTEST * LONG + 21 + WAITS + 22 },
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - last > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o) && o.idle && !keepsStill(o) && o.shapes.normal.bw <= 26).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
    for (const o of friends) {
      const track = trackFor(me, o);
      if (track && hooks.playWith?.(me, [o], gs => race(gs, track))) { last = clockNow(); return; }   // together from here
    }
    await lookAround(g);
  },
};
