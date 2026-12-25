// The ahuizotl's walk: along on his short legs, always a little wet, and behind him his tail hand waves to
// everybody he passes.

import { clockNow } from '../clock.js';
import { rand } from '../core.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';

export default {
  label: 'His tail waves as he walks',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    let next = 0;
    try {
      return await bobWalk(ledge, toX, g, opts, () => {
        const now = clockNow(), s = me.s;
        me.pose.tail = 0.3 * Math.sin(now / 150);
        if (now > next) { next = now + rand(260, 620); fx.emit({ kind: 'square', x: me.x + rand(-7, 5) * s, y: me.y - 4 * s, vx: 0, vy: 0, g: 60 * s, life: 330, size: 0.7, color: '#8FD3EA', fade: 1 }); }
        return me.hurry ? 1.6 : 0.8;
      });
    } finally { me.pose.tail = 0; }
  },
};
