// Jumping down and landing on its feet, the way a cat always does: no
// parachute, it crouches at the edge, leaps off side-on and drops, legs reaching out, and lands
// soft with a little squash and a puff of dust. It's only a way down ("down": true): asked to go
// up, it takes the general way up it uses most, or jumps.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, env, lerp } from '../core.js';
import { reachOf, spotPoint, setShape, pulse } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';
import { keptAt, placeOn } from './footing.js';
import { LOW, PAST, edgeOf, toEnd } from './stepoff.js';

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
    // To the end of what it stands on first, so that it doesn't fall through it.
    const geo = !me.hurry && !g.duel && end.y - me.y >= LOW * me.s && from?.geom(), side = geo ? await toEnd(from, geo, end, g) : 0;
    end = spotPoint(me, spot);
    if (!end) return;
    // Until it leaps it stands on the window, and goes along with it.
    const s = me.s, dir = side || Math.sign(end.x - me.x) || 1, standing = keptAt(g, placeOn(from, me.x, me.y));
    setShape(me, 'side', 'side', dir);
    await wait(220, standing);
    me.target = { ...me.shapes.side, leg: Math.max(1, me.shapes.side.leg - 1), view: 'side', face: dir };   // crouch
    await wait(200, standing);
    me.target = { ...me.shapes.side, view: 'side', face: dir };
    end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * s) { setShape(me, 'normal', 'front'); return upInstead(spot, g, from); }   // (the window was dragged down there, or the spot up)
    p.legs = 'spread';
    // Up a little and down: time to fall from here to there, and the part of it until it is as high as it stood again.
    const x0 = me.x, y0 = me.y, h = end.y - y0, T = (UP * s + Math.sqrt((UP * s) ** 2 + 2 * G * s * h)) / (G * s), back = 2 * UP / G / T;
    // By then it has to be past the end of the window, where that is now: if it wouldn't be, it goes in a bow.
    const half = reachOf(me) * s, t0 = clockNow();
    let bow = 0;
    for (;;) {
      await tick(g);
      const t = Math.min(T, (clockNow() - t0) / 1000), u = clamp(t / T, 0, 1);
      end = spotPoint(me, spot) || end;
      const q = side && h >= LOW * s && u < back && from.geom();
      if (q) bow = side * Math.max(0, side * (edgeOf(q, side) + side * PAST * s - lerp(x0, end.x, back)));
      me.x = clamp(lerp(x0, end.x, u) + bow * u * (1 - u) / (back * (1 - back)), Math.min(half, x0, end.x), Math.max(env.W - half, x0, end.x));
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
