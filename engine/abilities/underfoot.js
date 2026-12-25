// Sleeping under someone (Dusk): when a friend stands about on the same ground, it slinks over to
// their feet, lies down flat and shuts its eyes, and to look at it's just their shadow. If they walk
// off, two eyes open, look after them, and shut again. With nobody near it lies down where it is.

import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { cast } from '../companion.js';
import { travelTo } from '../travel.js';
import { standHere } from '../acts.js';
import { free, sameSurface } from './company.js';
import { underneath, lieFlat, getUp } from './mimic.js';

const NEAR = 90;                 // how far it goes for one, its pixels
const naps = new WeakMap();      // companion -> { peek }: until when it looks after somebody who left

export default {
  label: 'Sleeps under someone',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      const friend = me.anchor && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s)
        .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      me.pose.eyes = 'center';
      if (friend) await travelTo(underneath(friend), g, 'walk');
      await lieFlat(g);
      await wait(350, g);
      if (friend && Math.abs(friend.x - me.x) < 8 * me.s) me.beneath = friend;   // (so neither of them steps aside: apart.js)
      naps.set(me, { peek: 0 });
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      if (me.beneath && Math.abs(me.beneath.x - me.x) > 14 * me.s) { me.beneath = null; nap.peek = now + 1800; }   // hey
      me.pose.eyes = now < nap.peek ? 'center' : 'sleep';
    },
    zeds: me => (clockNow() < (naps.get(me)?.peek || 0) ? false : { x: me.x + 10 * me.s, y: me.y - 5 * me.s }),
    async wakeUp(g) {
      naps.delete(g.me);
      g.me.pose.eyes = 'closed';
      await getUp(g);
    },
  },
};
