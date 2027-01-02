// Dropping down with a clatter of chains, Krampus's way down from something high (and how he comes
// down when he falls): he hops off and drops like a stone, arms up, bits of his chain flying up
// behind him, and lands hard on his hooves in a deep crouch: dust bursts out both ways, chain and
// bells crash and ring, and up he gets with a shake of his horns.
//
// It's only a way down ("down": true); asked to go up, he takes the general way up he uses most,
// or jumps.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { upInstead } from '../travel.js';
import { clank } from './chainrattle.js';
import { stomp } from './goatleap.js';

const G = 320;                   // gravity, in his pixels per second squared (a little more than a dropped companion's)
const UP = 22;                   // the little hop off, his pixels per second upward

export default {
  label: 'Chain drop',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const s = me.s, dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    if (from) await wait(180, g);                            // (falling, he's off at once)
    // Off he hops, and down like a stone.
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'wide' });
    const up = from ? UP * s : 0, x0 = me.x, y0 = me.y, h = end.y - y0, T = (up + Math.sqrt(up ** 2 + 2 * G * s * h)) / (G * s);
    const t0 = clockNow();
    for (;;) {
      await tick(g);
      const t = Math.min(T, (clockNow() - t0) / 1000);
      end = spotPoint(me, spot) || end;
      me.x = x0 + (end.x - x0) * clamp(t / T, 0, 1);
      me.y = Math.min(end.y, y0 - up * t + 0.5 * G * s * t * t);
      if (t > 0.15 && Math.random() < 0.3) clank(me, { notes: 0, links: 1 });
      if (t >= T) break;
    }
    me.x = end.x; me.y = end.y;
    // Crash: a deep crouch, dust, and a clatter of chain and bells.
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'closed' });
    me.shape = { ...me.shapes.sideSquash, bh: me.shapes.side.bh - 2 };
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    stomp(me, 12);
    clank(me, { notes: 2, links: 4 });
    await wait(320, g);
    // Up, and a shake of the horns.
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(160, g);
    me.rotAround = 'feet';
    try { await animate(360, g, t => { me.rot = 0.08 * Math.sin(t * 4 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
    pulse(me, 'squash');
  },
};
