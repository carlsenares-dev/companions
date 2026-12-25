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
  label: 'Count to 3',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, { foe } = mite;
    let dir = Math.sign(mite.x - me.x) || 1;
    // Beside it, on the other side. (Another companion in a duel is as wide as it is, and doesn't come any closer by itself.)
    const beside = () => (foe ? foe.x + dir * (foe.shape.bw / 2 * foe.s + (me.shapes.side.bw / 2 + 3) * s) : mite.x + dir * GAP * s);
    // ...and however high it takes to clear it.
    const over = foe ? Math.max(11, (foe.shape.bh + foe.shape.leg) * foe.s / s * 1.3) : 11;
    standHere(me);
    setShape(me, 'side', 'side', dir);
    miteTo(g, mite, me.x + dir * GAP * s, 620).catch(() => {});
    await wait(foe ? 60 : 660, g);
    try {
      // Over it, and back over it.
      for (let n = 1; n <= 2; n++) {
        setShape(me, 'side', 'side', dir);
        pulse(me, 'sideSquash');
        await wait(foe ? 80 : 130, g);
        await leap(g, beside, { over, ms: foe ? 320 : 440 });
        number(me, n, me.x, landed(me));
        dir = -dir;
        await wait(foe ? 60 : 170, g);
      }
      // Three.
      setShape(me, 'side', 'side', dir);
      pulse(me, 'sideSquash');
      p.eyes = 'closed';
      await wait(foe ? 100 : 200, g);
      await leap(g, () => mite.x, { over: Math.max(16, over), ms: foe ? 380 : 540, dust: 0 });
      mite.hit = 1;
      fx.burst(me.x, me.y - s, s, [...DUST, mite.colors[0]], 14, 11, 16, 400);
      wisps(me, 5, { rise: 7, spread: 8 });
      killMite(mite);
      number(me, 3, me.x, landed(me), '#E0A02C');
      pulse(me, 'sideSquash');
      await wait(foe ? 260 : 450, g);
      setShape(me, 'normal', 'front');
      await animate(foe ? 320 : 420, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
    } finally { me.jump = 0; p.eyes = 'center'; }
    await wait(foe ? 60 : 200, g);
  },
};
