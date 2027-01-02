// Going on standby, a living pixel's nap (Bit): it flops down flat and soft, shuts its eyes and dims
// like a screen going to sleep (dim in sleepmode.js), and low on its front a tiny light breathes
// slowly on and off, the way a sleeping computer's does, while it rises and sinks a row as it
// breathes. Waking, the light goes out, it brightens up and wobbles back into shape.

import { env, animate, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { dim } from './sleepmode.js';

const FLAT = 3;                  // how far it flops (its squash, in steps)
const LIGHT = '#E6FBFF';         // its standby light
const LEVELS = 8;                // how bright that can be: it breathes from one to the next, each drawn once
const naps = new WeakMap();

export default {
  label: 'Standby',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      turn(me, 0);
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'closed';
      for (let k = 1; k <= FLAT; k++) { squish(me, k); await wait(140, g); }
      // It dims, and its light comes on. It's dimmed only while the nap is on stage, so a nap cut
      // short (its things cleared away) leaves it bright again.
      const nap = { kind: 'standby', redraw: () => me.sleeping && 'calm', owner: me, level: 0, light: 0, drawFront(now) {
        if (!nap.light) return;
        const W = me.design.body.art[0].length, H = me.design.body.art.length, q = pointOf(me, [W - 3, H - 3]), s = me.s;
        const ctx = env.ctx, a = ctx.globalAlpha;
        ctx.globalAlpha = a * nap.light * (0.2 + 0.8 * Math.round((0.5 + 0.5 * Math.sin(now / 900)) * (LEVELS - 1)) / (LEVELS - 1));
        ctx.fillStyle = LIGHT;
        ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
        ctx.globalAlpha = a;
      } };
      naps.set(me, nap);
      props.add(nap);
      me.tint = c => (props.has(nap) ? dim(c, nap.level) : c);
      await animate(800, g, t => { nap.level = t; });
      nap.light = 1;
    },
    // It rises and sinks a row as it breathes.
    sleeping(me, now) { squish(me, Math.sin(now / 1500) > 0.2 ? FLAT - 1 : FLAT); },
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s }),
    cutShort(me) { if (naps.delete(me)) me.tint = null; },
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      if (nap) {
        nap.light = 0;
        await animate(350, g, t => { nap.level = 1 - t; });
        props.delete(nap);
        naps.delete(me);
      }
      me.tint = null;
      fx.star(me.x + 5 * me.s, (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s, 400);
      await wobble(g, FLAT);
    },
  },
};
