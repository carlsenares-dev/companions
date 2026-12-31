import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { wisps } from './woolcloud.js';
import { letDown } from './letdown.js';

export default {
  label: 'Fluff up',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, { bw, bh } = me.shapes.normal;
    let next = 0;
    function fluff(open) {
      p.variant = 'puffed';
      p.legs = open > 0.6 ? 'none' : 'spread';
      p.eyes = open < 1 ? 'closed' : 'down';
      me.target.bw = bw + Math.round(6 * open);
      me.target.bh = bh + Math.round(2 * open);
      me.target.leg = p.legs === 'none' ? 0 : 2;
    }
    return letDown(spot, g, from, {
      opens: 400, sink: 15, sway: [6, 3300],
      leave: g => animate(390, g, fluff),
      frame({ t, open, left, swing }) {
        if (!open) return;
        fluff(open);
        if (left < 6) { p.legs = 'stand'; me.target.leg = 2; }
        me.jump = swing ** 2 * 2 * me.s;
        if (t >= next) {
          wisps(me, 1, { y: me.y - 11 * me.s, spread: 8, rise: 6 });
          next = t + 290;
        }
      },
      async lands(g) {
        if (!p.variant) return;
        p.eyes = 'closed';
        wisps(me, 7, { spread: 9, rise: 8 });
        setShape(me, 'normal');
        await wait(260, g);
        p.variant = null;
        await animate(340, g, t => { me.rot = 0.14 * Math.sin(t * Math.PI * 4) * (1 - t); });
      },
    });
  },
};
