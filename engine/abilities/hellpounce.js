// A pounce through fire, Cerberus's: it crouches low, its serpent tail lashing, flames licking up
// round it, then springs at the pest in a high arc trailing fire and comes down right on top of it
// in a burst of flame. All three heads snap at it at once, and it's gone; it hops back off.
//
// For a companion with three heads (heads.js: Cerberus); the fire is its own (fire.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { shove, groundOf } from './weapons.js';
import { fireOf, burning } from './fire.js';
import { headsOf, mouthOf } from './heads.js';
import { slam } from './warleap.js';

const ONTO = 8;                  // where it lands: its middle this far short of the pest, its pixels

export default {
  label: 'Pounces through fire',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const heads = headsOf(me), st = heads.st;
    try {
      // Down low, tail lashing, flames licking up round it.
      me.target = { ...me.shapes.sideSquash, leg: Math.max(1, me.shapes.side.leg - 1), view: 'side', face: dir };
      await animate(620, g, t => {
        p.tail = Math.sin(t * Math.PI * 6) * 0.4;
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-10, 10) * s, y: me.y - rand(0, 3) * s, vx: rand(-2, 2) * s, vy: -rand(8, 16) * s, life: rand(220, 380),
          size: rand(0.4, 0.8), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
      });
      p.tail = 0;
      for (const h of st) h.open = 2;
      // The spring: up and over in an arc, fire streaming behind.
      setShape(me, 'side', 'side', dir);
      Object.assign(p, { legs: 'walk', stride: 1.2 });
      fx.burst(me.x, me.y, s, fire.slice(0, 4), 14, 12, -6, 420);
      const x0 = me.x, high = clamp(Math.abs(mite.x - x0) * 0.5, 13 * s, 20 * s);
      me.moving = true;
      await shove(g, () => mite.x - dir * ONTO * s, clamp(Math.abs(mite.x - x0) / (60 * s), 0.5, 0.8) * 1000, easeInOut, t => {
        me.jump = 4 * high * t * (1 - t);
        me.rot = dir * lerp(-0.25, 0.3, t);
        for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: me.x - dir * rand(4, 11) * s, y: me.y - me.jump - rand(2, 9) * s, vx: -dir * rand(3, 9) * s, vy: rand(-3, 3) * s,
          life: rand(220, 380), size: rand(0.5, 0.9), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.9 });
      });
      // Down on top of it, in a burst of flame; all three heads snap at once.
      Object.assign(me, { jump: 0, rot: 0 });
      Object.assign(p, { legs: 'stand', stride: 0 });
      me.shape = { ...me.shapes.sideSquash };
      for (const h of st) h.open = 0;
      const base = groundOf(mite);
      slam(me, mite.x, base, 0.6, true);
      burning(me, mite.x, base, fire, { wide: 4, tall: 3, life: 1300 });
      for (let i = 0; i < 3; i++) { const m = mouthOf(me, i); fx.burst(m.x + dir * s, m.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 5, 7, 20, 260); }
      mite.hit = 1;
      await wait(160, g);
      killMite(mite);
      await wait(300, g);
      // It hops back off.
      setShape(me, 'side', 'side', dir);
      await shove(g, me.x - dir * 5 * s, 300, easeOut, t => { me.jump = 3 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      await wait(200, g);
    } finally {
      heads.done();
      Object.assign(p, { legs: 'stand', stride: 0, tail: 0 });
      me.rot = 0; me.jump = 0; me.moving = false;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
