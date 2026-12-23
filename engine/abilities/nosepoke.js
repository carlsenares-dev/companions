// Pinocchio isn't afraid of anything, he says. The nose shoots out and pokes the pest. He would never hurt anybody, he
// says. Then it comes out for good, and off the pest flies.

import { wait, animate, clamp, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { say } from '../speech.js';
import { goAlong } from './goalong.js';
import { ledgeOf } from './weapons.js';
import { knockFlying } from './knockback.js';
import { longNose, pop, sideOn, chips } from './longnose.js';

const FAR = 26, NEAR = 11;       // how far off he likes them (his pixels)

export default {
  label: 'Pokes it with his nose',
  range: 'far',
  reach: 8,
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let nose = null;
    try {
      const base = me.anchor && baseOf(me.anchor), away = Math.abs(mite.x - me.x) / s;
      if (base && ledgeOf(mite) === base && away > FAR) await goAlong(g, base, mite.x - dir * (FAR - 4) * s);
      sideOn(me, dir);
      nose = longNose(me);
      // How long it has to be to get there: down at a small one, straight ahead at one of his size.
      const low = () => { const q = nose.root(), y = duel ? 0 : mite.y - 1.5 * mite.s - q.y, x = Math.max(NEAR * 0.4 * s, dir * (mite.x - q.x)); return { a: -Math.atan2(y, x), len: Math.hypot(x, y) / s }; };
      const aim = (k = 0) => { const l = low(); nose.angle = l.a; return Math.max(1, l.len - 1 + k); };
      p.eyes = 'center';
      if (duel) { say(g, "I'm not scared.", 700).catch(() => {}); await wait(260, g); } else await say(g, "I'm not scared.", 850);
      p.eyes = 'wide';
      aim();
      await animate(130, g, t => { nose.len = aim() * t * t; });
      mite.hit = 1;
      chips(me, nose.tip(), 3, dir);
      if (!duel) mite.x += dir * 2 * s;
      await wait(150, g);
      if (!duel) mite.hit = 0;
      await animate(200, g, t => { nose.len = clamp(aim() * (1 - 0.65 * t), 1, 60); });
      if (!duel && mite.alive) { p.eyes = 'closed'; await wait(120, g); p.eyes = 'center'; await say(g, 'I never hurt anybody.', 850); p.eyes = 'wide'; }
      if (mite.alive) {
        const l0 = nose.len;
        await animate(110, g, t => { nose.len = l0 + (aim(1) - l0) * t * t; });
        chips(me, nose.tip(), 4, dir);
        const flight = knockFlying(g, mite, dir, { far: 24, high: 15, ms: 720 });
        await pop(g, nose, nose.len + 3, { ms: 160 });
        await flight;
      }
      await wait(200, g);
      p.eyes = 'center';
      await pop(g, nose, 0, { ms: 320 });
      nose.angle = 0;
    } finally {
      nose?.end();
      if (isCurrent(g)) { p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    }
  },
};
