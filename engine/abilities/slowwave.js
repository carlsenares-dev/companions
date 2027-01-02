// Waving, very slowly: it turns to a friend on screen (or to you), and up comes its long arm, ever
// so slowly... it waves, twice, as slowly as anything ever waved, beaming, and down the arm comes
// again. It takes ages; by the time it's done the friend may well have gone.

import { wait, animate, lerp, easeInOut } from '../core.js';
import { cast, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const UP = 2.5;                      // its arm raised to wave (radians out from hanging down)
const SWAY = 0.38;                   // how far it waves to each side

export default {
  label: 'Waves slowly',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    // The nearest friend on screen, if there is one: it waves that way, with the arm on that side.
    const friend = cast.filter(o => o !== me && o.alpha > 0.5).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    const side = friend ? Math.sign(friend.x - me.x) || 1 : 1, arm = side > 0 ? 'armR' : 'armL';
    p.eyes = friend ? (side > 0 ? 'right' : 'left') : 'center';
    try {
      await wait(500, g);
      await animate(3200, g, t => { p[arm] = UP * easeInOut(t); });
      for (let i = 0; i < 2; i++) {
        await animate(1300, g, t => { p[arm] = UP + SWAY * Math.sin(2 * Math.PI * t); });
      }
      fx.heart(me.x + side * 8 * s, me.y - 17 * s, s);
      await wait(500, g);
      await animate(2400, g, t => { p[arm] = lerp(UP, 0, easeInOut(t)); });
    } finally { p[arm] = 'side'; }
    p.eyes = 'center';
  },
};
