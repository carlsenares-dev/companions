// Stomping on a pest in its socks (the spider): it stalks up, crouches flat, wiggles its behind and
// jumps on it from above, and all eight socks patter down on it, tap-tap-tap-tap, too soft to hurt and
// far too many to bear. Fluff flies, the pest gives up, and the spider pulls up its socks.

import { wait, animate, clamp, rand, pick } from '../core.js';
import { flurry } from './knockback.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { shove, onSurface, groundOf } from './weapons.js';
import { wiggle, leapTo } from './yarnleap.js';
import { allColors } from './wool.js';

const FAR = 13;                  // it leaps from this far off, its pixels
const TAPS = 8;

export default {
  label: 'Sock stomp',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const from = onSurface(me, mite.x - dir * FAR * s);
    if (Math.abs(from - me.x) > 3 * s) {
      p.legs = 'walk'; p.stride = 0;
      const x0 = me.x;
      await shove(g, from, clamp(Math.abs(from - me.x) / (34 * s), 0.2, 0.9) * 1000, t => t, () => { p.stride = Math.abs(me.x - x0) / (1.8 * s); });
      p.legs = 'stand';
      setShape(me, 'side', 'side', dir);
    }
    await wiggle(g, dir, 420);
    // Onto it from above (where it is as it lands: it may have run).
    const front = mite.foe ? me.shapes.side.bw * s / 2 + 2 * mite.s : 2 * s;
    me.moving = true;
    try { await leapTo(g, () => ({ x: onSurface(me, mite.x - dir * front), y: me.y }), { over: 13, ms: 420 }); } finally { me.moving = false; }
    const q = me.anchor && baseOf(me.anchor).geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    // Eight socks, one after the other.
    const colors = allColors(me), y = groundOf(mite);
    flurry(g, mite, 140, 0.65);
    p.legs = 'walk';
    for (let k = 0; k < TAPS; k++) {
      p.stride = k * Math.PI;
      me.bob = k % 2 ? -Math.round(s * 0.8) : 0;
      if (mite.alive) mite.hit = k % 2;
      fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: y - rand(0, 2) * s, vx: rand(-8, 8) * s, vy: -rand(6, 14) * s, g: 40 * s, life: rand(320, 520), size: rand(0.5, 0.9), color: pick([...colors, '#FFF6E6']), fade: 1 });
      await wait(75, g);
    }
    me.bob = 0;
    if (mite.alive) killMite(mite);
    Object.assign(p, { legs: 'stand', stride: 0 });
    fx.burst(me.x, y, s, ['#FFF6E6', ...colors.slice(0, 3)], 9, 7, 0, 380);
    await wait(260, g);
    // There. It pulls its socks up: a little stretch and a shake.
    setShape(me, 'normal', 'front');
    await wait(240, g);
    await animate(320, g, t => { me.jump = Math.sin(Math.PI * t) * 1.5 * s; });
    me.jump = 0;
    p.eyes = 'closed'; await wait(300, g); p.eyes = 'center';
  },
};
