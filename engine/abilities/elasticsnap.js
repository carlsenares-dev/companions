// A sock's cuff is elastic, and that's all it needs: it lets the pest come close, pulls itself up long
// and thin, leans back, further, trembling, and lets go. Snap! It whips over and the pest is gone,
// while it's still wobbling back into shape.
//
// It needs a shape called "pulled": long and thin.

import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo, standHere } from '../acts.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';
import { wobble } from './bounce.js';

const BACK = 0.62, OVER = 1.05;        // how far it leans back, and whips over (radians)
const CLOSE = 14;                      // how close it lets the pest come (its pixels)

// Leaning over by a (radians), on its heel or its toes, so nothing goes into the ground.
const lean = (me, a) => { me.rot = a; me.jump = Math.abs(Math.sin(a)) * 8 * me.s; };

export default {
  label: 'Snaps like elastic',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    setShape(me, 'normal', 'front', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    const coming = miteTo(g, mite, me.x + dir * CLOSE * s, 800);
    coming.catch(() => {});
    try {
      // Up it pulls itself, and back.
      setShape(me, 'pulled', 'front', dir);
      me.rotAround = 'feet';
      await animate(520, g, t => { lean(me, -dir * BACK * easeOut(t)); });
      await coming;
      p.eyes = 'closed';
      await animate(380, g, t => { lean(me, -dir * (BACK + 0.05 * Math.sin(t * Math.PI * 10))); });
      // Snap!
      await animate(90, g, t => { lean(me, dir * lerp(-BACK, OVER, t * t)); });
      for (let i = 0; i < 6; i++) {
        const a = dir * (0.1 + i * 0.16);
        fx.emit({ kind: 'square', x: me.x + Math.sin(a) * 19 * s, y: me.y - Math.cos(a) * 19 * s, vx: dir * 5 * s, vy: 4 * s, life: 220, size: 0.7, color: '#FFFFFF', fade: 0.8 });
      }
      const gone = knockFlying(g, mite, dir, { far: 20, high: 13, ms: 640 });
      gone.catch(() => {});
      setShape(me, 'normal', 'front', dir);
      // Back it swings, a little less every time.
      await animate(620, g, t => { lean(me, dir * OVER * (1 - t) ** 2 * Math.cos(t * Math.PI * 5)); });
      lean(me, 0);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wobble(g, 2);
      await gone;
    } finally {
      lean(me, 0);
      setShape(me, 'normal', 'front', dir);
      p.eyes = 'center';
    }
  },
};
