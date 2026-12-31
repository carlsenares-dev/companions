import { animate, wait } from '../core.js';
import { exhale, sweat } from './deepbreath.js';
import { lettersFor } from './worries.js';
import { letDown } from './letdown.js';

export default {
  label: 'Count down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, { bw, bh } = me.shapes.normal;
    let next = 0;
    function breathe(full) {
      const n = Math.ceil(5 * full);
      me.target.bw = bw + Math.round(7 * full);
      me.target.bh = bh + Math.round(5 * full);
      p.armL = p.armR = 0.3 + full * 2;
      p.swap = lettersFor(n);
      p.variant = n === 5 ? 'worry' : null;
      p.eyes = n > 3 ? 'wide' : 'closed';
    }
    return letDown(spot, g, from, {
      opens: 500, sink: 18,
      async leave(g) {
        sweat(me, 1);
        await animate(540, g, breathe);
      },
      frame({ open, t, u }) {
        if (open) breathe(Math.min(open, (1 - u) * 1.25));
        if (open === 1 && t >= next && u > 0.2 && u < 1) {
          exhale(me, me.s, me.shape.bw / 2);
          next = t + 90;
        }
      },
      async lands(g) {
        p.swap = lettersFor(0);
        await wait(180, g);
        p.swap = lettersFor('smile');
        p.variant = 'bliss';
        await wait(560, g);
      },
    });
  },
};
