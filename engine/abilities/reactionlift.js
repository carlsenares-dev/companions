import { animate, clamp, env, lerp } from '../core.js';
import { handPoint } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { above, HEART, LAUGH, THUMB } from './teamsui.js';
import { letDown } from './letdown.js';

export default {
  label: 'Reaction balloons',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let open = 0, gone = 0;
    const bunch = { owner: me, kind: 'reactions', drawFront(now) {
      const ctx = env.ctx, s = me.s;
      ctx.save();
      ctx.strokeStyle = '#9183C3';
      ctx.lineWidth = Math.max(1, s * 0.55);
      for (const [i, icon] of [HEART, THUMB, LAUGH].entries()) {
        const rise = clamp(3 * open - i, 0, 1), fly = clamp(3 * gone - i, 0, 1);
        if (!rise || fly === 1) continue;
        const hand = handPoint(me, i === 1 ? 'R' : 'L'), d = [-1, 1, 0][i];
        const high = above(me, (d ? 6 : 13) + 10 * fly + Math.sin(now / 290 + i * 2));
        const x = lerp(hand.x, high.x + d * (9 + 3 * fly) * s, rise), y = lerp(hand.y, high.y, rise);
        ctx.beginPath();
        ctx.moveTo(lerp(hand.x, x, fly), lerp(hand.y, y, fly));
        ctx.lineTo(x, y);
        ctx.stroke();
        const u = Math.max(1, Math.round(s * rise * (1 - fly)));
        blit(icon, x - u / 2, y - u / 2, u, now, null);
      }
      ctx.restore();
    } };
    function catchAll(t) {
      props.add(bunch);
      open = t;
      p.armL = p.armR = 'up';
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 620, sink: 18, sway: [4, 1950], tilt: 0.1,
      leave: g => animate(730, g, catchAll),
      frame({ open, t }) {
        if (!open) return;
        catchAll(open);
        p.legs = 'walk'; p.stride = t / 180;
      },
      async lands(g) {
        if (!open) return;
        catchAll(1);
        await animate(820, g, t => {
          gone = t;
          if (t > 0.5) p.armR = 'side';
          if (t > 0.75) p.armL = 'side';
        });
      },
      clean: () => props.delete(bunch),
    });
  },
};
