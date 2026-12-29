// A cake to share (the player skins). It goes over to a friend, carrying a cake that is wider than itself, and
// puts it down between them. Out comes its sword, and it cuts one slice. The friend's eyes go along with it...
// into its baker's own mouth. Oh. Then it pushes all the rest of the cake over: that is for you. The friend
// eats and eats, stops at the last slice, looks at it, and pushes that back. They share it.
//
// Or everybody gets some: it rings on the plate with its sword, up to five come from wherever they are, each gets a
// slice, eats it and goes back to where it was. It's about to have the last slice itself when it sees that somebody
// has had none... so that goes over there, too, and what's left for the baker is the cherry.
//
// With nobody free it has a slice by itself and packs the cake up again.
//
// The friend can be anyone, with or without arms or a mouth: whoever eats turns side-on, and the slice gets
// smaller bite by bite where its mouth would be. It's paced for the whole screen (gatherings() in activity.js).
//
// A guest that comes late, while a slice is being cut for somebody else, still gets one. One that is given something else to do in
// the very moment they are asked calls all of it off, as with every game for several.
//
// two(), all() and alone() are all of it with the run tokens, for the gallery.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, paced, stoppable, isCurrent, still, theirs, Cancelled, chance, lerp, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, fits, spotPoint, spotScale, bodyAt, heightOf, marginOn, resetPose } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, ceiling, newName, visibleOn } from '../world.js';
import { freeBeside, closestIn } from '../apart.js';
import { hooks, standHere } from '../acts.js';
import { gatherings, activityOf } from '../activity.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { mouthOf } from './anybody.js';
import { itemPx, reachOf, shove, holdAt, along, fist, gripAngle } from './weapons.js';
import { WIDE, UP, TOP, MID, BITES, CHERRY, flavorsOf, cakeArt, sliceArt, tipOf, show, crumbs } from './playercakeparts.js';

const AGAIN = 5 * 60000;         // a cake for others at most once in this long (ms), whoever brings it, at normal activity
const HUNGRY = 6 * 60000;        // one for itself: how long until it wants cake again (ms)
const PACE = { two: 0.95, all: 1, alone: 1 };   // how long each of them takes, times as long as written here
const ASKS = 110;                // by itself it goes to a friend this far off at most (its pixels)
const TRIP = 15000;              // ms: and if one of them isn't there by then, there's no cake

const MOST = 5;                  // so many come at most when it's for everybody
const OFTEN = 0.25;              // how often it is for everybody, with at least two there who could come (asked for: twice that)
const COMES = 9000, ALMOST = 3500;   // ms: who isn't there by then goes back (almost there: so much longer)
const HOME = 15000;              // ms: so long the last one has to get home
const REACH = 180;               // from further off than that along the same surface nobody is asked (its pixels)
const WALK = 60, STROLL = 30;    // so far it goes over to a friend at a walk, and a guest home again (its pixels): further than that they hurry
const AROUND = 62;               // and so far from the cake they stand at most (its pixels)
const NEARBY = 60;               // home again, but somebody stands there: so far from there it looks for another place (its pixels)

// Where they stand, from the middle of the cake (its pixels).
const NEXT = WIDE + 6;           // its baker
const GAP = 11;                  // between the plate and the friend, until it's pushed over
const RUN = 14;                  // it carries the cake for so long, where there's room
const LIFT = 6, NEAR = NEXT - 3; // and so high and so near: on its hands
const BACK = 8;                  // it steps back so far when it has pushed it over, and so far comes the last slice back
const HALF = 6;                  // half of a player skin, with its arms
export const HIGH = { two: 22, all: 26, alone: 22 };     // how high up something of it is drawn, a slice above all: measured (tools/playercake-room.test.mjs)

const DUST = ['#E9E2D8', '#D8CFC2'], FLASH = ['#FFFFFF', '#FFF6CF'];
const dust = (x, y, s, n = 6) => { for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + (k - (n - 1) / 2) * 3 * s, y, vx: (k - (n - 1) / 2) * 4 * s, vy: -2 * s, life: 260, size: 0.7, color: DUST[k % 2], shrink: true, fade: 0.8 }); };
// Something rings: little arcs, going up from there.
const rings = (x, y, s) => { for (let k = 0; k < 6; k++) { const a = Math.PI * (0.15 + 0.14 * k); fx.emit({ kind: 'square', x: x + Math.cos(a) * 3 * s, y: y - Math.sin(a) * 3 * s, vx: Math.cos(a) * 26 * s, vy: -Math.sin(a) * 26 * s, life: 260, size: 0.8, color: k % 2 ? '#FFFFFF' : '#FFD54A', fade: 1 }); } };
const toward = d => (d > 0 ? 'right' : 'left');
const at = (base, dx) => ({ ledge: base, dx, rest: 'stand' });
// Whether it's really there: a trip ends where it began when its goal has gone or isn't free, and a host can put one that
// waits somewhere else.
function isAt(me, spot) {
  if (me.moving || !me.anchor) return false;
  const is = newName(me.anchor), to = newName(spot);
  return is.ledge.id === to.ledge.id && Math.abs(is.dx - to.dx) < 3 * me.s;
}
// ... and whether its baker is still where it was when it looked for room (it fell just now, say).
const standsAt = (me, base, dx) => { const q = base.geom(); return !!q && !!me.anchor && baseOf(me.anchor).id === base.id && Math.abs(q.x1 + dx - me.x) < 3 * me.s; };
// Whether its baker is still where it put the cake down. (It may be on its last step there.)
const stays = (me, seat) => (me.moving ? !!me.anchor : isAt(me, seat));
// Whether there is still room for the plate where it is: its surface can get narrower. (In its baker's hands it needs none.)
function holds(c) {
  if (!c.size || c.up > 0) return true;
  const q = c.base.geom();
  return !!q && c.x - (WIDE - 1) * c.s >= 0 && c.x + (WIDE - 1) * c.s <= q.x2 - q.x1;
}

// ---------- where ----------
// Everything here goes by how large they are on that surface: a person can make each of them smaller or bigger, and some
// surfaces make everybody smaller.
const sizeOn = (me, base) => spotScale(me, { ledge: base });
const halfOn = (o, base) => Math.max(o.shapes.normal.bw, o.shapes.side.bw) / 2 * sizeOn(o, base);
// A surface with room above for all of it (HIGH), for its baker with what that has on its head, and for `o`, who has it too (a
// slice on its way to a big one's mouth is no higher up than its head): its geometry, or null. Never a line of text, nor a seat
// at its end.
function roomOn(me, base, way, o = null) {
  const q = (base === FLOOR || base?.kind === 'edge') && base.geom();
  if (!q || q.at || !fits(me, base) || (o && !fits(o, base))) return null;
  const s = sizeOn(me, base), tall = Math.max(HIGH[way] * s, heightOf(me, s) + 3 * s, o ? heightOf(o, sizeOn(o, base)) : 0);
  return q.y - tall >= (ceiling() ?? 0) && (q.room == null || q.room >= tall) ? q : null;
}
// Room for the two of them with the cake between them, on the friend's surface or else its own, the friend moving as
// little as can be: { base, d (from it to its friend: 1 right, -1 left), and from the surface's left end cake, baker,
// start (from where it carries the cake) and guest }, or null.
export function tableForTwo(me, o, calm = false) {
  if (calm && !sameSurface(me, o)) return null;
  const own = baseOf(me.anchor);
  for (const base of new Set([baseOf(o.anchor), own])) {
    const q = roomOn(me, base, 'two', o);
    if (!q) continue;
    const s = sizeOn(me, base), its = sizeOn(o, base), half = halfOn(o, base), body = bodyAt(o, 0, q.y, its), top = Math.min(q.y - HIGH.two * s, bodyAt(me, 0, q.y, s).t);
    const far = (WIDE + (calm ? 3 : GAP)) * s + half, clear = freeBeside(me, { but: [o] }), clears = freeBeside(o, { but: [me] }), near = Math.sign(o.x - me.x) || 1, tables = [];
    for (const d of [near, -near]) {
      const box = d > 0 ? { l: -(NEXT + HALF) * s, r: far + half } : { l: -far - half, r: (NEXT + HALF) * s };
      const lo = Math.max(0, q.x1) + 2 * s - box.l, hi = Math.min(env.W, base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 2 * s - box.r;
      const wish = base === own && baseOf(o.anchor) !== own ? me.x + d * NEXT * s : o.x - d * far;
      // (Room for the baker and its cake, and for the friend beside that.)
      const beside = clears(lo + d * far, hi + d * far, q.y, its, body).map(ends => ends.map(at => at - d * far));
      const x = closestIn(clear(lo, hi, q.y, s, { ...box, t: top, b: q.y }).flatMap(([a, b]) => beside.map(([m, n]) => [Math.max(a, m), Math.min(b, n)]).filter(([i, k]) => i <= k)), wish);
      if (x === null || ![x - d * NEXT * s, x, x + d * far].every(at => visibleOn(base, at, q.y, s))) continue;
      // It comes with the cake from a few steps further off, if nothing is in its way there.
      if (calm && (Math.abs(x + d * far - o.x) > s || Math.abs(x - d * NEXT * s - me.x) > Math.min(WALK * s, 120 * env.unit))) continue;
      const run = calm ? 0 : [RUN, RUN / 2, 0].find(n => { const from = x - d * (NEXT + n) * s; return !n || (from > Math.max(0, q.x1) + 9 * s && from < Math.min(env.W, q.x2) - 9 * s && clear(from, from, q.y, s, { l: -HALF * s, r: HALF * s, t: q.y - 16 * s, b: q.y }).length); });
      tables.push({ moves: Math.abs(x - wish) + (d === near ? 0 : 6 * s), base, d, cake: x - q.x1, baker: x - d * NEXT * s - q.x1, start: x - d * (NEXT + run) * s - q.x1, guest: x + d * far - q.x1 });
    }
    if (tables.length) return tables.sort((a, b) => a.moves - b.moves)[0];
  }
  return null;
}
// Room for the cake beside it, and round about a place for each of the `others` (who comes first is asked first), as long
// as there is room. Whoever isn't asked stays standing there and is in the way like anybody else: { base, d, cake, baker,
// start, guests: [{ o, dx }] }, or null.
export function tableForAll(me, others) {
  const base = baseOf(me.anchor), q = roomOn(me, base, 'all'), s = sizeOn(me, base);
  if (!q) return null;
  const x1 = Math.max(0, q.x1), x2 = Math.min(env.W, base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2), clear = freeBeside(me);
  const tables = [1, -1].map(d => {
    const x = me.x + d * NEXT * s, guests = [];
    if (x - WIDE * s < x1 || x + WIDE * s > x2 || !visibleOn(base, x, q.y, s) || !clear(x, x, q.y, s, { l: -WIDE * s, r: WIDE * s, t: q.y - HIGH.all * s, b: q.y }).length) return null;
    const taken = [[x - (WIDE + 3) * s, x + (WIDE + 3) * s], [me.x - (HALF + 3) * s, me.x + (HALF + 3) * s]];
    for (const o of others) {
      if (guests.length === MOST) break;
      const its = sizeOn(o, base), on = baseOf(o.anchor) === base, far = AROUND * Math.max(s, its);
      if (!roomOn(me, base, 'all', o) || (on && Math.abs(o.x - x) > REACH * its)) continue;
      const w = halfOn(o, base) + 1.5 * its, slice = Math.max(0, s - its) * 9;        // (a slice that is large for it needs more room in front of it)
      const box = bodyAt(o, 0, q.y, its), body = { ...box, l: Math.min(box.l, -w), r: Math.max(box.r, w) }, clears = freeBeside(o, { but: [me, ...guests.map(one => one.o)] }), places = [];
      for (const side of [-1, 1]) {                            // (left and right of the cake)
        const l = side > 0 ? w + slice : w, r = side < 0 ? w + slice : w;
        let free = clears(Math.max(x1 + w, side < 0 ? x - far : x), Math.min(x2 - w, side > 0 ? x + far : x), q.y, its, body);
        for (const [a, b] of taken) free = free.flatMap(([m, n]) => (b + l <= m || a - r >= n ? [[m, n]] : [[m, a - r], [b + l, n]].filter(([i, k]) => i <= k)));
        places.push(...free);
      }
      const at = closestIn(places, on && Math.abs(o.x - x) < far ? o.x : (o.x - me.x) * d > 0 ? x + d * s : me.x - d * s);       // (on the side it comes from)
      if (at === null || !visibleOn(base, at, q.y, its)) continue;
      taken.push(at > x ? [at - w - slice, at + w] : [at - w, at + w + slice]);
      guests.push({ o, dx: at - q.x1 });
    }
    return { base, d, cake: x - q.x1, baker: me.x - q.x1, start: me.x - q.x1, guests };
  }).filter(Boolean);
  return tables.sort((a, b) => b.guests.length - a.guests.length)[0] ?? null;
}
// ... and beside it, for it alone.
export function tableForOne(me) {
  const base = baseOf(me.anchor), q = roomOn(me, base, 'alone'), s = sizeOn(me, base);
  if (!q) return null;
  for (const d of chance(0.5) ? [1, -1] : [-1, 1]) {
    const x = me.x + d * NEXT * s, end = x + d * (WIDE + 1) * s;
    if (end > Math.max(0, q.x1) && end < Math.min(env.W, base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) && visibleOn(base, x, q.y, s)
      && freeBeside(me)(x, x, q.y, s, { l: -WIDE * s, r: WIDE * s, t: q.y - HIGH.alone * s, b: q.y }).length) return { base, d, cake: x - q.x1, baker: me.x - q.x1, start: me.x - q.x1 };
  }
  return null;
}
// Where a guest goes when it has had its slice: back to where it was (`exact`) if there is room for it there as it is now, else to a
// place near by on that surface; null: it stays where it is.
function wayBack(o, was, exact = false) {
  const home = newName(was), at = spotPoint(o, home), base = baseOf(home), q = base.geom();
  if (!at || !q || !fits(o, base)) return null;
  const s = spotScale(o, home), clear = freeBeside(o), body = bodyAt(o, 0, at.y, s, home.rest);
  if (clear(at.x, at.x, at.y, s, body).length) return home;
  if (exact || home.ledge !== base || ['lean', 'hang'].includes(home.rest) || q.at) return null;
  const end = marginOn(o, q, s), x = closestIn(clear(Math.max(q.x1 + end, at.x - NEARBY * s), Math.min(q.x2 - end, at.x + NEARBY * s), at.y, s, body), at.x);
  return x === null || !visibleOn(base, x, at.y, s) ? null : { ...home, dx: x - q.x1 };
}

// ---------- the cake ----------
// The cake on its plate, and every slice of it that is on its way or being eaten. `x`: where it is, from its surface's
// left end; up: how high (its pixels); gone of `of` slices are taken, and the last one is on its baker's `side` of the
// plate (1 right, -1 left); bare: without its cherry; hit: when it was last knocked, so that it wobbles.
function cakeFor(me, base, d) {
  const c = { kind: 'playercake', owner: me, s: me.s, f: flavorsOf(me), base, side: -d, x: 0, up: 0, gone: 0, of: 6, bare: false, cherry: false, cherryAt: null, size: 0, rot: 0, hit: -Infinity, slices: new Set() };
  let last = { x: me.x, y: me.y };
  c.at = () => { const q = base.geom(); return q ? (last = { x: q.x1 + c.x, y: q.y }) : last; };
  c.put = x => { const q = base.geom(); if (q) c.x = x - q.x1; };
  c.drawFront = now => {
    const { x, y } = c.at(), { s, size } = c, k = Math.min(1, (now - c.hit) / 480), shakes = 0.13 * Math.sin(k * Math.PI * 4) * (1 - k);
    show(cakeArt(c.f, c.gone, c.of, { bare: c.bare, side: c.side }), x, y - c.up * s, s, { rot: c.rot, wide: size * (1 + shakes * 0.6), tall: size * (1 - shakes) });
    if (c.cherry && c.gone >= c.of) { const q = c.cherryAt ?? { x, y: y - (c.up + UP - 1) * s }; show(CHERRY, q.x, q.y, s); }
    for (const q of c.slices) { const p = q.at(); show(sliceArt(c.f, q.bites, q.face, q.half), p.x, p.y, s, { rot: q.rot, high: MID }); if (q.cherry) show(CHERRY, p.x, p.y - (2 * MID - 1) * s, s); }
  };
  props.add(c);
  return c;
}
// A slice of it, where it was cut out.
function sliceOf(c, face, { half = 0, dx = c.gone < c.of ? 0 : c.side * 5 } = {}) {
  const q = { c, bites: 0, face, half, rot: 0, cherry: false, at: () => { const p = c.at(); return { x: p.x + dx * c.s, y: p.y - UP * c.s }; } };
  c.slices.add(q);
  return q;
}
// Whoever a slice was for has gone. Nobody has bitten into it: it's on the plate again, for somebody else. Else there are just crumbs.
function comesBack(c, q) {
  if (!c.slices.delete(q)) return;
  const { x, y } = q.at();
  crumbs(c.f, x, y - MID * c.s, c.s, q.bites ? 9 : 4);
  if (q.bites) return;
  c.gone--; c.cherry = false; c.cherryAt = null; c.hit = clockNow();
}
// Its place at somebody's mouth, side-on toward `d`, its tip just in it.
const atMouth = (o, q, d) => () => { const m = mouthOf(o); return { x: m.x + d * (tipOf(q.bites, q.half) - 1) * q.c.s, y: Math.min(m.y + MID * q.c.s, o.y) }; };
// ... and on the tip of its baker's sword.
const onBlade = me => () => { const blade = itemPx(me, swordOf(me)), tip = along(me, fist(me), gripAngle(me), reachOf(blade)); return { x: tip.x, y: tip.y }; };
// From where it is to there, in a bow so high (its pixels), wherever that goes meanwhile.
async function flies(g, q, to, ms, high = 5, turns = 0) {
  const from = q.at(), { s } = q.c;
  let t = 0;
  q.at = () => { const e = to(); return { x: lerp(from.x, e.x, t), y: lerp(from.y, e.y, t) - 4 * high * s * t * (1 - t) }; };
  await animate(ms, g, k => { t = k; q.rot = turns * Math.PI * 2 * k; });
  q.at = to; q.rot = 0;
}
// It eats the slice at its mouth: each bite takes ms.
async function eats(g, q, ms, { most = Infinity } = {}) {
  const me = g.me, d = me.face, all = q.half ? BITES / 2 : BITES;
  for (let n = 0; q.bites < all && n < most; n++) {
    await animate(ms * 0.4, g, t => { me.rot = d * 0.1 * t; });
    const m = mouthOf(me);
    q.bites++; q.cherry = false;
    pulse(me, 'sideSquash'); crumbs(q.c.f, m.x + d * q.c.s, m.y, q.c.s, 4);
    if (q.bites >= all) q.c.slices.delete(q);
    await animate(ms * 0.6, g, t => { me.rot = d * 0.1 * (1 - t); });
  }
}

// ---------- its baker ----------
// It carries it along on its hands, leaning back, never taking its eyes off it; and puts it down.
async function brings(g, c, { d, cake, baker }) {
  const me = g.me, p = me.pose, s = me.s, { base } = c, x1 = () => base.geom()?.x1 ?? me.x - baker;
  setShape(me, 'side', 'side', d);
  await wait(170, g);
  const far = Math.abs(x1() + baker - me.x);
  c.size = 0.15; c.up = 3; c.put(me.x + d * 4 * s);
  await animate(260, g, t => { const k = easeOut(t), over = 1 + 0.18 * Math.sin(t * Math.PI); c.size = lerp(0.15, 1, k) * over; c.put(me.x + d * lerp(4, NEAR, k) * s); c.up = lerp(3, LIFT, k); p.armR = 1.35 * k; me.rot = -d * 0.12 * k; });
  pulse(me, 'sideSquash');
  await wait(120, g);
  if (far > s) {
    const steps = Math.max(2, Math.round(far / (4.5 * s)));
    await shove(g, () => x1() + baker, 175 * steps, t => t, t => {
      const a = t * steps * Math.PI;
      p.legs = 'walk'; p.stride = a; me.bob = -Math.round(Math.abs(Math.sin(a)) * s);
      me.rot = -d * (0.12 + 0.03 * Math.sin(a)); c.rot = 0.035 * Math.sin(a + 0.6); c.put(me.x + d * NEAR * s); c.up = LIFT + Math.abs(Math.sin(a));
    });
    Object.assign(p, { legs: 'stand', stride: 0 }); me.bob = 0;
  }
  const up = c.up, tilt = c.rot, from = c.x;
  await animate(210, g, t => { c.up = up * (1 - t * t); c.rot = tilt * (1 - t); c.x = lerp(from, cake, t); me.rot = d * lerp(-0.12, 0.1, t); p.armR = lerp(1.35, 0.9, t); });
  c.x = cake; c.up = 0; c.hit = clockNow();
  dust(c.at().x, c.at().y, s);
  pulse(me, 'sideSquash');
}
// The sword comes out and goes down through the cake: a slice less.
const HELD = 0.9, RAISED = 2.75, LOW = 1.0, WRIST = 0.35;
const swordOf = me => (itemPx(me, 'sword').length ? 'sword' : 'swordUp');
async function draws(g, d) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', d);
  Object.assign(p, { holdArm: 'R', grip: swordOf(me), wrist: WRIST });
  await animate(190, g, t => { p.armR = lerp(0, HELD, easeOut(t)); });
}
async function cuts(g, c, d, quick = 1, gentle = false) {
  const me = g.me, p = me.pose, s = me.s, from = p.armR;
  await animate(190 * quick, g, t => { p.armR = lerp(from, RAISED, easeOut(t)); me.rot = -d * 0.08 * t; });
  await wait(110 * quick, g);
  await animate(gentle ? 300 : 75, g, t => { p.armR = lerp(RAISED, LOW, t * t); me.rot = d * lerp(-0.08, 0.09, t); });
  const { x: mid, y } = c.at(), x = mid - d * (c.gone === c.of - 1 ? 5 : 2) * s;
  c.hit = clockNow();
  if (!gentle) for (let k = 0; k < 7; k++) fx.emit({ kind: 'square', x, y: y - (UP + k * 1.5) * s, life: 170, size: 0.8, color: FLASH[k % 2], shrink: true, fade: 1 });
  crumbs(c.f, x - d * s, y - TOP * s, s, 5);
}
// The slice it has cut comes up onto the blade, and it holds that out: over the cake, for whoever is there.
const OUT = [2.15, 1.0];                           // (its arm, and where the blade points: holdAt)
async function lifts(g, q, d) {
  const me = g.me, low = [LOW, Math.PI / 2 - LOW + WRIST];
  await Promise.all([flies(g, q, onBlade(me), 330, 4), animate(260, g, t => { const k = easeOut(t); holdAt(me, lerp(low[0], OUT[0], k), lerp(low[1], OUT[1], k)); me.rot = d * lerp(0.09, -0.03, k); })]);
  pulse(me, 'sideSquash');
}
// From there it slides down the blade into its own mouth, and the sword goes away.
async function slides(g, q, d) {
  const me = g.me, lean = me.rot;
  await Promise.all([flies(g, q, atMouth(me, q, d), 270, 1.5), animate(270, g, t => { holdAt(me, lerp(OUT[0], 2.5, t), lerp(OUT[1], 0.1, easeOut(t))); me.rot = lerp(lean, 0, t); })]);
  sheathes(me);
  me.pose.armR = 1.1;
}
function sheathes(me) { Object.assign(me.pose, { grip: null, wrist: 0, armR: 'side' }); me.rot = 0; }
// The plate, or all of the cake, goes back to where it came from.
async function packs(g, c, d) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'side', 'side', d);
  const x0 = c.at().x, whole = c.gone < c.of;
  await animate(200, g, t => { p.armR = 1.2 * t; me.rot = d * 0.1 * t; });
  pulse(me, 'sideSquash');
  await animate(whole ? 330 : 220, g, t => { const k = t * t; c.put(lerp(x0, me.x + d * 2 * s, k)); c.up = 6 * Math.sin(t * Math.PI / 2); c.size = lerp(1, 0.12, k); me.rot = d * lerp(0.1, -0.05, t); });
  props.delete(c);
  pulse(me, 'stretch'); fx.star(me.x + d * 2 * s, me.y - 6 * s, 320);
  await animate(120, g, t => { p.armR = 1.2 * (1 - t); me.rot = -d * 0.05 * (1 - t); });
  p.armR = 'side'; me.rot = 0;
}
// It's over, or cut short: what's left of the cake is gone in a puff, and whoever is still in it stands there as ever.
function clears(c, tokens) {
  if (c && props.delete(c)) { const { x, y } = c.at(); fx.puff(x, y - 5 * c.s, c.s); }
  for (const g of tokens) if (isCurrent(g) && !g.me.moving) settles(g.me);
}
function settles(me) { resetPose(me); setShape(me, 'normal', 'front'); Object.assign(me, { jump: 0, bob: 0 }); }
const hop = (g, high, ms = 260) => animate(ms, g, t => { g.me.jump = 4 * high * g.me.s * t * (1 - t); }).then(() => { g.me.jump = 0; });
// A few steps along its surface, by dx (backwards too), the way it's turned.
async function steps(g, base, dx, ms, fn = () => {}) {
  const me = g.me, p = me.pose, x0 = me.x - (base.geom()?.x1 ?? 0);
  await shove(g, () => (base.geom()?.x1 ?? me.x - x0 - dx) + x0 + dx, ms, easeInOut, t => { p.legs = 'walk'; p.stride = Math.sign(dx) * me.face * easeInOut(t) * Math.PI * 3; fn(t); });
  Object.assign(p, { legs: 'stand', stride: 0 });
}
const faces = (me, d) => { setShape(me, 'side', 'side', d); me.pose.eyes = 'center'; };

// The slice it has just cut is for itself.
async function eatsOne(g, c, d) {
  const me = g.me, p = me.pose, mine = sliceOf(c, d);
  mine.cherry = c.gone === c.of;
  await wait(130, g);
  await lifts(g, mine, d);
  await wait(300, g);
  await slides(g, mine, d);
  p.eyes = 'closed';
  await eats(g, mine, 430);
  p.armR = 'side';
}

// Off to a spot, if it isn't there already: at a walk when that is `near` (its pixels), else quickly.
async function goes(g, spot, near) {
  const me = g.me, to = spotPoint(me, spot);
  if (!to || isAt(me, spot)) return;
  me.hurry = Math.abs(to.x - me.x) > near * me.s;
  try { await travelTo(spot, g); } finally { me.hurry = false; }
}

// ---------- with one friend ----------
// Whether its baker is still at the cake: on the same surface, and as far from it as it gets in this.
function serves(me, c) {
  if (!me.anchor || newName({ ...me.anchor, ledge: baseOf(me.anchor) }).ledge.id !== newName(at(c.base, 0)).ledge.id) return false;
  const far = (me.x - c.at().x) * c.side / c.s;
  return me.moving || c.up > 0 || (far > NEXT - 3 && far < NEXT + BACK + 3);
}
export async function two([ga, gb], table, calm = false) {
  const { base, d } = table, from = at(base, table.start), seat = at(base, table.guest), late = clockNow() + TRIP;
  let c = null;
  // (It's over for both when one of them leaves or takes too long to get there, and after that when one is put somewhere
  // else or the plate has no room any more.)
  const atIt = () => isAt(gb.me, seat) && (!c || !props.has(c) || !c.size || (holds(c) && serves(ga.me, c)));
  const over = () => !isCurrent(ga) || !isCurrent(gb) || (table.met ? !atIt() : clockNow() > late), [g, gF] = [ga, gb].map(one => stoppable(paced(one, PACE.two), over));
  const me = g.me, o = gF.me, p = me.pose, f = o.pose;
  try {
    standHere(o);
    f.eyes = toward(me.x - o.x);
    await Promise.all([goes(g, from, WALK), goes(gF, seat, WALK)]);
    if (!isAt(me, from) || !isAt(o, seat)) return;             // (one of them can't get there)
    table.met = true;
    const s = me.s;
    faces(o, -d);
    c = cakeFor(me, base, d);
    await brings(g, c, table);
    if (calm) {
      me.rot = 0; p.armR = 'side';
      await wait(420, g);
      await draws(g, d);
      await cuts(g, c, d, 1.5, true);
      c.gone = 2;
      sheathes(me);
      const ours = sliceOf(c, d, { dx: -d * 4 }), yours = sliceOf(c, -d, { dx: d * 4 });
      await Promise.all([flies(g, ours, atMouth(me, ours, d), 480, 3), flies(gF, yours, atMouth(o, yours, -d), 480, 3)]);
      p.eyes = f.eyes = 'closed';
      await Promise.all([eats(g, ours, 380), eats(gF, yours, 380)]);
      fx.heart((me.x + o.x) / 2, me.y - 17 * s, s);
      await wait(640, g);
      p.eyes = f.eyes = 'center';
      await packs(g, c, d);
      await wait(320, g);
      return;
    }
    // For you! The friend has never seen such a cake.
    hop(gF, 2.5).catch(() => {});
    f.eyes = 'wide';
    await wait(130, g);
    me.rot = 0; setShape(me, 'normal', 'front');
    p.armL = p.armR = 2.3; p.eyes = 'closed'; pulse(me, 'stretch');
    await hop(g, 2.5, 280);
    p.eyes = toward(d);
    await wait(330, g);
    // One slice...
    p.armL = 'side';
    await draws(g, d);
    p.eyes = 'center';
    await cuts(g, c, d);
    c.gone = 1;
    const mine = sliceOf(c, d);
    await wait(130, g);
    await lifts(g, mine, d);
    // ... held out over the cake. For me? The friend leans in, and hops.
    f.eyes = 'up';
    animate(420, gF, t => { o.rot = -d * 0.12 * easeOut(t); }).then(() => hop(gF, 2)).catch(() => {});
    await animate(760, g, t => { me.rot = d * (0.09 * easeOut(Math.min(1, t * 2)) + 0.02 * Math.sin(t * 14)); });
    // Into its own mouth it goes. Oh.
    await slides(g, mine, d);
    await eats(g, mine, 260, { most: 1 });
    f.eyes = 'down'; pulse(o, 'sideSquash');
    await animate(260, gF, t => { o.rot = d * lerp(-0.12, 0.05, t); });
    await eats(g, mine, 300, { most: 1 });
    await wait(330, g);
    // And all the rest of it is for you: it pushes it over, its slice between its teeth.
    const push = GAP - 1, x0 = c.x;
    await animate(140, g, t => { p.armR = lerp(1.1, 1.45, t); me.rot = -d * 0.08 * t; });
    await steps(g, base, d * push * s, 560, t => {
      const k = easeInOut(t);
      c.x = x0 + d * push * k * s; me.rot = d * 0.15 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (t > 0.85 ? (1 - t) / 0.15 : 1);
      if (t > 0.5) f.eyes = 'wide';
    });
    me.rot = 0; o.rot = 0;
    c.hit = clockNow(); pulse(o, 'stretch');
    p.armR = 0.6;
    await hop(gF, 2);
    // All that? It looks at you. All that!
    setShape(o, 'normal', 'front'); f.eyes = 'wide';
    await wait(380, gF);
    faces(o, -d);
    await wait(110, gF);
    // (It leaves it to its friend, a few steps back, and its own two last bites take it as long as that.)
    const slow = steps(g, base, -d * BACK * s, 560).then(() => eats(g, mine, 560));
    slow.catch(() => {});
    for (let k = 0; k < 4; k++) {
      c.gone++; c.hit = clockNow();
      const next = sliceOf(c, -d, { dx: d * 5 });
      await flies(gF, next, atMouth(o, next, -d), 150, 3);
      await eats(gF, next, [120, 105, 90, 90][k]);
    }
    await slow;
    p.armR = 'side';
    // The last one. It looks at it, and at its friend.
    f.eyes = 'closed'; pulse(o, 'sideSquash');
    await wait(280, gF);
    f.eyes = 'down';
    await wait(360, gF);
    f.eyes = 'center'; pulse(o, 'stretch');
    await wait(200, gF);
    // Back to the middle with it.
    const x1 = c.x;
    f.armR = 1.4;
    await animate(520, gF, t => { c.x = x1 - d * BACK * easeInOut(t) * s; o.rot = -d * 0.18 * Math.sin(t * Math.PI); });
    o.rot = 0; f.armR = 'side'; c.hit = clockNow();
    p.eyes = 'wide'; pulse(me, 'stretch');
    await wait(260, g);
    // One cut, and there's half for each. The friend's has the cherry.
    p.eyes = 'center';
    await draws(g, d);
    await cuts(g, c, d, 0.7);
    c.gone = c.of;
    const yours = sliceOf(c, -d, { half: 1, dx: -d * 2 }), ours = sliceOf(c, d, { half: 1, dx: -d * 7 });
    yours.cherry = true;
    await wait(90, g);
    sheathes(me);
    await Promise.all([flies(g, ours, atMouth(me, ours, d), 260, 5), flies(gF, yours, atMouth(o, yours, -d), 260, 5)]);
    p.armR = 1.1; p.eyes = f.eyes = 'closed';
    fx.heart((me.x + o.x) / 2, me.y - 17 * s, s);
    await Promise.all([eats(g, ours, 380), eats(gF, yours, 380)]);
    p.armR = 'side';
    // Happy.
    for (const one of [me, o]) setShape(one, 'normal', 'front');
    await wait(200, g);
    fx.heart((me.x + o.x) / 2, me.y - 19 * s, s);
    await Promise.all([hop(g, 2), hop(gF, 2)]);
    p.eyes = f.eyes = 'center';
    await packs(g, c, d);
    setShape(me, 'normal', 'front');
    await wait(220, g);
  } finally { clears(c, [ga, gb]); }
}

// ---------- for everybody ----------
// One of them comes, waits for its slice (`slice`), eats it and goes back; then it's free again, long before the others.
// here: it stands at its place, and until it has had its slice (fed) it's over for it when it doesn't any more; off: there's
// no cake for it any more; done: that was it.
async function visits(c, one, k, table) {
  const { g, raw, o, place } = one;
  try {
    still(g);                                                // (it may have left while the cake was on its way)
    const home = { ...o.anchor };
    o.pose.eyes = 'wide';
    await wait(120 * k, g);
    await hop(g, 2.5);
    await goes(g, place, 0);
    if (!isAt(o, place)) return;
    faces(o, c.at().x > o.x ? 1 : -1);
    o.pose.eyes = 'wide';
    one.here = true; one.since = clockNow(); table.met = true;
    while (!one.slice) { await wait(110, g); if (!one.slice && chance(0.12)) await hop(g, 1.5, 220); }
    o.pose.eyes = 'center';
    const q = Object.assign(one.slice, { eater: o });
    await flies(g, q, atMouth(o, q, o.face), 400, 9, o.face);
    await eats(g, q, 240);
    one.fed = true;
    o.pose.eyes = 'closed';
    await wait(260, g);
    setShape(o, 'normal', 'front'); o.rot = 0;
    await hop(g, 2);
    o.pose.eyes = 'center';
    await wait(140, g);
    // (Its place can be gone by now, or somebody else's. One that only comes by there is let past.)
    for (let n = 0; n < 12 && !isAt(o, home) && !wayBack(o, home, true); n++) await wait(200, g);
    const to = isAt(o, home) ? null : wayBack(o, home);
    if (to) await goes(g, to, STROLL);
  } finally {
    if (one.slice) comesBack(c, one.slice);                  // (never a slice for somebody who left)
    one.done = true;
    if (isCurrent(raw)) { if (!o.moving) settles(o); hooks.partOver?.(o); }
  }
}

export async function all([ga, ...gs], table) {
  const { base, d } = table;
  let c = null, seat = null, wrong = null, over = false;
  // (It's over for all when its baker is put somewhere else, or the plate has no room any more.)
  const g = stoppable(paced(ga, PACE.all), () => c && props.has(c) && !(stays(ga.me, seat) && holds(c))), me = g.me, p = me.pose, s = me.s;
  const guests = gs.map((raw, i) => {
    const one = { raw, o: raw.me, place: at(base, table.guests[i].dx), here: false, slice: null, fed: false, off: false, done: false };
    return Object.assign(one, { g: stoppable(paced(raw, PACE.all), () => over || one.off || (one.here && !one.fed && !isAt(one.o, one.place))) });
  }), jobs = [];
  // Those that are still in it, those of them without a slice so far, and who of these stands there and waits, the first one first.
  const left = () => guests.filter(one => !one.done && !one.off && isCurrent(one.raw)), hungry = () => left().filter(one => !one.slice);
  const there = one => left().includes(one) && one.here && isAt(one.o, one.place);
  const waits = () => hungry().filter(there).sort((a, b) => a.since - b.since);
  const near = ({ o, place }) => { const q = spotPoint(o, place); return !!q && Math.abs(q.y - o.y) < 2 * o.s && Math.abs(q.x - o.x) < 30 * o.s; };
  const pause = async ms => { await wait(ms, g); if (wrong) throw wrong; };
  const calls = () => guests.forEach((one, k) => jobs.push(theirs(() => visits(c, one, k, table))(one.o).catch(e => { if (!(e instanceof Cancelled)) wrong ??= e; })));
  try {
    standHere(me);
    if (!standsAt(me, base, table.baker)) return;
    seat = me.anchor; c = cakeFor(me, base, d);
    await brings(g, c, table);
    // Cake! It rings for everybody: two strokes on the plate.
    await draws(g, d);
    for (let k = 0; k < 2; k++) {
      await animate(130, g, t => { p.armR = lerp(HELD, 1.5, t); });
      await animate(60, g, t => { p.armR = lerp(1.5, 0.75, t * t); });
      const { x, y } = c.at();
      c.hit = clockNow(); rings(x - d * WIDE * s, y - UP * s, s);
      await wait(110, g);
      if (!k) calls();
    }
    sheathes(me); setShape(me, 'normal', 'front');
    p.armL = p.armR = 2.3; p.eyes = 'closed'; pulse(me, 'stretch');
    await hop(g, 2.5, 280);
    p.eyes = 'center'; p.armL = 2.3; p.armR = 'side';
    // It waits until the first is there, waving.
    const end = clockNow() + COMES;
    for (let k = 0; hungry().length && !waits().length && clockNow() < end; k++) { p.armL = k % 2 ? 2.5 : 2; await pause(130); }
    p.armL = 'side';
    // As many slices as there are guests: the plate will be empty then.
    if (hungry().length) c.of = Math.max(2, hungry().length);
    if (waits().length) await draws(g, d);
    while (hungry().length && c.gone < c.of) {
      const one = waits()[0];
      if (!one) {                                             // (the next one is still on its way)
        if (clockNow() > end + (hungry().some(near) ? ALMOST : 0)) break;
        await pause(80);
        continue;
      }
      const ends = () => c.gone === c.of - 1 && c.gone > 0 && hungry().length === 1;
      p.eyes = 'center';
      if (ends()) for (let k = 0; k < 25 && guests.some(q => q.slice && !q.fed && !q.done); k++) await pause(100);      // (the others have finished theirs first: this is worth seeing)
      const last = ends();                                    // (one of them left without a bite: then there is a slice more)
      await cuts(g, c, d, last ? 0.8 : 0.55);
      if (!there(one)) continue;                              // (it left that very moment: the slice stays where it is)
      c.gone++;
      if (last) await spares(g, c, one, d, () => there(one));
      else one.slice = sliceOf(c, one.o.face);
      await pause(90);
    }
    for (const one of hungry()) one.off = true;               // (whoever hasn't come by now goes on with its own life)
    sheathes(me);
    if (c.gone < c.of) await rest(g, c, d);                   // (somebody left: there's cake over)
    else await cherryOnly(g, c, d);
    // Together until the last one is home. It looks after them.
    for (const late = clockNow() + HOME; left().length && clockNow() < late;) { p.eyes = toward(left()[0].o.x - me.x); await pause(120); }
    if (wrong) throw wrong;
  } finally {
    over = true;
    clears(c, [ga]);
    await Promise.allSettled(jobs);                           // (each puts itself right before anybody goes on)
  }
}
// The last slice. That one is for itself, at last: up it goes to its mouth, and it shuts its eyes... Somebody is still
// standing there without any. It looks at that one, at the slice, and gives it away.
async function spares(g, c, one, d, there) {
  const me = g.me, p = me.pose, q = sliceOf(c, d);
  const from = TOP - 2, down = UP - 1;                                 // (the cherry it was under drops onto the plate, and bounces once)
  c.cherry = true;
  await Promise.all([lifts(g, q, d), animate(330, g, t => { const { x, y } = c.at(), k = t < 0.6 ? (t / 0.6) ** 2 : 1 - 0.25 * Math.sin((t - 0.6) / 0.4 * Math.PI); c.cherryAt = { x: x + c.side * 4 * c.s * (1 - t), y: y - lerp(from, down, k) * c.s }; })]);
  c.cherryAt = null;
  p.eyes = 'closed';
  await wait(330, g);
  if (there()) { one.o.pose.eyes = 'wide'; hop(one.g, 2).catch(() => {}); }
  await wait(300, g);
  if (there()) { p.eyes = 'wide'; await wait(420, g); }
  if (there()) { p.eyes = 'down'; pulse(me, 'sideSquash'); await wait(330, g); }
  if (!there()) { await slides(g, q, d); p.eyes = 'closed'; await eats(g, q, 430); return; }     // (that one has left: then it is its own after all)
  p.eyes = 'center';
  await animate(70, g, t => { me.rot = -d * 0.1 * t; });
  if (there()) { q.face = one.o.face; one.slice = q; } else comesBack(c, q);
  await animate(110, g, t => { me.rot = d * lerp(-0.1, 0.12, t); });
}
// Nothing left on the plate but the cherry. It looks at that, tosses it up, and eats it with its eyes shut.
async function cherryOnly(g, c, d) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'side', 'side', d); p.eyes = 'down';
  await wait(620, g);
  p.eyes = 'center'; p.armR = 1.3;
  await wait(220, g);
  for (let k = 0; k < 40 && [...c.slices].some(q => !q.bites); k++) await wait(60, g);
  if (c.gone < c.of) { await rest(g, c, d); return; }        // (the last one left without a bite: here is its slice again)
  const m = () => { const { x, y } = mouthOf(me); return { x: x + d * 1.5 * s, y: y + 3 * s }; };
  const from = { x: c.at().x, y: c.at().y - (UP - 1) * s };
  p.eyes = 'up'; me.rot = -d * 0.12;
  await animate(560, g, t => { const to = m(); c.cherryAt = { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) - 4 * 11 * s * t * (1 - t) }; });
  c.cherry = false; me.rot = 0; p.armR = 'side'; p.eyes = 'closed'; pulse(me, 'sideSquash');
  await wait(220, g);
  setShape(me, 'normal', 'front'); p.eyes = 'closed';
  for (let k = 0; k < 3; k++) { pulse(me, 'squash'); await wait(170, g); }
  fx.heart(me.x, me.y - 18 * s, s); fx.star(me.x + 5 * s, me.y - 13 * s, 360);
  p.armL = p.armR = 0.4;
  await wait(900, g);
  p.armL = p.armR = 'side'; p.eyes = 'center';
  await packs(g, c, d);
  setShape(me, 'normal', 'front');
  await wait(180, g);
}
// Somebody left, so there's cake over: a slice for itself, and it packs up what is left.
async function rest(g, c, d) {
  const me = g.me, p = me.pose;
  await draws(g, d);
  await cuts(g, c, d);
  c.gone++;
  await eatsOne(g, c, d);
  await wait(300, g);
  await packs(g, c, d);
  setShape(me, 'normal', 'front');
  p.eyes = 'center';
}

// ---------- alone ----------
export async function alone(ga, table) {
  const { base, d } = table;
  let c = null, seat = null;
  const g = stoppable(paced(ga, PACE.alone), () => c && props.has(c) && !(stays(ga.me, seat) && holds(c))), me = g.me, p = me.pose;
  try {
    standHere(me);
    if (!standsAt(me, base, table.baker)) return;
    seat = me.anchor; c = cakeFor(me, base, d);
    await brings(g, c, table);
    me.rot = 0; p.armR = 'side'; setShape(me, 'normal', 'front');
    await wait(260, g);
    // Anybody?
    for (const look of [toward(d), toward(-d)]) { p.eyes = look; await wait(480, g); }
    p.eyes = 'center'; p.armL = p.armR = 0.8;
    await wait(420, g);
    p.armL = p.armR = 'side';
    await draws(g, d);
    await cuts(g, c, d, 1, !may(ga, 'medium'));
    c.gone = 1;
    await eatsOne(g, c, d);
    fx.heart(me.x, me.y - 18 * me.s, me.s);
    await wait(620, g);
    // The rest is for another day.
    p.eyes = 'center';
    await wait(240, g);
    await packs(g, c, d);
    setShape(me, 'normal', 'front');
    for (let k = 0; k < 2; k++) { p.armL = p.armR = 0.35; await wait(110, g); p.armL = p.armR = 'side'; await wait(110, g); }
  } finally { clears(c, [ga]); }
}

// ---------- which of them ----------
// When there was cake for others last, for all skins on the screen. (By the runtime's own playWith: the next runtime on this page begins afresh.)
const sharedAt = new WeakMap();
const ateAt = new WeakMap();                      // when it last had one by itself
// Whether it's having a cake of its own: nobody is asked away from that.
const bakes = o => [...props].some(q => q.kind === 'playercake' && q.owner === o);
// The one place that chooses: for everybody, for one friend, or for itself (null).
function whichWay(g, asked) {
  const me = g.me;
  const far = o => Math.hypot(o.x - me.x, o.y - me.y), near = cast.filter(o => free(me, o) && !bakes(o)).sort((a, b) => far(a) - far(b));
  const many = near.length > 1 ? tableForAll(me, near) : null;
  if (many?.guests.length > 1 && chance(asked ? OFTEN * 2 : OFTEN) && may(g, 'big', many.guests.map(({ o }) => o))) return { table: many, friends: many.guests.map(({ o }) => o), script: all };
  for (const o of near) if (asked || far(o) < ASKS * me.s) {
    const calm = !may(g, 'medium', [o]);
    const table = tableForTwo(me, o, calm);
    if (table) return { table, friends: [o], script: calm ? (gs, t) => two(gs, t, true) : two };
  }
  return null;
}
// Off they go, if everybody can. By itself that counts for the screen's pace from now on (another skin can ask in this very
// frame), unless it came to nothing: nobody got there.
function together(me, { table, friends, script }, asked) {
  const { playWith } = hooks, before = sharedAt.get(playWith) ?? -Infinity;
  const goes = playWith(me, friends, async tokens => {
    try { await script(tokens, table); } finally { if (!asked && !table.met) sharedAt.set(playWith, before); }
  });
  if (goes && !asked) sharedAt.set(playWith, clockNow());
  return goes;
}
export default {
  label: 'Shares cake',
  smallReach: { local: true, up: HIGH.alone, left: 30, right: 30 },
  size: 'small',
  async idle(g) {
    const me = g.me, asked = !me.idle, now = clockNow();
    if (g.together || !me.anchor || duelOn()?.f.has(me)) return;
    const due = hooks.playWith && (asked || now - (sharedAt.get(hooks.playWith) ?? -Infinity) > AGAIN * gatherings().wait), way = due ? whichWay(g, asked) : null;
    if (way && together(me, way, asked)) return;
    if (!asked && now - (ateAt.get(me) ?? -Infinity) < HUNGRY * activityOf(me).rest) return;
    standHere(me);
    const table = tableForOne(me);
    if (!table) return;
    ateAt.set(me, now);
    await alone(g, table);
  },
};
