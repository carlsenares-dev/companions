// Sinking into shadow, the lord of the dead's way about: a pool of shadow spreads at its feet, its
// rim glowing with its fire, and it sinks slowly into it, upright and unhurried, until only the
// flames of its crown are left, and then not those; the pool shrinks away. Where it's going a pool
// opens, souls drifting up out of it, and it rises out of it just as slowly; the pool closes.
//
// The pool and the souls are its fire's (souls.js). me.sink (0..1) is how far it's in the ground:
// it's drawn lower and cut off at the surface.

import { wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { shadowPool, soulsProp, soulBurst, smoke, hurried } from './souls.js';

const WIDE = 8;                  // the pool, its pixels either side of the middle

// Down into a pool at its feet, slowly (ms), and the pool goes. (Also for other moves.)
export async function sinkAway(g, ledge, ms = 1200) {
  const me = g.me, s = me.s, pool = shadowPool(me, me.x, me.y, { ledge });
  try {
    me.pose.eyes = 'down';
    await animate(480, g, t => { pool.w = WIDE * easeOut(t); });
    me.pose.eyes = 'closed';
    await animate(ms, g, t => {
      me.sink = easeInOut(t);
      if (Math.random() < 0.3) smoke(me, me.x, me.y - (1 - me.sink) * 10 * s, 1, 4);
    });
    me.sink = 1;
    await animate(320, g, t => { pool.w = WIDE * (1 - easeInOut(t)); });
  } finally { props.delete(pool); }
}

// Up out of a pool at its feet, slowly (ms), souls drifting up first; the pool closes.
export async function riseUp(g, ledge, ms = 1100) {
  const me = g.me, s = me.s, pool = shadowPool(me, me.x, me.y, { ledge }), wisps = soulsProp(me, 3);
  me.sink = 1;
  try {
    await animate(420, g, t => { pool.w = WIDE * easeOut(t); });
    const x0 = me.x;
    await animate(ms, g, t => {
      wisps.souls.forEach((w, i) => {
        const k = Math.min(1, Math.max(0, t * 1.6 - i * 0.2));
        Object.assign(w, { x: x0 + (i - 1) * 5 * s + Math.sin(k * 7 + i) * 1.5 * s, y: me.y - k * 20 * s, alpha: Math.sin(Math.PI * k), face: i % 2 ? 1 : -1 });
      });
      me.sink = 1 - easeInOut(Math.min(1, t * 1.15));
      if (Math.random() < 0.25) smoke(me, me.x, me.y - 2 * s, 1, 5);
    });
    me.sink = 0;
    me.pose.eyes = 'center';
    pulse(me, 'stretch');
    fx.burst(me.x, me.y - 2 * s, s, ['#120E1C', '#231D33', '#3A3350'], 8, 7, -6, 380);
    await animate(380, g, t => { pool.w = WIDE * (1 - easeInOut(t)); });
  } finally { props.delete(pool); props.delete(wisps); me.sink = 0; }
}

export default {
  label: 'Shadow pool',
  size: 'medium',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { smoke(me, x, y - (lands ? 1 : 6) * me.s, lands ? 6 : 14, 5); if (!lands) soulBurst(me, x, y - 6 * me.s, 4); },
  async travel(spot, g0, from) {
    const g = hurried(g0), me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    me.moving = true;
    try {
      await sinkAway(g, from || null);
      await wait(rand(250, 450), g);
      end = spotPoint(me, spot) || end;
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      await riseUp(g, baseOf(spot));
    } finally { me.sink = 0; me.pose.eyes = 'center'; }
    await wait(150, g);
  },
};
