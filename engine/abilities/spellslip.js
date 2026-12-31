// The paper sticks to thin air, slips a little, sticks again.
import { animate, easeInOut, env } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { slipProp } from './paperslip.js';
import { quiver } from './stiffhop.js';
import { drift, letDown } from './letdown.js';

export default {
  label: 'Paper charm',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let slip, lift = 0, tug = 0;
    function raise(k) {
      p.armR = p.armL = 'hold';
      p.eyes = 'up';
      p.variant = k < 0.15 ? 'lift1' : k < 0.3 ? 'lift2' : 'bare';
      lift = Math.max(0, (k - 0.3) / 0.7);
      if (lift && !slip) {
        slip = slipProp(me);
        const draw = slip.drawFront;
        slip.drawFront = now => {
          if (!lift) return;
          const s = me.s, brow = pointOf(me, [5, 4]), ctx = env.ctx;
          const n = Math.round(lift * ((brow.y - me.y) / s - me.rig.hatTop + 1 + tug));
          slip.x = brow.x; slip.y = brow.y + (0.5 - n) * s;
          slip.rot = Math.PI + 0.35 * (1 - tug);
          ctx.fillStyle = me.look.color('@Y', 0, 0, now);
          ctx.fillRect(Math.round(brow.x - 1.5 * s), Math.round(slip.y), 3 * s, n * s);
          if (n >= 4) {
            ctx.fillStyle = me.look.color('@q', 0, 0, now);
            ctx.fillRect(Math.round(brow.x - s / 2), Math.round(slip.y + s), s, 2 * s);
            if (tug < 0.6) for (const d of [-1, 1]) {
              ctx.fillRect(Math.round(brow.x + (4 * d - 1) * s), Math.round(slip.y - 3 * s), 2 * s, s);
            }
          }
          draw(now);
        };
      }
    }
    return letDown(spot, g, from, {
      sink: 21,
      async leave(g) { await animate(450, g, raise); },
      flight(start, own) {
        const course = drift(start, own), step = start.height / Math.max(1, Math.round(start.height / 12));
        return { duration: course.duration, at(t) {
          const q = course.at(t);
          if (step && q.down < start.height) {
            const u = q.down / step % 1;
            tug = Math.min(1, u * 2);
            q.down += step * (easeInOut(Math.max(0, 2 * u - 1)) - u) * q.open;
          }
          return q;
        } };
      },
      frame({ open }) { if (open) raise(open); },
      async lands(g) {
        if (!slip) return;
        await animate(260, g, t => raise(1 - t));
        p.variant = null;
        await quiver(g);
      },
      clean: () => props.delete(slip),
    });
  },
};
