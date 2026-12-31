// A passer-by rises out of the flat shadow, still walking.
import { animate } from '../core.js';
import { castOutline, eyesAt } from './shadowcast.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

export default {
  label: 'Passing shadow',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, veil = me.veil;
    let rise = 0, stride = 0;
    const passer = { owner: me, kind: 'passer', draw(now) {
      const { x, y, s } = me, sunk = Math.round(26 * (1 - rise)) * s;
      castOutline(me, now, ctx => {
        const bar = (c, r, w, h) => ctx.fillRect(c * s, r * s, w * s, h * s);
        bar(2, -26, 1, 15);
        for (let i = 0; i <= 10; i++) {
          const top = -25 + Math.round(i * i / 23);
          bar(2 - i, top, 1 + 2 * i, -20 - top);
        }
        for (let i = -8; i <= 12; i += 5) bar(i, -20, 1, 2);
        bar(-6, -17, 6, 7);
        bar(-7, -16, 8, 5);
        bar(-5, -10, 4, 5);
        bar(-6, -9, 6, 5);
        bar(0, -12, 3, 2);
        bar(-2, -11, 4, 3);
        for (const d of [-1, 1]) {
          ctx.save();
          ctx.translate(-3 * s, -5 * s);
          ctx.rotate(d * stride);
          bar(-1, 0, 2, 5);
          bar(1, 4, 1, 1);
          ctx.restore();
        }
      }, { x, y, up: 28 * s, w: 14 * s, sunk });
      if (rise > 0.5) eyesAt(me, [-4, -1].map(c => [x + c * s, y + Math.min(-2 * s, sunk - 14 * s)]));
    } };
    const hidden = () => [];
    function emerge(u) {
      props.add(passer);
      rise = u;
      me.pose.variant = 'flat';
      me.veil = u > 0.5 ? hidden : veil;
    }
    return letDown(spot, g, from, {
      opens: 440, sink: 26, sway: [6, 2500],
      leave: g => animate(460, g, emerge),
      frame({ t, open }) {
        if (open) emerge(open);
        stride = 0.7 * Math.sin(t / 145);
      },
      async lands(g) {
        if (rise) await animate(370, g, t => emerge(1 - t * t));
      },
      clean() { me.veil = veil; props.delete(passer); },
    });
  },
};
