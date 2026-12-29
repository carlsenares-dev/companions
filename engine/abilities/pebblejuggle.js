// Juggling its pebble, as otters do for fun: it takes its favorite stone out from under its arm and
// tosses it from paw to paw in little arcs, quicker and quicker, its eyes on it, then one high one
// over its head. Now and then that one comes down on its head instead (bonk, a star, a blink) and
// it catches it on the bounce. Then it tucks the pebble back under its arm.

import { wait, rand, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { thing, arc, pawsOf } from './pebble.js';
import { headTop } from './ontop.js';

// Under its arm: its side, a little below its paws.
const armpit = (me, side) => { const q = pawsOf(me); return { x: me.x + side * (me.shape.bw / 2) * me.s, y: q.y + me.s }; };

export default {
  label: 'Juggles',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    snapShape(me);
    let peb = null;
    try {
      // Out from under its arm, into its paws.
      const side = chance(0.5) ? 1 : -1;
      peb = thing(me, 'pebble');
      await arc(g, peb, armpit(me, side), () => pawsOf(me), 300, 3);
      peb.held = true;
      await wait(400, g);
      // Paw to paw, quicker and quicker.
      p.variant = 'juggle';
      const paw = k => () => pawsOf(me, k);
      const n = 4 + Math.floor(rand(0, 3));
      for (let k = 0; k < n; k++) await arc(g, peb, k ? paw(k % 2) : () => pawsOf(me), paw((k + 1) % 2), 420 - k * 30, 5 + (k % 2) * 2);
      // And a high one.
      const onHead = chance(0.35);
      if (onHead) {
        await arc(g, peb, paw(n % 2), () => { const q = headTop(me); return { x: q.x, y: q.y - s }; }, 700, 18);
        fx.star(peb.x, peb.y - 3 * s, 420);
        p.blink = true;
        await arc(g, peb, { x: peb.x, y: peb.y }, paw(1), 380, 4);
        p.blink = false;
      } else await arc(g, peb, paw(n % 2), paw((n + 1) % 2), 800, 20);
      peb.held = true;
      p.variant = null;
      await wait(500, g);
      // Tucked back under its arm.
      await arc(g, peb, () => pawsOf(me), armpit(me, side), 260, 2);
      props.delete(peb); peb = null;
      await wait(300, g);
    } finally {
      if (peb) props.delete(peb);
      p.variant = null; p.blink = false;
    }
  },
};
