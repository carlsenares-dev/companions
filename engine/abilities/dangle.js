// Hanging around: now and then it flies up under something close by as a bat (hang.js) and hangs
// there upside down for a while, swinging gently, looking about, wrapping itself in its wings for
// a moment and peeking out again; then it lets go and flutters back to where it was.

import { clockNow } from '../clock.js';
import { rand, animate, wait } from '../core.js';
import { spotPoint } from '../companion.js';
import { roostNear, flyUp, flyDown, hanging } from './roost.js';

// It swings: a little push, then a slow swing that dies down.
const swing = (me, ms, g, push = 0.16) => {
  const t0 = clockNow();
  return animate(ms, g, () => { if (hanging(me)) { const t = (clockNow() - t0) / 1000; me.rot = Math.PI + push * Math.exp(-t * 0.5) * Math.sin(t * 2.4); } });
};

export default {
  label: 'Upside down',
  size: 'medium',
  hangs: true,                                  // (the gallery gives it something to hang from)
  async idle(g) {
    const me = g.me, s = me.s, back = me.anchor && { ...me.anchor };
    const spot = back && roostNear(me, 140 * s);
    if (!spot) return;
    await flyUp(g, spot);
    if (!hanging(me)) return;
    const p = me.pose;
    await swing(me, 1800, g);
    for (const e of ['left', 'right', 'center']) { p.eyes = e; await swing(me, rand(450, 750), g, 0.04); }
    // Wrapped up snug for a moment, then out again with a wiggle.
    p.variant = 'wrap'; p.eyes = 'closed';
    await wait(1300, g);
    p.variant = null; p.eyes = 'center';
    await swing(me, 1400, g, 0.12);
    await flyDown(g, back && spotPoint(me, back) ? back : null);
  },
};
