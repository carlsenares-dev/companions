// Skipping along, as a leprechaun does: side-on, a little hop on every step and every other one a
// bit higher (a skip), his arms swinging, and his shillelagh with them. Its pace ("pace" in its
// moves) sets how quick.

import { bobWalk } from './patter.js';

const HIGH = 1.4, LOW = 0.5;     // how high it bobs up on the skip and on the step between (its pixels)

export default {
  label: 'Skips along',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    return bobWalk(ledge, toX, g, opts, stride => (Math.floor(stride / Math.PI) % 2 ? LOW : HIGH));
  },
};
