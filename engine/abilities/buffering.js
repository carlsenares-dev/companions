// Sleeping, buffering (Lag): it sits down, its picture goes to coarse squares, its eyes shut and the
// loading ring comes on over its head, turning slowly, stopping, and going on again. No z's for a
// while, then the three it was behind with, all at once. Waking, the ring hurries round, and the
// picture gets sharp again.

import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import * as fx from '../particles.js';
import { TURN, stick, unstick, upToDate } from './lagparts.js';

const BATCH = 5200;              // ms from one lot of z's to the next
const SLOW = 0.32;               // how fast the ring turns while it sleeps
const EVERY = 4300, HANGS = 700; // ms from one time it hangs to the next, and how long it does
const naps = new WeakMap();      // companion -> { ring, next }

// How many dots the ring goes on by until a time: it hangs, and goes on.
const dots = now => (Math.floor(now / EVERY) * (EVERY - HANGS) + Math.max(0, now % EVERY - HANGS)) * SLOW / TURN;

// Down on the ground, its legs folded away under it.
function settle(me) {
  me.pose.legs = 'none';
  me.shape = { ...me.shapes.normal, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

export default {
  label: 'Loading nap',
  sleep: {
    cutShort(me) { naps.delete(me); },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(260, g);
      p.eyes = 'closed';
      p.variant = 'half';
      settle(me);
      await wait(420, g);
      const ring = stick(g);
      naps.set(me, { g, ring, next: clockNow() + 1600 });
      ring.by = dots;
      changesBy(ring, ring.at);
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap || now < nap.next) return;
      nap.next = now + BATCH;
      for (let i = 0; i < 3; i++) laterIn(nap.g, () => { if (me.sleeping) fx.zed(me.x + (7 + 2 * i) * me.s, me.y - (10 + 2 * i) * me.s, me.s); }, i * 170);
    },
    zeds: () => false,
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      if (nap) Object.assign(nap.ring, { by: null, pace: 2.5 });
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
