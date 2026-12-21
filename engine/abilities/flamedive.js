// A dive wrapped in flame, the phoenix's: it beats up into the air above the pest and hangs there a
// moment, eyeing it; then it folds its wings, bursts into flame and dives on it head first like a
// falling star. Where it strikes, fire roars up and the ground burns; it beats back up out of the
// flames and flies back to where it was.
//
// The fire is its own (fire.js); ablaze is how it burns white-hot (firestreak.js).

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { fireOf, burning, pillar } from './fire.js';
import { takeOff, flyTo, beat, touchDown } from './firewings.js';
import { ablaze } from './firestreak.js';

const HIGH = 30;                 // how high over the pest it climbs, its pixels
const DIVE = 280;                // ms the dive takes
const NOSE = 1.0;                // how far it turns head-down for the dive, radians

export default {
  label: 'Dives on it in flame',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), dir = Math.sign(mite.x - me.x) || 1;
    const home = { x: me.x, y: me.y }, ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: ground() });
    me.moving = true;
    try {
      // Up into the air over it.
      await takeOff(g, dir, fire);
      const over = () => ({ x: mite.x - dir * 9 * s, y: Math.max(14 * s, ground() - HIGH * s) });
      const ms = clamp(Math.hypot(over().x - me.x, over().y - me.y) / (60 * s), 0.5, 1.1) * 1000;
      await flyTo(g, over, ms, fire);
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      await animate(320, g, () => { const q = over(); me.x = q.x; me.y = q.y; beat(me, clockNow()); });
      // Wings folded, it bursts into flame and turns head down...
      p.variant = null; me.bob = 0;
      me.rotAround = 'center';
      fx.burst(me.x, me.y - 8 * s, s, fire.slice(0, 4), 12, 10, 0, 360);
      await animate(200, g, t => { me.rot = dir * NOSE * easeOut(t); me.tint = ablaze(fire, 0.6 * t); me.y -= 0.15 * s; });
      // ...and dives on it.
      const top = { x: me.x, y: me.y };
      await animate(DIVE, g, t => {
        const q = target(), k = t * t;
        me.x = lerp(top.x, q.x - dir * 5 * s, k); me.y = lerp(top.y, q.y - 2 * s, k);
        for (let n = 0; n < 3; n++) fx.emit({ kind: 'square', x: me.x - dir * rand(2, 8) * s, y: me.y - rand(10, 18) * s, vx: rand(-3, 3) * s, vy: -rand(4, 12) * s,
          life: rand(240, 420), size: rand(0.5, 0.9), color: pick(fire), shrink: true, fade: 0.9 });
      });
      // Where it strikes, fire roars up.
      const hit = target();
      pillar(me, hit.x, hit.y, fire, { w: 3, h: 15, ms: 800 });
      burning(me, hit.x, hit.y, fire, { wide: 6, tall: 4, life: 1600 });
      fx.burst(hit.x, hit.y - 3 * s, s, [fire[0], fire[1], ...mite.colors.slice(0, 2)], 12, 13, 10, 420);
      fx.star(hit.x, hit.y - 6 * s, 420);
      mite.hit = 1;
      await wait(140, g);
      killMite(mite);
      // Back up out of the flames, and home.
      await animate(220, g, t => { me.rot = dir * NOSE * (1 - easeOut(t)); me.tint = ablaze(fire, 0.6 * (1 - t)); });
      Object.assign(me, { rot: 0, rotAround: 'feet', tint: null });
      p.eyes = 'center';
      const up = { x: me.x - dir * 6 * s, y: hit.y - 18 * s };
      await flyTo(g, () => up, 360, fire, easeOut);
      const there = () => (me.anchor && spotPoint(me, me.anchor)) || home;   // (where it took off from, if that moved)
      const back = clamp(Math.hypot(there().x - me.x, there().y - me.y) / (60 * s), 0.5, 1.4) * 1000;
      await flyTo(g, there, back, fire);
      Object.assign(me, there());
      await touchDown(g, fire);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet', tint: null, bob: 0, moving: false });
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
