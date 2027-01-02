// Sleeping (Almost): it sits down on its belly, shuts its eyes, and its bar fills and empties as it
// breathes. In: up it goes, slower and slower, to 99 %, where the breath catches, as in every good snore.
// And out: down it runs in one go, and a z comes with it.

import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { endDrawing } from './temporary.js';
import { filled } from './percent.js';

const IN = 2700, HELD = 1000, OUT = 900, REST = 500;      // a breath: ms filling, stuck, emptying, and empty
const LOW = 22;                                           // how empty it gets, in percent
const BREATH = IN + HELD + OUT + REST;
const naps = new WeakMap();                               // companion -> { t0, breaths, q }

// How full it is t ms into a breath.
function levelAt(t) {
  if (t < IN) return lerp(LOW, 99, 1 - (1 - t / IN) ** 2.2);
  if (t < IN + HELD) return 99;
  return t < IN + HELD + OUT ? lerp(99, LOW, ((t - IN - HELD) / OUT) ** 1.6) : LOW;
}

export default {
  label: 'Snores to 99%',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, q = { pct: 99, glint: 0 };
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(260, g);
      p.eyes = 'closed'; p.legs = 'none';
      me.shape = { ...me.shapes.normal, leg: 0 };
      me.target = { ...me.shape, view: 'front', face: me.face };
      me.napGear = filled(g, () => q);
      await wait(350, g);
      await animate(900, g, t => { q.pct = lerp(99, LOW, t * t); });
      naps.set(me, { t0: clockNow(), breaths: 0, q });
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const t = now - nap.t0, n = Math.floor(t / BREATH), at = t % BREATH;
      nap.q.pct = levelAt(at);
      me.pose.variant = at > IN && at < IN + HELD ? 'oh' : null;
      if (n >= nap.breaths && at > IN + HELD) {
        nap.breaths = n + 1;
        for (const [i, c] of [8, 10].entries()) fx.zed(me.x + (me.face < 0 ? -c : c) * me.s, me.y - (9 + 3 * i) * me.s, me.s);
      }
    },
    zeds: () => false,
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      p.variant = null; p.eyes = 'center';
      if (nap) { const from = nap.q.pct; await animate(500, g, t => { nap.q.pct = lerp(from, 99, 1 - (1 - t) ** 2); }); }
      endDrawing(me);
      p.legs = 'stand';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
    cutShort(me) { endDrawing(me); naps.delete(me); },
  },
};
