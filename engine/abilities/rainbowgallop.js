// Galloping off along a rainbow (the Unicorn), its way to get somewhere far: side-on toward where
// it's going, it paws the ground and tosses its head, and a rainbow in its mane's colors springs up
// from its hooves and arches over to the spot. Off it gallops, up the rainbow and down the other
// side, leaning with the slope, legs stretched out and gathered in turn, sparkles streaming off its
// hooves, and it lands on the spot with a bounce; the rainbow fades away from its start.
//
// The rainbow is the Leprechaun's (rainbowProp in rainbowslide.js), in its mane's colors.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { rainbowProp, lean } from './rainbowslide.js';
import { maneOf } from './hornmagic.js';

const SPEED = 60;               // its pixels per second along the rainbow
const GLINT = ['#FFFFFF', '#FFF6C8'];

// Sparkles off its hooves at (x, y) (or the rainbow's leading end).
function hooves(me, dir, n = 1, x = me.x, y = me.y) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-7, 7) * s, y: y - rand(0, 1) * s, vx: -dir * rand(4, 10) * s, vy: rand(-2, 3) * s,
    life: rand(300, 520), size: rand(0.35, 0.65), color: pick([...GLINT, ...maneOf(me)]), shrink: true, fade: 0.9 });
}

export default {
  label: 'Gallops off along a rainbow',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || (end.x > env.W / 2 ? -1 : 1);
    const a = { x: me.x, y: me.y }, low = Math.min(a.y, end.y);
    // How high it arches: higher the further it goes, but not off the top of the screen (if it can help it).
    let top = low - clamp(0.3 * Math.abs(end.x - a.x) + 10 * s, 16 * s, 64 * s);
    if (top < 28 * s) top = Math.min(low - 6 * s, 28 * s);
    let bow = null;
    try {
      // It paws the ground and tosses its head.
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(200, g);
      p.legs = 'kick';
      await animate(320, g, t => { p.nod = -0.4 * Math.sin(Math.PI * t); });
      p.legs = 'stand';
      pulse(me, 'sideSquash');
      hooves(me, dir, 6);
      // A rainbow springs up from its hooves and arches over to the spot.
      bow = rainbowProp(me, a, end, top, s, maneOf(me));
      await animate(clamp(bow.length / s * 3, 300, 700), g, t => {
        bow.shown = t;
        if (Math.random() < 0.6) { const tip = bow.at(t * bow.length); hooves(me, dir, 1, tip.x, tip.y); }
      });
      // Off it gallops, up and over.
      const s1 = spotScale(me, spot), dur = clamp(bow.length / (SPEED * s), 0.8, 4) * 1000, t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), at = bow.at(t * bow.length), stretched = Math.floor(now / 110) % 2 === 0;
        me.x = at.x; me.y = at.y;
        me.rot = lean(at.angle, dir);
        me.s = Math.round(lerp(s, s1, t));
        p.legs = stretched ? 'spread' : 'stand';
        me.bob = stretched ? -Math.round(me.s * 0.8) : 0;
        if (Math.random() < 0.6) hooves(me, dir);
        if (t >= 1) break;
      }
      // Down onto the spot with a bounce, and the rainbow fades away from its start.
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, rot: 0, bob: 0 });
      p.legs = 'stand';
      pulse(me, 'sideSquash');
      hooves(me, dir, 8);
      await animate(420, g, t => { bow.gone = t; });
    } finally {
      if (bow) props.delete(bow);
      Object.assign(me, { rot: 0, bob: 0 });
      Object.assign(p, { legs: 'stand', nod: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(140, g);
  },
};
