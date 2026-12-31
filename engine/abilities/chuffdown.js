import { animate, easeInOut, env } from '../core.js';
import { props } from '../stage.js';
import { cloudAt, crank, exhaust } from './steamparts.js';
import { fallen, fallTime, letDown } from './letdown.js';

export default {
  label: 'Chuff down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let puff = 0, room = 0;
    const jet = { owner: me, kind: 'jet', draw(now) {
      if (!puff || puff >= 1 || room < 3) return;
      const s = me.s, ctx = env.ctx;
      ctx.save();
      ctx.globalAlpha *= 1 - puff ** 3;
      ctx.fillStyle = '#87AEC8';
      const reach = Math.round(Math.min(room - 3, puff * 10));
      ctx.fillRect(Math.round(me.x - s), Math.round(me.y - 3 * s), 2 * s, (3 + reach) * s);
      for (const d of [-1, 0, 1]) {
        const y = Math.min(room - 3, puff * (d ? 9 : 12));
        cloudAt(me.x + Math.round(d * 7 * puff) * s, me.y + Math.round(y) * s, s, now);
      }
      ctx.restore();
    } };
    return letDown(spot, g, from, {
      leave: g => animate(320, g, t => crank(me, 4 * t)),
      flight({ height, pace }) {
        props.add(jet);
        const steps = Math.max(1, Math.round(height / 16)), step = height / steps;
        const first = fallTime(step, pace), beat = 0.62, duration = first + beat * (steps - 1);
        return { duration, at(t) {
          if (t < first) return { down: fallen(t, pace), open: 0 };
          const cycles = (t - first) / beat, phase = cycles % 1;
          puff = Math.min(1, phase * 1.65);
          crank(me, phase * 4);
          const down = step * (1 + Math.floor(cycles) + easeInOut(phase));
          return { down, open: 1 };
        } };
      },
      frame({ left }) {
        room = left;
        p.eyes = puff < 0.35 ? 'wide' : 'down';
        p.armL = p.armR = 1.6 - puff;
      },
      async lands(g) {
        puff = 0;
        exhaust(me, 5);
        await animate(340, g, t => crank(me, 4 * t));
      },
      clean: () => props.delete(jet),
    });
  },
};
