// Rolls onto its back. Even the toes go to sleep.
import { animate, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { ringProp } from './lazyriver.js';
import { letDown } from './letdown.js';

export default {
  label: 'Back float',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let ring, turn;
    function recline(u, t) {
      if (!ring) {
        ring = ringProp(me);
        setShape(me, 'side', 'side');
      }
      ring.size = easeOut(u);
      ring.turn = t / 1500;
      me.rotAround = 'center';
      turn = me.rot = -me.face * (2.79 + 0.1 * Math.sin(t / 590)) * easeInOut(u);
      p.eyes = 'closed';
      p.legs = u > 0.8 ? 'stand' : 'spread';
    }
    return letDown(spot, g, from, {
      opens: 540, sink: 16,
      leave: g => animate(740, g, t => recline(t, 0)),
      frame({ t, open }) { if (open) recline(open, t); },
      async lands(g) {
        if (!ring) return;
        snapShape(me);
        me.rot = turn; p.eyes = 'closed';
        me.rotAround = 'center';
        await animate(680, g, t => {
          me.rot = turn * (1 - easeInOut(t));
          me.jump = 4 * me.s * Math.sin(t * Math.PI);
          ring.size = 1 - easeOut(t);
          p.eyes = 'closed';
        });
        setShape(me, 'normal');
        p.variant = 'bliss';
        await animate(320, g, t => { p.nod = 0.12 * Math.sin(Math.PI * t); });
      },
      clean: () => props.delete(ring),
    });
  },
};
