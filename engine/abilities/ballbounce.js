// The halves click together just in time. Three smaller and smaller ricochets.
import { animate, easeOut } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { star } from '../particles.js';
import { radiusOf, shellOf } from './hamsterball.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Ball bounce',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let ball;
    function close(t) {
      ball ??= shellOf(me);
      ball.r = Math.max(radiusOf(me), Math.ceil((4 - (me.rig?.hatTop ?? 0)) / 2));
      ball.split = Math.round(9 * (1 - t * t));
      ball.alpha = Math.min(1, 3 * t);
      me.jump = 2 * t * me.s;
      if (t === 1 && !ball.shut) {
        ball.shut = true;
        star(me.x, me.y - 2 * ball.r * me.s, 340);
      }
    }
    return letDown(spot, g, from, {
      leave: g => animate(280, g, close),
      flight({ height, pace }) {
        const duration = fallTime(height, pace);
        return { duration, at: t => ({ down: fallen(t, pace), open: Math.min(1, t / Math.min(0.35, duration || 1)) }) };
      },
      frame({ t, open }) {
        close(from ? 1 : open);
        ball.angle = me.face * t / 170;
        p.legs = 'walk'; p.stride = t / 45;
      },
      async lands(g) {
        me.jump = 2 * me.s;
        for (const h of [14, 6, 2]) {
          const a = ball.angle;
          p.eyes = 'closed';
          await animate(2000 * fallTime(h, 0), g, t => {
            ball.air = 4 * h * me.s * t * (1 - t);
            ball.angle = a + me.face * t * Math.sqrt(h);
            me.jump = ball.air + 2 * me.s;
            if (t > 0.18) p.eyes = 'center';
          });
          pulse(me, 'squash');
        }
        await animate(320, g, t => {
          ball.split = Math.round(8 * easeOut(t)); ball.alpha = 1 - t;
          me.jump = 2 * me.s * (1 - t);
        });
      },
      clean: () => props.delete(ball),
    });
  },
};
