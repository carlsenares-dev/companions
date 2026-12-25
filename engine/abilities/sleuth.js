// Walking like Sherlock Holmes on a case: side-on, bent over a little, on the tips of his toes, his lens before him over the
// ground. At the end he comes up again.

import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { walkOn } from '../travel.js';
import { EMPTY } from './weapons.js';

const BENT = 0.11;               // how far he bends over (radians)

export default {
  label: 'Walks along with his lens',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile', stayTurned: true }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        const k = Math.sin(p.stride || 0);
        me.bob = -Math.round(Math.abs(k) * 0.8 * me.s); me.rot = me.face * (BENT + 0.02 * k); p.eyes = 'down';
        if (p.grip !== EMPTY) { p.armR = 1.1 + 0.08 * k; p.wrist = 0.5 + 0.1 * k; }        // (the glass over the ground)
      }
      const ok = await walk;
      Object.assign(me, { bob: 0, rot: 0 });
      Object.assign(p, { armR: 'side', wrist: 0, eyes: 'center' });
      if (ok && !opts?.stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
      return ok;
    } finally {
      Object.assign(me, { bob: 0, rot: 0 });
      Object.assign(p, { armR: 'side', wrist: 0 });
    }
  },
};
