// Bit as its payload, Packet with Bit: with Bit on screen and free, now and then Packet zips over to
// Bit, its header lighting up: room for one. Bit hops up onto its top and, smaller and smaller, sinks
// into it with a twinkle: loaded. Off Packet goes, somewhere else (zipping along, or hopping across
// the network), carrying Bit inside it, and there it unpacks: its header lights up, Bit pops out of
// its top, grows back to itself and hops down beside it. A check (ACK), a heart, and they both bounce.
// Alone, it looks about for Bit.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, hopping), so it works however Bit gets about. carry() is the
// meeting itself, with both run tokens (Packet's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, chance, clamp } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { travelTo, hopTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, lookAround, spots } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { headTop } from './ontop.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { holding } from './footing.js';
import { ack, lightUp } from './packetparts.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity
const TRIP = [40, 70];           // how far along what it's on it takes Bit, its pixels (when it doesn't go far)
const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

// A spot along what it stands on, on the side with more room, `way` of its pixels off, or null.
function along(me, way) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || q.at) return null;
  const lo = q.x1 + 10 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 10 * s, dir = hi - me.x > me.x - lo ? 1 : -1;
  const x = clamp(me.x + dir * way * s, lo, hi);
  if (Math.abs(x - me.x) < 20 * s || !visibleOn(base, x, q.y, s)) return null;
  return { ledge: base, dx: x - q.x1, rest: 'stand' };
}

// Bit, `k` of the way into it (0: on its top, its own size; 1: gone inside), kept there (Bit's token).
function inside(B, P, s0, k) {
  const top = headTop(P);
  B.s = Math.max(1, Math.round(lerp(s0, 1, k)));
  B.x = top.x; B.y = top.y + k * 5 * P.s;
  B.alpha = k < 1 ? 1 : 0;
}

// The meeting, with Packet's token first.
export async function carry(gP, gB) {
  const P = gP.me, B = gB.me;
  standHere(P); standHere(B);
  if (!P.anchor || !B.anchor) return;
  // Over it zips, beside Bit, its header lighting up: room for one.
  await travelTo(beside(B, Math.sign(P.x - B.x) || 1), gP);
  if (!sameSurface(P, B)) return;
  const s0 = B.s;
  turnTo(B, Math.sign(P.x - B.x) || 1);
  P.pose.eyes = B.x < P.x ? 'left' : 'right';
  lightUp(P, 600);
  pulse(P, 'stretch');
  await wait(450, gP);
  // Up Bit hops onto its top, and sinks into it, smaller and smaller: loaded.
  B.anchor = null; B.moving = true; B.dest = null;
  holding(B, P);
  try {
    await hopTo(() => headTop(P), gB);
    setShape(B, 'normal', 'front');
    B.pose.eyes = 'down';
    P.pose.eyes = 'up';
    await animate(520, gB, t => inside(B, P, s0, t));
    fx.burst(headTop(P).x, headTop(P).y, P.s, SPARK, 10, 8, 0, 320);
    lightUp(P, 260);
    pulse(P, 'squash');
    P.pose.eyes = 'center';
    await wait(300, gP);
    // Off it goes, Bit inside it, somewhere else.
    const there = (chance(0.5) && spots.far(P)) || along(P, TRIP[0] + Math.random() * (TRIP[1] - TRIP[0]));
    if (there) {
      let done = false;
      const going = travelTo(there, gP).finally(() => { done = true; });
      going.catch(() => {});
      while (!done) { await tick(gB); inside(B, P, s0, 1); }
      await going;
    }
    if (!P.anchor) return;
    // Unpacked: Bit pops out of its top, grows back and hops down beside it.
    await wait(250, gP);
    lightUp(P, 300);
    P.pose.eyes = 'up';
    pulse(P, 'stretch');
    fx.burst(headTop(P).x, headTop(P).y, P.s, SPARK, 10, 8, 0, 320);
    await animate(480, gB, t => inside(B, P, s0, 1 - t));
    B.pose.eyes = 'wide';
    const side = chance(0.5) ? 1 : -1;
    await travelTo(beside(P, side), gB, 'hop');
    turnTo(B, Math.sign(P.x - B.x) || 1);
    P.pose.eyes = B.x < P.x ? 'left' : 'right';
    B.pose.eyes = 'center';
    // Delivered: a check, a heart, and they both bounce.
    ack(P);
    fx.heart((P.x + B.x) / 2, Math.min(P.y, B.y) - 16 * P.s, P.s);
    await Promise.all([[gP, P], [gB, B]].map(([g, o]) => animate(300, g, t => { o.jump = 4 * 2.5 * o.s * t * (1 - t); }).then(() => { o.jump = 0; })));
    await wait(500, gP);
  } finally {
    B.alpha = 1;
    if (!B.anchor) B.s = s0;
    P.pose.eyes = 'center'; B.pose.eyes = 'center';
  }
}

export default {
  label: 'Carries Bit',
  size: [null, 'big'],
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.payloadAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gP, gB]) => carry(gP, gB))) { me.payloadAt = clockNow(); return; }   // together from here
    // Not around: a look about for it.
    await lookAround(g);
  },
};
