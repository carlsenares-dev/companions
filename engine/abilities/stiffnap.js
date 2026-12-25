// Asleep standing up, being too stiff for anything else: his eyes fall shut and the paper slip flutters
// up with every breath out and sinks again. Slowly he starts to lean, a little further with every
// breath, and just before he'd fall he's bolt upright again, still fast asleep.
//
// It needs the looks "lift1" and "lift2" (the slip lifting).

import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { quiver, tok } from './stiffhop.js';
import { turnTo } from './jump.js';

const BREATH = 1800;                 // ms, in and out
const LEANS = 3;                     // breaths till he has leaned as far as he can
const FAR = 0.24;                    // how far that is (radians)
const BACK = 420;                    // ms to swing upright again

export default {
  label: 'Sleeps standing up',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      turnTo(me, 0);
      Object.assign(p, { armL: 'side', armR: 'side' });
      for (const ms of [380, 260]) { p.eyes = 'closed'; await wait(ms, g); p.eyes = 'center'; await wait(180, g); }
      p.eyes = 'closed';
      me.napFrom = clockNow();
      await wait(300, g);
    },
    sleeping(me, now) {
      const p = me.pose, t = now - (me.napFrom ?? now), out = (t % BREATH) / BREATH;
      p.breath = false;
      p.variant = out < 0.5 ? null : out < 0.6 || out > 0.88 ? 'lift1' : 'lift2';
      const round = LEANS * BREATH, k = t % round, dir = Math.floor(t / round) % 2 ? -1 : 1;
      me.rotAround = 'feet';
      if (t > round && k < BACK) {                                    // back upright, with a wobble
        const u = k / BACK;
        me.rot = -dir * FAR * Math.cos(u * Math.PI * 3) * (1 - u) ** 2;
      } else me.rot = dir * FAR * (Math.max(0, k - BACK) / (round - BACK)) ** 2;
    },
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - 19 * me.s }),
    async wakeUp(g) {
      const me = g.me;
      me.pose.variant = null;
      me.rot = 0;
      tok(me, 3);
      await quiver(g, 0.08, 420);
      setShape(me, 'normal', 'front');
    },
  },
};
