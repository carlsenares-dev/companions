// Pattering along on little legs, like a hamster or a hedgehog: side-on, its short legs swinging
// (the engine's side-on walk) and its round body bobbing up a little with every step, so its quick
// small steps show. Its pace ("pace" in its moves) sets how quick.

import { tick } from '../core.js';
import { walkOn } from '../travel.js';

// The engine's side-on walk, bobbing up in the middle of every step by `rise` of its pixels (the
// legs swing a full stride every two steps). Nibbles tiptoes this way too (tiptoe.js). `rise` can
// also be a function of the stride, for steps that aren't all alike (a leprechaun's skip: skip.js).
export async function bobWalk(ledge, toX, g, opts, rise) {
  const me = g.me;
  let done = false;
  const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile' }).finally(() => { done = true; });
  walk.catch(() => {});
  try {
    while (!done) {
      await tick(g);
      const stride = me.pose.stride || 0, k = typeof rise === 'function' ? rise(stride) : rise;
      if (!done) me.bob = -Math.round(Math.abs(Math.sin(stride)) * k * me.s);
    }
  } finally { me.bob = 0; }
  return walk;
}

export default {
  label: 'Patters along',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    return bobWalk(ledge, toX, g, opts, 0.7);
  },
};
