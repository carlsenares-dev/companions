// Trotting along happily (the dog): side-on, its legs swinging and its body bouncing with every step,
// and its tail wagging the whole way. In a hurry it bounces higher and wags faster.

import { clockNow } from '../clock.js';
import { bobWalk } from './patter.js';

export default {
  label: 'Trots along, wagging its tail',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    const step = () => {
      me.pose.tail = 0.4 * Math.sin(clockNow() / (me.hurry ? 45 : 70));
      return me.hurry ? 1.6 : 0.9;
    };
    try { return await bobWalk(ledge, toX, g, opts, step); } finally { me.pose.tail = 0; }
  },
};
