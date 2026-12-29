// Rewind (Mixtape): it stops, the double arrow back lights up over it, and a length of its tape runs
// out along the way it came. Then its last trip runs backwards, every step, hop and fast-forward of
// it, much quicker than it went: its reels whirl the other way and wind the tape back in, and its
// notes fly back into it. Clunk: it stands where it set out, as if nothing had happened.
// With nothing on tape it can go back over (it was carried, or someone else stands there now), it
// takes a little walk first and doesn't like how it went, or where there's no room for one, turns
// itself over to see what's on the other side.

import { may, wait, animate, clamp, easeInOut, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { travelTo, arrive, baseOf, fallDown } from '../travel.js';
import { standHere } from '../acts.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { signProp, runReels, noteBack, drawTape, flipOver } from './tapereels.js';
import { lastTrip, stepAt } from './triptape.js';

const FASTER = 1.9;              // how much quicker back than there
const LONGEST = 4200;            // ms it takes at most

// Its tape along the trip, from `from` to `to` of it (0 where it set out, 1 where it is now).
function wayProp(me, trip) {
  const total = trip.steps.at(-1).t, way = { kind: 'triptape', owner: me, from: 1, to: 1, draw(now) {
    const s = me.s, pts = [];
    for (const { t, x, y, jump } of trip.steps) {
      if (t < way.from * total || t > way.to * total) continue;
      const q = [x, y - jump - 3 * s], last = pts.at(-1);
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.5 * s) pts.push(q);
    }
    if (pts.length > 1) drawTape(me, pts, now);
  } };
  props.add(way);
  return way;
}

// A little way along its surface, to the side with more room. False when there's hardly any.
async function littleWalk(g) {
  const me = g.me, base = baseOf(me.anchor), q = base.geom();
  if (!q) return false;
  const half = me.shapes.normal.bw / 2 * me.s, lo = q.x1 + half, hi = (base === FLOOR ? castleLeft() : q.x2) - half, dir = hi - me.x > me.x - lo ? 1 : -1;
  if (Math.max(hi - me.x, me.x - lo) < 8 * me.s) return false;
  await travelTo({ ledge: base, dx: clamp(me.x + dir * rand(15, 19) * me.s, lo, Math.max(lo, hi)) - q.x1, rest: 'stand' }, g, 'walk');
  // Hm. No.
  me.pose.eyes = dir > 0 ? 'right' : 'left';
  await wait(420, g);
  me.pose.eyes = 'center';
  await wait(260, g);
  return true;
}

export async function rewindTrip(g, trip) {
  const me = g.me, p = me.pose, total = trip.steps.at(-1).t, ms = clamp(total / FASTER, 1400, LONGEST);
  const reels = runReels(g, -5), way = wayProp(me, trip);
  let sign = signProp(me, 'back');
  try {
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    await animate(520, g, t => { reels.rate = -5 - 20 * t; way.from = 1 - easeInOut(t); });
    await wait(140, g);
    Object.assign(me, { moving: true, dest: trip.from, anchor: null });
    let lost = false, next = 0;
    await animate(ms, g, t => {
      const at = spotPoint(me, trip.from);
      if (!at) { lost = true; return; }
      // (Where it set out may have moved a little since: the way back ends there all the same.)
      const k = easeInOut(t), step = stepAt(trip, total * (1 - k));
      way.to = 1 - k;
      Object.assign(me, { x: step.x + (at.x - trip.x) * k, y: step.y + (at.y - trip.y) * k, jump: step.jump, rot: step.rot, s: step.s });
      Object.assign(p, { legs: step.legs, armL: step.armL, armR: step.armR });
      if (clockNow() >= next) { noteBack(me); next = clockNow() + 110; }
    });
    reels.stop();
    props.delete(way);
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
    Object.assign(me, { rot: 0, jump: 0 });
    if (lost) { await fallDown(g); return; }
    arrive(me, trip.from);
    me.trips = [];
    // Clunk.
    props.delete(sign);
    sign = signProp(me, 'stop');
    pulse(me, 'squash');
    await wait(420, g);
    props.delete(sign); sign = null;
    p.blink = true;
    await wait(140, g);
    p.blink = false;
    await wait(300, g);
  } finally {
    reels.stop();
    props.delete(way);
    if (sign) props.delete(sign);
    me.rot = 0; me.jump = 0;
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', blink: false, eyes: 'center' });
  }
}

export default {
  label: 'Rewinds',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    let trip = lastTrip(me);
    if (!may(g, 'big') || (!trip && !await littleWalk(g))) { await flipOver(g); await wait(300, g); return; }
    trip ??= lastTrip(me);
    if (trip) await rewindTrip(g, trip);
  },
};
