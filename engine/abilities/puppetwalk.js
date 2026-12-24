// Walking like a puppet on strings (Pinocchio): side-on, and never quite even. With every step he is jerked up a little and
// tips, first back, then forward, and at the end it takes him a moment to hang straight.

import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { walkOn } from '../travel.js';

const JERKS = [[0, 0.07], [1.4, 0.03], [0.5, -0.05], [0, -0.02]];   // in every step: how high (his pixels), how far he tips

export default {
  label: 'Jerks along like a puppet',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile', stayTurned: true }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done || !me.pose.stride) continue;
        const [up, tip] = JERKS[Math.floor(me.pose.stride / Math.PI * 4) % 4];
        me.bob = -Math.round(up * me.s); me.rot = me.face * tip;
      }
      const ok = await walk;
      me.bob = 0;
      if (ok) for (const a of [0.07, -0.05, 0.03]) { me.rot = me.face * a; await wait(70, g); }
      me.rot = 0;
      if (ok && !opts?.stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
      return ok;
    } finally { me.bob = 0; me.rot = 0; }
  },
};
