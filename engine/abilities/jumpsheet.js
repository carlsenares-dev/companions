// Two quick steps and a sheet under the falling gopher.
import { animate, clamp, easeOut, env } from '../core.js';
import { handPoint, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { folkOf } from './gopherfolk.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Jump sheet',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, at = () => spotPoint(me, spot);
    let folk, stretched = true, sag = 0, lasts = 0;
    const cloth = { kind: 'sheet', owner: me, drawFront() {
      const o = at();
      if (!o || !stretched) return;
      const s = me.s, ctx = env.ctx, [l, r] = folk.list;
      const a = handPoint(l.c, 'R'), b = handPoint(r.c, 'L'), half = Math.round((b.x - a.x) / (2 * s));
      for (let k = -half; k < half; k++) {
        const u = (k + 0.5) / half, x = Math.round((a.x + b.x) / 2 + k * s);
        const y = Math.round(Math.min(o.y - s, a.y + (o.y - s - a.y) * sag * (1 - u * u)));
        ctx.fillStyle = '#99403C'; ctx.fillRect(x, y, s, s);
        ctx.fillStyle = (k + half) % 6 < 3 ? '#F0724E' : '#FFCF76';
        ctx.fillRect(x, y - 2 * s, s, 2 * s);
      }
    } };
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        const duration = lasts = fallTime(height, pace);
        return { duration, at: t => ({ down: fallen(t, pace), open: 0 }) };
      },
      frame({ left, t }) {
        const soon = lasts - t / 1000;                       // (by the time that is left: from high up it comes fast)
        if (soon > 0.62) return;
        if (!folk) {
          folk = folkOf(g, { at });
          for (const d of [-1, 1]) folk.add({ x: d * 14, eyes: 'up' });
          props.add(cloth);
        }
        const up = clamp((0.62 - soon) / 0.16, 0, 1), steps = clamp((0.46 - soon) / 0.36, 0, 1);
        for (const [i, f] of folk.list.entries()) {
          f.c.s = me.s;
          f.c.sink = 1 - easeOut(up);
          f.x = (i ? 12 : -12) - 2 * (1 - steps);
          f.up = 2 * Math.abs(Math.sin(steps * 2 * Math.PI));
          f.c.pose[i ? 'armL' : 'armR'] = 1.4;
          f.c.pose.legs = 'walk'; f.c.pose.stride = steps * 4 * Math.PI;
        }
        stretched = up > 0;
        sag = clamp(1 - left / 6, 0, 1);
      },
      async lands(g) {
        if (!folk) return;
        me.pose.eyes = 'wide';
        await animate(440, g, t => {
          me.jump = 4 * 8 * me.s * t * (1 - t);
          sag = 1 - Math.min(1, me.jump / (6 * me.s));
          if (t > 0.55) stretched = false;
        });
        me.pose.eyes = 'right';
        await animate(700, g, t => {
          for (const [i, f] of folk.list.entries()) {
            f.c.pose.eyes = i ? 'left' : 'right';
            f.c.pose[i ? 'armL' : 'armR'] = 2.4 + Math.sin(t * Math.PI * 6) * 0.55;
          }
        });
        await Promise.all(folk.list.map(f => folk.down(g, f)));
      },
      clean() { props.delete(cloth); folk?.done(); },
    });
  },
};
