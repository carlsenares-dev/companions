// Running low, a little robot's reminder to itself (Beep): when its battery is low (robotparts.js),
// its screen shows an empty battery blinking, it droops a little and gives a sad little beep, and
// off it goes to charge (its nap: chargenap.js) until it's full again, or someone wakes it.

import { wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { sleep } from '../acts.js';
import { say } from '../speech.js';
import { charge, runDown, showCharge, LOW } from './robotparts.js';

export default {
  label: 'Goes to charge when its battery runs low',
  async idle(g) {
    const me = g.me, p = me.pose;
    showCharge(me);
    if (me.idle && charge(me) > LOW) return;
    if (!me.idle) runDown(me, 0.2);                      // asked to (a Show me): low it is
    showCharge(me);
    setShape(me, 'normal', 'front');
    try {
      // Low battery: its screen blinks an empty battery, and it droops.
      await animate(1400, g, t => { p.variant = Math.floor(t * 7) % 2 ? null : 'low'; me.rot = 0.05 * Math.min(1, t * 3); });
      p.variant = 'low';
      pulse(me, 'squash');
      await say(g, 'beep...', 900);
    } finally {
      p.variant = null;
      me.rot = 0;
    }
    // Off to charge, until it's full (or woken).
    const full = () => { if (me.wakeRequest) { me.wakeRequest = false; return true; } return charge(me) >= 1; };
    await sleep(g, full, { minMs: 3000 });
    await wait(200, g);
  },
};
