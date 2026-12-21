// The ears fold in and its trunk curls over its feet, a small sleeping elephant heap.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import tuck from './tuck.js';

export default {
  label: 'Naps with its trunk tucked in',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 12 * me.s }),
    async fallAsleep(g) {
      g.me.pose.eyes = 'closed';
      await tuck.sleep.fallAsleep(g);
    },
    sleeping(me, now) { me.bob = Math.round(Math.sin(now / 1350) * 0.3 * me.s); },
    async wakeUp(g) {
      const me = g.me;
      me.bob = 0;
      await tuck.sleep.wakeUp(g);
      setShape(me, 'side', 'side', me.face || 1);
      await wait(220, g);
      me.pose.variant = 'trumpet';
      await animate(450, g, t => { me.rot = -me.face * 0.06 * Math.sin(Math.PI * t); });
      me.pose.variant = null; me.rot = 0;
      setShape(me, 'normal', 'front');
    },
  },
};
