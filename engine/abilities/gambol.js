// Gambolling along like a lamb in spring: quick little steps side-on, and every third one a spring
// high off all four legs, as if the ground were a trampoline (or it weighed nothing, which it nearly does).

import { bobWalk } from './patter.js';

const SPRING = 3.4, STEP = 0.5;  // how high it goes on the spring and on the steps between (its pixels)

export default {
  label: 'Gambols along',
  async walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();    // already there
    return bobWalk(ledge, toX, g, opts, stride => (Math.floor(stride / Math.PI) % 3 === 2 ? SPRING : STEP));
  },
};
