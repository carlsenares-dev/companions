// Three dim stripes cuddled up, RGB's nap: they yawn and lie down on top of each other one after
// another, blue first, tipping over onto the floor, then green hopping up onto blue, then red onto
// green, each turning over in the air, until they're three stripes in a little stack (the design's
// "nap" look), eyes shut. They dim like a screen going to sleep, and as they sleep their light
// breathes slowly up and down. Waking, they brighten, and up they spring, three again.

import { napTint, endDrawing } from './temporary.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { dim } from './sleepmode.js';
import { trio, lookOf, barColor, homeDx, W } from './rgbbars.js';

const LIE = 3;                   // how much higher the next stripe lies on the one below (its pixels: they sink in by one)
const naps = new WeakMap();


export default {
  label: 'Cuddle nap',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me, s = me.s, H = me.shapes.normal.bh;
      standHere(me);
      turn(me, 0);
      setShape(me, 'normal', 'front');
      // A yawn, all three.
      me.pose.eyes = 'closed';
      squish(me, -1);
      await wait(400, g);
      squish(me, 0);
      // Down they lie, one on top of the other: blue first, then green, then red.
      const t = trio(me);
      try {
        for (const b of t.bars) b.eyes = 'shut';
        for (const [n, b] of [[0, t.bars[2]], [1, t.bars[1]], [2, t.bars[0]]]) {
          // Lying down, a bar is turned a quarter round its middle: its middle half its width above where it lies.
          const x0 = b.dx, y0 = b.up, mid = H / 2, up = n * LIE + W / 2 - mid, turnTo = -Math.PI / 2;
          b.k = 1;
          await wait(90, g);
          b.k = 0;
          await animate(n ? 420 : 340, g, u => {
            b.dx = lerp(x0, homeDx(me, 1), u);
            b.up = lerp(y0, up, u) + (n ? 4 * 4 * u * (1 - u) : 0);
            b.rot = turnTo * Math.min(1, u * 1.2);
          });
          fx.puff(me.x, me.y - (n * LIE) * s, s * 0.5);
          await wait(120, g);
        }
      } finally {
        t.end();
      }
      // Three stripes, cuddled up, and they dim.
      me.pose.variant = 'nap';
      const nap = { kind: 'stripeNap', redraw: () => me.sleeping && 'calm', owner: me, level: 0 };
      naps.set(me, nap);
      props.add(nap);
      napTint(me, c => (props.has(nap) ? dim(c, nap.level) : c));
      await animate(700, g, u => { nap.level = u; });
    },
    // Their light breathes slowly up and down.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (nap) nap.level = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(now / 1500));
    },
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (3 * LIE + 1) * me.s }),
    async wakeUp(g) {
      const me = g.me, s = me.s, nap = naps.get(me);
      naps.delete(me);
      if (nap) {
        await animate(300, g, u => { nap.level = lerp(nap.level, 0, u); });
        props.delete(nap);
      }
      endDrawing(me);
      // Up they spring, three again.
      const look = lookOf(me);
      me.pose.variant = null;
      squish(me, 3);
      fx.burst(me.x, me.y - 5 * s, s, [0, 1, 2].map(i => barColor(look, i, clockNow())), 10, 9, 0, 340);
      await wait(80, g);
      await wobble(g, 3);
      me.pose.eyes = 'center';
    },
  },
};
