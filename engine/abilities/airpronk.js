// All four hooves dig in at once, even with nothing under them.
import { wait, clamp } from '../core.js';
import { legsAt } from './pronk.js';
import { arcHeight } from './bounce.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Pronks down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, face = me.face;
    let dir, bend;
    return letDown(spot, g, from, {
      async leave(g) { legsAt(me, me.face, 2); await wait(190, g); },
      flight({ height, fell, distance }) {
        dir = Math.sign(distance) || me.face;
        const n = clamp(Math.round(height / 16), 1, 6);
        const lift = arcHeight(height / n, 5) / Math.max(1, height / n);
        return steps(height, n, 0.62, (i, t) => {
          const u = i ? Math.max(0, (t - 0.18) / 0.82) : t;
          bend = i && !u ? 2 : -1;
          p.tail = 1.2 * Math.sin(Math.PI * u);
          const drop = fell && !i ? u * u : u - 4 * lift * u * (1 - u);
          return { drop, across: (i + u) / n, rot: dir * 0.13 * (2 * u - 1) };
        });
      },
      frame() {
        me.rotAround = 'center';
        legsAt(me, dir, bend);
        p.eyes = 'down';
      },
      async lands(g) {
        legsAt(me, dir, 2); await wait(160, g);
        legsAt(me, 0, 0); p.variant = 'apart'; await wait(310, g);
      },
      clean() { me.face = face; legsAt(me, 0, 0); },
    });
  },
};
