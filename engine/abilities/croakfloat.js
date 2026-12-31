import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { throatProp } from './throatballoon.js';
import { letDown } from './letdown.js';

export default {
  label: 'Croak and sink',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let throat;
    function croak(r) {
      throat ??= throatProp(me, radius => {
        const chin = bodyPoint(me, [10, 6]);
        return { x: chin.x + me.face * Math.round(radius * 0.85) * me.s, y: chin.y + me.s };
      });
      throat.r = r;
      p.eyes = r > 6 ? 'closed' : 'wide';
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 21,
      async leave(g) {
        setShape(me, 'side', 'side');
        p.variant = 'crouch';
        await wait(210, g);
        await animate(370, g, t => croak(3 * Math.sin(t * Math.PI)));
        p.variant = null;
      },
      frame({ t, open, left, fell }) {
        if (!open) return;
        setShape(me, 'side', 'side');
        const swell = Math.min(fell ? open : t / 360, 1, left / 12);
        const beat = Math.max(0, Math.sin(t / 145)) ** 3;
        me.rotAround = 'center';
        me.rot = -me.face * swell * (0.82 + 0.19 * beat);
        croak(swell * (5 + 2 * beat));
      },
      async lands(g) {
        setShape(me, 'normal');
        await wait(150, g);
        p.variant = 'beam';
        await wait(310, g);
      },
      clean: () => props.delete(throat),
    });
  },
};
