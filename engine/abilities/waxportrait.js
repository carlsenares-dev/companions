// A portrait in wax (Lull): it takes a good look at whoever stands beside it, all its wax runs together, and
// there they are, in the glass, small and orange and quite well done. The friend is delighted. But wax is wax,
// and warm: one ear gets longer, then everything does, and it runs down to the bottom while the friend looks
// on. Its eyes come up out of the puddle. Sorry.
//
// With nobody about it makes one of itself: a lamp in the lamp. The friend needs the host's hooks.playWith
// (runtime/index.js), and only what every companion has (its eyes, a hop). portrait() is the scene; the
// friend's run token may be missing.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent } from '../core.js';
import { cast, setShape } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { takeWax, giveBack, drifting, likeness } from './waxwork.js';
import { MID } from './waxblobs.js';

const AGAIN = 4 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 70;                 // how far off a friend may stand (its pixels)

export async function portrait([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, f = F?.pose, s = me.s;
  standHere(me);
  if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const to = F && F.x < me.x ? 'left' : 'right', from = to === 'left' ? 'right' : 'left';
  setShape(me, 'normal', 'front');
  const q = takeWax(g, { ms: 380 });
  try {
    if (F) { setShape(F, 'normal', 'front'); f.eyes = from; }
    // A good look, up and down.
    p.eyes = F ? to : 'down'; q.mouth = 'flat';
    await wait(900, g);
    p.eyes = 'up'; await wait(420, g);
    p.eyes = F ? to : 'down'; await wait(420, g);
    p.eyes = 'closed'; q.mouth = 'smile';
    // Everything it has runs together...
    q.aim = (b, i) => (i === 0 ? { x: MID, y: 7.6, r: 3 } : { x: MID + [0, 0, -1.4, 1.4, 0][i], y: 7.4 + (i === 1 ? 3.5 : 0), r: 1.4 });
    await wait(900, g);
    // ...and there they are.
    q.shape = likeness(F || me);
    await animate(1500, g, t => { q.k = t; });
    if (F) {
      f.eyes = 'wide'; await wait(700, gF);
      f.eyes = from;
      await happyHop(gF, 2);
      if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    }
    await wait(1100, g);
    // Warm wax. It holds for a moment longer than one would think.
    await animate(1500, g, t => { q.shape.melt = 0.42 * t; });
    if (F) f.eyes = 'wide';
    await animate(1500, g, t => { q.shape.melt = 0.42 + 0.58 * t * t; if (F && t > 0.6) f.eyes = 'down'; });
    q.aim = (b, i) => (i === 0 ? { x: MID, y: 8.4, r: 2.5, w: 1.35 } : { x: MID + [0, 0, -2.6, 2.6, 0][i], y: i === 1 ? 11.4 : 10.4, r: 1.3 });
    p.eyes = 'closed'; q.mouth = 'flat';
    await animate(700, g, t => { q.k = 1 - t; });
    // Its eyes come up out of it.
    p.eyes = 'wide'; await wait(450, g);
    p.eyes = F ? to : 'up'; await wait(800, g);
    p.eyes = 'up'; q.mouth = 'grin';
    if (F) {
      f.eyes = from; await wait(700, gF);
      f.eyes = 'closed'; await wait(300, gF);
      f.eyes = 'center';
      fx.heart(me.x, me.y - 16 * s, s);
    } else await wait(500, g);
    p.eyes = 'center';
    await drifting(g, q, 800);
  } finally {
    giveBack(q);
    if (isCurrent(g)) p.eyes = 'center';
    if (F && isCurrent(gF)) f.eyes = 'center';
  }
}

export default {
  label: 'Wax portrait',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about. One with nothing to see can't be done in wax.
    const due = !me.idle || clockNow() - (me.portraitAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x)).find(likeness) : null;
    if (friend && hooks.playWith?.(me, [friend], portrait)) { me.portraitAt = clockNow(); return; }     // together from here
    await portrait([g]);
  },
};
