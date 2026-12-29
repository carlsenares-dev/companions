// Coming down like the sea god: it steps off into the air, and a spout of water shoots up out of the
// ground where it's going, arcing up to catch it under its feet. It rides the spout down as it sinks
// back into the ground, slowly, standing tall with its trident upright, drifting across with it;
// at the bottom the water spreads out and soaks away. A short drop is only a splash that catches it.
//
// It's only a way down ("down": true), so it also catches it when it's dropped or the window under
// it goes; asked to go up, it takes the general way up it uses most, or jumps (upInstead). The
// water is its outfit's sea (water.js).

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import { waterOf, column, splash, ripple, pool, drops } from './water.js';

const SINK = 17;          // how fast the column lets it down, its pixels per second
const SHORT = 16;         // a drop shorter than this (its pixels) is only a splash that catches it

export default {
  label: 'Fountain ride',
  size: 'big',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves: (me, x, y, lands) => splash(me, x, y, waterOf(me), lands ? 0.45 : 0.9),
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    const s = me.s, water = waterOf(me);
    setShape(me, 'normal', 'front');
    if (end.y - me.y < SHORT * s) {
      // A short drop: it hops off, and a splash rises to meet it and sets it down.
      Object.assign(p, { legs: 'spread', armL: 'up', eyes: 'down' });
      const x0 = me.x, y0 = me.y;
      splash(me, end.x, end.y, water, 0.8);
      await animate(clamp((end.y - y0) / (40 * s), 0.25, 0.5) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t)); me.y = lerp(y0, end.y, t * t);
      });
      Object.assign(p, { legs: 'stand', armL: 'side', eyes: 'center' });
      pulse(me, 'squash');
      ripple(me, me.x, me.y, water, 10);
      await wait(200, g);
      return;
    }
    // It steps off; the column shoots up from the ground below to its feet.
    const spout = column(me, end.x, end.y, water, { w: 2.5 });
    let soak = null;
    try {
      p.eyes = 'down';
      splash(me, end.x, end.y, water, 1.2);
      const y0 = me.y;
      await animate(380, g, t => {
        end = spotPoint(me, spot) || end;
        me.y = y0 + 3 * s * t * t;                                // a moment's fall...
        Object.assign(spout, { x: end.x, y: end.y, h: ((end.y - me.y) / s) * easeOut(t), lean: (me.x - end.x) / s });
      });
      // ...and it's caught: a burst of spray under its feet, and it stands tall on the water.
      drops(me, me.x, me.y, water, { n: 10, speed: 20 });
      pulse(me, 'squash');
      Object.assign(p, { eyes: 'center', armL: 'hold' });
      // Down it goes as the column sinks back into the ground, drifting across to the spot.
      const lean0 = (me.x - end.x) / s;
      let h = (end.y - me.y) / s;
      const h0 = h, t0 = clockNow();
      while (h > 0) {
        await tick(g);
        end = spotPoint(me, spot) || end;
        const k = (clockNow() - t0) / 1000;
        h = Math.max(0, h0 - k * SINK * (h0 > 40 ? 1.4 : 1));
        const lean = lean0 * clamp(h / h0, 0, 1) ** 1.2;
        Object.assign(spout, { x: end.x, y: end.y, h, lean });
        me.x = end.x + lean * s; me.y = end.y - h * s;
        me.bob = Math.round(Math.sin(k * 7) * 0.4 * s);
        if (h < 6) p.armL = 'side';
      }
      me.bob = 0;
      props.delete(spout);
      // Down: the water spreads out around its feet and soaks away.
      me.x = end.x; me.y = end.y;
      pulse(me, 'squash');
      ripple(me, me.x, me.y, water, 14);
      soak = pool(me, me.x, me.y, water, { r: 4, look: 'calm' });
      await animate(600, g, t => { soak.r = lerp(4, 11, easeOut(t)) * (1 - t * t); });
    } finally {
      props.delete(spout);
      if (soak) props.delete(soak);
      Object.assign(p, { eyes: 'center', armL: 'side' });
      me.bob = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
