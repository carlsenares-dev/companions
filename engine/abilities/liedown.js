// Uses if present: side look "lie" (lying down, at its own size); "neck" and "tail" in its side view.
//
// Lying down to sleep, like a dog: it turns side-on and lies down, its legs tucked under it and its
// head resting low (its "lie" look, or its head lowered at the neck), its tail down along the
// ground. Now and then its tail twitches in a dream. Waking, it lifts its head and gets up. Without
// any of these it just settles onto the ground side-on.

import { wait, animate, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';

const HEAD = 0.45;               // without a lying drawing: how far its head goes down (of a full nod)
const TAIL = -1.1;               // without one: its tail turned down this far (radians), toward the ground

export default {
  label: 'Lies down to sleep',
  sleep: {
    // Its z's rise from its head, at the front.
    zeds: me => ({ x: me.x + me.face * 4 * me.s, y: me.y - (me.shape.bh - 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, side = me.design.body.side, drawn = side?.variants?.lie?.art;
      setShape(me, 'side', 'side', me.face);
      await wait(300, g);
      Object.assign(p, { sit: false, legs: 'none', armL: 'none', armR: 'none', eyes: 'closed' });   // down on its belly, even on an edge
      setShape(me, 'sideLie', 'side', me.face);
      await wait(300, g);
      if (drawn) {
        p.variant = 'lie';
        Object.assign(me.target, { bw: drawn[0].length, bh: drawn.length });
        snapShape(me);
        return;
      }
      await animate(700, g, t => {
        if (side?.neck) p.nod = HEAD * easeInOut(t);
        p.tail = TAIL * easeInOut(t);
      });
    },
    // A dream: every few seconds its tail gives a little twitch.
    sleeping(me, now) {
      const k = (now % 5200) / 5200, rest = me.pose.variant === 'lie' ? 0 : TAIL;
      me.pose.tail = rest + (k > 0.9 ? 0.25 * Math.sin((k - 0.9) / 0.1 * Math.PI * 2) : 0);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nod = p.nod, tail = p.tail;
      if (p.variant === 'lie') { p.variant = null; setShape(me, 'sideLie', 'side', me.face); snapShape(me); }
      await animate(400, g, t => { p.nod = nod * (1 - easeInOut(t)); p.tail = tail * (1 - easeInOut(t)); });
      Object.assign(p, { nod: 0, tail: 0, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'side', 'side', me.face);
      await wait(300, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
