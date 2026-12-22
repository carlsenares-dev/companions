// The bucket over it (Kratt), against a pest: it takes its head off and throws it, and the bucket comes down
// over the pest, upside down. The rest of it can't see a thing now. It trots over by ear and drums on the
// bucket with its spoon, and inside a pest and two lights are shaken through. Nothing's left of the pest.
// The bucket hops back up to where it belongs, and little stars go round it: it was its own head.

import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { piecesOf, clatter, HOME } from './toolpieces.js';

const REACH = 11;                // from its middle to the middle of the bucket it drums on

export default {
  label: 'Throws its bucket over it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    setShape(me, 'normal', 'front');
    await wait(100, g);
    const tools = piecesOf(me), put = (x, y, rot) => { tools.list.bucket = { x, y, rot }; }, [hx, hy] = HOME.bucket;
    // Where the bucket comes down: over the pest, or on the head of whoever it is.
    const over = () => ({ x: (mite.x - me.x) / s, y: duel && mite.foe.bbox ? (mite.foe.bbox.t - me.y) / s + 3 : (mite.y - me.y) / s - 5 });
    const trot = (to, ms) => { const from = tools.dx; return animate(ms, g, t => { tools.dx = lerp(from, to, t); tools.hop = Math.round(Math.abs(Math.sin(t * Math.PI * ms / 170)) * 2); }); };
    try {
      tools.eyes = dir > 0 ? 'right' : 'left';
      await animate(duel ? 150 : 320, g, t => put(hx - dir * 3 * t, hy - t, -dir * 0.5 * t));
      tools.loose = 'bucket'; tools.eyes = 'wide'; tools.variant = 'oh';
      await animate(duel ? 260 : 460, g, t => { const to = over(); put(lerp(hx - dir * 3, to.x, t), lerp(hy - 1, to.y, t) - 4 * (duel ? 4 : 10) * t * (1 - t), dir * lerp(-0.5, Math.PI, t)); });
      if (!duel) mite.still = true;
      clatter(me, mite.x, mite.y, 7);
      if (!duel) await wait(420, g);
      const at = over(), side = dir > 0 ? 'ladle' : 'rake', blows = duel ? 1 : 5;
      if (!duel) await trot(at.x - dir * REACH, 620);
      for (let k = 0; k < blows; k++) {
        tools.eyes = 'closed';
        await animate(150, g, t => {
          const u = t < 0.5 ? t * 2 : 2 - t * 2;
          tools.list[side] = { x: HOME[side][0] + dir * 2 * u, y: HOME[side][1] - 5 * u, rot: -dir * (1 + 1.1 * u) };
          put(at.x, at.y - (t > 0.8 ? 1 : 0), dir * Math.PI + (k % 2 ? 0.08 : -0.08));
        });
        fx.star(mite.x - dir * 5 * s, me.y + (at.y - 3) * s, 260);
        tools.eyes = 'wide';
        await wait(60, g);
      }
      const [x, y] = HOME[side];
      tools.list[side] = { x, y, rot: 0 };
      mite.hit = 1;
      fx.burst(mite.x, mite.y - 3 * s, s, ['#FFFFFF', '#E6BE55', '#A9BCCD'], 10, 11, 16, 400);
      killMite(mite);
      // Back up it goes.
      await animate(duel ? 260 : 430, g, t => put(lerp(at.x, hx + tools.dx, t), lerp(at.y, hy, t) - 4 * 7 * t * (1 - t), dir * Math.PI * (1 + t)));
      put(hx, hy, 0); tools.loose = null; tools.variant = null;
      if (duel) return;
      const t0 = clockNow();
      let next = 0;
      tools.variant = 'flat';
      await animate(1300, g, () => {
        const now = clockNow(), a = (now - t0) / 200;
        tools.eyes = Math.floor((now - t0) / 220) % 2 ? 'left' : 'right';
        if (now > next) { next = now + 90; fx.star(me.x + (tools.dx + Math.cos(a) * 8) * s, me.y - (20 - Math.sin(a) * 1.5) * s, 260); }
      });
      tools.variant = 'grin'; tools.eyes = 'center';
      await wait(300, g);
      await trot(0, 480);
      tools.dx = tools.hop = 0;
    } finally { tools.done(); }
  },
};
