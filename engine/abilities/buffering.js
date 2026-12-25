// Sleeping, buffering (Lag): it sits down, its picture goes to coarse squares, its eyes shut and the
// loading ring comes on over its head, turning slowly, stopping, and going on again. No z's for a
// while, then the three it was behind with, all at once. Waking, the ring hurries round, and the
// picture gets sharp again.

import { clockNow, later } from '../clock.js';
import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stick, unstick, upToDate } from './lagparts.js';

const BATCH = 5200;              // ms from one lot of z's to the next
const SLOW = 0.32;               // how fast the ring turns while it sleeps
const naps = new WeakMap();      // companion -> { ring, next }

// Down on the ground, its legs folded away under it.
function settle(me) {
  me.pose.legs = 'none';
  me.shape = { ...me.shapes.normal, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

export default {
  label: 'Sleeps buffering',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(260, g);
      p.eyes = 'closed';
      p.variant = 'half';
      settle(me);
      await wait(420, g);
      const ring = stick(me);
      naps.set(me, { ring, next: clockNow() + 1600 });
      ring.pace = SLOW;
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      nap.ring.pace = now % 4300 < 700 ? 0 : SLOW;           // it hangs, and goes on
      if (now < nap.next) return;
      nap.next = now + BATCH;
      for (let i = 0; i < 3; i++) later(() => { if (me.sleeping) fx.zed(me.x + (7 + 2 * i) * me.s, me.y - (10 + 2 * i) * me.s, me.s); }, i * 170);
    },
    zeds: () => false,
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      if (nap) nap.ring.pace = 2.5;
      await wait(450, g);
      p.eyes = 'center';
      await unstick(g, nap?.ring, 160);
      if (nap) props.delete(nap.ring);
      p.legs = 'stand';
      setShape(me, 'normal', 'front');
      upToDate(me);
      await wait(200, g);
    },
  },
};
