// Curling into a spiky ball, a hedgehog's answer to anything that startles it: it jumps, curls up
// tight (curlball.js) and trembles while the pest comes closer, then rolls at it, and the pest runs
// into its spines and goes flying, a puff of spine tips where they meet. It bounces back, peeks out
// and unrolls. In a duel the other is pricked the same way.

import { animate, wait, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo, killMite } from '../acts.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { ledgeOf } from './weapons.js';
import { knockFlying, IMPACT } from './knockback.js';
import { rollAlong } from './ballroll.js';
import { curlUp, tremble, uncurl, ballRadius } from './curlball.js';
import { curledBall, settle } from './curlroll.js';

export default {
  label: 'Curls into a spiky ball',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const ledge = (me.anchor && baseOf(me.anchor)) || ledgeOf(mite);
    // Eek: a jump, and into its ball.
    setShape(me, 'side', 'side', dir);
    await animate(200, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); });
    me.jump = 0;
    await curlUp(g, dir, { quick: true });
    let flying = null;
    try {
      miteTo(g, mite, me.x + dir * 17 * s, 650).catch(() => {});
      await tremble(g, 650);
      // It rolls at it, and the pest runs into its spines.
      const ball = curledBall(me), R = ballRadius(me);
      me.rotAround = 'center';
      if (ledge) await rollAlong(g, ball, ledge, () => mite.x - dir * (R - 1) * s, { ms: 360, ease: t => t * t });
      fx.burst(me.x + dir * R * s, me.y - R * s, s, IMPACT, 8, 9, 0, 300);
      flying = knockFlying(g, mite, dir, { far: 20, high: 12, ms: 650 });
      flying.catch(() => {});                              // awaited below
      // It bounces back off.
      if (ledge) await rollAlong(g, ball, ledge, me.x - dir * 7 * s, { ms: 380, ease: easeOut });
      await settle(g, ball, 0.15, 260);
      await flying;
    } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    if (mite.alive) killMite(mite);
    await wait(150, g);
    await uncurl(g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
