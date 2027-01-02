// Jumping down and landing on its feet, the way a cat always does: no
// parachute, it crouches at the edge, leaps off side-on and drops, legs reaching out, and lands
// soft with a little squash and a puff of dust. It's only a way down ("down": true): asked to go
// up, it takes the general way up it uses most, or jumps.

import { clockNow } from '../clock.js';
import { tick, wait, clamp } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';

const G = 300;                   // gravity, in its pixels per second squared (a dropped companion's)
const UP = 24;                   // the little leap off, its pixels per second upward

export default {
  label: 'Lands on feet',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const s = me.s, dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    me.target = { ...me.shapes.side, leg: Math.max(1, me.shapes.side.leg - 1), view: 'side', face: dir };   // crouch
    await wait(200, g);
    me.target = { ...me.shapes.side, view: 'side', face: dir };
    p.legs = 'spread';
    // Up a little and down: time to fall from here to there.
    const x0 = me.x, y0 = me.y, h = end.y - y0, T = (UP * s + Math.sqrt((UP * s) ** 2 + 2 * G * s * h)) / (G * s);
    const t0 = clockNow();
    for (;;) {
      await tick(g);
      const t = Math.min(T, (clockNow() - t0) / 1000);
      end = spotPoint(me, spot) || end;
      me.x = x0 + (end.x - x0) * clamp(t / T, 0, 1);
      me.y = Math.min(end.y, y0 - UP * s * t + 0.5 * G * s * t * t);
      if (t >= T) break;
    }
    me.x = end.x; me.y = end.y; p.legs = 'stand';
    pulse(me, 'sideSquash');
    fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
    await wait(250, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
