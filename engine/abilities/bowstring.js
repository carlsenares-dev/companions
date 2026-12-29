// She tests her bowstring: she takes her bow off her back side-on, holds it out and slowly draws the
// string back without an arrow, and lets it go: it twangs, quivering, a few little lines of sound
// coming off it. She listens with her head tilted, tries it once more, nods, and slings it back.
//
// It needs her bow and its "bowPulled" and "bowTwang" looks (archery.js).

import { wait, animate } from '../core.js';
import { pulse } from '../companion.js';
import * as fx from '../particles.js';
import { takeBow, putAway, swing, lower, UP } from './archery.js';
import { fist } from './weapons.js';

export default {
  label: 'Tests bow',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.random() < 0.5 ? -1 : 1;
    try {
      await takeBow(g, dir);
      await swing(g, Math.PI / 2, 300);
      for (let k = 0; k < 2; k++) {
        // Slowly back...
        p.grip = 'bowPulled';
        await wait(k ? 420 : 620, g);
        // ...and let go: it twangs.
        const h = fist(me);
        await animate(420, g, t => {
          p.grip = Math.floor(t * 14) % 2 ? 'bowTwang' : UP;
          if (Math.random() < 0.5) fx.emit({ kind: 'square', x: h.x - dir * 2 * s, y: h.y + (Math.random() < 0.5 ? -3 : 3) * s, vx: -dir * 10 * s, vy: (Math.random() - 0.5) * 10 * s,
            life: 260, size: 0.4, color: '#FFFFFF', fade: 0.8 });
        });
        p.grip = UP;
        // She listens, her head tilted.
        me.rot = -dir * 0.06;
        await wait(k ? 500 : 700, g);
        me.rot = 0;
      }
      pulse(me, 'sideSquash');                                // a nod: it's good
      await wait(260, g);
      await lower(g);
    } finally {
      putAway(me);
      me.rot = 0;
    }
  },
};
