import { animate, easeInOut, lerp } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { beat, foldUp, hoofSparks, REST, SPREAD, UP, wingsOf } from './pegasusflight.js';
import { letDown } from './letdown.js';

export default {
  label: 'One last beat',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    let wings;
    function spread(open) {
      setShape(me, 'side', 'side', dir);
      p.variant = 'fly';
      (wings ??= wingsOf(me)).turn = lerp(REST, SPREAD, easeInOut(open));
    }
    return letDown(spot, g, from, {
      sink: 16,
      leave: g => animate(400, g, spread),
      frame({ open, left }) {
        if (!open) return;
        spread(open);
        p.legs = left < 5 ? 'stand' : 'spread';
        p.eyes = left < 14 ? 'down' : 'center';
        if (left < 14) {
          const stroke = 1 - left / 14;
          if (stroke < 0.3) wings.turn = lerp(SPREAD, UP, easeInOut(stroke / 0.3));
          else {
            const phase = beat(wings, stroke - 0.3, 0.8);
            me.bob = -Math.round(2 * me.s * Math.sin(phase * Math.PI));
          }
        }
      },
      async lands(g) {
        if (!wings) return;
        hoofSparks(me, dir, 6);
        const turn = wings.turn;
        await animate(340, g, t => { wings.turn = lerp(turn, REST, easeInOut(t)); });
      },
      clean: () => foldUp(me, wings),
    });
  },
};
