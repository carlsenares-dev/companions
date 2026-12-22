// Uses if present: no looks, points or letters.
//
// Sleeping flat on its back: it turns side-on and topples back stiffly, all in one piece, crumbs of
// earth flying where it lands. Waking, it rises back up the same stiff way, as if pulled up by its
// shoulders. A long one (a dachshund) would stand on its tail that way: it flips over in a little hop
// instead and lies with its legs in the air.

import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { crumbs } from './burrow.js';

const FLAT = Math.PI / 2;
// Clearly wider than tall, seen from the side: it lies as it stands, so its back is on top.
const isLong = me => { const { bw, bh, leg } = me.shapes.side; return bw > 1.3 * (bh + leg); };
// How high its middle goes, its pixels, when a long one flips over: half its length, less what it's up already.
const flipHeight = me => Math.max(4, (me.shape.bw - me.shape.bh) / 2);

// Tilted back by a (0 upright, FLAT lying down, twice that on its back), turning around its middle
// with its lowest corner kept on the ground. It faces left, so it tips over clockwise and its head
// ends up on the right.
function tilt(me, a) {
  const { bw, bh, leg } = me.shape, down = bh / 2 + leg;
  me.rot = a;
  me.bob = (down - (bw / 2) * Math.sin(a) - down * Math.cos(a)) * me.s;
}
// A long one's flip, from upright (k 0) to on its back (k 1), high enough in the middle to turn in the air.
function flip(me, k) {
  const { leg } = me.shape;
  me.rot = 2 * FLAT * k;
  me.bob = leg * me.s * k;                                        // (on its back its legs are up: it lies that much lower)
  me.jump = 4 * (flipHeight(me) + leg) * me.s * k * (1 - k);
}

export default {
  label: 'Sleeps on its back',
  sleep: {
    // Its z's rise from its head, on the right.
    zeds: me => (isLong(me) ? { x: me.x + (me.shape.bw * 0.35) * me.s, y: me.y - (me.shape.bh + 1) * me.s }
      : { x: me.x + (me.shape.bh / 2) * me.s, y: me.y - (me.shape.bw + 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me;
      Object.assign(me.pose, { sit: false, armL: 'none' });       // on its back, even on an edge (its far arm is under it)
      setShape(me, 'side', 'side', -1);
      await wait(260, g);
      me.rotAround = 'center';
      if (isLong(me)) { await animate(520, g, t => flip(me, t)); me.jump = 0; }
      else await animate(650, g, t => tilt(me, FLAT * t * t));   // falling faster and faster
      const half = (isLong(me) ? me.shape.bw : me.shape.bh) / 2;
      for (const end of [-1, 1]) crumbs(me.x + end * half * me.s, me.y, me.s, 4, 0.6);
    },
    async wakeUp(g) {
      const me = g.me;
      const long = isLong(me);
      if (long) flip(me, 1); else tilt(me, FLAT);                 // (sleep() has just reset the bob)
      await wait(300, g);
      if (long) await animate(520, g, t => flip(me, 1 - t));
      else await animate(1300, g, t => tilt(me, FLAT * (1 - t * t * (3 - 2 * t))));
      me.rot = 0; me.bob = 0; me.jump = 0; me.rotAround = 'feet'; me.pose.armL = 'side';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
