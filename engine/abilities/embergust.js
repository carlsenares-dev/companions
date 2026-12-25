// A gust of embers, the phoenix's: side-on, it rears back with its wings raised high while the fire
// gathers in them, then beats them down hard, twice: a hot wind full of embers sweeps across at the
// pest, catches it up and tumbles it away, and it lands burning and burns up.
//
// The embers are its own fire (fire.js).

import { clockNow } from '../clock.js';
import { lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, onSurfaceOf } from './weapons.js';
import { fireOf, burning } from './fire.js';

const AIR = ['#FFF6E6', '#F4E6CF'];
const SPEED = 80;                // how fast the gust sweeps across, its pixels per second
const BLOWN = 14;                // how far the pest is blown, its pixels

// One beat's gust from in front of it toward x: embers and streaks of hot air, low and high.
function gust(me, fire, dir, x) {
  const s = me.s, x0 = me.x + dir * 7 * s, dist = Math.max(10 * s, Math.abs(x - x0) + 6 * s);
  for (let n = 0; n < 22; n++) {
    const v = rand(0.8, 1.2) * SPEED * s, air = n % 4 === 0;
    fx.emit({ kind: 'square', x: x0 + dir * rand(0, 4) * s, y: me.y - rand(2, 14) * s, vx: dir * v, vy: rand(-5, 3) * s, g: air ? 0 : 6 * s,
      life: (dist / v) * 1000 * rand(0.9, 1.25), size: air ? rand(0.3, 0.5) : rand(0.45, 0.85), color: air ? pick(AIR) : pick(fire.slice(0, 4)), shrink: !air, fade: air ? 0.6 : 0.95 });
  }
}

export default {
  label: 'A gust of embers',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    me.rotAround = 'center';
    try {
      // It rears back, wings raised high, the fire gathering in them.
      p.variant = 'flyup';
      await animate(460, g, t => {
        me.rot = -dir * 0.12 * easeOut(t);
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(0, 8) * s, y: me.y - rand(14, 22) * s, vx: rand(-2, 2) * s, vy: rand(-4, 2) * s,
          life: rand(200, 320), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
      });
      // Two hard beats; the second gust catches it.
      let arrive = 0;
      for (let beat = 0; beat < 2; beat++) {
        p.variant = 'fly';
        await wait(50, g);
        p.variant = 'flydown';
        pulse(me, 'sideSquash');
        me.rot = dir * 0.06;
        gust(me, fire, dir, mite.x);
        arrive = clockNow() + (Math.max(0, Math.abs(mite.x - me.x) - 7 * s) / (SPEED * s)) * 1000;
        await wait(170, g);
        p.variant = 'flyup';
        me.rot = -dir * 0.06;
        await wait(beat ? 60 : 220, g);
      }
      p.variant = 'fly';
      me.rot = 0;
      while (clockNow() < arrive) await wait(16, g);
      // It's caught up and tumbled away, embers whirling round it.
      mite.hit = 1;
      const ground = groundOf(mite), x0 = mite.x, y0 = mite.y, x1 = onSurfaceOf(mite, x0 + dir * BLOWN * s, 4 * s);
      mite.ledge = null;
      await animate(560, g, t => {
        mite.x = lerp(x0, x1, easeOut(t));
        mite.y = y0 - Math.sin(Math.PI * t) * 9 * s;
        mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: mite.x + rand(-3, 3) * s, y: mite.y - rand(0, 4) * s, vx: dir * rand(2, 8) * s, vy: -rand(2, 6) * s,
          life: 260, size: rand(0.4, 0.7), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
      });
      mite.y = y0;
      p.variant = null;
      burning(me, mite.x, ground, fire, { wide: 3, tall: 3, life: 900 });
      fx.burst(mite.x, ground - s, s, [fire[1], ...mite.colors.slice(0, 2)], 8, 8, 10, 320);
      await wait(260, g);
      killMite(mite);
      await wait(300, g);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      p.variant = null;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
