import { clamp, lerp, wait } from '../core.js';
import { spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { onTime, ringProp, leftBehind, upToDate } from './lagparts.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Late landing',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let copy, ring, trail;
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        const { x, y } = me, first = fallTime(height, pace), late = first + 0.46;
        const steps = clamp(Math.ceil(height / 22), 2, 6), beat = 0.32;
        let ahead = 0, last = -1;
        copy = onTime(me, () => {
          const end = spotPoint(me, spot);
          return end && { x: lerp(x, end.x, ahead), y: lerp(y, end.y, ahead),
            pose: { eyes: ahead < 1 ? 'down' : 'up', legs: ahead < 1 ? 'spread' : 'stand' } };
        });
        ring = ringProp(me);
        trail = leftBehind(me);
        return { duration: late + steps * beat, at(t) {
          ahead = Math.min(1, fallen(t, pace) / (height || 1));
          ring.k = clamp(Math.min(t, late - t) * 7, 0, 1);
          p.variant = t < late ? 'half' : null;
          p.eyes = t < first ? 'center' : t < late ? 'down' : 'wide';
          const n = Math.max(0, (t - late) / beat), i = Math.floor(n);
          if (t >= late && i !== last && i < steps) {
            trail.leave();
            last = i;
          }
          const u = (i + Math.min(1, (n - i) * 1.65)) / steps;
          return { down: height * u, across: Math.min(1, u), open: 0 };
        } };
      },
      async lands(g) {
        props.delete(copy);
        upToDate(me);
        await wait(260, g);
      },
      clean() { for (const prop of [copy, ring, trail]) props.delete(prop); },
    });
  },
};
