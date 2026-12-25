// The ahuizotl and a pest: he wouldn't hurt a fly. The hand on his tail comes over his head, taps it on the back,
// takes aim, and flicks it away with one finger. He didn't see anything.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';
import { onFours } from './bluedye.js';
import { tailHand, goes, goesHome, waves } from './tailhand.js';

export default {
  label: 'His tail flicks a pest away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const tall = () => (mite.foe ? mite.foe.shape.bh * 0.5 : mite.tall || 4) * mite.s;
    let hand = null;
    try {
      onFours(me, 'side', dir);
      p.eyes = duel ? 'center' : 'wide';
      hand = tailHand(me, { front: true });
      const near = (k, h = 0) => () => ({ x: mite.x - dir * k * s, y: mite.y - tall() - h * s });
      if (!duel) {
        await wait(300, g);
        await goes(g, hand, near(0, 13), 520, { rot: Math.PI, look: 'point', arc: 12 });
        // Tap, tap. Hello?
        for (let k = 0; k < 2; k++) { await goes(g, hand, near(0, 7), 90); mite.hit = 0.4; await goes(g, hand, near(0, 10), 120); mite.hit = 0; }
        await wait(260, g);
        p.eyes = 'closed';
      }
      await goes(g, hand, near(7, 4), duel ? 230 : 300, { rot: dir * 2.9, look: 'fist', arc: duel ? 10 : 2 });
      await wait(duel ? 60 : 320, g);
      hand.look = 'point';
      await goes(g, hand, near(6, 1), 70, { rot: dir * 1.45 });
      const flight = knockFlying(g, mite, dir, { far: duel ? 16 : 30, high: duel ? 9 : 16, ms: duel ? 420 : 720 });
      await wait(duel ? 90 : 420, g);
      if (!duel) { p.eyes = 'up'; fx.star(hand.x, hand.y - 8 * s, 380); }
      hand.front = false;
      const home = goesHome(g, hand, duel ? 260 : 520);
      home.catch(() => {});
      await flight; await home;
      if (duel) return;
      hand.end(); hand = null;
      onFours(me); p.eyes = 'up';
      hand = tailHand(me);
      await waves(g, hand, 2);
      await wait(300, g);
    } finally {
      hand?.end();
      p.eyes = 'center';
      if (p.variant) p.variant = null;
      setShape(me, 'normal', 'front');
    }
  },
};
