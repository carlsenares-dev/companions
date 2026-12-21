// Walking about as the vampire: a bat doesn't walk, so in a puff of smoke it's the vampire first
// (shapeshift.js), and off it goes side-on on tiptoe, rising a little with every step, its cape
// behind it, like a vampire creeping up on someone.

import { shift } from './shapeshift.js';
import { bobWalk } from './patter.js';

export default {
  label: 'Tiptoes about as a vampire',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    await shift(g, 'vampire');
    return bobWalk(ledge, toX, g, opts, 1);                       // up on its toes in every step
  },
};
