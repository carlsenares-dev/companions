// The ninth bit, Byte with Bit: with Bit on screen and free, now and then Byte calls it over, its
// cells go dark, and Bit hops up onto its top at its end, one bit too many. Byte counts its cells
// up, lighting one after another, all eight, while Bit, the ninth, wiggles with excitement; one
// more and it overflows: "Overflow!", every cell flashes white and Byte jolts, bumping Bit off in
// a high tumble. Bit lands with a squash, a little dizzy, and they both bounce, a heart between
// them. Alone, it looks about for Bit.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, hopping, a squash), so it works however Bit gets about.
// ninthBit() is the meeting itself, with both run tokens (Byte's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, still } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { travelTo, hopTo, arrive, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { topAt } from './ontop.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { squish, turn, wobble } from './bounce.js';
import { ALL, showBits } from './bitcells.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity
const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA', '#FFE38A'];

// Bit kept on its seat on Byte's top while `ms` pass (Bit's token), running during(t) each frame.
async function sit(gB, seat, ms, during = () => {}) {
  const B = gB.me, t0 = clockNow();
  for (;;) {
    await tick(gB);
    const q = seat(), t = Math.min(1, (clockNow() - t0) / ms);
    if (q) { B.x = q.x; B.y = q.y; }
    during(t);
    if (t >= 1) return;
  }
}

// The meeting, with Byte's token first.
export async function ninthBit(gY, gB) {
  const Y = gY.me, B = gB.me;
  standHere(Y); standHere(B);
  if (!Y.anchor) return;
  // Bit comes over beside it.
  const side = Math.sign(B.x - Y.x) || 1;
  Y.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(beside(Y, side), gB);
  still(gY);                                                     // (it may be on to something else by now)
  if (!sameSurface(B, Y)) return;
  const base = baseOf(Y.anchor), q = base.geom(), s = Y.s;
  turnTo(B, -side);
  await wait(300, gY);
  // Byte goes dark, and Bit hops up onto its top, at its end: the ninth bit.
  turn(Y, 0);
  showBits(Y, 0);
  Y.pose.eyes = 'up';
  const seat = () => topAt(Y, side * 0.62);
  B.anchor = null; B.moving = true; B.dest = null;
  try {
    await hopTo(seat, gB);
    setShape(B, 'normal', 'front');
    B.pose.eyes = 'down';
    // One cell after another, all eight lit, while Bit wiggles with excitement.
    await Promise.all([
      (async () => {
        for (let k = 0; k < 8; k++) { showBits(Y, (2 << k) - 1); squish(Y, -1); await wait(90, gY); squish(Y, 0); await wait(190, gY); }
      })(),
      sit(gB, seat, 8 * 280, t => { if (t > 0.6) B.pose.eyes = Math.floor(t * 20) % 2 ? 'left' : 'right'; }),
    ]);
    B.pose.eyes = 'wide';
    pulse(B, 'stretch');
    await sit(gB, seat, 450);
    // Overflow! Every cell flashes white, Byte jolts, and Bit is bumped off in a high tumble.
    const shout = say(gY, 'Overflow!', 1100);
    shout.catch(() => {});
    Y.pose.eyes = 'wide';
    showBits(Y, 0, { white: ALL });
    fx.burst(Y.x, Y.y - 8 * s, s, SPARK, 16, 12, 0, 500);
    squish(Y, -2);
    const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
    const land = clamp(Y.x + side * (Y.shapes.normal.bw / 2 + 16) * s, lo, hi), spot = { ledge: base, dx: land - q.x1, rest: 'stand' };
    const x0 = B.x, y0 = B.y;
    B.rotAround = 'center';
    await Promise.all([
      (async () => { await wait(120, gY); showBits(Y, 0); squish(Y, 1); await wait(90, gY); await wobble(gY, 1); })(),
      animate(700, gB, t => {
        const end = q.y;
        B.x = lerp(x0, land, t);
        B.y = lerp(y0, end, t) - 4 * 16 * s * t * (1 - t);
        B.rot = side * t * Math.PI * 2;
      }),
    ]);
    B.rot = 0; B.rotAround = 'feet';
    arrive(B, spot);
    pulse(B, 'squash');
    fx.burst(B.x, B.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
    // A little dizzy...
    await animate(700, gB, t => {
      B.pose.eyes = ['left', 'up', 'right', 'down'][Math.floor(t * 8) % 4];
      if (Math.random() < 0.15) fx.star(B.x + Math.cos(t * 12) * 6 * s, B.y - 15 * s + Math.sin(t * 12) * 2 * s, 300);
    });
    // ...then both bounce, and a heart between them.
    B.pose.eyes = 'closed'; Y.pose.eyes = 'closed';
    showBits(Y, ALL);
    fx.heart((Y.x + B.x) / 2, Math.min(Y.y, B.y) - 18 * s, s);
    await Promise.all([[gY, Y], [gB, B]].map(([g, o]) => animate(300, g, t => { o.jump = 4 * 2.5 * s * t * (1 - t); }).then(() => { o.jump = 0; })));
    await shout;
    await wait(500, gY);
    B.pose.eyes = 'center'; Y.pose.eyes = 'center';
  } finally {
    showBits(Y, ALL);
    squish(Y, 0);
    B.rot = 0; B.rotAround = 'feet';
  }
}

export default {
  label: 'Overflows with Bit as its ninth bit',
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.ninthAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gY, gB]) => ninthBit(gY, gB))) { me.ninthAt = clockNow(); return; }   // together from here
    // Not around: a look about for it.
    await lookAround(g);
  },
};
