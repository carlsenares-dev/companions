// Four snores (Matryoshka), the way it sleeps: the big one snores and its lid goes up a bit. Then the one inside
// snores, a smaller one, then the next, a still smaller one, and at last, tiny, Pip. Then it's quiet, and it
// starts again. Waking, it's Pip who's up first and knocks.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { gape } from './lidwalk.js';

const ROUND = 6800;                        // ms from the big one's snore to its next
const SNORES = [[0, 2], [1700, 1.4], [2900, 0.9], [3800, 0.45]];       // when each of them snores, and how big its z is
const naps = new WeakMap();                // companion -> { t0, n: which snore is next, lid }

export default {
  label: 'Snores four times, each one smaller',
  sleep: {
    zeds: () => false,                     // its own
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed'; await wait(420, g);
      p.eyes = 'down'; await wait(520, g);
      for (const n of [1, 0]) { gape(me, n); await wait(170, g); }         // (a yawn, of sorts)
      p.eyes = 'closed'; await wait(600, g);
    },
    sleeping(me, now) {
      const nap = naps.get(me) ?? { t0: now, n: 0, lid: 0 }, s = me.s;
      naps.set(me, nap);
      if (now - nap.t0 >= ROUND) { nap.t0 = now; nap.n = 0; }
      const t = now - nap.t0, next = SNORES[nap.n];
      if (next && t >= next[0]) {
        fx.zed(me.x + (6 - nap.n) * s, me.y - (nap.n ? 11 : 19) * s, s * next[1]);
        nap.n++;
      }
      // The big one's lid goes up with its own snore; the others only make it jump a little.
      const lid = t > 150 && t < 1050 ? (t > 320 && t < 850 ? 2 : 1) : SNORES.some(([at], i) => i > 0 && i < 3 && t >= at && t < at + 160) ? 1 : 0;
      if (lid !== nap.lid) { nap.lid = lid; gape(me, lid); }
      me.pose.breath = false;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      naps.delete(me);
      gape(me, 0);
      p.eyes = 'closed';
      await wait(200, g);
      for (let k = 0; k < 3; k++) { gape(me, 1); await wait(80, g); gape(me, 0); await wait(k === 2 ? 60 : 150, g); }
      p.eyes = 'down'; await wait(420, g);
      p.eyes = 'center';
    },
    cutShort(me) { naps.delete(me); gape(me, 0); },
  },
};
