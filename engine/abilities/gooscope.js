// Having a look round (a slime): it stretches its top up into a long neck with its eyes on the end, looks
// this way and that way over everyone's heads, wobbles, and drops back down into itself, plop.

import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { setSize, drops } from './goo.js';

const LOW = [17, 15], HIGH = [17, 22];

export default {
  label: 'Has a look round',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    me.view = 'front';
    me.rotAround = 'feet';
    try {
      // Down first, and up.
      await animate(180, g, t => setSize(me, 17 + 2 * Math.sin(t * Math.PI), 15 - 3 * Math.sin(t * Math.PI)));
      p.eyes = 'up';
      await animate(620, g, t => {
        const h = lerp(LOW[1], HIGH[1], easeOut(t));
        p.variant = h > 17 ? 'scope' : null;
        setSize(me, LOW[0], h);
      });
      for (const way of ['left', 'right', 'left']) {
        p.eyes = way;
        await animate(260, g, t => { me.rot = (way === 'left' ? -1 : 1) * 0.07 * Math.sin(t * Math.PI / 2); });
        await wait(480, g);
      }
      // Too tall: it wobbles...
      p.eyes = 'wide';
      await animate(700, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 5) * (0.5 + 0.5 * t); });
      me.rot = 0;
      // ...and drops.
      p.eyes = 'closed';
      await animate(170, g, t => {
        const h = lerp(HIGH[1], 11, t * t);
        p.variant = h > 17 ? 'scope' : null;
        setSize(me, lerp(17, 20, t), h);
      });
      drops(me, me.x - 7 * s, me.y - s, 3); drops(me, me.x + 7 * s, me.y - s, 3);
      await animate(320, g, t => setSize(me, 17 + 3 * (1 - t) * Math.cos(t * Math.PI * 2), 15 - 4 * (1 - t) * Math.cos(t * Math.PI * 2)));
      p.eyes = 'center'; p.variant = 'happy';
      await wait(450, g);
    } finally {
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
