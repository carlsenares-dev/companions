// A scratch flurry: it lets the other come close, rears up and goes at it with both little paws, a
// whirl of quick swipes, scratch marks flashing, and a last big swipe that sends it tumbling. In a
// duel it's a flurry up close, the first swipe that lands costing a hit.

import { wait, animate, lerp } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { linePx } from '../pixels.js';
import { turnTo } from './jump.js';
import { groundOf, stepUp } from './weapons.js';

const PAW = 7;                   // so far in front of its middle its paw gets (its pixels)
const MARK = '#FFFFFF', SHADE = '#E8E2F0';

// Three scratch marks across (x, y), slanting, gone in a moment.
function scratch(x, y, s, dir) {
  const u = Math.max(1, Math.round(s / 2));
  for (let k = -1; k <= 1; k++) {
    fx.emit({ kind: 'sprite', art: linePx(0, 0, dir * 3, 4, k ? SHADE : MARK), x: x + k * 2 * u - dir * 2 * u, y: y - 2 * u + k * u, life: 160, scale: u });
  }
}

export default {
  label: 'Claw scratch',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || me.face || 1;
    await miteTo(g, mite, me.x + dir * 11 * s, 700);
    if (!mite.alive) return;
    turnTo(me, dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      // Up on its toes, paws raised... (In a duel it goes right up to the other.)
      await stepUp(g, mite, dir, PAW, 200, t => { p.armR = 2.4 * t; me.jump = s * t; });
      // ...a whirl of quick swipes.
      for (let k = 0; k < 6; k++) {
        await animate(90, g, t => { p.armR = lerp(k % 2 ? 0.6 : 2.6, k % 2 ? 2.6 : 0.6, t); });
        const h = handPoint(me, 'R');
        scratch((h.x + mite.x) / 2, Math.min(h.y, mite.y - 2 * s), s, dir);
        if (k === 1) mite.hit = 1;
        if (k === 2) mite.hit = 0;
        pulse(me, 'sideSquash');
      }
      // A last big swipe: off it tumbles.
      await animate(140, g, t => { p.armR = lerp(2.8, 0.3, t); });
      fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...mite.colors], 7, 9, 10, 340);
      if (!duel) {
        const x0 = mite.x, y0 = mite.y, ground = groundOf(mite);
        mite.ledge = null;
        await animate(400, g, t => { mite.x = x0 + dir * 10 * s * t; mite.y = lerp(y0, ground, t) - 6 * s * Math.sin(Math.PI * t); });
      }
      killMite(mite);
      me.jump = 0;
      await wait(350, g);
    } finally { p.armR = 'side'; p.eyes = 'center'; me.jump = 0; }
    setShape(me, 'normal', 'front');
  },
};
