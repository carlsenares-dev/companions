// Walking in waves (the one from Munch's painting): it has no feet, only a long robe, which runs along in waves with it, and all of
// it sways from side to side like the sky behind it.

import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { walkOn } from '../travel.js';

export default {
  label: 'Wavers along',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile', stayTurned: true }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      p.pace = 2.2;
      while (!done) {
        await tick(g);
        if (done) break;
        const k = (p.stride || 0) * 0.55;
        me.rot = me.face * (0.03 + 0.09 * Math.sin(k)); me.bob = -Math.round((0.5 + 0.5 * Math.sin(k * 2)) * me.s);
      }
      const ok = await walk;
      Object.assign(me, { rot: 0, bob: 0 });
      if (ok && !opts?.stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
      return ok;
    } finally { Object.assign(me, { rot: 0, bob: 0 }); p.pace = 1; }
  },
};
