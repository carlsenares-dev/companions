// Strutting along like a proud bird: side-on, its legs swinging (the engine's side-on walk), its
// body bobbing a little with every step (bobWalk in patter.js).

import { bobWalk } from './patter.js';

export default {
  label: 'Struts along',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    return bobWalk(ledge, toX, g, opts, 0.5);
  },
};
