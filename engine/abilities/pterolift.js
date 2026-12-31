import { animate, easeOut, env } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { headTop } from './ontop.js';
import { pteroPx } from './runnergame.js';
import { drift, fallTime, letDown } from './letdown.js';

export default {
  label: 'Pterosaur lift',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    let delay, away = -1;
    const helper = { kind: 'pterosaur', owner: me, drawFront(now) {
      const s = me.s, q = headTop(me), px = pteroPx(now, dir);
      px.push([3 * dir, -6, '@W']);
      for (const x of [-3, -1]) {
        for (let y = -1; y < 4; y++) px.push([dir * x, y, y < 2 ? '@main' : '#DC963E']);
        px.push([dir * (x + 1), 3, '#FFBF54']);
      }
      const x = q.x + dir * (2 + 19 * away) * s, y = q.y - (4 + 8 * away ** 2) * s;
      const ctx = env.ctx;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (1 - Math.abs(away)) * 4);
      blit(px, x - s / 2, y, s, now, me.look);
      ctx.restore();
    } };
    function flap(t) {
      setShape(me, 'side', 'side', dir);
      p.armR = 1.5 + 1.1 * Math.sin(t / 36);
      p.eyes = 'center';
    }
    return letDown(spot, g, from, {
      leave: g => animate(390, g, t => flap(390 * t)),
      flight({ height, pace }) {
        delay = Math.min(480, 560 * fallTime(height, pace));
        return drift({ height, pace, fell: true }, { delay, opens: delay / 2, sink: 20 });
      },
      frame({ t, left }) {
        if (t < delay) flap(t);
        if (!delay || t < delay * 0.38) return;
        props.add(helper);
        away = t < delay ? easeOut((t / delay - 0.38) / 0.62) - 1 : 0;
        if (t >= delay) {
          p.armR = 'side';
          me.bob = -Math.round(me.s * Math.min(1, left / 4) * (1 - Math.cos((t - delay) / 53)));
        }
      },
      async lands(g) {
        if (!props.has(helper)) return;
        await animate(540, g, t => {
          away = t;
          p.armR = 2 + 0.8 * Math.sin(4 * Math.PI * t);
        });
      },
      clean: () => props.delete(helper),
    });
  },
};
