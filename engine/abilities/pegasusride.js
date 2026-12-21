// A ride through the air (Pegasus), as he carried Bellerophon: a friend comes over (one of the gods
// he serves when they're about: Zeus, Athena, Hermes; else any friend who's free and not too big),
// hops up onto his back behind his neck, and off he goes, wings beating, in a high arc through the
// air and down again a way along, the friend holding on. They land, the friend hops down, and a
// heart floats up between them.
//
// Rides are rare and paced for the whole screen (gatherings() in activity.js); one time for all of
// them. ride() is the ride itself, with both run tokens (Pegasus's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, tick, clamp, pick } from '../core.js';
import { cast, pointOf, setShape } from '../companion.js';
import { travelTo, hopTo, arrive, fallDown, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { free, beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { takeOff, flyArc, touchDown, foldUp } from './pegasusflight.js';

const AGAIN = 3 * 60000;                     // a ride at most once in this long (ms), at normal activity
const PARTNERS = ['zeus', 'athena', 'hermes'];
const WIDE = 18, TALL = 24;                  // a rider no bigger than this (its pixels)
const SADDLE = [3, 11];                      // where the rider sits, in his side view
const ALONG = 40;                            // how far along the ride takes them (his pixels)
const LIFT = 28;                             // how high the arc goes (his pixels)
let rodeAt = -Infinity;                      // the last ride on this screen

const saddle = me => pointOf(me, SADDLE);
const small = o => o.shapes.normal.bw <= WIDE && o.shapes.normal.bh + o.shapes.normal.leg <= TALL;

// One of the gods if one is about (or on its way, asked for by Show me), else any small free friend.
async function riderFor(g) {
  for (const id of PARTNERS) {
    const o = await friendNow(g, id);
    if (o && small(o)) return o;
  }
  const others = cast.filter(o => free(g.me, o) && small(o));
  return others.length ? pick(others) : null;
}

export async function ride(gP, gR) {
  const P = gP.me, R = gR.me;
  // Stop both sides of the ride as soon as either is interrupted.
  const rawP = gP, rawR = gR;
  const linked = g => ({ ...g, get n() { return rawP.n === P.gen && rawR.n === R.gen ? g.n : -1; } });
  gP = linked(rawP); gR = linked(rawR);
  standHere(P); standHere(R);
  let mounted = false, w = null;
  const keepAlpha = R.alpha;
  try {
    const near = beside(P, Math.sign(R.x - P.x) || 1);
    if (!near) return;
    await travelTo(near, gR);
    if (!sameSurface(P, R)) return;
    const base = baseOf(P.anchor), q = base.geom(), s = P.s;
    if (!q) return;
    const lo = q.x1 + 15 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 15 * s;
    if (hi <= lo) return;
    const dir = hi - P.x > P.x - lo ? 1 : -1;
    turnTo(P, dir); turnTo(R, dir);
    P.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, gP);
    // Up onto his back.
    R.anchor = null; R.moving = true; R.dest = null; mounted = true;
    await hopTo(() => saddle(P), gR);
    turnTo(R, dir); R.pose.sit = true; R.pose.armR = 'hold';
    await wait(300, gP);
    // Off they fly, up in a high arc and down a way along.
    const x1 = clamp(P.x + dir * ALONG * s, lo, hi);
    const destination = { ledge: base, dx: x1 - q.x1, rest: 'stand' };
    const end = () => { const g2 = base.geom() || q; return { x: g2.x1 + destination.dx, y: g2.y }; };
    let done = false, error = null;
    const flight = (async () => {
      Object.assign(P, { moving: true, anchor: null, dest: destination });
      w = await takeOff(gP, dir);
      await flyArc(gP, w, () => ({ x: end().x, y: end().y - 8 * s }), 2400, { lift: LIFT, glide: 0.18, feathers: false });
      await touchDown(gP, w, end);
      foldUp(P, w); w = null;
      arrive(P, destination);
    })().catch(e => { error = e; }).finally(() => { done = true; });
    try {
      while (!done) {
        await tick(gR);
        const at = saddle(P);
        R.x = at.x; R.y = at.y; R.jump = 0; R.alpha = P.alpha;
        if (R.face !== P.face || R.view !== 'side') turnTo(R, P.face);
        R.pose.sit = true;
      }
      await flight;
      if (error) throw error;
    } finally { await flight; }
    R.alpha = keepAlpha; R.pose.sit = false;
    if (!P.anchor) { await fallDown(gR); mounted = false; return; }
    // Down they get.
    await travelTo(beside(P, -dir), gR, 'hop'); mounted = false;
    setShape(P, 'normal', 'front'); setShape(R, 'normal', 'front');
    P.pose.eyes = 'center';
    fx.heart((P.x + R.x) / 2, P.y - 26 * s, s);
    await wait(700, gP);
  } finally {
    foldUp(P, w);
    R.alpha = keepAlpha; R.pose.sit = false; R.pose.armR = 'side'; R.jump = 0;
    P.pose.eyes = 'center';
    if (mounted && !R.held && P.anchor?.ledge?.geom()) {
      // Interrupted with the rider still up there: set it down on a real spot.
      const off = beside(P, -P.face);
      if (off) arrive(R, off);
    }
  }
}

export default {
  label: 'Gives a friend a ride through the air',
  partners: PARTNERS,
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - rodeAt > AGAIN * gatherings().wait;
    const rider = due ? await riderFor(g) : null;
    if (rider && hooks.playWith?.(me, [rider], ([a, b]) => ride(a, b))) { rodeAt = clockNow(); return; }
    await lookAround(g);
  },
};
