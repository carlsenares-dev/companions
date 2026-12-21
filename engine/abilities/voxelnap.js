// Napping on its sleepy side (Voxel): it yawns, turns round to the face of the cube that has its eyes
// shut (its "sleepy" look) and settles down a little flatter, rising and sinking a row as it
// breathes. Waking, it blinks, turns round to its own face again and wobbles into shape.

import { wait } from '../core.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { squish, wobble } from './bounce.js';
import { spinTo } from './facespin.js';

const FLAT = 1;                  // how far it settles (its squash, in steps)

export default {
  label: 'Naps on its sleepy side',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      // A yawn: a stretch, eyes shut.
      me.pose.eyes = 'closed';
      squish(me, -1);
      await wait(450, g);
      squish(me, 0);
      await spinTo(g, 'sleepy');
      for (let k = 1; k <= FLAT; k++) { squish(me, k); await wait(160, g); }
    },
    sleeping(me, now) { squish(me, Math.sin(now / 1500) > 0.2 ? FLAT - 1 : FLAT); },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 14 * me.s) + 2 * me.s }),
    async wakeUp(g) {
      const me = g.me;
      squish(me, 0);
      await wait(200, g);
      await spinTo(g, null);
      me.pose.eyes = 'closed';
      await wait(120, g);
      me.pose.eyes = 'center';
      fx.star(me.x + 6 * me.s, (me.bbox ? me.bbox.t : me.y - 14 * me.s) + me.s, 400);
      squish(me, 2);
      await wait(60, g);
      await wobble(g, 2);
    },
  },
};
