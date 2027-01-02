// Saying hi in binary, Byte's little joke: it looks at you and spells it out on its cells, one
// letter at a time, H (01001000) and then I (01001001), with a bob on each; then "Hi!" in a speech
// bubble, and a happy bounce.

import { wait, animate } from '../core.js';
import { say } from '../speech.js';
import { squish, turn, wobble } from './bounce.js';
import { ALL, showBits } from './bitcells.js';

const WORD = 'HI';
// What it says after spelling it: the same word in every language (it spelled H and I), so it isn't
// written into the call for the translators (speech.js).
const SAID = 'Hi!';

export default {
  label: 'Blinks hello',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    turn(me, 0);
    try {
      p.eyes = 'center';
      showBits(me, 0);
      await wait(400, g);
      for (const ch of WORD) {
        showBits(me, ch.charCodeAt(0));
        squish(me, -1); await wait(100, g);
        squish(me, 0); await wait(1100, g);
        showBits(me, 0);
        await wait(250, g);
      }
      showBits(me, ALL);
      const hi = say(g, SAID, 1200);
      hi.catch(() => {});
      await animate(320, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); });
      me.jump = 0;
      squish(me, 2);
      await wobble(g, 2);
      await hi;
      await wait(200, g);
    } finally {
      showBits(me, ALL);
      squish(me, 0);
      me.jump = 0;
    }
  },
};
