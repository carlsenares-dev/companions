// One claw remembers to hold on even after the rest has gone to sleep.
import { animate, easeInOut, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { vineProp } from './vine.js';
import { letDown } from './letdown.js';

export default {
  label: 'Sleepy vine',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let vine, reach;
    function catchOn(k) {
      reach = easeOut(k);
      vine ??= vineProp(me, { x: me.x - 8 * me.s, y: 0 }, () => {
        const h = handPoint(me, 'L');
        return { x: h.x, y: h.y * reach };
      });
      vine.free = k < 1;
      p.armL = 2.85 * reach;
      p.armR = 2.5 * Math.sin(Math.PI * k);
      p.eyes = k < 0.7 ? 'up' : 'closed';
      p.variant = k > 0.35 && k < 0.95 ? 'yawn' : null;
    }
    return letDown(spot, g, from, {
      sink: 13, sway: [6, 3400], opens: 650, delay: 80,
      async leave(g) { await animate(950, g, catchOn); },
      frame({ open, left, swing }) {
        if (!open) return;
        catchOn(open);
        me.rot = (0.32 - swing * 0.12) * open * Math.min(1, left / 8);
        p.armR += me.rot;
      },
      async lands(g) {
        if (!vine) return;
        vine.free = true;
        p.eyes = 'closed';
        await animate(760, g, t => {
          reach = 1 - t * t;
          p.armL = 2.85 * (1 - easeInOut(t));
          if (t > 0.85) p.eyes = 'wide';
        });
      },
      clean: () => props.delete(vine),
    });
  },
};
