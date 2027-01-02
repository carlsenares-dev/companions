// The cow jumped over the moon, as the old rhyme has it, and this one does whenever she has far to go:
// a golden crescent moon comes up between here and there, she looks at it, trots back a step to get
// going, and over it she sails, all four legs stretched out, hanging a moment at the top with her
// bell ringing and stars trailing behind her. She lands with a thump, and the moon goes down again.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, rand, easeInOut, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { moonProp, glint, motes, moonOf } from './moonlight.js';
import { arcHeight } from './bounce.js';
import { ding } from './cowbell.js';
import { DUST } from './farmhop.js';

const R = 6;                     // the moon, its middle to its edge (her pixels)
const OVER = 9;                  // how far her hooves clear its top
const HIGH = 25;                 // how high the leap goes above the higher end

// Her leap goes slowly past the top: t (0..1) along the arc for t of the time.
const hang = t => t + 0.09 * Math.sin(2 * Math.PI * t);

export default {
  label: 'Moon jump',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1;
    // The top of her leap, as high as the screen leaves room for, and the moon under it.
    const top = Math.max(22 * s, Math.min(y0, end.y) - HIGH * s), over = Math.min(y0, end.y) - top;
    const height = arcHeight(end.y - y0, Math.max(6 * s, over));
    const at = u => lerp(y0, end.y, u) - 4 * height * u * (1 - u);
    let peak = 0.5;
    for (let u = 0; u <= 1; u += 0.02) if (at(u) < at(peak)) peak = u;
    const mx = lerp(x0, end.x, peak), my = at(peak) + (OVER + R) * s;
    setShape(me, 'side', 'side', dir);
    const moon = moonProp(me, { x: mx, y: my + 10 * s, r: R, phase: 0.36, tilt: -Math.PI / 4, glow: 1, alpha: 0 });
    try {
      // Up comes the moon.
      p.eyes = 'up';
      await animate(700, g, t => { const k = easeOut(t); moon.y = my + 10 * s * (1 - k); moon.alpha = k; p.nod = -0.2 * k; });
      for (let k = 0; k < 3; k++) glint(me, mx + rand(-16, 16) * s, my + rand(-10, 8) * s, { arm: 1, delay: k * 130, life: 700 });
      await wait(200, g);
      // A step back, down on her haunches...
      p.legs = 'walk';
      await animate(320, g, t => { p.stride = -t * 5; me.x = x0 - dir * 3 * s * easeOut(t); me.rot = -dir * 0.05 * t; });
      const from = me.x;
      pulse(me, 'sideSquash');
      await wait(120, g);
      // ...and over she goes.
      Object.assign(p, { nod: 0, eyes: dir > 0 ? 'right' : 'left' });
      fx.burst(me.x, me.y, s, DUST, 8, 7, 0, 340);
      me.rotAround = 'center';
      const dist = Math.hypot(end.x - from, end.y - y0), ms = clamp(700 + dist / s * 9 + height / s * 9, 950, 2100), s0 = me.s, s1 = spotScale(me, spot);
      let next = 0, rang = false;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const u = hang(t), now = clockNow();
        me.x = lerp(from, end.x, u); me.y = lerp(y0, end.y, u);
        me.jump = 4 * height * u * (1 - u);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        me.rot = -dir * 0.3 * Math.cos(Math.PI * u);
        Object.assign(p, { legs: 'walk', stride: Math.PI / 2, tail: 1.1 });      // legs stretched out, tail flying
        if (!rang && u > peak - 0.05) { rang = true; ding(me, 3); p.eyes = 'closed'; }
        if (now > next) {                                          // stars in her wake
          next = now + 70;
          const y = me.y - me.jump - 6 * me.s;
          motes(me, me.x - dir * 9 * me.s, y, moon.light, { n: 1, spread: 5, rise: -2, life: 700 });
          if (Math.random() < 0.3) glint(me, me.x - dir * rand(9, 14) * me.s, y + rand(-4, 4) * me.s, { arm: 2, life: 600 });
        }
      });
      // Thump.
      me.x = end.x; me.y = end.y;
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', stride: 0, tail: 0, eyes: 'center' });
      pulse(me, 'sideSquash');
      ding(me);
      fx.burst(me.x - 5 * me.s, me.y, me.s, DUST, 6, 8, 0, 380);
      fx.burst(me.x + 5 * me.s, me.y, me.s, DUST, 6, 8, 0, 380);
      await wait(200, g);
      // The moon goes down again.
      const light = moonOf(me);
      await animate(650, g, t => { const k = easeInOut(t); moon.y = my + 10 * s * k; moon.alpha = 1 - k; });
      motes(me, moon.x, moon.y, light, { n: 5, spread: 6 });
    } finally {
      props.delete(moon);
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', stride: 0, tail: 0, nod: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
