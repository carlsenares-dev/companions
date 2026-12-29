// Pigs might fly: the pig's way to get somewhere far. Its curly tail winds up, wiggling, and spins,
// faster and faster, into a propeller, and off it goes, bottom first: it hangs under its own tail
// nose down, its legs running in the air, over both ends of the trip, and comes down snout first and
// then the rest of it. The propeller slows and springs back into a curl.

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, pick, chance, easeInOut, easeOut, tick, wait, animate } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';
import { rotorProp } from './curlytail.js';
import { DUST } from './farmhop.js';

const SPEED = 32;                // its pixels per second
const HANG = 0.42;               // how far its nose hangs down (radians)

export default {
  label: 'Tail flight',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    // It winds up...
    p.eyes = 'closed';
    await animate(420, g, t => { p.tail = 0.5 * Math.sin(t * Math.PI * 8) * t; });
    p.tail = 0; p.variant = 'bare'; p.eyes = 'wide';
    const rotor = rotorProp(me);
    const tip = a => { me.rot = dir * a; me.jump = Math.max(0, groundLift(me, me.rot)) * s; };
    me.rotAround = 'center';
    try {
      // ...and up goes its bottom, its front feet still on the ground, its back ones running.
      p.legs = 'walk';
      await animate(700, g, t => {
        rotor.spin = 1 + 9 * t * t;
        p.stride = t * 14;
        tip(HANG * easeInOut(clamp((t - 0.35) / 0.65, 0, 1)));
        if (t > 0.5 && chance(0.35)) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - s, vx: rand(-10, 10) * s, vy: -rand(0, 4) * s, life: 300, size: 0.6, color: pick(DUST), fade: 0.8 });
      });
      const lift = me.jump;
      fx.burst(me.x, me.y, s, DUST, 8, 7, 0, 340);
      p.eyes = dir > 0 ? 'right' : 'left';
      // Up, over, and down.
      const dist = Math.hypot(end.x - x0, end.y - y0), dur = clamp(dist / (SPEED * s), 1.3, 4.5) * 1000;
      const peak = Math.min(y0, end.y) - clamp(dist * 0.18, 7 * s, 16 * s), t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t));
        me.y = t < 0.5 ? lerp(y0, peak, easeOut(t / 0.5)) : lerp(peak, end.y, easeInOut((t - 0.5) / 0.5));
        me.rot = dir * (HANG + 0.07 * Math.sin(now / 210));            // it swings under it a little
        me.jump = lift;
        me.bob = Math.round(Math.sin(now / 130) * 0.6 * s);
        p.stride += 0.16;
        if (t >= 1) break;
      }
      me.bob = 0;
      // Down on its snout, and then the rest of it.
      p.legs = 'stand'; p.stride = 0; p.eyes = 'closed';
      await animate(260, g, t => { rotor.spin = 10 - 6 * t; tip(HANG * (1 - t * t)); });
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      pulse(me, 'sideSquash');
      fx.burst(me.x, me.y, s, DUST, 8, 6, 0, 340);
      await animate(260, g, t => { rotor.spin = 4 * (1 - t); });
    } finally {
      props.delete(rotor);
      if (p.variant === 'bare') p.variant = null;
      me.rot = 0; me.bob = 0; me.jump = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', stride: 0, tail: 0 });
    }
    // Boing: a curl again.
    p.variant = 'tailout'; await wait(90, g);
    p.variant = 'tailhalf'; await wait(80, g);
    p.variant = null; p.eyes = 'center';
    await animate(260, g, t => { p.tail = 0.35 * Math.sin(t * Math.PI * 4) * (1 - t); });
    p.tail = 0;
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
