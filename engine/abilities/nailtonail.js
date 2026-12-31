// The cord catches. A little less crooked with every swing, then the nail pulls out.
import { env, wait, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Nail to nail',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let nail, slip = 0;
    const cord = { owner: me, kind: 'pictureCord', draw() {
      if (!nail || !me.rig) return;
      const s = me.s, ctx = env.ctx, x = Math.round(me.x), y = Math.round(me.y + (me.rig.hatTop - 5) * s);
      ctx.save();
      ctx.strokeStyle = '#9B632D'; ctx.lineWidth = Math.max(1, s * 0.65);
      for (const c of [1, 11]) {
        const q = bodyPoint(me, [c, 1]);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.translate(x, y); ctx.rotate(slip * 0.9);
      ctx.fillStyle = '#533F37'; ctx.fillRect(-s, -s, 2 * s, 2 * s);
      ctx.fillRect(0, s, s, (1 + Math.round(2 * slip)) * s);
      ctx.fillStyle = '#C79A63'; ctx.fillRect(-s, -s, s, s);
      ctx.restore();
    } };
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        props.add(cord);
        p.variant = 'smile';
        const n = height > 64 ? 3 : height > 12 ? 2 : 0, step = height / (n + 1);
        const first = fallTime(step, pace), drop = fallTime(step, 0), hold = 0.64;
        const duration = first + n * (drop + hold);
        return { duration, at(t) {
          nail = false;
          let down = fallen(t, pace), rot = 0;
          if (t >= first && n) {
            const i = Math.min(n, 1 + Math.floor((t - first) / (drop + hold)));
            const age = t - first - (i - 1) * (drop + hold);
            nail = age < hold;
            if (nail) {
              rot = (i % 2 ? 1 : -1) * 0.42 * Math.sin(age * 20) * (1 - age / hold) ** 2;
              slip = Math.max(0, 1 - (hold - age) / 0.12);
            }
            down = i * step + fallen(Math.max(0, age - hold), 0);
          }
          return { down, rot, across: easeInOut(Math.min(1, down / (height || 1))), open: 1 };
        } };
      },
      frame() { p.eyes = 'right'; },
      async lands(g) {
        nail = false;
        p.eyes = 'left'; await wait(340, g);
        p.eyes = 'right'; await wait(230, g);
      },
      clean: () => props.delete(cord),
    });
  },
};
