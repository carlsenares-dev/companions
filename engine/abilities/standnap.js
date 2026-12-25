// Dozing standing up, as horses do (Pegasus): side-on, he lowers his raised wings and folds them
// flat along his back (his side view's look "fold"), and his head sinks slowly till his nose is low.
// Asleep he breathes, his head nodding a little lower now and then and coming up again, and his tail
// swishes lazily. Waking, he lifts his head, raises his wings back up with a shake, and turns to you.

import { wait, animate, lerp, easeInOut, chance } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { wingsOf, foldUp, feather, REST } from './pegasusflight.js';

const FOLDED = -1.6;             // the wing's turn folded down along his back (the "fold" look's)
const LOW = 0.75;                // how low his head hangs asleep (pose.nod)
const NOSE = [13, 7];            // his muzzle in his side view

// His wings turning from raised (REST) to folded along his back, or back up.
async function wings(g, from, to, ms) {
  const me = g.me, p = me.pose;
  let w = null;
  try {
    w = wingsOf(me);
    p.variant = 'fly';
    w.turn = from; w.lag = 0.1;
    await animate(ms, g, t => { w.turn = lerp(from, to, easeInOut(t)); });
  } finally {
    foldUp(me, w);
  }
}

export default {
  label: 'Dozes standing up',
  sleep: {
    // His z's rise from his muzzle, down low.
    zeds: me => { const at = pointOf(me, NOSE); return { x: at.x + me.face * me.s, y: at.y + 3 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'side', 'side', me.view === 'side' ? me.face : chance(0.5) ? 1 : -1);
      await wait(300, g);
      await wings(g, REST, FOLDED, 520);
      p.variant = 'fold';
      await wait(250, g);
      await animate(1100, g, t => { p.nod = LOW * easeInOut(t); });
    },
    sleeping(me, now) {
      const p = me.pose;
      p.nod = LOW + 0.08 * Math.sin(now / 1700) + (Math.sin(now / 5300) > 0.93 ? 0.12 : 0);   // breathing; now and then his head droops a little lower
      p.tail = 0.18 * Math.sin(now / 1300) * Math.max(0, Math.sin(now / 4100));             // a lazy swish
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      await animate(420, g, t => { p.nod = lerp(LOW, 0, easeInOut(t)); });
      Object.assign(p, { nod: 0, tail: 0 });
      p.variant = null;
      await wings(g, FOLDED, REST, 380);
      // A shake, and a feather comes loose.
      me.rotAround = 'feet';
      await animate(380, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = 0;
      if (chance(0.6)) feather(me);
      await wait(200, g);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
