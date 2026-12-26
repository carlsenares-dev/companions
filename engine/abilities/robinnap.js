// Robin Hood sleeps where nobody would look for him: in his bush. Only the feather on it goes up and down. Now and then a bird sits down
// on it, and when the pointer comes too close, two eyes look who that is.

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import { setShape } from '../companion.js';
import { calm, pointerAt, restingFor, distanceTo } from '../pointer.js';
import { birdVisit } from './birds.js';
import { topAt } from './ontop.js';
import { intoBush, outOfBush, crouches } from './robinparts.js';

const NEAR = 26;                 // how close the pointer may come (his pixels)

export default {
  label: 'Sleeps in a bush',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      await intoBush(g);
      for (const e of ['left', 'right']) { p.eyes = e; await wait(320, g); }
      crouches(me);
      me.birdAt = clockNow() + rand(9000, 30000);
    },
    sleeping(me, now) {
      const p = me.pose, at = calm(now) && pointerAt(), near = at && restingFor(now) < 1500 && distanceTo(me) < NEAR * me.s;
      p.variant = near ? 'bush' : p.breath ? 'puff' : 'hush';
      p.eyes = !near ? 'sleep' : at.x < me.x ? 'left' : 'right';
      if (now < (me.birdAt ?? Infinity)) return;
      me.birdAt = now + rand(60000, 160000);
      birdVisit(me, () => (me.sleeping ? topAt(me, 0.3) : null), { stay: rand(5000, 9000), from: chance(0.5) ? 1 : -1 });
    },
    zeds: me => ({ x: me.x + 3 * me.s, y: me.y - 16 * me.s }),
    wakeUp: outOfBush,
    cutShort(me) { Object.assign(me.pose, { variant: null, sit: false, legs: 'stand' }); },
  },
};
