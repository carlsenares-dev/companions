// A breakpoint arrests the tumble. Only the eyes can move until the arrow comes on.
import { wait } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { DOT, RING, GO } from './stepthrough.js';
import { CHECK } from './quickfix.js';
import { letDown, steps } from './letdown.js';

const resume = GO.map(([x, y, ink]) => [-y, x - 1, ink]);

export default {
  label: 'Breakpoints',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let art, flash, below, look;
    const stop = { owner: me, kind: 'breakpoint', drawFront(now) {
      if (!art) return;
      const s = me.s, x = me.x + 14 * s, y = me.y + (below - 8) * s;
      blit(art, x, y, s, now, null);
      if (flash) blit(RING, x, y, s, now, null);
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        props.add(stop);
        const n = height > 40 ? 4 : 2;
        return steps(height, n, 1, (i, t) => {
          const u = i ? Math.max(0, (t - 0.56) / 0.44) : t;
          const drop = u * u;
          flash = i && t < 0.18;
          below = u ? (1 - drop) * Math.min(height / n, 17) : 0;
          art = i && t > 0.41 && !u ? resume : i === n - 1 && u ? null : DOT;
          look = !u && t < 0.38 ? 'right' : 'down';
          const a = i % 2 ? 1 : -1;
          return { drop, across: (i + drop) / n, rot: 0.47 * a * ((i ? 1 - u : 0) - (i + 1 < n ? u : 0)) };
        });
      },
      frame() {
        me.rotAround = 'center';
        Object.assign(p, { eyes: look, armR: 'up', legs: 'spread' });
      },
      async lands(g) { art = CHECK; p.eyes = 'right'; await wait(340, g); },
      clean: () => props.delete(stop),
    });
  },
};
