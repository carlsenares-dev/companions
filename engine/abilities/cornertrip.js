// How Corner gets somewhere, in a screen saver's straight diagonals (cornerdrift.js is its drifting about):
// along the surface it's on in low bounces; to another one by the way its diagonals take it there, if one
// of them does within a few seconds (it works out where each way of setting off ends up, and may go along
// its surface first to set off from a better place); and where none does (a window over the whole screen)
// it switches off like an old picture tube, down to a line and a dot, and on again over there.

import { clockNow } from '../clock.js';
import { clamp } from '../core.js';
import { spotPoint, spotScale, heightOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, floorY, visibleOn } from '../world.js';
import { edges, inFrontOf, follow, zigzag } from './diagonals.js';
import { nextColor, lightUp, throughPoints } from './edgecolors.js';
import { bodyOf, glide, celebrate, switchOver } from './cornerdrift.js';

const TRIP = 34, ALONG = 17;    // its speeds, in its pixels a second sideways (and as fast up or down): going somewhere, along its surface
const LOW = 8;                  // the highest of its low bounces along a surface (its pixels)
const LONGEST = 10, IN_ALL = 14;   // the longest trip by diagonals, in seconds, in the air and in all: no way that short, and it switches over
const SET_OFF = [0, 12, -12, 24, -24, 36, -36, 54, -54, 78, -78];   // how far along its surface it looks for a better place to set off from (its pixels)

// A surface that is no window's stands on the floor (a block): it's in the way all the same.
const blockOf = ledge => {
  const q = ledge && ledge !== FLOOR && ledge.kind === 'edge' && ledge.ownerId == null ? ledge.geom() : null;
  return q ? [{ id: `block:${ledge.id}`, l: q.x1, r: q.x2, t: q.y, b: floorY() }] : [];
};

// Along the surface it's on, in low bounces.
async function along(g, ledge, x) {
  const me = g.me, s = me.s, geo = ledge.geom(), d = geo ? x - me.x : 0, dir = Math.sign(d);
  if (!geo) return false;
  if (Math.abs(d) < 0.5) return true;
  const head = Math.min(geo.y - bodyOf(me).h, geo.room == null ? Infinity : geo.room - heightOf(me)) / s;
  const n = Math.ceil(Math.abs(d) / (2 * clamp(head, 1, LOW) * s)), high = Math.abs(d) / (2 * n), x0 = me.x, points = [];
  for (let k = 0; k < n; k++) points.push({ x: x0 + dir * (2 * k + 1) * high, y: geo.y - high }, { x: x0 + dir * (2 * k + 2) * high, y: geo.y });
  me.pose.eyes = dir < 0 ? 'left' : 'right';
  const ok = await throughPoints(g, points, ALONG * (me.hurry ? 2 : 1), {
    moved: () => { const q = ledge.geom(); return q && { x: q.x1 - geo.x1, y: q.y - geo.y }; },
    // (Bouncing low and fast, it doesn't flicker through its colors.)
    turned: i => { if (i % 2 && high >= 2 * s && clockNow() - (me.recolored || 0) > 600) { nextColor(me); lightUp(me, 'b', { bright: 0.7 }); } },
  });
  me.pose.eyes = 'center';
  return ok;
}

// A short hop: over and down onto it through empty air.
async function hop(target, g, toScale = g.me.s) {
  const me = g.me, end = target(), moving = me.moving;
  if (!end) return false;
  const points = zigzag({ x: me.x, y: me.y }, end, 2.5 * me.s);
  me.pose.eyes = end.x < me.x - 2 ? 'left' : end.x > me.x + 2 ? 'right' : end.y < me.y - 2 ? 'up' : 'center';
  me.moving = true;
  try {
    const ok = await throughPoints(g, points, TRIP * 0.8, { toScale,
      moved: k => { const q = target(); return q && { x: (q.x - end.x) * k, y: (q.y - end.y) * k }; } });
    if (!ok) return false;
  } finally { me.moving = moving; }
  if (clockNow() - (me.recolored || 0) > 500) { nextColor(me); lightUp(me, 'b', { bright: 0.7 }); }
  me.pose.eyes = 'center';
  return true;
}

// The edges on a trip from one surface to another: not what it's in front of once it's there.
function tripEdges(me, spot, start, end) {
  const also = () => [...blockOf(start), ...blockOf(baseOf(spot))], there = inFrontOf(edges(also()).solids, bodyOf(me), end.x, end.y);
  return () => { const q = edges(also()); return { ...q, solids: q.solids.filter(w => !there.has(w.id)) }; };
}
// Where on `ledge` it may come down: with room to stand, and in any case where it's going (`x`).
function landingStrip(me, ledge, x) {
  const q = ledge.geom(), m = q ? Math.min(7 * me.s, (q.x2 - q.x1) / 2) : 0;
  return q && { l: Math.min(q.x1 + m, x), r: Math.max(q.x2 - m, x) };
}
// Coming down onto `ledge` between l and r: how far on that is, within d.
const downOn = (ledge, { l, r }, { x, y, to }, d) => {
  const q = ledge.geom(), down = q ? q.y - y : -1, at = x + to.x * down;
  return to.y > 0 && down >= -0.5 && down <= d + 0.01 && at >= l - 1 && at <= r + 1 ? Math.max(0, down) : null;
};

// The quickest way there by diagonals: how far along its surface it sets off (off, screen pixels) and
// which way (to); null when none gets there soon.
function wayTo(me, spot, start, end, edgesNow, speed) {
  const s = me.s, body = bodyOf(me), space = edgesNow(), ledge = baseOf(spot), q = start?.geom();
  const strip = landingStrip(me, ledge, end.x), whole = ledge.geom();
  if (!strip || !whole) return null;
  let best = null;
  // Setting off `off` further along: where that way comes down on it, or null. (It's a way to go only
  // if that's where it may land; if not, it still tells how far off that was.)
  const attempt = (off, to) => {
    const x0 = me.x + off;
    if (off && (x0 < q.x1 + 7 * s || x0 > q.x2 - 7 * s || !visibleOn(start, x0, q.y, s))) return null;
    const trip = follow(space, body, x0, me.y, to, LONGEST * speed * s, way => {
      const down = downOn(ledge, { l: whole.x1, r: whole.x2 }, way, way.touch.d);
      return down != null ? { at: way.at + down, x: way.x + way.to.x * down } : way.touch.d < 1 && !way.at ? { at: Infinity } : null;
    });
    if (!trip || trip.at > LONGEST * speed * s) return null;
    const time = trip.at / (speed * s) + (Math.abs(off) + Math.abs(trip.x - end.x)) / (ALONG * s);
    if (trip.x >= strip.l - 1 && trip.x <= strip.r + 1 && time <= IN_ALL && (!best || time < best.time)) best = { time, off, to };
    return trip;
  };
  for (const to of q ? [{ x: 1, y: -1 }, { x: -1, y: -1 }] : [{ x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }]) {
    for (const k of q ? SET_OFF : [0]) {
      const trip = attempt(k * s, to);
      // (That much further along, and it comes down right where it's going.)
      if (trip && q) for (const by of [end.x - trip.x, trip.x - end.x]) if (Math.abs(by) > 1) attempt(k * s + by, to);
    }
  }
  return best;
}

export default {
  label: 'Bounces there in straight lines',
  hop,
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot), target = baseOf(spot), start = from?.geom() ? from : null;
    if (!end) return;
    if (start && start.id === target.id && Math.abs(end.y - me.y) <= 2) { await along(g, target, end.x); return; }
    if (Math.hypot(end.x - me.x, end.y - me.y) < 26 * me.s) { await hop(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    const speed = TRIP * (me.hurry ? 1.6 : 1), edgesNow = tripEdges(me, spot, start, end), way = wayTo(me, spot, start, end, edgesNow, speed);
    if (!way) { await switchOver(g, spot); return; }
    if (way.off) await along(g, start, me.x + way.off);
    const f = { x: me.x, y: me.y, to: way.to, before: inFrontOf(edgesNow().solids, bodyOf(me), me.x, me.y) }, t0 = clockNow();
    const why = await glide(g, f, { speed, edgesNow, until: t0 + (LONGEST + 4) * 1000, landing: (at, d) => { const strip = landingStrip(me, target, spotPoint(me, spot)?.x ?? end.x); return strip && downOn(target, strip, at, d); },
      touched: async ({ kind, corner }) => {
        if (kind === 'corner') await celebrate(g, corner);
        return null;
      } });
    // (A window moved, and that way doesn't get there any more.)
    if (why !== 'landed') { if (spotPoint(me, spot)) await switchOver(g, spot); return; }
    me.s = spotScale(me, spot);
    if (clockNow() - (me.recolored || 0) > 500) nextColor(me);
    lightUp(me, 'b');
    await along(g, target, spotPoint(me, spot)?.x ?? me.x);
  },
};
