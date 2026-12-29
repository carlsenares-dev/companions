// How a cat says it likes you, on its own terms. It picks a friend, strolls up to them and rubs along
// their legs, back and forth, its tail up, purring, and the friend goes soft. The moment they reach
// out to pet it, it has had enough, turns round and strolls off, tail in the air. With nobody about,
// it looks up at you and blinks, very slowly, which is how a cat says the same thing from afar.
//
// Friends need the host's hooks.playWith (runtime/index.js). headbunt() is the two of them, for the
// gallery too.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { restingX } from './anybody.js';
import { onFeet } from './catposes.js';
import { sitDown, standUp } from './sitdown.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity
const PASS = 13;                 // how far past the friend's middle it goes each time, its pixels

// The two of them: the cat's own run token first.
export async function headbunt(gC, gF) {
  const C = gC.me, F = gF.me, s = C.s, p = C.pose;
  standHere(C); standHere(F);
  await travelTo(beside(F, Math.sign(C.x - F.x) || 1), gC);
  if (!sameSurface(C, F)) return;
  const base = baseOf(C.anchor), q = base.geom(), side = Math.sign(C.x - F.x) || 1;
  const lo = q.x1 + 8 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 8 * s;
  const past = d => clamp(F.x + d * PASS * s, lo, hi);
  setShape(F, 'normal', 'front');
  F.pose.eyes = side > 0 ? 'right' : 'left';
  C.moving = true;
  F.rotAround = 'feet';
  // Along them to the other side, leaning into it: they give a little, and go soft.
  const rub = async to => {
    const x0 = C.x, dir = Math.sign(to - x0) || 1;
    onFeet(C, dir);
    p.legs = 'walk'; p.stride = 0;
    await animate(1500, gC, t => {
      C.x = lerp(x0, to, t);
      p.stride = Math.abs(C.x - x0) / (2 * s);
      p.tail = 0.18 * Math.sin(t * 9);
      const near = 1 - clamp(Math.abs(C.x - F.x) / (10 * s), 0, 1);
      C.rot = -dir * 0.05 * near;
      F.rot = dir * 0.07 * near;
      if (near > 0.3) F.pose.eyes = 'closed';
    });
    C.rot = 0; F.rot = 0; p.legs = 'stand'; p.stride = 0;
    fx.heart(F.x, (F.bbox?.t ?? F.y - 14 * F.s) - 2 * F.s, F.s);
  };
  try {
    const purr = say(gC, 'Purrr...', 2200);
    purr.catch(() => {});
    await rub(past(-side));
    await rub(past(side));
    await purr;
    if (!sameSurface(C, F)) return;
    // They'd like to pet it now.
    F.pose.eyes = side > 0 ? 'right' : 'left';
    F.pose[side > 0 ? 'armR' : 'armL'] = 'hold';
    onFeet(C, -side);
    await wait(700, gC);
    // Enough of that.
    p.eyes = 'closed';
    await wait(350, gC);
    p.eyes = 'center';
    const x0 = C.x, to = restingX(C, base, clamp(F.x + side * 36 * s, lo, hi));
    onFeet(C, side);
    p.legs = 'walk';
    await animate(clamp(Math.abs(to - x0) / (12 * s), 0.3, 3) * 1000, gC, t => { C.x = lerp(x0, to, t); p.stride = Math.abs(C.x - x0) / (2 * s); p.tail = 0.25 * Math.sin(t * 14); });
    p.legs = 'stand'; p.tail = 0;
    F.pose.eyes = 'wide';
    await wait(500, gC);
  } finally {
    const at = base.geom();
    if (at && C.anchor) C.anchor = { ledge: base, dx: C.x - at.x1, rest: 'stand' };
    C.moving = false; C.rot = 0; F.rot = 0; p.tail = 0; p.stride = 0; p.legs = 'stand';
    Object.assign(F.pose, { eyes: 'center', armL: 'side', armR: 'side' });
  }
  // It sits down over there, its back to them.
  if (await sitDown(gC, side)) { await wait(1200, gC); await standUp(gC); }
}

// The slow blink, at you.
async function slowBlink(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'up';
  await wait(700, g);
  p.eyes = 'center';
  await wait(500, g);
  for (let k = 0; k < 2; k++) {
    p.eyes = 'closed';
    await wait(1000, g);
    p.eyes = 'center';
    if (k) fx.heart(me.x, (me.bbox?.t ?? me.y - 14 * s) - 2 * s, s);
    await wait(900, g);
  }
}

export default {
  label: 'Cuddles',
  size: 'small',
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - (me.buntedAt ?? -Infinity) > AGAIN * gatherings().wait;
    // Now and then (less often, or never, as the screen's pace for getting together says); asked to, always.
    const friend = due && !me.evil ? cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], ([gC, gF]) => headbunt(gC, gF))) { me.buntedAt = clockNow(); return; }
    await slowBlink(g);
  },
};
