// The star that turns while it thinks, turning fast enough to carry it.
import { env, animate, wait } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

const INK = '#B45D47';
// Eight rays, every other one shorter: column, row, width, height from its middle.
const STAR = [[-5, 0, 11, 1], [0, -5, 1, 11], [-1, -1, 3, 3], ...[2, 3].flatMap(d => [[d, d, 1, 1], [-d, d, 1, 1], [d, -d, 1, 1], [-d, -d, 1, 1]])];

export default {
  label: 'Thinking rotor',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let angle = 0, grown = 0, speed = 0, last = 0;
    const star = { kind: 'spin', owner: me, drawFront() {
      if (!me.bbox) return;                                  // (nothing of it is drawn just now)
      const { ctx } = env, s = me.s, x = me.x, y = me.bbox.t - 6.5 * s, alpha = ctx.globalAlpha;
      ctx.fillStyle = INK;
      ctx.fillRect(x - s / 2, y, s, me.bbox.t - y);
      // The whole star turned, and at full speed a faint one just behind it.
      const drawn = (a, strength) => {
        ctx.save();
        ctx.globalAlpha = alpha * strength;
        ctx.translate(x, y); ctx.rotate(a); ctx.scale(grown * s, grown * s);
        for (const [c, r, w, h] of STAR) ctx.fillRect(c - 0.5, r - 0.5, w, h);
        ctx.restore();
      };
      if (speed > 0.6) drawn(angle - 0.3, 0.35);
      drawn(angle, 1);
    } };
    function spin(t, rate) {
      props.add(star);
      speed = rate;
      grown = Math.max(grown, rate);
      angle += Math.max(0, t - last) * rate / 110;
      last = t;
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 16, sway: [2, 880], tilt: 0.08,
      async leave(g) {
        pulse(me, 'squash');
        await animate(540, g, t => spin(t * 540, t));
        last = 0;
      },
      frame({ t, open }) { if (open) spin(t, open); },
      async lands(g) {
        if (!grown) return;
        last = 0;
        await animate(360, g, t => spin(t * 360, 1 - t));
        pulse(me, 'stretch');
        await animate(240, g, t => { grown = 1 - t; });
        await wait(60, g);
      },
      clean() { props.delete(star); },
    });
  },
};
