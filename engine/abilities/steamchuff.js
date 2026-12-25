// Short steps like a little steam engine: the linkage works and exhaust chuffs in time.
import { clockNow } from '../clock.js';
import { tick } from '../core.js';
import { bobWalk } from './patter.js';
import { crank, exhaust } from './steamparts.js';

export default {
  label: 'Chuffs along',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();
    const me = g.me;
    let done = false, next = 0;
    const walk = bobWalk(ledge, toX, g, opts, 0.45).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        crank(me, me.pose.stride * 2);
        if (clockNow() >= next) { next = clockNow() + 380; exhaust(me, 2); }
      }
      return await walk;
    } finally { me.pose.variant = null; me.bob = 0; }
  },
};
