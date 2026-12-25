// Its pebble, lobbed: standing up, it takes its favorite stone out from under its arm, raises it by
// its head and lobs it in a high arc at the pest: bonk! The pest goes down, the pebble bounces back
// up off it and the otter catches it in both paws and tucks it away again. In a duel it lobs it at
// the other from afar.

import { wait, clamp } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import { thing, arc, pawsOf, clack } from './pebble.js';

export default {
  label: 'Lobs its pebble',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    snapShape(me);
    let peb = null;
    try {
      // Out from under its arm, and up by its head on the side it throws from.
      peb = thing(me, 'pebble');
      p.variant = dir > 0 ? 'throwR' : 'throwL';
      await wait(380, g);
      // Lobbed, in an arc as high as the way is long, onto the pest's head.
      const target = () => ({ x: mite.x, y: mite.y - 3 * s });
      const dist = Math.abs(mite.x - me.x) / s, from = pawsOf(me);
      p.variant = 'juggle';
      await arc(g, peb, from, target, clamp(dist * 18, 380, 800), clamp(dist * 0.35, 6, 22));
      mite.hit = 1;
      clack(me, peb.x, peb.y);
      killMite(mite);
      // It bounces back, and the otter catches it.
      await arc(g, peb, { x: peb.x, y: peb.y }, () => pawsOf(me), clamp(dist * 14, 320, 640), clamp(dist * 0.25, 5, 14));
      peb.held = true;
      p.variant = null;
      await wait(300, g);
      props.delete(peb); peb = null;                            // tucked away again
    } finally {
      if (peb) props.delete(peb);
      p.variant = null;
    }
  },
};
