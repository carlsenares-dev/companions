import { easeInOut, wait } from '../core.js';
import { props } from '../stage.js';
import { sandalWings } from './hermesparts.js';
import { sparkle } from './starlight.js';
import { letDown } from './letdown.js';

export default {
  label: 'Air stairs',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let wings, step = 0, last = 0;
    return letDown(spot, g, from, {
      async leave(g) { wings = sandalWings(me, true); await wait(260, g); },
      flight({ height }) {
        const n = Math.min(18, Math.max(1, Math.round(height / 8)));
        return { duration: n * 0.39, at(t) {
          const k = t / 0.39, i = Math.floor(k);
          step = i + easeInOut(Math.min(1, (k - i) / 0.68));
          return { down: height * step / n, across: Math.min(1, step / n), open: 1 };
        } };
      },
      frame() {
        wings ??= sandalWings(me, true);
        const swing = Math.sin(step * Math.PI);
        p.legs = 'walk'; p.stride = step * Math.PI; p.legsTurn = 0.42 * swing;
        p.armL = 0.45 + 0.4 * swing; p.armR = 0.45 - 0.4 * swing;
        p.tail = swing * 0.28;
        if (Math.floor(step) > last) {
          last = Math.floor(step);
          sparkle(me, me.x + (last % 2 ? -2 : 2) * me.s, me.y, 3, 1);
        }
      },
      async lands(g) {
        p.legsTurn = 0;
        await wait(230, g);
        props.delete(wings);
        p.armR = 2.4;
        await wait(250, g);
      },
      clean: () => props.delete(wings),
    });
  },
};
