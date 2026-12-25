// Gliding along, a snail's slow way: side-on, a ripple running along its foot as it goes (its side
// view's looks "glide1" to "glide3", by how far it has come) and behind it a sparkly trail that
// fades (trail.js). How slow: its "pace".

import { tick } from '../core.js';
import { walkOn } from '../travel.js';
import { leave } from './trail.js';

const GLIDE = ['glide1', 'glide2', 'glide3'];

// The step of its foot's ripple for how far it has come (pose.stride: the engine's side-on walk).
export const rippleLook = me => GLIDE[Math.floor((me.pose.stride || 0) * 1.3) % GLIDE.length];

// Its tail end on its surface, where the trail comes out from under it.
export const tailEnd = me => me.x - (me.view === 'side' ? me.face : 0) * (me.shape.bw / 2 - 2) * me.s;

export default {
  label: 'Glides along, leaving a sparkly trail',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();     // already there
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile' }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done || me.view !== 'side') continue;
        me.pose.variant = rippleLook(me);
        const q = ledge.geom();
        if (q && me.pose.stride) leave(me, ledge, tailEnd(me), q.y);
      }
    } finally { me.pose.variant = null; }
    return walk;
  },
};
