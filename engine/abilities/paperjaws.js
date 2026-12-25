// Fighting as a paper fortune teller (Origami): it comes undone, folds its four corners in and is a
// pair of snapping paper jaws. It goes at the pest side-on, clack, clack, clack, each snap a step
// closer, and the last one gets it: a good chew, first one way and then the other, and out it flies.
// Then it folds itself back into what it was.

import { wait, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { shapeOf, foldTeller, backFromTeller, paperOf } from './folding.js';
import { shove } from './weapons.js';
import { knockFlying } from './knockback.js';

const SNAPS = 3;
const JAWS = 7;                  // how far in front of its middle its jaws close, its pixels

const clack = (me, side) => fx.burst(me.x + side * JAWS * me.s, me.y - 6 * me.s, me.s, ['#FFFFFF', paperOf(me)[0]], 4, 7, 0, 200);

export default {
  label: 'Snaps at pests as a paper fortune teller',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, side = Math.sign(mite.x - me.x) || 1, was = shapeOf(me);
    const open = { x: 9 * s + (mite.foe ? 3 : 0) * s };          // how far off it the jaws stop
    try {
      p.eyes = side > 0 ? 'right' : 'left';
      await foldTeller(g, 'snap', { ms: mite.foe ? 60 : 100 });
      setShape(me, 'normal', 'side', side);
      snapShape(me);
      await wait(120, g);
      if (!mite.foe) await miteTo(g, mite, me.x + side * 22 * s, 260);
      for (let k = 0; k < SNAPS; k++) {
        // Wide open, a spring forward, and shut.
        const last = k === SNAPS - 1, left = SNAPS - k, from = me.x;
        p.variant = 'gape';
        await wait(last ? 170 : 90, g);
        await shove(g, () => from + (mite.x - side * open.x - from) / left, 130, easeOut, t => { me.jump = 4 * 2.5 * s * t * (1 - t); });
        me.jump = 0;
        p.variant = 'snap';
        clack(me, side);
        if (!last) await wait(110, g);
      }
      // Got it: a chew this way and that, and out it goes.
      mite.hit = 1;
      if (!mite.foe) {
        mite.ledge = null;
        for (let k = 0; k < 4; k++) {
          mite.x = me.x + side * JAWS * s; mite.y = me.y - (k % 2 ? 7.5 : 3.5) * s;
          p.variant = k % 2 ? 'gape' : 'snap';
          me.rot = side * (k % 2 ? -0.1 : 0.06);
          clack(me, side);
          await wait(110, g);
        }
        mite.y = me.y;
      }
      me.rot = 0;
      p.variant = 'gape';
      await knockFlying(g, mite, side, { far: 16, high: 9, ms: 520 });
      p.variant = 'snap';
      await wait(180, g);
      await backFromTeller(g, was, { ms: mite.foe ? 55 : 90 });
    } finally {
      Object.assign(me, { jump: 0, rot: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
