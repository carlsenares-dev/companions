// Going to bed in a castle (Marigold): the light goes on in the tower, and she swims in at the door. As far as she
// fits, which is up to the ears, if she had any. The light goes out; most of her sleeps outside, her tail going slowly
// to and fro, a bubble coming up now and then. In the morning she backs out, turns round, and what does she see?
//
// Her design has the looks "bed" (in the door, the window lit), "nap1" and "nap2" (dark, her tail to and fro).

import { clockNow } from '../clock.js';
import { wait, animate, rand } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { discover } from './castleagain.js';
import { turned, upright } from './bowlroll.js';

const RING = [[1, 0], [0, 1], [2, 1], [1, 2]];
// A bubble up from the tower, out at the top and on.
function bubble(me) {
  const color = me.look.color('@s', 0, 0, clockNow()), s = me.s;
  fx.emit({ kind: 'sprite', art: RING.map(([c, r]) => [c, r, color]), x: me.x - 5 * s, y: me.y - 9 * s, vx: 2.2 * s, vy: -7 * s, life: rand(1600, 2100), scale: Math.max(1, Math.round(s * 0.8)), wobble: true, redraw: 'drift' });
}

export default {
  label: 'Sleeps in the castle, as far as it goes',
  sleep: {
    // A bubble instead of every other z.
    zeds(me) { me.blubs = !me.blubs; if (me.blubs) { bubble(me); return false; } return { x: me.x - 3 * me.s, y: me.y - 14 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'side', 'side', -1);
      await wait(420, g);
      p.variant = 'back1';
      await wait(260, g);
      p.variant = null;
      await wait(200, g);
      setShape(me, 'normal', 'front');
      me.shape = { ...me.shapes.normal };
      p.variant = 'bed';
      p.eyes = 'closed';
      // In she goes. That's it. That's all of the castle there is.
      await animate(520, g, t => { turned(me, -0.06 * Math.sin(t * 3 * Math.PI) * (1 - t)); });
      upright(me);
      await wait(900, g);
      p.variant = 'nap1';
      await wait(400, g);
    },
    sleeping(me, now) { me.pose.variant = now % 2600 < 1500 ? 'nap1' : 'nap2'; },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      try {
        p.variant = 'bed';
        await wait(420, g);
        // Stuck. The whole bowl shakes with it, and she's out.
        await animate(700, g, t => { turned(me, 0.1 * Math.sin(t * 7 * Math.PI) * t); });
        upright(me);
        for (let i = 0; i < 4; i++) bubble(me);
        setShape(me, 'side', 'side', -1);
        p.variant = 'back2';
        p.eyes = 'center';
        await wait(420, g);
        p.variant = 'back1';
        await discover(g, 'castle', () => ({ x: me.x - 5 * me.s, y: me.y - 5 * me.s }));
      } finally { upright(me); p.variant = null; }
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
    cutShort(me) { if (['bed', 'nap1', 'nap2'].includes(me.pose.variant)) me.pose.variant = null; delete me.blubs; },
  },
};
