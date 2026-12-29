// Washing its face, like a hamster grooming: facing you, it brings both paws up to its eyes and rubs
// them down over its cheeks, quick and busy (its "wash" and "wash2" looks), eyes shut, a few times
// over, then a little shake and a blink, all clean.

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

export default {
  label: 'Washes face',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(250, g);
    for (let round = 0; round < 3; round++) {
      for (let k = 0; k < 4; k++) { p.variant = k % 2 ? 'wash2' : 'wash'; await wait(130, g); }
      p.variant = null;
      await wait(round < 2 ? 260 : 120, g);
    }
    // A shake, and a sparkle: clean.
    me.rotAround = 'feet';
    try { await animate(360, g, t => { me.rot = 0.1 * Math.sin(t * 6 * Math.PI) * (1 - t); }); } finally { me.rot = 0; }
    fx.star(me.x + 5 * s, me.y - 10 * s, 420);
    p.blink = true; await wait(120, g); p.blink = false;
    await wait(300, g);
  },
};
