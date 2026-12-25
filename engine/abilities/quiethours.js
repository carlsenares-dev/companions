// Quiet hours (Unread): it sits down, and the number on its belly goes out, one last look, and a
// little moon comes up there instead. It dims all over, and nothing new gets in till morning.

import { wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { worriesOf, count, setCount, showSign } from './worries.js';

export default {
  label: 'Sleeps with do not disturb on',
  sleep: {
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - 13 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      worriesOf(me);
      p.sit = me.anchor?.rest === 'sit';
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      while (count(me) > 0) { setCount(me, count(me) - 1); await wait(260, g); }
      await wait(250, g);
      showSign(me, 'none');
      await wait(300, g);
      showSign(me, 'moon');
      pulse(me, 'squash');
      fx.star(me.x + 7 * s, me.y - 14 * s, 700);
      p.eyes = 'closed';
      await wait(500, g);
      showSign(me, 'moon', { dim: true });
      await wait(200, g);
    },
    sleeping() {},
    cutShort: me => showSign(me, null),
    async wakeUp(g) {
      const me = g.me;
      showSign(me, 'moon');
      await wait(300, g);
      showSign(me, null);
      setCount(me, 0);
      await wait(300, g);
    },
  },
};
