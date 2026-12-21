// Playing with its thunderbolt: it tosses it up, spinning and crackling, and catches it, again and
// again, each time higher, sparks flying at every catch. The last one gives it a jolt: lightning
// crackles all over its head, it jumps, a puff of smoke rises off its hair, and it shakes out its
// hand.
//
// It needs block arms and a thunderbolt it carries (weapons.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, holdAt, carryAngle, fist, itemProp } from './weapons.js';
import { lightningOf, zap, flash, crackle } from './lightning.js';

const HOLD = 1.35;                  // the arm held out before it, to toss from (radians out from hanging)
const TOSSES = [16, 22, 30];        // how high each toss goes, its pixels
const SMOKE = ['#8C8792', '#6E6A72', '#B4B0B8'];

export default {
  label: 'Juggles a crackling bolt',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), a0 = carryAngle(me), dir = Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let flying = null;
    try {
      p.grip = weaponOf(me); p.eyes = 'up';
      await animate(260, g, t => holdAt(me, lerp(0, HOLD, easeOut(t)), lerp(a0, 0, easeOut(t))));
      for (const [i, high] of TOSSES.entries()) {
        const last = i === TOSSES.length - 1;
        // A flick up, and off it goes, spinning.
        await animate(110, g, t => holdAt(me, HOLD + 0.4 * Math.sin(Math.PI * t), 0));
        const from = { ...fist(me) };
        p.grip = EMPTY;
        flying = itemProp(me, weaponOf(me), { x: from.x, y: from.y, front: true });
        const ms = 320 + high * 14;
        await animate(ms, g, t => {
          const c = fist(me);
          flying.x = lerp(from.x, c.x, t);
          flying.y = lerp(from.y, c.y, t) - high * s * 4 * t * (1 - t);
          flying.angle = t * Math.PI * 2 * (i + 1) * dir;
          if (Math.random() < 0.5) zap(me, flying.x, flying.y - 3 * s, 1, 6, colors);
        });
        props.delete(flying); flying = null;
        // Caught: sparks fly.
        p.grip = weaponOf(me);
        const c = fist(me);
        zap(me, c.x, c.y - 2 * s, last ? 14 : 6, last ? 16 : 10, colors);
        if (!last) { await wait(120, g); continue; }
        // The last one bites back: a jolt, a crackle all over its head, a puff of smoke.
        flash(me, c.x, c.y - 2 * s, 6, 220, colors);
        const jolt = crackle(me, () => ({ x: me.x, y: me.y - 16 * s }), { r: 7, every: 50, colors, sparks: 0.5, ms: 450 });
        p.eyes = 'wide';
        pulse(me, 'stretch');
        await animate(450, g, t => { me.bob = Math.round(Math.sin(t * 60) * 0.5 * s); });
        me.bob = 0;
        jolt.stop();
        for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(18, 22) * s, vx: rand(-2, 2) * s, vy: -rand(4, 8) * s, life: rand(600, 900), size: rand(0.8, 1.3), color: pick(SMOKE), shrink: true, fade: 0.7 });
        // It shakes out its hand.
        for (let k = 0; k < 3; k++) await animate(140, g, t => holdAt(me, HOLD - 0.5 + 0.35 * Math.sin(t * Math.PI), 0.4 * Math.sin(t * Math.PI * 2)));
        p.eyes = 'center';
      }
      await animate(260, g, t => holdAt(me, lerp(HOLD - 0.5, 0, easeInOut(t)), lerp(0, a0, easeInOut(t))));
    } finally {
      if (flying) props.delete(flying);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.bob = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
