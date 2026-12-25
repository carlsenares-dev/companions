// Counted out: a pest isn't counted to sleep, it's counted out. The sheep hops over it, "1", and back
// over it, "2", as if it were the fence, and on "3" it doesn't quite clear it.

import { wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo, standHere } from '../acts.js';
import * as fx from '../particles.js';
import { leap, DUST } from './farmhop.js';
import { landed, number } from './countsheep.js';
import { wisps } from './woolcloud.js';

const GAP = 12;                  // where it lands beside the pest, its pixels from it

export default {
  label: 'Counts it out',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    let dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    setShape(me, 'side', 'side', dir);
    miteTo(g, mite, me.x + dir * GAP * s, 620).catch(() => {});
    await wait(660, g);
    try {
      // Over it, and back over it.
      for (let n = 1; n <= 2; n++) {
        setShape(me, 'side', 'side', dir);
        pulse(me, 'sideSquash');
        await wait(130, g);
        await leap(g, () => mite.x + dir * GAP * s, { over: 11, ms: 440 });
        number(me, n, me.x, landed(me));
        dir = -dir;
        await wait(170, g);
      }
      // Three.
      setShape(me, 'side', 'side', dir);
      pulse(me, 'sideSquash');
      p.eyes = 'closed';
      await wait(200, g);
      await leap(g, () => mite.x, { over: 16, ms: 540, dust: 0 });
      mite.hit = 1;
      fx.burst(me.x, me.y - s, s, [...DUST, mite.colors[0]], 14, 11, 16, 400);
      wisps(me, 5, { rise: 7, spread: 8 });
      killMite(mite);
      number(me, 3, me.x, landed(me), '#E0A02C');
      pulse(me, 'sideSquash');
      await wait(450, g);
      setShape(me, 'normal', 'front');
      await animate(420, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
    } finally { me.jump = 0; p.eyes = 'center'; }
    await wait(200, g);
  },
};
