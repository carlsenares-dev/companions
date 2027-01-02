// Nodding off, wherever it happens to be: standing there side-on, its eyes droop shut and it's
// asleep on its feet at once, a bubble swelling at its nose, sagging a little lower with every
// breath. Pop! It's awake again, blinks, and carries on as if nothing happened.

import { clockNow } from '../clock.js';
import { tick, wait, rand, chance } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { snoreBubble, popBubble } from './snooze.js';
import { headTop } from './ontop.js';

const SAG = 0.05;                     // how far it sags forward as it dozes (radians)

export default {
  label: 'Short nap',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    if (me.anchor?.rest !== 'stand' && me.anchor?.rest !== 'sit') return;
    const face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    setShape(me, 'side', 'side', face);
    await wait(300, g);
    try {
      p.eyes = 'closed';
      await wait(500, g);
      me.sleeping = true;                                         // asleep, for the moment (the bubble shows)
      snoreBubble(me);
      me.rotAround = 'feet';
      const t0 = clockNow(), end = t0 + rand(3500, 5500);
      let nextZ = t0 + 900;
      while (clockNow() < end) {
        await tick(g);
        const now = clockNow(), k = Math.min(1, (now - t0) / 2500);
        me.rot = face * SAG * k * (0.8 + 0.2 * Math.sin(now / 420));
        if (now > nextZ) { nextZ = now + 1600; const q = headTop(me); fx.zed(q.x, q.y - me.s, me.s); }
      }
      popBubble(me);
      me.sleeping = false;
      me.rot = 0;
      p.eyes = 'wide';
      await wait(350, g);
      p.blink = true; await wait(140, g); p.blink = false;
      p.eyes = 'center';
      await wait(500, g);
    } finally {
      me.sleeping = false; me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
