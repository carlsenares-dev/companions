// A pillow fight on top of a window (the player skins). Up there with a friend, it takes one of its
// blocks and throws it: BOFF, into the friend's face. The friend looks at you. Then at the block. And
// picks it up. They go at each other, feathers everywhere, and it's getting the worst of it: blow by
// blow, back toward the edge. For the last one it swings its block round and round and round; the
// friend ducks; and the swing takes it along, out over the edge. There it stands, on its heels, arms
// going like mad, and comes back up. Phew. Then a last feather floats down, this way, that way, and
// lands on its head. It looks at you. And over it goes, down into its paddling pool (playerplunge.js).
// The friend looks over the edge, and the other block comes after it: BOFF.
//
// The friend can be anyone who's free, with or without arms. It's a thing for two, so it's paced for
// the whole screen (gatherings() in activity.js); alone, or with no window top it can fall off, it
// does something else.
//
// fight() is all of it with both run tokens, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { travelTo, arrive, baseOf, fallDown } from '../travel.js';
import { FLOOR, castleLeft, discoverLedges, restsOnFloor, surfaceBelow, visibleOn } from '../world.js';
import { hooks, lookAround } from '../acts.js';
import { gatherings, keepsStill } from '../activity.js';
import * as fx from '../particles.js';
import { armOf, differ } from '../arms.js';
import { free } from './company.js';
import { drawBlock, blockWork, burst, kindOf } from './playerblocks.js';
import { plunge, duckOff, landingAt } from './playerplunge.js';

const AGAIN = 6 * 60000;         // at most one in this long (ms), whoever starts it, at normal activity
const DEEP = 24;                 // the drop beside the window at least, its pixels
const OUT = 9;                   // how far beside the window it comes down
const FROM_EDGE = 25;            // where it stands as they begin, from the edge
const WIDEST = 13;               // half as wide as a friend for this is at most
const SIZE = 0.85;               // the blocks they fight with, of a whole one
const UNDER = 900;               // ms from its splash to when the friend's block may land on it
const GUARD = 1.15, BACK = 2.75, HIT = 1.35;   // the arm with the block: held ready, drawn back, landed (radians outward)
const drawing = rows => rows.flatMap((row, r) => [...row].flatMap((k, c) => (k === '.' ? [] : [[c, r, { w: '#FFFFFF', g: '#D3DEE7', q: '#8DA0B0' }[k]]])));
const FEATHER = drawing(['..wwwww..', '.wwwwwww.', 'wgqqqqqqq', '.wgwggg..']), DOWN = drawing(['.ww', 'wwg']);   // a big one, a small one
let last = -Infinity;

const heightOf = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s;
const halfOf = o => o.shapes.normal.bw / 2;        // its pixels
const apart = (A, B) => halfOf(A) + halfOf(B) + 11;

// ---------- where ----------
// A window's top with a drop beside it: { ledge, dir (the end it falls off: 1 right, -1 left), below
// (the surface it lands on), dx (where, from that one's left end) }; the one it's on first, then its
// friend's, then the nearest. Null: none.
export function edgeFor(me, friend) {
  const near = [me, friend].map(o => o.anchor && baseOf(o.anchor)), far = l => { const q = l.geom(); return q ? Math.abs(q.y - me.y) + Math.abs((q.x1 + q.x2) / 2 - me.x) : Infinity; };
  const others = discoverLedges().filter(l => l.kind === 'edge').sort((a, b) => far(a) - far(b));
  for (const ledge of new Set([...near, ...others])) {
    const q = ledge?.kind === 'edge' && ledge.geom();
    if (!q || q.at || q.y < heightOf(me) + 14 * me.s) continue;
    for (const dir of me.x - q.x1 < q.x2 - me.x ? [-1, 1] : [1, -1]) {
      const place = placeAt(ledge, q, dir, me, friend);
      if (place) return place;
    }
  }
  return null;
}
function placeAt(ledge, q, dir, me, friend) {
  const s = me.s, end = dir > 0 ? q.x2 : q.x1, room = FROM_EDGE + apart(me, friend) + halfOf(friend) + 8, on = x => visibleOn(ledge, x, q.y, s);
  if (q.x2 - q.x1 < room * s || end < 4 * s || end > env.W - 4 * s) return null;
  if (![2, FROM_EDGE, FROM_EDGE + apart(me, friend)].every(d => { const x = end - dir * d * s; return x > 6 * s && x < env.W - 6 * s && on(x); })) return null;
  // What's under it out there: open all the way down, with room for the pool.
  const x = end + dir * OUT * s, { ledge: below, g } = surfaceBelow(x, q.y + 2 * s), hi = below === FLOOR ? Math.min(g.x2, castleLeft()) : g.x2;
  if (g.y - q.y < DEEP * s || x < Math.max(g.x1, 0) + 9 * s || x > Math.min(hi, env.W) - 9 * s) return null;
  if (!visibleOn(below, x, g.y, s) || (below === FLOOR && !restsOnFloor(x - 9 * s, x + 9 * s))) return null;
  return { ledge, dir, below, dx: x - g.x1 };
}

// ---------- the fight ----------
class Left extends Error {}      // the friend's been taken away, or the window's gone

export async function fight([gA, gB], place) {
  const A = gA.me, B = gB.me, s = A.s, { ledge, dir, below } = place, a = A.pose, b = B.pose;
  const toB = dir > 0 ? 'left' : 'right', toA = dir > 0 ? 'right' : 'left', armA = dir > 0 ? 'armL' : 'armR', armB = dir > 0 ? 'armR' : 'armL';
  const edge = () => { const q = ledge.geom(); return q && { x: dir > 0 ? q.x2 : q.x1, y: q.y, q }; };
  // Where they stand, from the edge inward, their pixels.
  const at = { a: FROM_EDGE, b: FROM_EDGE + apart(A, B) };
  const spot = d => { const e = edge(); return e && { ledge, dx: e.x - dir * d * s - e.q.x1, rest: 'stand' }; };
  const work = blockWork(A, () => ({ x: 0, y: 0 }));
  const pillows = new Set(), feather = { on: false, x: 0, y: 0, rot: 0 };
  // A block in the hand (or beside whoever has no hands) of `who`, turned out with its arm; or where it flies.
  const pillow = who => { const q = { who, x: 0, y: 0, rot: 0, turn: GUARD, size: 0, mood: 'calm', kind: kindOf(A) }; pillows.add(q); return q; };
  const sideOf = who => (who === A ? -dir : dir);
  const reaches = ({ design: { body: { arms } } }, side) => arms?.style === 'block' && !(differ(arms) && armOf(arms, side > 0 ? 'R' : 'L').missing);   // (an arm on that side)
  const hold = q => {
    const o = q.who, side = sideOf(o), arm = reaches(o, side), high = o.y - o.jump - o.s * (o.sink || 0) * 10;
    const reach = (arm ? 7.5 : 5) * o.s, from = (arm ? halfOf(o) : halfOf(o) - 1) * o.s, up = heightOf(o) * (arm ? 0.44 : 0.4);
    q.x = o.x + side * (from + Math.sin(q.turn) * reach); q.y = Math.min(high - up + Math.cos(q.turn) * reach, high - 3.5 * s); q.rot = side * (Math.PI / 2 - q.turn);
    if (arm) o.pose[side > 0 ? 'armR' : 'armL'] = q.turn;
  };
  const scene = { kind: 'pillows', owner: A, drawFront() {
    for (const q of pillows) { if (q.who) hold(q); if (q.size) drawBlock(A, q.x, q.y + 3.5 * s * SIZE, { size: q.size * SIZE, rot: q.rot, mood: q.mood, kind: q.kind }); }
    if (!feather.on) return;
    const ctx = env.ctx;
    ctx.save(); ctx.translate(Math.round(feather.x), Math.round(feather.y)); ctx.rotate(feather.rot);
    for (const [c, r, color] of FEATHER) { ctx.fillStyle = color; ctx.fillRect((c - 4.5) * s, (r - 2) * s, s, s); }
    ctx.restore();
  } };
  // Let go of one: it tumbles off by itself.
  const drop = (q, vx = 0, vy = -10) => {
    if (!pillows.delete(q) || !q.size) return;
    const b = work.put(q.x / s, -q.y / s + 3.5);
    b.kind = q.kind;
    work.loosen(b, { vx, vy });
  };
  // Both are where they should be, on a window that moves.
  const stand = () => {
    const e = edge();
    if (!e || !isCurrent(gB)) throw new Left();
    A.x = e.x - dir * at.a * s; A.y = e.y; B.x = e.x - dir * at.b * s; B.y = e.y;
  };
  const play = (ms, fn = () => {}) => animate(ms, gA, t => { fn(t); stand(); });
  // Feathers, and fluff in the block's color.
  const feathers = (x, y, n) => {
    burst(A, { x, y: y + 3 * s }, 7);
    for (let k = 0; k < n; k++) fx.emit({ kind: 'sprite', art: DOWN, scale: Math.max(1, Math.round(s * 0.7)), x: x + rand(-5, 5) * s, y: y + rand(-6, 3) * s, vx: rand(-11, 11) * s, vy: rand(-11, 3) * s, g: rand(5, 10) * s, life: rand(1100, 2200), wobble: true, fade: 1 });
  };
  // One blow: back goes the arm, and round. shove: how far it sends the other one.
  const whack = async (from, to, q, shove, quick) => {
    const who = from === A ? 'a' : 'b', whom = from === A ? 'b' : 'a', way = from === A ? 1 : -1, x0 = at[who], x1 = at[whom], fp = from.pose, tp = to.pose;
    await play(120 * quick, t => { q.turn = lerp(GUARD, BACK, easeOut(t)); at[who] = x0 - way * 1.5 * t; from.rot = way * dir * 0.1 * t; });
    await play(75 * quick, t => { q.turn = lerp(BACK, HIT, t * t); at[who] = x0 + way * 4 * t; from.rot = -way * dir * 0.12 * t; });
    feathers((from.x + to.x) / 2 + (to.x - from.x) * 0.16, to.y - heightOf(to) * 0.62, 7);
    tp.eyes = 'closed'; pulse(to, 'squash');
    await play(190 * quick, t => {
      const k = Math.sin(t * Math.PI);
      at[whom] = x1 + way * shove * easeOut(t); to.jump = 4 * k * s; to.rot = -way * dir * 0.2 * k;
      at[who] = lerp(x0 + way * 4, x0 + way * Math.max(0, shove - 2), t); from.rot = 0; q.turn = lerp(HIT, GUARD, t);
    });
    to.jump = 0; to.rot = 0;
    tp.eyes = to === A ? toB : toA; fp.eyes = from === A ? toB : toA;
  };

  let fell = null;
  try {
    // Up they go, each its own way.
    await Promise.all([travelTo(spot(at.a), gA), travelTo(spot(at.b), gB).catch(() => {})]);
    // (Either may have been picked up while the other was still on its way, and dropped back here.)
    if (!edge() || !isCurrent(gA) || !isCurrent(gB) || !A.anchor || baseOf(A.anchor) !== ledge || !B.anchor || baseOf(B.anchor) !== ledge) return;
    props.add(scene);
    for (const [o, d] of [[A, at.a], [B, at.b]]) { Object.assign(o, { dest: spot(d), anchor: null, moving: true }); setShape(o, 'normal', 'front'); Object.assign(o.pose, { legs: 'stand', armL: 'side', armR: 'side' }); }
    a.eyes = 'center'; b.eyes = 'center';
    // A block, for no reason at all... BOFF.
    const mine = pillow(A);
    mine.turn = 0.5;
    await play(200, t => { mine.size = easeOut(t); mine.turn = lerp(0.5, GUARD, t); });
    await play(200);
    a.eyes = toB;
    await play(150, t => { mine.turn = lerp(GUARD, BACK, easeOut(t)); });
    await play(60, t => { mine.turn = lerp(BACK, 1.7, t); });
    mine.who = null; a[armA] = 'side';
    const x0 = mine.x, y0 = mine.y;
    await play(170, t => { mine.x = lerp(x0, B.x + dir * 3 * s, t); mine.y = lerp(y0, B.y - heightOf(B) * 0.66, t) - 5 * s * Math.sin(t * Math.PI); mine.rot = -dir * t * 5; });
    feathers(mine.x, mine.y, 7);
    b.eyes = 'closed'; pulse(B, 'squash');
    // It slides down its face. The friend looks at you; at the block; and picks it up.
    const y1 = mine.y;
    await play(330, t => { mine.rot = -dir * 0.12 * (1 - t); mine.x = B.x + dir * lerp(3, halfOf(B) + 6, t * t) * s; mine.y = lerp(y1, B.y - 3 * s, t ** 3); B.rot = -dir * 0.14 * Math.sin(Math.min(1, t * 2) * Math.PI); });
    mine.rot = 0; B.rot = 0;
    b.eyes = 'center'; a.armL = a.armR = 'head';
    await play(400);
    b.eyes = toA;
    await play(170);
    const theirs = mine, x2 = mine.x, y2 = mine.y;
    await play(170, t => { theirs.who = B; theirs.turn = GUARD; hold(theirs); theirs.x = lerp(x2, theirs.x, easeInOut(t)); theirs.y = lerp(y2, theirs.y, easeInOut(t)); const { x, y } = theirs; theirs.who = null; Object.assign(theirs, { x, y, rot: 0 }); });
    theirs.who = B; theirs.mood = 'trod';
    pulse(B, 'stretch');
    // Uh-oh. It gets itself another one, and off they go.
    const second = pillow(A);
    a.armL = a.armR = 'side';
    await play(210, t => { second.size = easeOut(t); second.turn = lerp(0.5, GUARD, t); });
    second.mood = 'trod';
    const back = at.a - 6;                                      // (what's left to the edge)
    await whack(B, A, theirs, back * 0.36, 1);
    await whack(A, B, second, 3, 0.85);
    await whack(B, A, theirs, back * 0.32, 0.75);
    await whack(B, A, theirs, back * 0.32, 0.7);
    // Now the big one: round, and round, and round...
    a.eyes = 'closed';
    const x3 = at.a, spins = 2.6 * Math.PI * 2;
    await play(620, t => { second.turn = GUARD - spins * 0.55 * t * t; A.bob = -Math.round(Math.abs(Math.sin(t * 9)) * s); if (t > 0.6) { b.eyes = 'wide'; } });
    A.bob = 0;
    // ...the friend ducks, and it goes with its own swing.
    setShape(B, 'squash'); b.eyes = 'closed'; B.sink = 0.12;
    const w0 = second.turn, landed = 1.8;
    await play(300, t => { second.turn = w0 - spins * 0.3 * t; at.a = lerp(x3, landed, easeInOut(t)); A.jump = 3 * s * Math.sin(t * Math.PI); });
    A.jump = 0;
    drop(second, dir * 34, -52);                                // (off it goes, ahead)
    B.sink = 0; setShape(B, 'normal');
    // On its heels, out over the edge, everything going.
    b.eyes = 'wide'; a.eyes = dir > 0 ? 'right' : 'left';
    theirs.mood = 'calm';
    await play(1200, t => {
      const v = 0.95 * Math.sin(t * 1200 / 215 * Math.PI * 2);
      A.rot = dir * (0.2 + 0.09 * Math.sin(t * 13)) * Math.min(1, t * 6) * (t > 0.8 ? (1 - t) / 0.2 : 1);
      a.armL = 1.6 + v; a.armR = 1.6 - v; a.legs = Math.floor(t * 12) % 2 ? 'walkA' : 'walkB';
    });
    // It's all right. Phew.
    A.rot = 0;
    Object.assign(a, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'closed' });
    b.eyes = toA;
    pulse(A, 'squash');
    fx.puff(A.x + dir * 5 * s, A.y - heightOf(A) * 0.6, s * 0.6);
    // A last feather comes down, this way, that way.
    const top = heightOf(A) / s + 1.5, high = Math.min(24, A.y / s - top - 2);
    feather.on = true;
    const float = t => { const w = Math.sin(t * Math.PI * 3); feather.x = A.x + (dir * 7 * (1 - t) * w) * s; feather.y = A.y - (top + high * (1 - t) + 2.5 * Math.abs(w) * (1 - t)) * s; feather.rot = 0.4 * Math.cos(t * Math.PI * 3) * (1 - t); };
    await play(1100, t => { float(t); if (t > 0.25) { a.eyes = feather.x < A.x - 2 * s ? 'left' : feather.x > A.x + 2 * s ? 'right' : 'center'; b.eyes = toA; } });
    // There. It looks at you.
    a.eyes = 'center'; float(1);
    await play(360, () => float(1));
    a.eyes = 'closed'; await play(90, () => float(1)); a.eyes = 'center'; await play(130, () => float(1));
    b.eyes = 'wide';
    // And over it goes, stiff as a board.
    await play(430, t => {
      A.rot = dir * 1.1 * t ** 2.2; float(1);
      const c = Math.cos(A.rot), n = Math.sin(A.rot); feather.x = A.x + n * top * s; feather.y = A.y - c * top * s; feather.rot = A.rot;
    });
    feather.on = false;
    fx.emit({ kind: 'sprite', art: FEATHER, scale: Math.max(1, Math.round(s * 0.8)), x: feather.x, y: feather.y, vx: dir * 2 * s, vy: -2 * s, g: 5 * s, life: 1700, wobble: true, fade: 1 });
    // It rights itself in the air, for all the good that does.
    const high0 = heightOf(A) / 2, tipped = A.rot;
    A.x += Math.sin(tipped) * high0; A.y += (1 - Math.cos(tipped)) * high0;
    A.rotAround = 'center';
    const y4 = A.y;
    a.armL = a.armR = 2.6; a.legs = 'spread'; a.eyes = 'wide';
    await animate(150, gA, t => { A.rot = tipped * (1 - easeOut(t)); A.y = y4 + 2.5 * s * t * t; });
    Object.assign(A, { rot: 0, rotAround: 'feet' });
    // Down into the pool; and the friend up there comes to see.
    const ground = landingAt(A, { ledge: below, dx: place.dx });
    A.dest = { ledge: below, dx: place.dx, rest: 'stand' };
    fell = true;
    const seen = comes(theirs, ground).catch(async () => {
      drop(theirs);
      if (isCurrent(gB) && !edge()) { Object.assign(B, { jump: 0, rot: 0, anchor: null }); await fallDown(gB); }   // (nothing under it any more)
    });
    seen.catch(() => {});
    const duck = await plunge(gA, ground);
    if (below.geom()) arrive(A, A.dest);
    await Promise.all([seen, duckOff(gA, duck)]);
    await wait(120, gA);
  } catch (e) {
    if (!(e instanceof Left)) throw e;
    // (Nobody there any more, or no window: that's it.)
  } finally {
    for (const q of [...pillows]) drop(q, rand(-8, 8));
    props.delete(scene);
    work.letGo();
    for (const [g, d] of [[gA, at.a], [gB, at.b]]) if (isCurrent(g)) {
      Object.assign(g.me, { rot: 0, jump: 0, bob: 0, sink: 0, rotAround: 'feet' });
      Object.assign(g.me.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
      setShape(g.me, 'normal', 'front');
      if (g.me.anchor || (g === gA && fell)) continue;
      if (edge()) arrive(g.me, spot(clamp(d, 9, Infinity)));
    }
  }
  // The window's gone from under them.
  await Promise.allSettled([gA, gB].map(async g => { if (isCurrent(g) && !g.me.anchor) await fallDown(g); }));

  // To the edge, a look down, and the block goes after it: BOFF, on its head.
  async function comes(q, ground) {
    const x0 = at.b, to = 7 + halfOf(B) * 0.4;
    const walk = (ms, fn = () => {}) => animate(ms, gB, t => { fn(t); const e = edge(); if (!e) throw new Left(); B.x = e.x - dir * at.b * s; B.y = e.y; });
    await walk(330);
    const steps = Math.max(1, Math.round((x0 - to) / 7));
    await walk(130 * steps, t => { at.b = lerp(x0, to, t); B.jump = 2.5 * s * Math.abs(Math.sin(t * steps * Math.PI)); });
    B.jump = 0;
    await walk(120, t => { B.rot = dir * 0.13 * t; });
    // (Its head is back out of the water, the duck just on it.)
    const fall = clamp(Math.sqrt(Math.max(0, ground().y - B.y) / s) * 62, 220, 800);
    let down = null;
    while (down === null || clockNow() - down < UNDER - fall) { if (!isCurrent(gA)) throw new Left(); if (down === null && A.y >= ground().y - 1) down = clockNow(); await walk(16); }
    q.mood = 'calm';
    await walk(150, t => { q.turn = lerp(GUARD, 1.9, t); });
    q.who = null; b[armB] = 'side';
    const x = q.x, y = q.y;
    await walk(fall, t => { q.x = lerp(x, A.x, easeOut(t)); q.y = lerp(y, A.y - heightOf(A) - 6 * s, t * t); q.rot = dir * t * 4; });
    if (isCurrent(gA)) { feathers(q.x, q.y, 4); pulse(A, 'squash'); }
    drop(q, dir * 14, -34);
    B.rot = 0; b.eyes = 'closed'; b.armL = b.armR = 'up';
    await walk(330, t => { B.jump = 4 * 4 * s * t * (1 - t); });
    B.jump = 0; b.armL = b.armR = 'side'; b.eyes = 'center';
    const home = spot(Math.max(at.b, 9));
    if (home) arrive(B, home);
  }
}

export default {
  label: 'Pillow fight',
  size: [null, 'big'],
  partners: ['clawd', 'cat', 'bit', 'duck', 'fox'],
  needs: me => ({ up: DEEP + 2, sky: heightOf(me) / me.s + 14, ledge: FROM_EDGE + halfOf(me) + 11 + 2 * WIDEST + 8 }),
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - last > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o) && o.idle && !keepsStill(o) && o.shapes.normal.bw <= 2 * WIDEST).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
    for (const o of friends) {
      const place = edgeFor(me, o);
      if (place && hooks.playWith?.(me, [o], gs => fight(gs, place))) { last = clockNow(); return; }   // together from here
    }
    await lookAround(g);
  },
};
