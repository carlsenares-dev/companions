import { easeOut, wait } from '../core.js';
import { filled } from './percent.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Last percent',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const p = g.me.pose, bar = { pct: 0 };
    let clear;
    return letDown(spot, g, from, {
      flight({ height }) {
        clear = filled(g, () => bar);
        const fill = Math.min(2.6, 0.55 + height / 55), gap = Math.min(5, height / 3);
        const release = fill + 0.94;
        return { duration: release + fallTime(gap, 0), at(t) {
          const u = easeOut(Math.min(1, t / fill)), stuck = t - fill;
          bar.pct = 99 * u;
          bar.glint = Math.floor(stuck * 13);
          p.variant = stuck < 0 ? null : t < release ? 'flat' : 'oh';
          p.eyes = stuck < 0.38 ? 'down' : t < release ? 'up' : 'wide';
          return { down: (height - gap) * u + fallen(Math.max(0, t - release), 0), across: u, open: 1 };
        } };
      },
      async lands(g) {
        bar.pct = 100;
        p.variant = 'grin';
        await wait(430, g);
      },
      clean: () => clear?.(),
    });
  },
};
