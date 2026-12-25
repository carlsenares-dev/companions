// Slithering, like the snake she is from the waist down (Medusa): side-on she glides along, a
// ripple running back down her tail as she goes. Her side view's slither looks ("slither0" to
// "slither3", the tail with a hump further back in each) follow one another with the distance, so
// the ripple keeps pace with her however fast she goes.
// A design walks this way with "walk": "slither" in its moves.

import { tick } from '../core.js';
import { walkOn } from '../travel.js';

export const RIPPLE = ['slither0', 'slither1', 'slither2', 'slither3'];
const STEP = 2.5;             // her pixels slithered from one look to the next

// The engine's side-on walk with the ripple running down her tail.
export async function slitherOn(ledge, toX, g, opts = {}) {
  const me = g.me, p = me.pose, x0 = me.x;
  let done = false;
  const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile' }).finally(() => { done = true; });
  walk.catch(() => {});
  try {
    while (!done) {
      await tick(g);
      if (!done) p.variant = me.view === 'side' ? RIPPLE[Math.floor(Math.abs(me.x - x0) / (STEP * me.s)) % RIPPLE.length] : null;
    }
  } finally {
    if (RIPPLE.includes(p.variant)) p.variant = null;
  }
  return walk;
}

export default {
  label: 'Snake walk',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    return slitherOn(ledge, toX, g, opts);
  },
};
