import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { bodyPoint } from './snooze.js';
import { bubble } from './swim.js';
import { wriggle } from './newtswim.js';
import { letDown } from './letdown.js';

export default {
  label: 'Wriggle down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let next = 0;
    return letDown(spot, g, from, {
      opens: 330, sink: 29, sway: [3, 1190],
      async leave(g) {
        setShape(me, 'side', 'side');
        p.tail = -0.5;
        await wait(240, g);
      },
      frame({ t, open, left, swing }) {
        if (!open) return;
        setShape(me, 'side', 'side');
        me.rotAround = 'center';
        p.legs = left < 6 ? 'stand' : 'none';
        p.armL = p.armR = left < 6 ? 'side' : 'none';
        const dive = open * Math.min(1, left / 14);
        wriggle(me, t, 1.4 * dive, me.face * dive * (1.15 - 0.32 * swing));
        if (t >= next && dive > 0.5) {
          const gill = bodyPoint(me, [7, 4]);
          bubble(gill.x, gill.y, me.s, true);
          next = t + 220;
        }
      },
      async lands(g) {
        p.tail = 0;
        setShape(me, 'normal');
        await wait(170, g);
        p.variant = 'sway';
        await wait(190, g);
      },
    });
  },
};
