// Tiptoeing about like a little bandit (the raccoon): side-on, up on its toes, its little hands held up
// in front of it, each step lifted high and set down softly, and now and then a quick look back over
// its shoulder. The engine's side-on walk, bobbing with each step (bobWalk in patter.js).

import { clockNow } from '../clock.js';
import { tick } from '../core.js';
import { bobWalk } from './patter.js';

const PAWS = 1.0;                // its hands held up in front (radians forward from hanging down)
const RISE = 1.1;                // how high it rises on its toes in every step (its pixels)

export default {
  label: 'Tiptoes like a little bandit',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    let done = false, glance = clockNow() + 1400;
    const walk = bobWalk(ledge, toX, g, opts, RISE).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        if (me.view === 'side') p.armR = PAWS;
        // A look back over its shoulder now and then.
        const now = clockNow();
        if (now > glance) { p.eyes = me.face > 0 ? 'left' : 'right'; if (now > glance + 320) { p.eyes = me.face > 0 ? 'right' : 'left'; glance = now + 1800; } }
      }
    } finally { p.armR = 'side'; }
    return walk;
  },
};
