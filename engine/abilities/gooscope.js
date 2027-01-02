// Having a look round (a slime): it stretches its top up into a long neck with its eyes on the end, looks
// this way and that way over everyone's heads, wobbles, and drops back down into itself, plop.

import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { setSize, drops } from './goo.js';

const LOW = [13, 12], HIGH = [13, 17];         // as it is, and with its neck out
const NECK = 14;                               // from this height on it's the drawing with the neck

export default {
  label: 'Looks around',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    me.view = 'front';
    me.rotAround = 'feet';
    try {
      // Down first, and up.
      await animate(180, g, t => setSize(me, LOW[0] + 2 * Math.sin(t * Math.PI), LOW[1] - 2 * Math.sin(t * Math.PI)));
      p.eyes = 'up';
      await animate(620, g, t => {
        const h = lerp(LOW[1], HIGH[1], easeOut(t));
        p.variant = h > NECK ? 'scope' : null;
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
        const h = lerp(HIGH[1], 9, t * t);
        p.variant = h > NECK ? 'scope' : null;
        setSize(me, lerp(LOW[0], LOW[0] + 3, t), h);
      });
      drops(me, me.x - 5 * s, me.y - s, 3); drops(me, me.x + 5 * s, me.y - s, 3);
      await animate(320, g, t => setSize(me, LOW[0] + 3 * (1 - t) * Math.cos(t * Math.PI * 2), LOW[1] - 3 * (1 - t) * Math.cos(t * Math.PI * 2)));
      p.eyes = 'center'; p.variant = 'happy';
      await wait(450, g);
    } finally {
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
