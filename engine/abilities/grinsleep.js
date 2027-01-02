// Only the grin is left (the Cheshire Cat), the way it sleeps: its eyes shut, it goes, from the end of its tail on, and
// the grin stays where it was and breathes, a little wider and a little narrower. Waking, its eyes come first. A hat goes and comes with its
// ears.

import { wait, animate, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { hatBack, hatOff } from './hatoff.js';
import { inPieces, vanish, PIECES } from './vanishing.js';

const BREATH = 1500;                       // ms in, and as long out

export default {
  label: 'Grin nap',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - 9 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      for (const eyes of ['down', 'closed', 'down', 'closed']) { p.eyes = eyes; await wait(330, g); }
      const cat = inPieces(me), [it] = cat.list;
      it.eyes = 'closed';
      try { await vanish(g, it, 2400); if (isCurrent(g)) { p.variant = 'grin'; hatOff(me); } } finally { cat.done(); }
    },
    // (It's a look of its own by then, so that only the grin takes clicks, and what is behind the rest can be reached.)
    sleeping(me, now) {
      me.pose.breath = false;
      me.pose.variant = Math.floor(now / BREATH) % 2 ? 'grinout' : 'grin';
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, cat = inPieces(me), [it] = cat.list;
      p.variant = null;
      hatBack(me);                               // (it comes with the ears, as it went)
      for (const piece of PIECES) if (piece !== 'grin') it.show[piece] = 0;
      try {
        it.eyes = 'closed';
        await animate(260, g, t => { it.show.eyes = t; });
        await wait(300, g);
        it.eyes = 'center'; await wait(300, g);
        it.eyes = 'left'; await wait(300, g);
        it.eyes = 'right'; await wait(300, g);
        it.eyes = 'center';
        for (const piece of ['ears', 'head', 'body', 'tail']) await animate(200, g, t => { it.show[piece] = t; });
      } finally { cat.done(); }
    },
    cutShort(me) { me.pose.variant = null; hatBack(me); },
  },
};
