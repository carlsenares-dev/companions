// How a mug of coffee sleeps (Mocha): its steam thins out and stops, its lids come down, and it stands
// there quietly, one faint wisp rising with every breath out. Waking, the steam comes back all at
// once. (The design's looks "thin" and "still": mugparts.js.)

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { billow, brim, puffs } from './mugparts.js';

const BREATH = 3600;                 // ms from one breath out to the next
const lastBreath = new WeakMap();

export default {
  label: 'Its steam stops',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      p.variant = 'thin';
      await wait(900, g);
      p.variant = 'still';
      puffs(me, 1, { spread: 0, rise: 5 });
      await wait(500, g);
    },
    sleeping(me, now) {
      const n = Math.floor(now / BREATH);
      if (lastBreath.get(me) === n) return;
      lastBreath.set(me, n);
      puffs(me, 1, { spread: 1, rise: 5 });
    },
    zeds: me => ({ x: me.x + 4 * me.s, y: brim(me).y - 4 * me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      p.variant = 'thin';
      await wait(350, g);
      p.variant = null;
      puffs(me, 5, { spread: 5 });
      await animate(700, g, () => billow(me));
      p.variant = null;
    },
  },
};
