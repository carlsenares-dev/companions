import { animate, env, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { drawPage } from './wordpage.js';
import { letDown } from './letdown.js';

export default {
  label: 'Flying book',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let spread = 0, angle = 0;
    const book = { kind: 'pages', owner: me, draw() {
      const s = me.s, ctx = env.ctx, spine = pointOf(me, [5.5, 5]);
      for (const d of [-1, 1]) {
        ctx.save();
        ctx.translate(Math.round(spine.x + d * Math.round(4 * spread) * s), Math.round(spine.y));
        ctx.scale(d, 1);
        ctx.rotate(angle);
        ctx.fillStyle = me.look.color('@D', 0, 0, 0);
        ctx.fillRect(0, 4 * s, 14 * s, 2 * s);
        if (d > 0) {
          ctx.fillStyle = '#DE424C';
          ctx.fillRect(9 * s, 5 * s, 2 * s, 3 * s);
        }
        drawPage(ctx, 0, -5 * s, s, { w: 13, h: 9, first: 4, typed: 22, greet: false });
        ctx.restore();
      }
    } };
    function open(k, flap = 0) {
      props.add(book);
      p.armL = p.armR = 'none';
      spread = k;
      angle = -1.55 + k * (1.42 + flap);
    }
    return letDown(spot, g, from, {
      opens: 440, sink: 19,
      leave: g => animate(390, g, open),
      frame({ t, open: k, left }) {
        if (!k) return;
        const wave = Math.sin(t / 145) * Math.min(1, left / 8);
        open(k, wave * 0.39);
        me.bob = -Math.round(wave * 1.6 * me.s);
        p.eyes = wave < 0 ? 'left' : 'right';
      },
      async lands(g) {
        if (!spread) return;
        p.eyes = 'closed';
        await animate(240, g, t => open(1 - t * t));
        props.delete(book);
        p.eyes = 'wide';
        await wait(230, g);
      },
      clean: () => props.delete(book),
    });
  },
};
