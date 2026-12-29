// Sticking itself to a friend's head for a moment (Memo): now and then it totters over to a friend
// standing about, hops up and sticks itself onto the friend's head, a little crooked, like a note
// you mustn't lose: "Don't forget!". The friend looks up at it, blinks, and gives a nod with it on
// top; then it peels itself off and hops down beside the friend. With nobody about, it looks around.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is and where its head is, a squash, a hop). remind() is the visit itself,
// with both run tokens (the note's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, chance } from '../core.js';
import { cast, pulse } from '../companion.js';
import { travelTo, hopTo, fallDown } from '../travel.js';
import { hooks, standHere, lookAround, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { seat } from './hitchhike.js';
import { free, beside, sameSurface } from './company.js';
import { holding } from './footing.js';

const AGAIN = 2.5 * 60000;           // at most once in this long (ms), at normal activity
const CROOKED = 0.16;                // how crooked it sticks (radians)

// The visit, with the note's run token first.
export async function remind(gN, gF) {
  const N = gN.me, F = gF.me, p = N.pose;
  standHere(N); standHere(F);
  if (!F.anchor) return;
  const side = Math.sign(N.x - F.x) || 1;
  await travelTo(beside(F, side), gN);
  if (!sameSurface(N, F)) return;
  F.pose.eyes = N.x > F.x ? 'right' : 'left';
  p.eyes = N.x > F.x ? 'left' : 'right';
  await wait(300, gN);
  // Up onto its head, and stuck there, a little crooked.
  N.anchor = null; N.moving = true; N.dest = null;
  holding(N, F);
  if (!(await hopTo(() => seat(F), gN))) return;
  let stuck = true, ok = true;
  const ride = (async () => {
    while (stuck) {
      await tick(gN);
      if (F.alpha <= 0 || F.held || F.moving) { ok = false; return; }
      const top = seat(F);
      N.x = top.x; N.y = top.y;
    }
  })();
  ride.catch(() => {});
  try {
    N.rotAround = 'feet';
    await animate(160, gN, t => { N.rot = -side * CROOKED * t; });
    pulse(N, 'squash');
    fx.burst(N.x, N.y, N.s, ['#FFFFFF', N.look.color('@F', 0, 0, 0)], 4, 3, 0, 220);
    p.eyes = 'center';
    const asking = say(gN, 'Don\'t forget!', 1500);
    asking.catch(() => {});
    // The friend looks up at it, blinks, and nods with it on top.
    F.pose.eyes = 'up';
    await wait(900, gF);
    F.pose.eyes = 'closed'; await wait(150, gF);
    F.pose.eyes = 'up'; await wait(300, gF);
    pulse(F, 'squash');
    await wait(250, gF);
    if (chance(0.5)) await happyHop(gF, 1);
    F.pose.eyes = 'center';
    await asking;
  } finally {
    stuck = false;
    N.rot = 0;
  }
  await ride;
  if (!ok) { await fallDown(gN); return; }
  // It peels itself off and hops down beside its friend.
  p.variant = 'lift2';
  await wait(220, gN);
  p.variant = null;
  await travelTo(beside(F, side), gN, 'hop');
  p.eyes = N.x > F.x ? 'left' : 'right';
  fx.heart((N.x + F.x) / 2, Math.min(N.y, F.y) - 15 * N.s, N.s);
  await wait(500, gN);
  p.eyes = 'center';
}

export default {
  label: 'Sticks to head',
  size: [null, 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever a friend is about.
    const due = !me.idle || clockNow() - (me.remindedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && cast.filter(o => free(me, o) && o.shapes.normal.bw <= 24)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gN, gF]) => remind(gN, gF))) { me.remindedAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
