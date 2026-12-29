// A pair of hairline cracks draws up gold like a wick.
import { animate, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { beckon, curl, paw } from './kobanbeckon.js';
import { glints } from './gilded.js';

export default {
  label: 'Golden repair',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    try {
      await wait(340, g);
      p.swap = { J: 'D', K: 'D' };
      await animate(370, g, t => {
        me.rot = 0.06 * Math.sin(t * Math.PI * 4) * (1 - t);
        paw(me, curl(0.5 * t));
      });
      await wait(480, g);
      await beckon(g);
      const q = pointOf(me, [6, 12]);
      glints(q.x, q.y, s, 3, 1);
      p.swap = { J: 'D', K: 'G' };
      await wait(320, g);
      p.swap = { J: 'G', K: 'O' };
      const seam = pointOf(me, [5, 10]);
      glints(seam.x, seam.y, s, 4, 1);
      await wait(1050, g);
      p.swap = { J: 'H', K: 'H' };
      await wait(170, g);
    } finally {
      me.rot = 0;
      p.swap = null;
      paw(me);
    }
  },
};
