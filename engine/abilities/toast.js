// Toasting a pest with a tiny flame, the baby dragon's way: side-on to it, it puffs up its cheeks
// and wiggles while the fire builds up inside, smoke curling from its nose... then out comes a
// little burst of flame (breathe in firebreath.js), the pest flashing in it. Toasted and smoking,
// the pest runs off as fast as it can, a trail of smoke behind it, and is gone, and the baby dragon
// puffs a proud smoke ring after it. In a duel the flame is a hit, and the other smokes a moment.

import { clockNow } from '../clock.js';
import { flurry } from './knockback.js';
import { clamp, rand, pick, tick, wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { pestLeaves } from '../pests.js';
import { ledgeOf } from './weapons.js';
import { fireOf } from './fire.js';
import { breathe } from './firebreath.js';
import { turnTo } from './jump.js';
import { noseOf, wisp, smokeRing, SMOKE } from './smokering.js';

const SOOT = ['#3A3332', '#5A514E', '#8A817C'];

// Smoke rising off something toasted at (x, y).
const smoulder = (s, x, y) => fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y, vx: rand(-2, 2) * s, vy: -rand(5, 9) * s,
  life: rand(450, 700), size: rand(0.5, 0.9), color: pick(Math.random() < 0.3 ? SOOT : SMOKE), shrink: true, fade: 0.8, wobble: true });

export default {
  label: 'Small flame',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1, fire = fireOf(me);
    turnTo(me, dir);
    await miteTo(g, mite, me.x + dir * 18 * s, 600);             // (a pest comes a little closer; in a duel nobody comes)
    try {
      // Cheeks full, the fire building up: a wiggle, smoke from its nose.
      p.variant = 'puff';
      for (let k = 0; k < 3; k++) {
        pulse(me, 'sideSquash');
        wisp(me, noseOf(me), 2);
        await wait(230, g);
      }
      // A little burst of flame.
      p.variant = 'breath';
      flurry(g, mite, 80);
      await breathe(g, mite, 450, fire);
      p.variant = null;
    } finally { p.variant = null; }
    mite.hit = 1;
    fx.burst(mite.x, mite.y - 2 * s, s, [...SOOT, fire[1]], 10, 8, -10, 500);
    if (mite.foe) {                                           // a hit, and the other smokes a moment
      killMite(mite);
      const foe = mite.foe, t0 = clockNow();
      while (clockNow() - t0 < 700) { await wait(70, g); if (foe.bbox) smoulder(s, foe.x, foe.bbox.t); }
    } else {
      // Off it runs, smoking, as far as its surface goes, and it's gone.
      await wait(250, g);
      mite.hit = 0;
      const geo = ledgeOf(mite)?.geom();
      if (geo) {
        const x = clamp(mite.x + dir * 40 * s, geo.x1 + 4 * s, geo.x2 - 4 * s);
        let done = false;
        miteTo(g, mite, x, 650).catch(() => {}).finally(() => { done = true; });
        while (!done) { await tick(g); if (Math.random() < 0.5) smoulder(s, mite.x, mite.y - 3 * s); }
      }
      if (mite.alive) await pestLeaves(g, mite);
    }
    // A proud smoke ring after it.
    const nose = noseOf(me);
    smokeRing(me, nose.x + dir * s, nose.y - s, { dir });
    await wait(500, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
