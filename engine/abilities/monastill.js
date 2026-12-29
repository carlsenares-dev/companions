// A visitor. She hangs on the wall, and a friend comes to look at her. Nothing moves in a painting, of course. But as soon as the
// friend looks somewhere else, she puts out her tongue, and when it looks again she's as still as in 1503. Then the friend only
// pretends to look away.
//
// With nobody about, you are the visitor: she does it as long as you aren't looking (the pointer: monaeyes.js), and stops at once when
// you are.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop). visit() is the
// scene with both run tokens, her own first.

import { wait, animate, isCurrent, still, Cancelled } from '../core.js';
import { setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { say } from '../speech.js';
import { stoppable } from '../pointer.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { hangUp, comeDown, takeDown, withFriend } from './monaparts.js';
import { watched } from './monaeyes.js';

export async function visit([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  let wall = null;
  // She makes a face, and wobbles on her nail.
  const face = async (variant, ms, run = g) => { p.variant = variant; await animate(ms, run, t => { me.rot = wall.tilt = 0.1 * Math.sin(t * ms / 45) * (1 - t); }); me.rot = wall.tilt = 0; };
  const quiet = () => { p.variant = 'straight'; me.rot = wall.tilt = 0; };
  try {
    p.eyes = 'center'; p.variant = null;
    wall = await hangUp(g);
    quiet();
    if (!F) {
      await wait(1300, g);
      const unseen = stoppable(g, () => watched(me));          // (over at the next frame once you're looking)
      try {
        still(unseen);
        for (const [variant, ms] of [['tongue', 900], ['ooh', 700], ['tongue', 1100]]) {
          p.eyes = 'left'; await wait(260, unseen); p.eyes = 'right'; await wait(260, unseen); p.eyes = 'center';
          await face(variant, ms, unseen);
          quiet(); await wait(1000, unseen);
        }
      } catch (e) {
        if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
        quiet(); p.eyes = 'center';
      }
      p.variant = null;
      await wait(900, g);
      await comeDown(g, wall); wall = null;
      return;
    }
    const side = Math.sign(F.x - me.x) || 1;
    standHere(F);
    const spot = beside(me, side, F);
    if (spot) await travelTo(spot, gF, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    const at = Math.sign(F.x - me.x) || 1, to = at > 0 ? 'left' : 'right', off = at > 0 ? 'right' : 'left';
    const looks = away => { setShape(F, 'side', 'side', away ? at : -at); F.pose.eyes = away ? off : to; };
    p.eyes = 'center';
    looks(false); await wait(1300, gF);
    // Nice. And what's over there?
    for (const [variant, ms] of [['tongue', 1000], ['ooh', 1100]]) {
      looks(true); await wait(420, g);
      p.eyes = off; await face(variant, ms);
      quiet(); p.eyes = 'center';
      looks(false); await wait(1200, gF);
    }
    // It has seen something. It hasn't. It looks away, or does it?
    F.pose.eyes = 'closed'; await wait(200, gF);
    looks(true); await wait(420, g);
    p.eyes = off; p.variant = 'tongue';
    await wait(260, g);
    looks(false); setShape(F, 'normal', 'front'); F.pose.eyes = 'wide';
    p.eyes = 'wide';
    await wait(900, gF);
    p.variant = 'ooh'; await wait(420, g);
    p.variant = 'straight'; p.eyes = 'up'; await wait(620, g);
    await happyHop(gF, 2);
    F.pose.eyes = to;
    p.eyes = off; p.variant = 'grin';
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    await say(g, 'Hello.', 900);
    await comeDown(g, wall); wall = null;
  } finally {
    takeDown(me, wall);
    if (isCurrent(g)) Object.assign(p, { eyes: 'center', variant: null });
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

export default {
  label: 'Moves in secret',
  size: ['small', 'medium'],
  idle: g => withFriend(g, visit),
};
