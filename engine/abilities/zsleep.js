// Turning into a "z", a letter's nap (Glyph): sleepy, it turns into a big "Z", its eyes heavy, nods
// once, and folds down into a little "z" with its eyes shut, which rises and sinks a pixel as it
// breathes while little z's drift up from it. Waking, it unfolds into its own letter again (and the
// wide-eyed moment of waking shows as an "!").

import { wait } from '../core.js';
import { standHere } from '../acts.js';
import { turn } from './bounce.js';
import { flipTo, setLetter } from './glyphlooks.js';

export default {
  label: 'Turns into a z',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      turn(me, 0);
      p.eyes = 'center';
      await flipTo(g, 'Z');
      p.eyes = 'closed';
      await wait(500, g);
      p.eyes = 'center';
      await wait(260, g);
      p.eyes = 'closed';
      await wait(600, g);
      await flipTo(g, 'z');
    },
    // It rises and sinks a pixel as it breathes.
    sleeping(me, now) { me.bob = Math.sin(now / 1500) > 0.3 ? -me.s : 0; },
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - 10 * me.s }),
    async wakeUp(g) {
      const me = g.me;
      me.bob = 0;
      try { await flipTo(g, 'A'); } finally { setLetter(me, 'A'); }
    },
  },
};
