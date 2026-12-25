// Strolling along on soft paws (the cat): side-on, no bounce at all, its tail held high and swaying
// slowly behind it, in no hurry whatever. When it does hurry, the tail streams out behind.

import { clockNow } from '../clock.js';
import { bobWalk } from './patter.js';

export default {
  label: 'Strolls, tail in the air',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    const step = () => { me.pose.tail = me.hurry ? -0.75 : 0.16 * Math.sin(clockNow() / 330); return 0; };
    try { return await bobWalk(ledge, toX, g, opts, step); } finally { me.pose.tail = 0; }
  },
};
