// Swimming there, the otter's way of getting anywhere far: a stream of water arcs out from where it
// is to where it's going (waterway.js), and in it dives with a splash and swims along it, quick and
// sleek, porpoising out of it in little leaps, turned the way it's going; at the end it shoots out
// with a splash, lands on its feet and shakes itself dry.

import { clamp, wait, rand } from '../core.js';
import { setShape, snapShape, spotPoint } from '../companion.js';
import * as fx from '../particles.js';
import { ride } from './waterway.js';
import { LOOKS, shakeDry } from './pond.js';
import { bubbles } from './water.js';

const SPEED = 38;                     // its pixels per second
const LEAP = 6;                       // how high it leaps out of the stream (its pixels)

export default {
  label: 'Swims along a stream of water',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const water = LOOKS.pond.water, dir = Math.sign(end.x - me.x) || me.face || 1;
    const art = me.design.body.side?.variants?.slide?.art;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    // Stretched out to swim (its belly-slide look), turned along the way.
    Object.assign(p, { legs: 'none', variant: art ? 'slide' : null });
    if (art) { me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir }; snapShape(me); }
    me.rotAround = 'center';
    const dist = Math.hypot(end.x - me.x, end.y - me.y), ms = clamp(dist / (SPEED * s), 1.2, 3.2) * 1000;
    const leaps = Math.max(1, Math.round(dist / (40 * s)));
    // Where it is t of the way along the stream: on it, or leaping out of it.
    const lift = t => Math.max(0, Math.sin(t * leaps * Math.PI * 2 - Math.PI / 2)) * LEAP * s * Math.min(1, t * 6, (1 - t) * 6);
    let last = null, nextBubble = 0;
    try {
      await ride(g, spot, water, { ms, w: 6, on: (q, t) => {
        const x = q.x, y = q.y - lift(t) + (me.shape.bh / 2) * s * Math.min(1, t * 10, (1 - t) * 10);   // in the stream, on its feet at the ends
        if (last && Math.hypot(x - last.x, y - last.y) > 0.5) me.rot = clamp(Math.atan2(dir * (y - last.y), dir * (x - last.x)), -1.1, 1.1);
        last = { x, y };
        me.x = x; me.y = y;
        if (t > nextBubble && lift(t) < s) { nextBubble = t + rand(0.05, 0.1); bubbles(me, me.x - dir * 6 * s, q.y, water, 1, 10); }
      } });
    } finally {
      me.rot = 0; me.rotAround = 'feet';
    }
    // Out on its feet, and a good shake.
    const pt = spotPoint(me, spot);
    if (pt) { me.x = pt.x; me.y = pt.y; }
    Object.assign(p, { legs: 'stand', variant: null });
    setShape(me, 'side', 'side', dir);
    snapShape(me);
    fx.burst(me.x, me.y, s, [water[0], water[1]], 6, 6, 30, 300);
    await shakeDry(g, water);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
