// Down a little rainbow slide (the Unicorn), its way down from high up: a little rainbow in its
// mane's colors springs from where it stands down to the spot, a small hump and then a long slide,
// and down it slides on its hooves like a playground slide, legs braced, leaning with the slope,
// faster and faster, sparkles flying; at the bottom it hops off onto the spot with a happy bounce,
// and the rainbow fades away. A little drop is just a hop down, with a sparkle as it lands.

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, pick, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { rainbowProp, lean } from './rainbowslide.js';
import { maneOf } from './hornmagic.js';

const GLINT = ['#FFFFFF', '#FFF6C8'];
const SHORT = 22;               // a drop shorter than this (its pixels) is just a hop

const sparkles = (me, n, x = me.x, y = me.y) => {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 2) * s, vx: rand(-6, 6) * s, vy: -rand(2, 8) * s,
    life: rand(300, 500), size: rand(0.35, 0.6), color: pick([...GLINT, ...maneOf(me)]), shrink: true, fade: 0.9 });
};

export default {
  label: 'Slides down a little rainbow',
  down: true,
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1, s1 = spotScale(me, spot), a = { x: me.x, y: me.y };
    let bow = null;
    try {
      if (end.y - a.y < SHORT * s) {
        // Just a hop down.
        setShape(me, 'side', 'side', dir);
        await animate(clamp((end.y - a.y) / s * 25, 260, 520), g, t => {
          const q = spotPoint(me, spot) || end;
          me.x = lerp(a.x, q.x, t); me.y = lerp(a.y, q.y, t * t) - Math.sin(Math.PI * t) * 3 * s;
          p.legs = t < 0.8 ? 'spread' : 'stand';
        });
      } else {
        // A little rainbow springs from its hooves down to the spot.
        setShape(me, 'side', 'side', dir);
        p.eyes = 'down';
        await wait(200, g);
        bow = rainbowProp(me, a, end, a.y - 4 * s, s, maneOf(me));
        await animate(420, g, t => { bow.shown = t; if (Math.random() < 0.5) { const tip = bow.at(t * bow.length); sparkles(me, 1, tip.x, tip.y); } });
        // Down it slides, legs braced, faster and faster.
        p.eyes = dir > 0 ? 'right' : 'left';
        p.legs = 'spread';
        const dur = clamp(bow.length / s * 14, 700, 2200), t0 = clockNow();
        for (;;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / dur), at = bow.at(bow.length * t * t);
          me.x = at.x; me.y = at.y;
          me.rot = 1.2 * lean(at.angle, dir);
          me.s = Math.round(lerp(s, s1, t));
          if (Math.random() < 0.2 + 0.6 * t) sparkles(me, 1);
          if (t >= 1) break;
        }
      }
      // Off onto the spot with a happy bounce.
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, rot: 0, s: s1 });
      p.legs = 'stand';
      pulse(me, 'sideSquash');
      sparkles(me, 7);
      await animate(240, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); if (bow) bow.gone = t; });
      me.jump = 0;
      if (bow) await animate(240, g, t => { bow.gone = Math.max(bow.gone, t); });
    } finally {
      if (bow) props.delete(bow);
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { legs: 'stand', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
