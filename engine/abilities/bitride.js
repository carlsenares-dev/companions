// Giving Bit a ride (Beep): with Bit on screen and free, now and then it rolls over to Bit and
// beeps hello, and Bit hops up onto its head. Off they roll together a little way, Bit bouncing
// happily on top and Beep's screen all hearts; then Bit hops down beside it, and a heart for the
// ride. Alone, it looks about for Bit.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, hopping, a squash), so it works however Bit gets about. giveRide()
// is the ride itself, with both run tokens (Beep's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, rand, chance, clamp } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo, hopTo, fallDown, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { headTop } from './ontop.js';
import { free, beside, sameSurface } from './company.js';
import { holding } from './footing.js';

const AGAIN = 2.5 * 60000;       // a ride at most once in this long (ms), at normal activity
const TRIP = 36;                 // how far they roll together, its pixels
const ON_ITS_WAY = 6000;         // ms it waits for its friend to get there when asked to

// Its friend `id` on screen and free, or null. Asked to (a Show me), it waits a few seconds for one
// that's still on its way (a visitor walking in). (Byte's ninth bit looks for Bit this way too.)
export async function friendNow(g, id) {
  const me = g.me, find = () => cast.find(o => o.design.id === id && free(me, o)) || null;
  const coming = () => !me.idle && cast.some(o => o.design.id === id);   // asked to, and it's on screen
  for (const t0 = clockNow(); !find() && coming() && clockNow() - t0 < ON_ITS_WAY;) await tick(g);
  return find();
}

// Carried along on top of it to `spot`, Bit bouncing now and then. False when the ride was cut short.
async function carry(gR, gB, spot) {
  const R = gR.me, B = gB.me, s = R.s;
  let done = false, ok = true;
  const going = travelTo(spot, gR, 'walk').catch(() => { ok = false; }).finally(() => { done = true; });
  R.pose.variant = 'love';                              // (travelTo has set its pose up already)
  let next = clockNow() + 300;
  while (!done) {
    await tick(gB);
    const top = headTop(R);
    B.x = top.x; B.y = top.y; B.alpha = R.alpha;
    if (clockNow() > next) {
      next = clockNow() + rand(380, 560);
      pulse(B, 'squash');
      if (chance(0.5)) fx.star(B.x + rand(-6, 6) * s, B.y - rand(12, 16) * s, 400);
    }
  }
  await going;
  return ok && !!R.anchor;
}

// The ride, with Beep's token first.
export async function giveRide(gR, gB) {
  const R = gR.me, B = gB.me;
  standHere(R); standHere(B);
  if (!B.anchor) return;
  // Over it rolls, beside Bit, and beeps hello.
  await travelTo(beside(B, Math.sign(R.x - B.x) || 1), gR);
  if (!sameSurface(R, B)) return;
  const base = baseOf(R.anchor), q = base.geom(), s = R.s;
  turnTo(B, Math.sign(R.x - B.x) || 1);
  R.pose.eyes = R.x > B.x ? 'left' : 'right';
  R.pose.variant = 'happy';
  await say(gR, 'beep!', 700);
  pulse(B, 'stretch');
  await wait(250, gB);
  // Up Bit hops onto its head. (Riding, it's on its way, but to nowhere of its own.)
  B.anchor = null; B.moving = true; B.dest = null;
  holding(B, R);
  await hopTo(() => headTop(R), gB);
  setShape(B, 'normal', 'front');
  // Off they roll, the way there's more room.
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, dir = hi - R.x > R.x - lo ? 1 : -1;
  const x1 = clamp(R.x + dir * TRIP * s, lo, hi);
  if (!(await carry(gR, gB, { ledge: base, dx: x1 - q.x1, rest: 'stand' }))) { B.alpha = 1; await fallDown(gB); return; }
  // Down Bit hops beside it, and a heart for the ride.
  await travelTo(beside(R, -dir), gB, 'hop');
  turnTo(B, Math.sign(R.x - B.x) || 1);
  R.pose.eyes = R.x > B.x ? 'left' : 'right';
  R.pose.variant = 'happy';
  fx.heart((R.x + B.x) / 2, Math.min(R.y, B.y) - 17 * s, s);
  await wait(900, gR);
  R.pose.variant = null;
  R.pose.eyes = 'center';
  setShape(B, 'normal', 'front');
}

export default {
  label: 'Carries Bit',
  size: [null, 'medium'],
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.rodeAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gR, gB]) => giveRide(gR, gB))) { me.rodeAt = clockNow(); return; }   // together from here
    // Not around: a look about for it.
    await lookAround(g);
  },
};
