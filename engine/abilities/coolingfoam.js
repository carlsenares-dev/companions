import { animate, wait } from '../core.js';
import { props } from '../stage.js';
import { balloonProp } from './steamballoon.js';
import { billow } from './mugparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Cooling foam',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let air;
    function inflate(open, cool) {
      air ??= balloonProp(me);
      air.high = open * (0.66 - 0.23 * cool);
      air.wide = open * (0.8 - 0.36 * cool);
      air.limp = 0.48 * cool ** 3;
      if (open < 0.75) billow(me);
      else p.variant = cool > 0.86 ? 'cold' : 'still';
      p.eyes = cool < 0.3 ? 'up' : 'down';
    }
    return letDown(spot, g, from, {
      opens: 470, sway: [3, 2400], tilt: 0.07,
      leave: g => animate(560, g, t => inflate(t, 0)),
      frame({ open, u }) { if (open) inflate(open, u); },
      async lands(g) {
        if (!air) return;
        p.eyes = 'up';
        await animate(410, g, t => { air.gone = t; });
        p.eyes = 'center';
        await wait(240, g);
      },
      clean: () => props.delete(air),
    });
  },
};
