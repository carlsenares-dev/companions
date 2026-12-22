// Going to roost (the hut's sleep): it scratches its place smooth, sits down on its folded legs like
// a hen and wiggles itself comfortable. The light in its window burns down to an ember that glows
// with its slow breath, and its z's come out of the chimney. Waking, the fire is stirred: the window
// flares up, and it gets up on its feet.

import { clockNow } from '../clock.js';
import { wait, hash, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { settle, getUp, wiggle, puff, patterFeet, chimneyOf, LIGHT } from './hutparts.js';

// The light while this run goes on (woken up in the middle, by a hand, it's lit again at once), and
// flickering between two levels.
const lit = (g, level) => () => (isCurrent(g) ? level() : null);
const between = (g, a, b, share) => lit(g, () => (hash(Math.floor(clockNow() / 80), 23, 5) < share ? a : b));

export default {
  label: 'Goes to roost',
  sleep: {
    zeds: me => { const q = chimneyOf(me); return { x: q.x + 2 * me.s, y: q.y - 4 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      p.sit = false;                                            // up on its feet first, even on an edge
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await patterFeet(g, 560, 110);
      await settle(g, 620);
      await wiggle(g, 700, 0.05);
      p.swap = between(g, LIGHT.low, null, 0.6);
      await wait(700, g);
      p.swap = between(g, LIGHT.ember, LIGHT.low, 0.6);
      await wait(700, g);
      p.swap = lit(g, () => (Math.sin(clockNow() / 1100) > 0.2 ? LIGHT.ember : LIGHT.out));
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      try {
        p.swap = between(g, LIGHT.low, LIGHT.ember, 0.5);
        await wait(420, g);
        p.swap = LIGHT.flare;
        p.eyes = 'wide';
        puff(me, { n: 8, power: 1.6 });
        const q = chimneyOf(me);
        fx.star(q.x, q.y, 380);
        await wait(380, g);
        p.swap = null;
        await getUp(g);
      } finally { p.swap = null; }
      await wait(160, g);
    },
  },
};
