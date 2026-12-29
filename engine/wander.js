// Flying around, for one that floats (airborne in catalog.js: Moby Dock, Mallow, Spark, Cupid): now
// and then it rises off its spot into open air and wanders there slowly for a while, then settles
// on a spot nearby or stays up where it is, on an air spot (a one-point ledge in the air), and life
// goes on from there. Its character comes from its design: a big one (Moby Dock) floats slowly and
// steadily in long, straight-ish glides with a gentle sway; a small one (Spark) buzzes in short,
// quicker, wavier legs with little pauses to hover; the rest in between.
// Its own bob ("bob" in its body) goes on all the while.
//
// Open air only: every point it stops at and every point on the way keeps its whole body, with a
// little room round it, on screen, above the floor and off every occluder (openAir in world.js).
// It checks that on every frame too, so a window moved into its way or a page scrolled under it
// sends it to a spot instead. With no open air near, it doesn't go at all.

import { clockNow } from './clock.js';
import { env, clamp, rand, chance, lerp, tick, animate } from './core.js';
import { setShape, resetPose, heightOf, reachOf, scaleOf, spotScale, spotPoint } from './companion.js';
import { activity } from './activity.js';
import { travelTo, arrive, quietTrips } from './travel.js';
import { moveOn } from './acts.js';
import { openAir, occludersIn, floorY } from './world.js';
import { airborne } from './catalog.js';

const MARGIN = 2;          // its pixels kept clear round its body on the way...
const ROOM = 4;            // ...and where it stops in the air
const LIFT = [6, 30];      // how far it rises off its spot before it's in open air, at least and at most (its pixels)
const LOW = 8;             // the lowest it stops in the air: its feet this many of its pixels above the floor
const STEP = 1.5;          // its pixels between the points checked along a way
const TRIES = 16;          // where it tries to go next before it gives up on a direction
const SWAY_FADE = 800;     // ms for the sway of one without a bob of its own to come in or die down

// ---------- air spots ----------
// A spot in the air at (x, y): a one-point ledge of its own, owned by nobody (so every occluder
// counts), where it only hovers (applyRest). Its point can move: while it flies, the spot it's
// heading for is wherever it is, so cut short at any frame it stays right there.
export function airSpot(me, x, y) {
  const at = { x, y };
  return { ledge: { id: `air:${me.design.id}`, kind: 'air', ownerId: null, weight: 0, at, geom: () => ({ x1: at.x, x2: at.x, y: at.y }) }, dx: 0, rest: 'air' };
}
export const aloft = me => me.anchor?.ledge.kind === 'air';

// ---------- open air ----------
// Its body at (x, y) (its feet, as everywhere) at scale s, m of its pixels bigger all round: its
// widest drawing (front or turned) or arms, its height with its hat (heightOf, less the two pixels
// of headroom it keeps: here m does that), and its own bob.
export function bodyBox(me, x, y, m = MARGIN, s = me.s) {
  const sh = me.shapes, leg = sh.normal.leg, bob = me.design.body.bob?.[0] ?? 0;
  const half = Math.max(Math.ceil(Math.max(sh.normal.bw, sh.side.bw) / 2), reachOf(me)) + m;
  const tall = heightOf(me, 1) - 2 + Math.max(0, sh.side.bh - sh.normal.bh) + bob + m;
  return { l: x - half * s, r: x + half * s, t: y - tall * s, b: y + (bob + m - leg) * s };
}
export const inOpenAir = (me, x, y, m = MARGIN) => openAir(bodyBox(me, x, y, m));

// How high it rises straight up off (x, y) before it's in open air (with room round it, `pad` of
// its pixels more for its sway and buzz, and not too low), in screen pixels at scale s, or null. On
// the way up it may still overlap what it touches there (the window it hovers over, the line of
// text it sits by), but nothing else.
function liftOff(me, x, y, s, pad) {
  const skip = new Set(occludersIn(bodyBox(me, x, y, MARGIN, s)).map(w => w.id));
  for (let h = 0; h <= LIFT[1]; h++) {
    const up = y - h * s;
    if (h >= LIFT[0] && up <= floorY() - LOW * s && openAir(bodyBox(me, x, up, ROOM + pad, s))) return h * s;
    if (!openAir(bodyBox(me, x, up, MARGIN, s), { skip, floor: false })) return null;
  }
  return null;
}

// Whether the straight way from p to q keeps its body (m of its pixels bigger) in open air.
function clearWay(me, p, q, m) {
  const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (STEP * me.s)));
  for (let i = 0; i <= n; i++) if (!openAir(bodyBox(me, lerp(p.x, q.x, i / n), lerp(p.y, q.y, i / n), m))) return false;
  return true;
}

// Whether it could fly around from where it is: there's open air right above its spot (or round
// it, up in the air). It uses no random numbers, so asking changes nothing.
export function canWander(me) {
  if (!airborne(me.design) || !me.anchor) return false;
  return aloft(me) ? inOpenAir(me, me.x, me.y) : liftOff(me, me.x, me.y, scaleOf(me), feelOf(me).pad) !== null;
}

// ---------- how it flies ----------
// From its design: k is 0 for a big one (26 or more of its pixels across or tall, legs and all)
// and 1 for a small one (16 or less).
function feelOf(me) {
  const b = me.design.body, wide = Math.max(b.art?.[0]?.length ?? 12, b.side?.art?.[0]?.length ?? 0);
  const k = clamp((26 - Math.max(wide, (b.art?.length ?? 8) + b.legs.length)) / 10, 0, 1);
  const wave = lerp(0, 1.2, k), sway = b.bob ? 0 : 1;
  return {
    speed: lerp(7, 20, k) * (me.design.moves?.pace ?? 1),   // its pixels a second at full glide
    leg: [lerp(25, 10, k), lerp(60, 30, k)],                 // how far one glide goes (its pixels)
    ramp: lerp(0.3, 0.5, k),                                  // the share of a glide spent speeding up (and as much slowing down)
    turn: lerp(0.7, 2.6, k),                                  // how far it turns at most from one glide to the next (radians)
    flat: lerp(0.4, 0.75, k),                                 // how much less it goes up and down than sideways
    pause: lerp(0.15, 0.65, k),                               // the chance it hangs in the air for a moment after a glide...
    hang: [lerp(500, 250, k), lerp(1600, 1200, k)],           // ...and for how long (ms)
    wave, waveMs: lerp(1800, 380, k),                         // a buzz: a sideways wave along each glide (its pixels, ms a wave)
    sway, swayMs: lerp(4400, 2200, k),                        // the slow rise and fall of one without a bob of its own (its pixels, ms)
    pad: wave + sway,                                         // so where it goes keeps that much more room
  };
}

// How long it flies around: 6 to 20 s, less the calmer the activity level (activity.js).
const wanderMs = () => clamp(rand(6000, 20000) / Math.sqrt(activity().rest), 3000, 20000);

// Speeding up over the first `ramp` of a glide, gliding, slowing down over the last: how far along
// it is (0..1) at u (0..1) of its time.
const along = (ramp, u) => (u < ramp ? u * u / (2 * ramp * (1 - ramp))
  : u > 1 - ramp ? 1 - (1 - u) ** 2 / (2 * ramp * (1 - ramp)) : (u - ramp / 2) / (1 - ramp));

// ---------- the flight ----------
// Where it is: a base point that glides from one place to the next, plus its sway; place() puts it
// there every frame, gives it its own bob (hoverBob is off while it moves) and keeps the spot it's
// heading for (its air spot) on it.
function flight(me, feel, dest) {
  const t0 = clockNow(), bob = me.design.body.bob;
  const f = { base: { x: me.x, y: me.y }, sway: 0, swayTo: 0, last: t0, drop: 0 };
  f.place = (now, off = null) => {
    f.sway = clamp(f.sway + Math.sign(f.swayTo - f.sway) * (now - f.last) / SWAY_FADE, 0, 1);
    f.last = now;
    const sway = feel.sway * f.sway * Math.sin(2 * Math.PI * (now - t0) / feel.swayMs) * me.s;
    me.x = f.base.x + (off?.x ?? 0); me.y = f.base.y + (off?.y ?? 0) + sway;
    me.bob = f.drop + (bob ? Math.round(Math.sin(now * 2 * Math.PI / bob[1]) * bob[0]) * me.s : 0);
    dest.ledge.at.x = me.x; dest.ledge.at.y = me.y;
  };
  return f;
}

// One glide of its base point to `to()` (read live), straight, speeding up and slowing down, with
// the buzz of a small one, turned to the side the way it goes. check() runs on every frame: false
// when it stops short (no open air), true once there.
async function glide(g, f, to, { speed, ramp, wave = 0, waveMs = 1000, turn = true, check, each = null }) {
  const me = g.me, p = { ...f.base };
  let q = to();
  if (!q) return false;
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
  if (d < 0.5) return true;
  const ms = Math.max(400, (d / (speed * me.s) / (1 - ramp)) * 1000), t0 = clockNow(), dir = Math.sign(dx);
  if (turn && Math.abs(dx) > 2 * me.s) { setShape(me, 'side', 'side', dir); me.pose.eyes = dir < 0 ? 'left' : 'right'; }
  for (;;) {
    await tick(g);
    const now = clockNow(), u = Math.min(1, (now - t0) / ms), k = along(ramp, u);
    q = to();
    if (!q) return false;
    f.base = { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) };
    const w = wave * me.s * Math.sin(2 * Math.PI * (now - t0) / waveMs) * Math.sin(Math.PI * u);   // none at either end
    f.place(now, { x: (-dy / d) * w, y: (dx / d) * w });
    each?.(u);
    if (!check()) return false;
    if (u >= 1) return true;
  }
}

// It hangs in the air where it is for ms, facing the front if that's a while.
async function hang(g, f, ms, check) {
  if (ms >= 700) { setShape(g.me, 'normal', 'front'); g.me.pose.eyes = 'center'; }
  for (const end = clockNow() + ms; clockNow() < end;) {
    await tick(g);
    f.place(clockNow());
    if (!check()) return false;
  }
  return true;
}

// Where it goes next from p, on in about the way it was heading (null: any way), at most `reach` of
// its pixels: a glide that ends with room round it, not too low, inside `area`, and keeps it in
// open air all the way.
function nextGlide(me, feel, p, heading, area, reach) {
  const s = me.s, low = floorY() - LOW * s;
  for (let i = 0; i < TRIES; i++) {
    const a = heading === null ? rand(-Math.PI, Math.PI) : heading + rand(-feel.turn, feel.turn), d = Math.min(rand(...feel.leg), reach) * s;
    const q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * feel.flat }, box = bodyBox(me, q.x, q.y, ROOM + feel.pad);
    if (q.y > low || (area && (box.l < area.x1 || box.r > area.x2 || box.t < area.y1 || box.b > area.y2))) continue;
    if (openAir(box) && clearWay(me, p, q, MARGIN + feel.pad)) return { q, heading: a };
  }
  return null;
}

// It flies around for ms, then settles on landing(me) (a spot) with the chance `land`, if it can
// get there through open air, or else stays up where it is. `area` ({ x1, x2, y1, y2 }) keeps it
// inside part of the screen (the gallery's picture). Cut short at any frame, it stays where it is.
export async function wander(g, { ms = wanderMs(), area = null, land = 0.45, landing = null } = {}) {
  const me = g.me, from = me.anchor;
  if (!from || !airborne(me.design)) return;
  const feel = feelOf(me), s0 = me.s, s = scaleOf(me), x0 = me.x, y0 = me.y;
  const lift = aloft(me) ? 0 : liftOff(me, x0, y0, s, feel.pad);
  if (lift === null) return;
  const skip = new Set(occludersIn(bodyBox(me, x0, y0, MARGIN, s)).map(w => w.id));
  const dest = airSpot(me, x0, y0), f = flight(me, feel, dest), drop = me.pose.sit ? me.shapes.normal.leg * me.s : 0;
  me.dest = dest; me.moving = true; me.anchor = null;
  resetPose(me); setShape(me, 'normal', 'front');
  f.drop = drop;                                             // (sitting, it's drawn that much lower)
  f.place(clockNow());                                       // its own bob goes on without a break
  const inAir = () => inOpenAir(me, me.x, me.y);
  const getAway = async () => {                             // its air isn't open any more: to a spot its usual way
    if (quietTrips(me)) {
      arrive(me, airSpot(me, me.x, me.y));
      return moveOn(g, true);
    }
    const spot = landing?.(me);
    if (spot && spotPoint(me, spot)) await travelTo(spot, g); else arrive(me, airSpot(me, me.x, me.y));
  };
  // Off its spot (up from sitting first, like a bird taking off), and up into the air.
  if (drop) {
    await animate(360, g, t => { f.drop = Math.round(drop * (1 - t) * (1 - t)); f.place(clockNow()); });
    f.drop = 0;
  }
  if (lift) {
    const rising = () => openAir(bodyBox(me, me.x, me.y), { skip, floor: false });
    if (!(await glide(g, f, () => ({ x: x0, y: y0 - lift }), { speed: feel.speed * 0.8, ramp: 0.5, turn: false, check: rising,
      each: u => { me.s = Math.round(lerp(s0, s, u)); } }))) return getAway();
    me.s = s;
  }
  // Around it goes, glide after glide, now and then hanging in the air for a moment.
  f.swayTo = 1;
  let heading = null;
  for (const end = clockNow() + ms; ;) {
    const reach = feel.speed * (1 - feel.ramp) * (end - clockNow()) / 1000;   // as far as it still gets in its time
    if (reach < feel.leg[0]) break;
    const next = nextGlide(me, feel, f.base, heading, area, reach) || nextGlide(me, feel, f.base, null, area, reach);
    if (!next) {                                             // boxed in for now: it waits a moment, and then it's done
      if (!(await hang(g, f, 800, inAir))) return getAway();
      if (!nextGlide(me, feel, f.base, null, area, reach)) break;
      continue;
    }
    heading = next.heading;
    if (!(await glide(g, f, () => next.q, { ...feel, check: inAir }))) return getAway();
    if (chance(feel.pause) && !(await hang(g, f, rand(...feel.hang), inAir))) return getAway();
  }
  // Then down onto a spot nearby, or it stays up here for a while.
  f.swayTo = 0;
  const spot = chance(land) ? landing?.(me) : null;
  const landed = spot && await settleOn(g, f, feel, spot);
  if (landed === 'cut') return getAway();
  if (landed) return;
  if (!(await hang(g, f, SWAY_FADE + 100, inAir))) return getAway();
  arrive(me, airSpot(me, me.x, me.y));
}

// It settles on `spot` if it can get there through open air: across to just above it (in glides
// as long as its own, with its pauses), then straight down onto it. False when there's no clear way,
// 'cut' when the way stopped being clear on the way.
async function settleOn(g, f, feel, spot) {
  const me = g.me, pt = spotPoint(me, spot), s1 = spotScale(me, spot);
  const h = pt && liftOff(me, pt.x, pt.y, me.s, feel.pad);
  if (h === null || h === undefined) return false;
  const from = { ...f.base }, above = { x: pt.x, y: pt.y - h };
  if (!clearWay(me, from, above, MARGIN + feel.pad)) return false;
  const inAir = () => inOpenAir(me, me.x, me.y), n = Math.ceil(Math.hypot(above.x - from.x, above.y - from.y) / (feel.leg[1] * me.s));
  for (let i = 1; i <= n; i++) {
    const q = { x: lerp(from.x, above.x, i / n), y: lerp(from.y, above.y, i / n) };
    if (!(await glide(g, f, () => q, { ...feel, check: inAir }))) return 'cut';
    if (i < n && chance(feel.pause) && !(await hang(g, f, rand(...feel.hang), inAir))) return 'cut';
  }
  setShape(me, 'normal', 'front'); me.pose.eyes = 'down';
  const skip = new Set(occludersIn(bodyBox(me, pt.x, pt.y)).map(w => w.id)), s0 = me.s;
  const onto = () => { const q = spotPoint(me, spot); return q && { x: q.x, y: q.y }; };
  if (!(await glide(g, f, onto, { speed: feel.speed * 0.7, ramp: 0.5, turn: false,
    check: () => openAir(bodyBox(me, me.x, me.y), { skip, floor: false }), each: u => { me.s = Math.round(lerp(s0, s1, u)); } }))) return 'cut';
  me.pose.eyes = 'center';
  arrive(me, spot);
  return true;
}
