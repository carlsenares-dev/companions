// The whole ellipsis comes down a level while Disco is in the air.
import { env, easeInOut, lerp } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { drawDot, LIT } from './dothop.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Typing bounce',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let lit = 0, gap, side, phase;
    const dots = { kind: 'dots', owner: me, draw() {
      const ctx = env.ctx, s = me.s;
      for (let j = 0; j < 3; j++) {
        const hop = Math.round(2 * Math.max(0, Math.sin((phase - j * 0.18) * 2 * Math.PI)));
        ctx.save();
        ctx.translate(Math.round(me.x + ((j - 1) * 10 - side) * s),
          Math.round(me.y + (3 + Math.round(gap) - (j < lit ? 0 : hop)) * s));
        drawDot(ctx, s, j < lit && LIT[j], hop);
        ctx.restore();
      }
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        const high = Math.max(1, height / 4);
        return steps(height, 4, height > 95 ? 0.75 : 0.59, (i, t) => {
          const u = i ? Math.max(0, (t - 0.2) / 0.8) : t;
          const lift = i ? Math.min(9, high) * 4 * u * (1 - u) : 0;
          side = lerp([0, -10, 0, 10][i], i === 3 ? 0 : (i - 1) * 10, easeInOut(u));
          gap = i ? lift : (1 - u * u) * Math.min(12, high);
          phase = t;
          if (i > lit) { lit = i; pulse(me, 'squash'); }
          p.armL = p.armR = lift > 3 ? 'up' : 'side';
          if (i === 3 && u > 0.28) props.delete(dots);
          else props.add(dots);
          return { drop: u * u - lift / high, offset: side, across: (i + u) / 4 };
        });
      },
      frame() { p.eyes = 'down'; },
      clean: () => props.delete(dots),
    });
  },
};
