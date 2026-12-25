// Uses if present: side look "bite" (its jaw open, at its own size: the jaw may drop below).
//
// Biting: it scurries side-on up to the pest, then snaps at it twice, darting in with its jaw open
// and back, and the second bite finishes it. Without the look it darts in just the same.

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { closeIn, restingX } from './anybody.js';

const BITE = ['#FFFFFF', '#E9E2D8'];   // and a bit of the pest's own color
const DART = 2;      // how far it darts in to bite (its pixels)

// Its jaw open (the side look "bite", drawn at its own size) or shut.
function jaw(me, open) {
  const art = open && me.design.body.side?.variants?.bite?.art;
  me.pose.variant = art ? 'bite' : null;
  me.shape = art ? { bw: art[0].length, bh: art.length, leg: me.shapes.side.leg } : { ...me.shapes.side };
  me.target = { ...me.shape, view: 'side', face: me.face };
}

export default {
  label: 'Bites',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    // Up to it, its snout just short of it, as the pest comes too.
    const reach = (me.shapes.side.bw / 2 + 3 + DART) * s, x = restingX(me, base, (me.x + mite.x) / 2);
    miteTo(g, mite, x + dir * reach, 500).catch(() => {});
    me.moving = true;
    if (geo) {
      me.hurry = true;                                             // it scurries
      try { await closeIn(g, base, x); }
      finally { me.hurry = false; }
    }
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    const x0 = me.x;
    for (let k = 0; k < 2 && mite.alive; k++) {
      jaw(me, true);
      await animate(80, g, t => { me.x = x0 + dir * DART * s * t; });
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, [...BITE, mite.colors[0]], 5, 6, 20, 260);
      await wait(90, g);
      jaw(me, false);
      await animate(130, g, t => { me.x = x0 + dir * DART * s * (1 - t); });
      mite.hit = 0;
      if (k === 1) killMite(mite);
      else { await miteTo(g, mite, mite.x + dir * s, 120); await wait(140, g); }
    }
    me.moving = false;
    const at = base?.geom();
    if (at && me.anchor) me.anchor = { ...me.anchor, dx: me.x - at.x1 };        // it stays where it fought
    await wait(220, g);
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
