// Write-protected (Clack), the way it sleeps: the little tab in its corner slides over, so nobody can write on it
// now, and its eyes close. As it breathes in, its shutter opens, click by click, and as it breathes out, it
// falls shut: clack. The clack very nearly wakes it.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { shutter, mouthOf } from './diskparts.js';

const BREATH = 4200, IN = [500, 1150, 1800], OUT = 2500;      // ms: a breath, when its shutter opens another bit, and when it falls shut
const naps = new WeakMap();                                   // companion -> { t0, n }

export default {
  label: 'Sleeps write-protected',
  sleep: {
    zeds: () => false,                       // its own, with every clack
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'up'; await wait(420, g);
      // The tab, up in its corner.
      p.swap = { t: 'H' };
      const x = me.x - 6 * me.s, y = me.y - 14 * me.s;
      fx.star(x, y, 300);
      await wait(420, g);
      p.eyes = 'closed'; await wait(700, g);
    },
    sleeping(me, now) {
      const nap = naps.get(me) ?? { t0: now, n: 0 };
      naps.set(me, nap);
      me.pose.breath = false;
      const t = (now - nap.t0) % BREATH, n = t >= OUT ? 0 : IN.filter(at => t >= at).length;
      if (n === nap.n) return;
      if (!n) { const q = mouthOf(me); fx.zed(q.x + 9 * me.s, q.y - 13 * me.s, me.s); me.pose.eyes = 'sleep'; }
      nap.n = n;
      shutter(me, n);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      naps.delete(me);
      shutter(me, 3); await wait(140, g);
      shutter(me, 0); p.eyes = 'wide'; await wait(420, g);
      p.swap = null;
      fx.star(me.x - 6 * me.s, me.y - 14 * me.s, 300);
      p.eyes = 'center'; await wait(250, g);
    },
    cutShort(me) { naps.delete(me); shutter(me, 0); me.pose.swap = null; },
  },
};
