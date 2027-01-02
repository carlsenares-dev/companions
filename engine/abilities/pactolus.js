// Washing off his touch in the river Pactolus (King Midas). In Ovid, Bacchus sends him to wash in
// the Pactolus at its spring; the gift goes into the water, and the river's sands have run with
// gold ever since. A pool of the river wells up around him among stones and reeds (pond.js) and he
// stands in it up to his belly, scoops water over his hands, splash, splash, and the water turns
// to gold around him, golden flecks swirling up. He holds up his clean hands and looks at them,
// relieved: "Ahh!" Then he hops out, shakes the golden drops off and the river sinks away.

import { wait, animate, lerp, rand, pick, clamp, easeOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { pond, pondRoom, walkOver, rise, sink, inWater, waterLine, waterOf, shakeDry, LOOKS } from './pond.js';
import { splash, drops } from './water.js';
import { blendHex } from '../color.js';
import { glints, SPARKS } from './gilded.js';

const R = 10;                    // the pool, his pixels either side of its middle
const UNDER = 3;                 // rows of his drawing under water: up to his belly
const GOLDEN = ['#FFFBEA', '#FFE98A', '#F7CF4E', '#D9A21E', '#A8741A'];   // the river turned gold (as a pond's water)
const CLEAR = LOOKS.pond.water;

// The water `k` (0..1) of the way to gold.
const turning = (pool, k) => { pool.water = CLEAR.map((c, i) => blendHex(c, GOLDEN[i], k)); };

export default {
  label: 'Washes hands',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    if (me.anchor?.rest === 'lean') return;
    const room = pondRoom(me, R);
    if (!room || !await walkOver(g, room.ledge, room.x)) return;
    setShape(me, 'normal', 'front');
    const pool = pond(me, room.ledge, room.x, { r: R, look: 'pond' });
    try {
      // The river wells up around him.
      p.eyes = 'down';
      await rise(g, pool);
      const high = inWater(me, pool, UNDER);              // (onto a stone in it)
      await animate(300, g, t => { me.jump = lerp(0, high, easeOut(t)); });
      await wait(200, g);
      // He scoops water over his hands: splash, splash, and it turns to gold.
      for (let k = 1; k <= 3; k++) {
        Object.assign(p, { armL: 'down', armR: 'down' });
        await wait(220, g);
        Object.assign(p, { armL: 'hold', armR: 'hold' });
        const line = waterLine(pool);
        for (const arm of ['L', 'R']) drops(me, handPoint(me, arm).x, line, waterOf(pool), { n: 5, speed: 20, up: 0.8 });
        await animate(380, g, t => {
          turning(pool, (k - 1 + t) / 3);
          if (Math.random() < 0.5) fx.emit({ kind: 'square', x: pool.x + rand(-R + 2, R - 2) * s, y: line + rand(0, 2) * s, vx: rand(-2, 2) * s, vy: -rand(4, 9) * s,
            life: rand(400, 700), size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.95 });
        });
      }
      turning(pool, 1);
      splash(me, me.x, waterLine(pool), GOLDEN, 0.7);
      for (let k = 0; k < 4; k++) { glints(pool.x + rand(-R + 3, R - 3) * s, waterLine(pool) - rand(0, 2) * s, s, 3, 2); await wait(140, g); }
      // His clean hands, held up: relief.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'up' });
      await wait(400, g);
      p.swap = { M: 'o' };
      p.eyes = 'closed';
      await say(g, 'Ahh!', 1100);
      p.swap = null;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      // Out he hops, shakes off the golden drops, and the river sinks away.
      const base = baseOf(me.anchor), q = base.geom(), dir = me.x - q.x1 > q.x2 - me.x ? -1 : 1;
      const x0 = me.x, x1 = clamp(pool.x + dir * (R + 11) * s, q.x1 + 6 * s, q.x2 - 6 * s);
      splash(me, me.x, waterLine(pool), GOLDEN, 0.5);
      me.moving = true;
      try {
        await animate(420, g, t => { me.x = lerp(x0, x1, t); me.jump = lerp(high, 0, t) + Math.sin(Math.PI * t) * 8 * s; });
      } finally {
        me.moving = false; me.jump = 0;
        if (me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
      }
      pulse(me, 'squash');
      await shakeDry(g, GOLDEN);
      await sink(g, pool);
    } finally {
      p.swap = null;
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
