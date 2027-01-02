// Riding a wave, the sea god's way across: water wells up under its feet and swells into a wave
// that lifts it on its crest. It rides it side-on like a surfer, knees bent, trident held back for
// balance and hair streaming, while the wave rolls on through the air in a long arc to where it's
// going, spray flying off its crest and rain falling from under it. Over the spot the wave sinks,
// curls and breaks, and sets it down in a splash.
//
// The water is its outfit's sea (water.js); it needs a trident (or a spear) to hold (weapons.js).

import { clamp, lerp, rand, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { weaponOf, holdAt, carryAngle } from './weapons.js';
import { waterOf, wave, splash, ripple, drops, bezier } from './water.js';

const H = 9, LEN = 23;            // the wave under it: its height and length, its pixels
const SPEED = 46;                // its pixels per second along the way, about

export default {
  label: 'Surfs',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1, water = waterOf(me), a0 = carryAngle(me);
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    // The wave under its feet: its crest (a little behind its face) right under them.
    const w = wave(me, me.x, me.y, dir, water, { h: 0, len: LEN });
    const under = (x, y, h) => Object.assign(w, { x: x + dir * (LEN * 0.1 + 4) * me.s, y: y + (h - 1) * me.s, h });
    try {
      // Down into a crouch as the water wells up under it, and up it goes on the crest.
      p.grip = weaponOf(me);
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      p.legs = 'spread';
      const x0 = me.x, y0 = me.y;
      await animate(520, g, t => { under(x0, y0, 2 * t); if (Math.random() < 0.5) drops(me, x0 + rand(-6, 6) * me.s, y0, water, { n: 1, speed: 12 }); });
      me.moving = true;
      await animate(620, g, t => {
        const h = lerp(2, H, easeOut(t));
        me.y = y0 - (h - 2) * me.s;
        under(x0, me.y, h);
        holdAt(me, lerp(0, -0.7, easeOut(t)), lerp(a0, -0.45, easeOut(t)));
        p.armL = 'hold'; p.tail = 0.6 * t;
      });
      setShape(me, 'side', 'side', dir);
      // It rides the wave on through the air in a long arc to the spot.
      const from = { x: me.x, y: me.y }, goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - H * me.s }; };
      const b0 = goal(), D = Math.hypot(b0.x - from.x, b0.y - from.y), lift = clamp(D * 0.25 + 8 * s0, 14 * s0, 40 * s0);
      const top = 26 * s0;                                         // (its head stays on the screen)
      const curve = () => { const b = goal(), y = Math.max(top, Math.min(from.y, b.y) - lift); return [from, { x: lerp(from.x, b.x, 0.3), y }, { x: lerp(from.x, b.x, 0.7), y }, b]; };
      const ms = clamp(D / (SPEED * s0), 1.6, 3.6) * 1000;
      let last = { ...from };
      await animate(ms, g, t => {
        const q = bezier(...curve(), easeInOut(t)), slope = Math.atan2(q.y - last.y, Math.abs(q.x - last.x) + 0.01);
        me.x = q.x; me.y = q.y; last = q;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.6) / 0.4, 0, 1)));
        under(me.x, me.y, H + Math.sin(t * 14) * 0.6);
        me.rot = dir * clamp(slope * 0.5 + 0.08, -0.2, 0.25);         // leaning into the ride
        me.bob = Math.round(Math.sin(t * 22) * 0.4 * me.s);
        p.tail = 1 + Math.sin(t * 17) * 0.2;
        if (Math.random() < 0.8) drops(me, me.x + dir * rand(-12, 2) * me.s, me.y + H * me.s, water, { n: 1, speed: 4, up: 0, life: 520 });   // rain from under it
      });
      // Over the spot it sinks, curls and breaks, and sets it down.
      end = spotPoint(me, spot) || end;
      const y1 = me.y;
      await animate(420, g, t => {
        end = spotPoint(me, spot) || end;
        const h = lerp(H, 3, easeInOut(t));
        me.x = end.x; me.y = lerp(y1, end.y - 2 * me.s, easeInOut(t));
        under(me.x, me.y, h); w.curl = t;
        me.rot = dir * 0.08 * (1 - t);
      });
      me.rot = 0; me.bob = 0; me.y = end.y; me.s = s1;
      splash(me, me.x + dir * 3 * me.s, end.y, water, 1.4);
      ripple(me, me.x, end.y, water, 18);
      pulse(me, 'sideSquash');
      await animate(380, g, t => { w.h = 3 * (1 - t); w.curl = 1 - t; w.y = end.y; });
      Object.assign(p, { legs: 'stand', armL: 'side', tail: 0 });
      await animate(240, g, t => holdAt(me, lerp(-0.7, 0, easeInOut(t)), lerp(-0.45, a0, easeInOut(t))));
    } finally {
      props.delete(w);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', armL: 'side', legs: 'stand', tail: 0 });
      me.rot = 0; me.bob = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
