// The White Rabbit is late. He trots along with his nose to his watch. Halfway he sees what time it is, and from there he runs.

import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { walkOn } from '../travel.js';
import { gasps } from './lateparts.js';

const FAR = 28;                  // how far a walk has to be for all that (his pixels)

// Along the surface to x, trotting or (fast) running.
async function leg(ledge, x, g, opts, fast) {
  const me = g.me, p = me.pose, hurry = me.hurry;
  let done = false;
  me.hurry = fast || hurry;
  const walk = walkOn(ledge, x, g, { ...opts, style: 'profile', stayTurned: true }).finally(() => { done = true; });
  walk.catch(() => {});
  try {
    while (!done) {
      await tick(g);
      if (done) break;
      const up = Math.abs(Math.sin(p.stride || 0));
      me.bob = -Math.round((fast ? 1.6 : 1.1) * up * me.s); me.rot = me.face * (fast ? 0.12 : 0.04);
      p.variant = fast ? 'run' : null;
      Object.assign(p, fast ? { armR: 'side', eyes: 'wide' } : { armR: 0.75, eyes: 'down' });
    }
    return await walk;
  } finally {
    me.hurry = hurry;
    Object.assign(me, { bob: 0, rot: 0 });
    p.armR = 'side';
    if (p.variant === 'run') p.variant = null;
  }
}

export default {
  label: 'In a hurry',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose, q = ledge.geom();
    if (!q || Math.abs(toX - me.x) < 0.5) return !!q;
    const goal = toX - q.x1, half = me.x - q.x1 + (goal - me.x + q.x1) * 0.4;
    let fast = me.hurry;
    if (!fast && Math.abs(toX - me.x) > FAR * me.s) {
      if (!(await leg(ledge, q.x1 + half, g, opts, false))) return false;
      await gasps(g, 220);
      p.variant = null; fast = true;
    }
    const now = ledge.geom();
    if (!now || !(await leg(ledge, now.x1 + goal, g, opts, fast))) return false;
    p.eyes = 'center';
    if (!opts?.stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
