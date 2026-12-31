import { animate, wait } from '../core.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { flagProp, lamp } from './tiles.js';
import { letDown } from './letdown.js';

export default {
  label: 'Red flag',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let flag;
    function raise(t) {
      flag ??= flagProp(me, () => {
        const tip = bodyPoint(me, [7, 0]);
        return { x: tip.x - me.s / 2, y: Math.min(tip.y, (me.bbox?.t ?? tip.y) + me.s) };
      }, { red: true });
      flag.height = Math.round(11 * t);
      flag.open = Math.max(0, 3 * t - 1.5);
    }
    return letDown(spot, g, from, {
      opens: 300, sink: 27, sway: [4, 1150], tilt: 0.32,
      async leave(g) {
        lamp(me, true);
        p.eyes = 'up';
        await animate(310, g, raise);
      },
      frame({ t, swing, open }) {
        if (!open) return;
        raise(open);
        flag.rot = swing * 0.23;
        lamp(me, t % 420 < 210);
        p.eyes = 'up';
        p.variant = 'oh';
      },
      async lands(g) {
        if (!flag) return;
        lamp(me, false);
        p.variant = 'blush';
        await animate(260, g, t => raise(1 - t));
        p.eyes = 'down';
        await wait(300, g);
      },
      clean: () => props.delete(flag),
    });
  },
};
