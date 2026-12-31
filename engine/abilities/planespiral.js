import { wait } from '../core.js';
import { setShape, snapShape, spotPoint } from '../companion.js';
import { corners, plane } from './foldplane.js';
import { letDown } from './letdown.js';

export default {
  label: 'Air mail',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    let start = 0;
    const turn = u => Math.max(0, u - start) / (1 - start) * Math.PI * 2;
    function envelope() {
      if (p.variant !== 'plane') return;
      setShape(me, 'normal');
      snapShape(me);
    }
    return letDown(spot, g, from, {
      opens: 420, sink: 26,
      async leave(g) {
        corners(me);
        await wait(240, g);
        plane(me, dir);
      },
      bend(u) {
        if (from === undefined && p.variant !== 'plane') start = Math.min(0.6, u);
        return dir * 16 * Math.sin(turn(u));
      },
      frame({ u, open, left }) {
        if (!open) return;
        if (open < 0.5) {
          if (p.variant !== 'fold') corners(me);
          return;
        }
        if (p.variant !== 'plane') plane(me, dir);
        const a = turn(u), side = Math.cos(a) < 0 ? -dir : dir;
        me.target.face = side;
        if (me.face !== side && me.shape.bw <= 15) snapShape(me);
        me.rotAround = 'center';
        me.rot = 0.36 * dir * Math.sin(a);
        me.bob = Math.round(me.s * Math.min(left / 2, 3 * (1 - Math.cos(a))));
      },
      async lands(g) {
        if (p.variant !== 'plane') return;
        envelope();
        corners(me);
        await wait(210, g);
        Object.assign(p, { variant: 'open', armL: 'up', armR: 'up' });
        await wait(260, g);
      },
      clean: envelope,
    });
  },
};
