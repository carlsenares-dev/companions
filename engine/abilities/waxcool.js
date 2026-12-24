// Cooling down (Lull), the way it sleeps: click, its light goes out, and it all slows down. The small blobs sink
// first, then the big one with its face on it, and settles on the heap at the bottom, eyes shut. With every
// breath it swells a little. Now and then a dream comes loose: a small blob gets up, thinks better of it halfway
// and sinks back. Waking, the light flickers on, and it floats up yawning.

import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { takeWax, giveBack, drifting, glassPoint, lightDown, lightUp } from './waxwork.js';
import { MID } from './waxblobs.js';

const BREATH = 3600, DREAM = 9000;       // ms for a breath, and from one dream to the next
const naps = new WeakMap();              // companion -> { q, dark, t0 }

const heap = t0 => (b, i, now) => {
  const t = now - t0, breath = Math.sin(t / BREATH * Math.PI * 2);
  if (i === 0) return { x: MID, y: 12.6 - 0.3 * breath, r: 3.1 + 0.3 * breath, w: 1.4 };
  if (i === 1) return { x: MID, y: 16, r: 2.2, w: 2.3 };
  if (i === 4) {                          // the dream
    const u = (t % DREAM) / DREAM, up = u > 0.55 && u < 0.95 ? Math.sin((u - 0.55) / 0.4 * Math.PI) : 0;
    return { x: MID + 3.4 - 2.4 * up + 0.4 * Math.sin(t / 700), y: 14 - 9.6 * up, r: 1.25 };
  }
  return { x: i === 2 ? MID - 4 : MID + 4, y: 14.2, r: 1.6 };
};

export default {
  label: 'Cools down',
  sleep: {
    zeds: me => glassPoint(me, MID + 5, 0),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      const q = takeWax(g, { ms: 1100, mouth: 'oh' }), dark = lightDown(me);
      naps.set(me, { q, dark, t0: clockNow() });
      p.eyes = 'closed';
      await wait(500, g);
      p.eyes = 'center'; q.mouth = 'flat';
      dark.level = 0.5; await wait(90, g);
      dark.level = 0.2; await wait(120, g);
      dark.level = 1;
      q.aim = heap(clockNow());
      await wait(900, g);
      p.eyes = 'closed'; q.mouth = 'smile';
      await wait(1700, g);
      p.legs = 'none';
      setShape(me, 'lie', 'front');
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      p.legs = 'stand';
      setShape(me, 'normal', 'front');
      if (!nap) return;
      const { q, dark } = nap;
      for (const [level, ms] of [[0.3, 80], [1, 160], [0.2, 90], [0.7, 110]]) { dark.level = level; await wait(ms, g); }
      p.eyes = 'closed'; q.mouth = 'oh'; q.ms = 500; q.aim = b => b;
      await animate(700, g, t => { dark.level = lerp(0.7, 0, t); });
      lightUp(me, dark);
      p.eyes = 'center';
      await drifting(g, q, 700);
    },
    cutShort(me) { const nap = naps.get(me); naps.delete(me); if (nap) { lightUp(me, nap.dark); giveBack(nap.q); } },
  },
};
