// Chewing the cud (Koro): it stares ahead and chews, its jaw going round from side to side, while its
// eyes slowly forget about each other and drift apart. One of them blinks. Then the other one. It
// swallows, and is quite itself again.
//
// Its design draws the chewing as front looks: "apart" (its eyes apart, its jaw in the middle),
// "chewL" and "chewR" (its jaw to one side), "winkL" and "winkR" (one eye shut).

import { wait, rand } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';

export default {
  label: 'Chews',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const chew = async (n, ms) => {
      for (let k = 0; k < n; k++) for (const look of ['chewL', 'apart', 'chewR', 'apart']) { p.variant = look; await wait(ms, g); }
    };
    try {
      await wait(300, g);
      await chew(3, 110);
      p.variant = 'apart';
      await wait(500, g);
      p.variant = 'winkL'; await wait(260, g);
      p.variant = 'apart'; await wait(320, g);
      p.variant = 'winkR'; await wait(260, g);
      p.variant = 'apart'; await wait(rand(400, 700), g);
      await chew(2, 140);
      // Gulp: down it goes, head and all.
      p.variant = null;
      p.eyes = 'closed';
      setShape(me, 'squash');
      await wait(220, g);
      setShape(me, 'normal');
      p.eyes = 'wide';
      await wait(420, g);
    } finally { p.variant = null; p.eyes = 'center'; }
    await wait(300, g);
  },
};
