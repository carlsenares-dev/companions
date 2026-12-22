// Uses if present: no looks, points or letters.
//
// Sleeping flat on its back: it turns side-on and topples back stiffly, all in one piece, crumbs of
// earth flying where it lands. Waking, it rises back up the same stiff way, as if pulled up by its
// shoulders.

import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { crumbs } from './burrow.js';

const FLAT = Math.PI / 2;

// Tilted back by a (0 upright, FLAT lying down), turning around its middle with its lowest
// corner kept on the ground. It faces left, so it tips over clockwise and its head ends up on
// the right.
function tilt(me, a) {
  const { bw, bh, leg } = me.shape, down = bh / 2 + leg;
  me.rot = a;
  me.bob = (down - (bw / 2) * Math.sin(a) - down * Math.cos(a)) * me.s;
}

export default {
  label: 'Lies flat on its back to sleep',
  sleep: {
    // Its z's rise from its head, on the right.
    zeds: me => ({ x: me.x + (me.shape.bh / 2) * me.s, y: me.y - (me.shape.bw + 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me;
      Object.assign(me.pose, { sit: false, armL: 'none' });       // on its back, even on an edge (its far arm is under it)
      setShape(me, 'side', 'side', -1);
      await wait(260, g);
      me.rotAround = 'center';
      await animate(650, g, t => tilt(me, FLAT * t * t));        // falling faster and faster
      for (const end of [-1, 1]) crumbs(me.x + end * (me.shape.bh / 2) * me.s, me.y, me.s, 4, 0.6);
    },
    async wakeUp(g) {
      const me = g.me;
      tilt(me, FLAT);                                             // (sleep() has just reset the bob)
      await wait(300, g);
      await animate(1300, g, t => tilt(me, FLAT * (1 - t * t * (3 - 2 * t))));
      me.rot = 0; me.bob = 0; me.rotAround = 'feet'; me.pose.armL = 'side';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
