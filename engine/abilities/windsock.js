import { easeInOut, wait } from '../core.js';
import { setShape } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { wear } from './inchworm.js';
import { letDown } from './letdown.js';

export default {
  label: 'Windsock',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    let air = 0, time = 0;
    const wind = { kind: 'wind', owner: me, draw(now) {
      if (air < 0.6) return;
      const cuff = bodyPoint(me, [4, 1]), px = [];
      for (let i = -1; i <= 1; i++) {
        const d = Math.floor((time / 28 + 5 * i + 12) % 12);
        for (let j = 0; j < 6; j++) {
          const x = d + j - 14;
          if (x >= 0) continue;
          const y = Math.round(i * (1 + x * x / 42) + Math.sin(time / 160 + i));
          px.push([x * me.face, y, j < 2 ? '#579BBC' : '#93D9EE']);
        }
      }
      blit(px, cuff.x, cuff.y, me.s, now, me.look);
    } };
    return letDown(spot, g, from, {
      opens: 400, sink: 23, sway: [5, 2100],
      frame({ t, open, left }) {
        time = t;
        air = easeInOut(Math.min(open, t / 420, left / 11, 1));
        props.add(wind);
        me.rotAround = 'center';
        me.rot = -me.face * air * (1.35 + 0.18 * Math.sin(t / 95));
        setShape(me, air > 0.65 ? 'pulled' : 'normal');
        me.pose.eyes = 'up';
      },
      async lands(g) {
        wear(me, 'arch');
        await wait(180, g);
        wear(me, 'reach');
        await wait(220, g);
        wear(me, null);
      },
      clean: () => props.delete(wind),
    });
  },
};
