// Napping curled up in its basket on straw, as the Easter Bunny does after a long night of hiding
// eggs: it hops up, and its basket appears under it with a puff, heaped with straw, a painted egg
// tucked in at each end. It lands in it, turns round once and curls up, ears flopping down (its
// look "nap"), only its head showing over the rim and rising and falling with its breath. Waking,
// it pops up out of it, ears up, gives itself a shake (straw flying), and the basket goes while
// it's in the air.

import { wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { flurry } from './nest.js';
import { basketProp } from './eggbasket.js';
import { eggLook } from './paintedeggs.js';
import { hopPose } from './bunnyhop.js';

const STRAW = ['#F4D98A', '#E3BE5E', '#FFF0BE', '#CFA44A'];
const CURLED = 0.06;             // how far down in it it lies curled up (of its height)
const BASKET = { w: 21, h: 3, handle: 13 };
const baskets = new WeakMap();

// Straw flying up out of the basket.
function straw(b, n) {
  flurry({ x: b.x, y: b.y - (b.h - 1) * b.s, w: b.w - 4, h: 2, s: b.s }, STRAW, n);
}

// Up in a little jump and back down (h: its pixels), fn(t) alongside.
const jumpUp = (g, h, ms, fn = () => {}) => animate(ms, g, t => { g.me.jump = 4 * h * g.me.s * t * (1 - t); fn(t); }).then(() => { g.me.jump = 0; });

export default {
  label: 'Naps curled up in its basket',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (1 - me.sink) * (me.shape.bh + me.shape.leg) * me.s + 2 * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor);
      baskets.delete(me);
      if (!base?.geom()) return;                             // nowhere to put it: it naps as it is
      hopPose(me, 0, 'normal');
      await wait(200, g);
      // Up it hops, and the basket appears under it.
      let basket = null;
      await jumpUp(g, 7, 520, t => {
        if (basket || t < 0.4) return;
        basket = basketProp(me, { ...BASKET, filling: 'straw', eggs: [eggLook(), eggLook()], ledge: base, x: me.x });
        baskets.set(me, basket);
        fx.puff(me.x, me.y - 3 * s, s);
        straw(basket, 6);
      });
      // In it lands, turns round once, and curls up.
      pulse(me, 'squash');
      straw(basket, 4);
      await wait(260, g);
      for (const dir of [-1, 1]) { hopPose(me, dir, 'side'); await wait(260, g); }
      hopPose(me, 0, 'normal');
      await wait(200, g);
      me.pose.variant = 'nap';
      await animate(700, g, t => { me.sink = CURLED * easeInOut(t); });
      straw(basket, 3);
      await wait(250, g);
    },
    // Snug: it rises and falls a little with its breath.
    sleeping(me, now) {
      if (props.has(baskets.get(me))) me.sink = CURLED * (0.5 + 0.5 * Math.sin(now / 900));
    },
    async wakeUp(g) {
      const me = g.me, basket = baskets.get(me);
      baskets.delete(me);
      me.pose.variant = null;
      if (!basket) return;
      // Up out of it, ears up, a shake, and the basket goes while it's in the air.
      const sunk = me.sink;
      await jumpUp(g, 8, 560, t => {
        me.sink = sunk * (1 - easeOut(Math.min(1, t * 2)));
        if (t > 0.5 && props.has(basket)) { props.delete(basket); fx.puff(basket.x, basket.y - 3 * basket.s, basket.s); straw(basket, 8); }
      });
      me.sink = 0;
      props.delete(basket);
      pulse(me, 'squash');
      me.rotAround = 'feet';
      try { await animate(380, g, t => { me.rot = 0.12 * Math.sin(t * 6 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
      setShape(me, 'normal', 'front');
    },
  },
};
