// A guard dog's nap, Cerberus's: it turns round once on the spot and lies down curled up, its
// three heads resting on its paws (its design's "curl" side look). But one head always stays
// awake: they take turns keeping watch, each looking about for a while, giving a big yawn and
// dozing off as the next one opens its eyes. Waking, all three stretch and it gets up.
//
// For a companion with three heads (heads.js: Cerberus) and a "curl" look in its side view.

import { clockNow } from '../clock.js';
import { wait, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { headsOf, layout, cellPoint } from './heads.js';

const WATCH = 3200;              // how long each head keeps watch, ms

export default {
  label: 'Naps with one head on watch',
  sleep: {
    // Its z's rise from a head that's asleep.
    zeds: me => {
      const at = layout(me), i = me.napHeads ? (Math.floor(clockNow() / WATCH) + 1) % 3 : 1;
      return at?.[i] ? cellPoint(me, [at[i][0] + 2, at[i][1]]) : { x: me.x, y: me.y - 8 * me.s };
    },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, art = me.design.body.side?.variants?.curl?.art;
      if (!art) return;
      const face = chance(0.5) ? 1 : -1;
      // Round once on the spot, the way dogs do.
      setShape(me, 'side', 'side', face);
      await wait(260, g);
      setShape(me, 'side', 'side', -face);
      await wait(320, g);
      setShape(me, 'side', 'side', face);
      await wait(320, g);
      // Down it curls.
      Object.assign(p, { variant: 'curl', sit: false, legs: 'none', armL: 'none', armR: 'none', eyes: 'closed' });
      me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
      snapShape(me);
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      me.napHeads = headsOf(me);
      await wait(300, g);
    },
    // The heads take turns keeping watch: one awake, looking about, a yawn, and the next.
    sleeping(me, now) {
      const st = me.napHeads?.st;
      if (!st) return;
      const turn = Math.floor(now / WATCH) % 3, k = (now % WATCH) / WATCH;
      st.forEach((h, i) => { h.awake = i === turn && k < 0.8; h.open = i === turn && k > 0.68 && k < 0.84 ? 2 : 0; });
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, st = me.napHeads?.st;
      if (st) {
        // All three yawn and stretch.
        for (const h of st) { h.awake = true; h.open = 2; }
        await wait(400, g);
        for (const h of st) h.open = 0;
        me.napHeads.done();
      }
      me.napHeads = null;
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'side', 'side', me.face);
      snapShape(me);
      await wait(250, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
