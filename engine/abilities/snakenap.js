// Her snakes fall asleep one by one (Medusa's nap). She dozes off where she is, and her snakes nod
// off one after another, each head drooping onto her hair with its eye shut (her looks "nap1",
// "nap2", ... each with one more asleep). Now and then one of them wakes, looks about, and dozes
// off again ("peek0", "peek1", ...). When she wakes, they're all up at once.

import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { setShape, pulse } from '../companion.js';

const NOD = 300;                 // between one snake nodding off and the next, ms
const EVERY = 7000;              // a snake wakes and looks about once in this long, ms
const PEEK = 1500;               // ... for this long

// Her looks with her snakes asleep, in order (nap1, nap2, ...), and those with one awake.
const looks = (me, name) => Object.keys(me.design.body.variants || {}).filter(k => k.startsWith(name) && /^\d+$/.test(k.slice(name.length)))
  .sort((a, b) => Number(a.slice(name.length)) - Number(b.slice(name.length)));

export default {
  label: 'Naps as her snakes nod off one by one',
  sleep: {
    // Her z's rise from over her head.
    zeds: me => ({ x: me.x + 3 * me.s, y: (me.bbox ? me.bbox.t : me.y - 15 * me.s) + 3 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      me.rot = 0;                                           // (from leaning on a wall: upright)
      Object.assign(p, { armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(400, g);
      for (const name of looks(me, 'nap')) { p.variant = name; await wait(NOD, g); }
      me.napAt = clockNow();
    },
    // One snake wakes now and then, looks about, and nods off again.
    sleeping(me, now) {
      const naps = looks(me, 'nap'), peeks = looks(me, 'peek'), t = now - (me.napAt ?? now);
      if (!naps.length) return;
      const k = t % EVERY, i = Math.floor(t / EVERY);
      me.pose.variant = peeks.length && k > EVERY - PEEK ? peeks[i % peeks.length] : naps[naps.length - 1];
    },
    async wakeUp(g) {
      const me = g.me;
      me.pose.variant = null;
      me.napAt = null;
      pulse(me, 'stretch');
      await wait(250, g);
    },
  },
};
