// Sleeping with one eye open (Kapow): it digs itself in until only its eyes stick out, and one of them sleeps while
// the other keeps watch. After a while they change over.
//
// Its design has the looks "winkl" and "winkr" (the left, the right eye awake however shut the eyes are). The dirt is
// the burrow's (burrow.js).

import { clockNow } from '../clock.js';
import { wait, animate, easeInOut, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { crumbs, moundOf } from './burrow.js';

const WATCH = 3600;                           // how long an eye keeps watch, ms
const deep = me => clamp(1 - 5 / (me.shape.bh + me.shape.leg), 0, 1);   // in the ground up to its stalks

async function dig(g, mound, to, ms) {
  const me = g.me, x0 = me.x, from = me.sink;
  let next = 0;
  try {
    await animate(ms, g, t => {
      me.sink = from + (to - from) * easeInOut(t);
      me.x = x0 + (Math.floor(t * 26) % 2 ? 0.5 : -0.5) * me.s * (1 - t);
      mound.w = (me.shape.bw + 3) * (to ? Math.min(1, t * 1.5) : 1 - t * 0.9);
      const now = clockNow();
      if (now > next) { next = now + 70; crumbs(me.x, me.y, me.s, 2, 0.8); }
    });
  } finally { me.x = x0; }
}
const bury = me => { if (me.burrow) props.delete(me.burrow); me.burrow = null; me.sink = 0; };

export default {
  label: 'Sleeps with one eye open',
  sleep: {
    // The z's come from the eye that's asleep.
    zeds: me => ({ x: me.x + (me.pose.variant === 'winkl' ? 5 : -3) * me.s, y: me.y - 6 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const mound = me.burrow = moundOf(me);
      Object.assign(mound, { rows: 2, crater: true });
      await dig(g, mound, deep(me), 1100);
      p.eyes = 'closed';
      await wait(500, g);
      p.variant = 'winkl';
      await wait(300, g);
    },
    sleeping(me, now) {
      if (me.burrow) { me.burrow.x = me.x; me.burrow.y = me.y; }
      const t = now % (2 * WATCH);            // for a moment, changing over, both are shut
      me.pose.variant = t % WATCH < 280 ? null : t < WATCH ? 'winkl' : 'winkr';
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      p.variant = null;
      p.eyes = 'center';
      await wait(420, g);
      try { if (me.burrow) await dig(g, me.burrow, 0, 520); crumbs(me.x, me.y, me.s, 8); } finally { bury(me); }
      await wait(200, g);
    },
    cutShort(me) { bury(me); if (['winkl', 'winkr'].includes(me.pose.variant)) me.pose.variant = null; },
  },
};
