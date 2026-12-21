// Sleeping curled up, the old desktop cat's way (Neko): it curls into a round loaf facing you, head
// on its paws, tail around, eyes shut (its "sleep1" look), breathing slowly in and out ("sleep2": its
// back rises), with z's over its head. Waking, it uncurls and sits up.
//
// curl(), breathe() and uncurl() are for its play with the pointer too: it falls asleep beside the
// pointer until it moves (nekochase.js).

import { wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';

const BREATH = 1600;             // ms in, and as long out

// Down into its loaf, at once (its own drawing at its own size).
export async function curl(g) {
  const me = g.me, p = me.pose, art = me.design.body.variants.sleep1.art;
  setShape(me, 'normal', 'front');
  await wait(200, g);
  Object.assign(p, { variant: 'sleep1', legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
  await wait(250, g);
}
// Breathing in and out while it sleeps (every frame).
export function breathe(me, now) { me.pose.variant = Math.floor(now / BREATH) % 2 ? 'sleep2' : 'sleep1'; }
// Where its z's rise: over its head, on the left of its loaf.
export const zedsOf = me => ({ x: me.x - 2 * me.s, y: me.y - 10 * me.s });
// Up out of its loaf, sitting up.
export async function uncurl(g) {
  const me = g.me, p = me.pose;
  Object.assign(p, { variant: null, legs: 'stand' });
  setShape(me, 'normal', 'front');
  snapShape(me);
  await wait(200, g);
}

export default {
  label: 'Sleeps curled up',
  sleep: {
    zeds: zedsOf,
    fallAsleep: curl,
    sleeping: breathe,
    async wakeUp(g) {
      await uncurl(g);
      fx.puff(g.me.x, g.me.y - 3 * g.me.s, g.me.s);
    },
  },
};
