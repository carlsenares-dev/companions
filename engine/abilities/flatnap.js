// Napping lying flat on its belly, like a sprite put down to rest (Dino): it crouches
// down (its ducking look, "duck"), then lies flat with its legs folded under it and its eye shut
// (its "lie" look, drawn at a size of its own), the tip of its tail twitching as it breathes.
// Waking, it crouches and pops back up onto its feet.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { showLook } from './runner.js';

export default {
  label: 'Naps lying flat',
  sleep: {
    // Its z's rise from its head, at its front end.
    zeds: me => ({ x: me.x + me.face * 9 * me.s, y: me.y - 10 * me.s }),
    async fallAsleep(g) {
      const me = g.me;
      setShape(me, 'side', 'side', me.face);
      await wait(200, g);
      if (me.design.body.variants?.duck) { showLook(me, 'duck'); await wait(350, g); }
      showLook(me, 'lie');
      await wait(300, g);
    },
    async wakeUp(g) {
      const me = g.me;
      if (me.design.body.variants?.duck) { showLook(me, 'duck'); await wait(200, g); }
      showLook(me, null);
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
