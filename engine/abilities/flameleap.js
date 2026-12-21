// A leap through a burst of flame, Cerberus's way about: it crouches with flames licking up round
// it, bursts into fire and springs off in a high arc, trailing fire, its serpent tail streaming
// behind, and comes down in another burst of flame that sets the ground alight for a moment. Up,
// down or across.
//
// The fire is its own (fire.js).

import { wait, animate, clamp, lerp, rand, pick } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { fireOf, burning, pillar } from './fire.js';
import { hang } from './warleap.js';

const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

export default {
  label: 'Leaps through a burst of flame',
  async travel(spot, g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    // Down into a crouch, flames licking up round it.
    me.target = { ...me.shapes.sideSquash, leg: Math.max(1, me.shapes.side.leg - 1), view: 'side', face: dir };
    await animate(520, g, t => {
      if (Math.random() < 0.8 * t) fx.emit({ kind: 'square', x: me.x + rand(-11, 11) * s0, y: me.y - rand(0, 2) * s0, vx: rand(-2, 2) * s0, vy: -rand(8, 16) * s0, life: rand(220, 380),
        size: rand(0.4, 0.8), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
    });
    // Off, in a burst of flame: a high arc, fire streaming behind.
    pillar(me, me.x, me.y, fire, { w: 3, h: 10, ms: 420 });
    fx.burst(me.x, me.y - 3 * s0, s0, fire.slice(0, 4), 18, 14, -6, 480);
    pulse(me, 'stretch');
    setShape(me, 'side', 'side', dir);
    Object.assign(p, { legs: 'walk', stride: 1.4 });
    const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
    // (its arc clears the higher end a little; going down it's more of a bound off)
    const high = end.y < y0 ? (y0 - end.y) / 2 + clamp(dist * 0.15, 8 * s0, 22 * s0) : clamp(dist * 0.12, 6 * s0, 14 * s0);
    me.rotAround = 'center';
    try {
      await animate(clamp(dist / (70 * s0), 0.8, 1.7) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const u = hang(t);
        me.x = lerp(x0, end.x, u);
        me.y = lerp(y0, end.y, u) - 4 * high * u * (1 - u);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
        me.rot = dir * clamp(-0.3 + 0.6 * u, -0.3, 0.3);
        p.tail = 0.6 - 0.8 * u;
        for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: me.x - dir * rand(2, 10) * me.s, y: me.y - rand(3, 10) * me.s, vx: -dir * rand(3, 9) * me.s, vy: rand(-3, 3) * me.s,
          life: rand(220, 380), size: rand(0.5, 0.9), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.9 });
      });
    } finally { me.rot = 0; me.rotAround = 'feet'; p.tail = 0; }
    end = spotPoint(me, spot) || end;
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
    // Down in a burst of flame.
    const s = me.s;
    Object.assign(p, { legs: 'stand', stride: 0 });
    me.shape = { ...me.shapes.sideSquash };
    fx.burst(me.x, me.y - 2 * s, s, fire.slice(0, 4), 16, 13, -6, 460);
    fx.burst(me.x, me.y, s, DUST, 8, 8, 20, 360);
    burning(me, me.x, me.y, fire, { wide: 6, tall: 3, life: 1100 });
    await wait(380, g);
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
