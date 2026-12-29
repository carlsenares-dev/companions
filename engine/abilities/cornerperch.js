// The top right corner (Unread): that's where a badge belongs, so with a friend about it goes over,
// hops up and sits down there, legs dangling. Very comfortable. It has a look round from up there,
// and another, and, well, it's a badge: one, two, three... The friend looks up and gives it a pat,
// and another, and with every pat there are fewer of them, till there's nothing left but a smile.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has.
// perch() is the whole thing, with both run tokens (its own first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, lerp } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo, hopTo, fallDown } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { beside, free, sameSurface } from './company.js';
import { turnTo } from './jump.js';
import { topAt } from './ontop.js';
import { holding } from './footing.js';
import { fret } from './deepbreath.js';
import { worriesOf, count, setCount, relieved } from './worries.js';

const AGAIN = 4 * 60000;         // at most once in this long (ms), at normal activity
const PATS = [6, 2, 0];          // what's left of its worries after each pat
const CORNER = 0.72;             // where it sits, from the friend's middle (0) to its side (1)

// The friend's top right corner, as it was last drawn.
const corner = o => topAt(o, CORNER) || { x: o.x + o.shape.bw * CORNER / 2 * o.s, y: o.bbox?.t ?? o.y };

export async function perch([g, gO]) {
  const me = g.me, o = gO.me, p = me.pose, s = me.s;
  standHere(me); standHere(o);
  if (!me.anchor || !o.anchor) return;
  worriesOf(me);
  // Over to its right side, whichever way round it has to go.
  await travelTo(beside(o, 1), g);
  if (!sameSurface(me, o)) return;
  o.pose.eyes = 'right';
  p.eyes = 'up';
  await wait(350, g);
  // Up it hops and sits down. (Up there it's on its way, but to nowhere of its own.)
  me.anchor = null; me.moving = true; me.dest = null;
  holding(me, o);
  let done = false, riding = Promise.resolve();
  try {
    await hopTo(() => corner(o), g);
    setShape(me, 'normal', 'front');
    riding = (async () => { while (!done) { const q = corner(o); me.x = q.x; me.y = q.y; await tick(g); } })();
    riding.catch(() => {});
    p.sit = true;
    pulse(o, 'squash');
    o.pose.eyes = 'up';
    await wait(500, g);
    for (const e of ['right', 'left', 'center']) { p.eyes = e; await wait(300, g); }
    o.pose.eyes = 'center';
    p.eyes = 'down';
    await wait(350, g);
    await fret(g, undefined, { first: 360, last: 120 });
    p.eyes = 'wide';
    // There, there.
    o.pose.eyes = 'up';
    await wait(450, gO);
    for (const left of PATS) {
      o.pose.armR = 'up';
      await wait(150, gO);
      pulse(me, 'squash');
      fx.star(me.x - 4 * s, me.y - 13 * s, 360);
      p.variant = null; p.eyes = 'closed';
      const from = count(me);
      for (let k = 1; k <= 3; k++) { setCount(me, Math.round(lerp(from, left, k / 3)), { quiet: true }); await wait(60, g); }
      o.pose.armR = 'side';
      await wait(240, gO);
    }
    relieved(me);
    o.pose.eyes = 'closed';
    fx.heart(me.x, me.y - 16 * s, s);
    await wait(1500, g);
    relieved(me, false);
    o.pose.eyes = 'center'; p.eyes = 'center';
    p.sit = false;
    done = true;
    if (!o.anchor) { await fallDown(g); return; }
    // And down again beside it.
    await travelTo(beside(o, 1), g, 'hop');
    turnTo(me, Math.sign(o.x - me.x) || -1);
    await wait(500, g);
    setShape(me, 'normal', 'front');
  } finally {
    done = true;
    Object.assign(p, { variant: null, eyes: 'center', sit: false });
    Object.assign(o.pose, { armR: 'side', eyes: 'center' });
    if (count(me) > 1) setCount(me, 1, { quiet: true });
    me.worries.sign = null;
    if (me.anchor) me.moving = false;
  }
}

export default {
  label: 'Sits on friend',
  size: [null, 'medium'],
  partners: ['clawd', 'mail', 'bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.perchedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (friend && hooks.playWith?.(me, [friend], perch)) { me.perchedAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
