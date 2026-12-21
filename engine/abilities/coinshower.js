// A shower of coins (King Midas). He pulls out a handful of gold coins and flings them high into the
// air over it, and down they rain on it, spinning and glinting, clinking off it and bouncing away
// all round, until it's had enough. He laughs: there's plenty more where those came from.

import { wait, animate, rand } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { coinPx } from './goldcoin.js';
import { glints, SPARKS } from './gilded.js';

const COINS = 16;                // how many come down
const HIGH = 30;                 // how high over it they're flung (its pixels)

// A coin flying from a to b (screen points) in ms, spinning (a particle), up or down as it goes.
function fling(a, b, ms, s) {
  const T = ms / 1000, vy = (b.y - a.y) / T - 0.5 * 90 * s * T;
  fx.emit({ kind: 'sprite', art: coinPx(Math.floor(rand(0, 4))), x: a.x, y: a.y, vx: (b.x - a.x) / T, vy, g: 90 * s, life: ms, scale: s, fade: 1 });
}

export default {
  label: 'A shower of coins',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      // A handful of coins, and a fling up into the air.
      p.armR = 'hold';
      await wait(160, g);
      glints(handPoint(me, 'R').x, handPoint(me, 'R').y, s, 3, 1);
      await wait(220, g);
      p.armR = 'up';
      pulse(me, 'stretch');
      const hand = handPoint(me, 'R'), over = () => ({ x: mite.x, y: (mite.foe ? mite.y : groundOf(mite)) - HIGH * s });
      for (let k = 0; k < 6; k++) fling(hand, { x: over().x + rand(-6, 6) * s, y: over().y + rand(-4, 4) * s }, rand(380, 480), s);
      p.eyes = 'up';
      await wait(420, g);
      // Down they rain on it, clinking and bouncing away.
      p.eyes = dir > 0 ? 'right' : 'left';
      p.armR = 'side';
      let landed = 0;
      for (let k = 0; k < COINS; k++) {
        const to = { x: mite.x + rand(-4, 4) * s, y: (mite.foe ? mite.y : groundOf(mite) - 2 * s) + rand(-1, 1) * s }, ms = rand(260, 340);
        fling({ x: to.x + rand(-3, 3) * s, y: to.y - HIGH * s }, to, ms, s);
        if (k >= 3) {                                     // (each lands a moment after it set off)
          landed++;
          const at = { x: mite.x + rand(-3, 3) * s, y: (mite.foe ? mite.y : groundOf(mite) - 2 * s) };
          fx.burst(at.x, at.y, s, SPARKS, 3, 6, 0, 200);
          fx.emit({ kind: 'sprite', art: coinPx(Math.floor(rand(0, 4))), x: at.x, y: at.y, vx: rand(-14, 14) * s, vy: -rand(10, 18) * s, g: 70 * s, life: rand(380, 520), scale: s, fade: 0.8 });
          if (landed === 2) mite.hit = 1;
        }
        await wait(rand(60, 100), g);
      }
      await wait(260, g);
      mite.hit = 0;
      killMite(mite);
      // He laughs.
      p.swap = { M: 'o' };
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) await animate(180, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
      me.bob = 0;
    } finally {
      p.swap = null;
      me.bob = 0;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    await wait(150, g);
  },
};
