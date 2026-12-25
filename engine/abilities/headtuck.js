// Sleeping with its head tucked in, like a duck on the water (the rubber duck): it turns side-on,
// turns its head round and tucks its bill into the feathers on its back (its side view's look
// "tucked"), shuts its eyes and floats asleep, rocking slowly as if on gentle water. Waking, it
// lifts its head, turns to you and gives a little squeak (see squeak.js).

import { wait, chance } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { squeeze } from './squeak.js';

const ROCK = 0.035;              // how far it rocks each way while it floats asleep (radians)

export default {
  label: 'Tucks its head in to sleep',
  sleep: {
    // Its z's rise from its tucked-in head.
    zeds: me => {
      const head = me.design.body.side?.variants?.tucked?.head, at = head ? [(head.cols[0] + head.cols[1]) / 2, head.top] : [8, 3];
      const p = pointOf(me, at);
      return { x: p.x + me.face * 2 * me.s, y: p.y - 2 * me.s };
    },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'side', 'side', me.view === 'side' ? me.face : chance(0.5) ? 1 : -1);
      await wait(300, g);
      if (me.design.body.side?.variants?.tucked) p.variant = 'tucked';
      me.rotAround = 'feet';
      await wait(300, g);
    },
    // Rocking slowly, as if floating, and bobbing with it.
    sleeping(me, now) {
      me.rot = ROCK * Math.sin(now / 1500);
      me.bob = Math.round((0.5 + 0.5 * Math.sin(now / 1500 + 1)) * 0.6 * me.s);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.rot = 0;
      if (p.variant === 'tucked') p.variant = null;
      await wait(250, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
      await squeeze(g, 0.5);
    },
  },
};
