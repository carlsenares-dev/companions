// Sleeping as a busy pointer (Cursor): it turns into the hourglass, the sand runs down from the top
// bulb (its looks "hourglass1" to "hourglass3"), and when it's all down the hourglass turns over
// and it runs again, z's rising off its top. Waking, it's the arrow again: "Ready!".

import { clockNow } from '../clock.js';
import { wait, easeInOut } from '../core.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { become, asArrow } from './cursorshapes.js';

const SAND = 1300;               // ms each look of the sand shows
const TURN = 500;                // ms the hourglass takes to turn over

export default {
  label: 'Busy (an hourglass)',
  sleep: {
    zeds: me => ({ x: me.x + 3 * me.s, y: me.y - 17 * me.s }),
    async fallAsleep(g) {
      const me = g.me;
      fx.puff(me.x, me.y - 8 * me.s, me.s);
      become(me, 'hourglass1');
      me.rotAround = 'center';
      me.sleepSince = clockNow();
      await wait(200, g);
    },
    // The sand runs down, then it turns over (turned half round, its full bottom is a full top).
    sleeping(me, now) {
      const t = (now - (me.sleepSince ?? now)) % (3 * SAND + TURN), k = Math.min(2, Math.floor(t / SAND));
      if (t < 3 * SAND) { me.pose.variant = 'hourglass' + (k + 1); me.rot = 0; }
      else me.rot = Math.PI * easeInOut((t - 3 * SAND) / TURN);
    },
    async wakeUp(g) {
      const me = g.me;
      me.rot = 0; me.rotAround = 'feet';
      fx.puff(me.x, me.y - 8 * me.s, me.s);
      asArrow(me);
      await wait(150, g);
      await say(g, 'Ready!', 900);
    },
  },
};
