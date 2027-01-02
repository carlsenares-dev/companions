// "Ho ho ho!": his hands on his belly, his eyes screwed shut and his mouth wide open, he laughs his
// big laugh, his belly bouncing with every "ho", and afterwards there's a twinkle in his eye.

import { wait, animate } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { speak } from '../speech.js';
import * as fx from '../particles.js';
import { EMPTY } from './weapons.js';

const FOLD = -0.55;              // his hands on his belly (an arm's angle in from hanging down)

export default {
  label: 'Ho ho ho!',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    try {
      Object.assign(p, { armsFront: true, armL: FOLD, armR: FOLD, grip: EMPTY });   // (whatever he carries, put away)
      await wait(200, g);
      Object.assign(p, { variant: 'laugh', eyes: 'closed' });
      const bubble = await speak(g, 'Ho ho ho!');
      for (let k = 0; k < 3; k++) {                           // a bounce of his belly with every "ho"
        await animate(280, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t) * 1.4 * s); me.rot = (k % 2 ? -1 : 1) * 0.03 * Math.sin(Math.PI * t); });
        pulse(me, 'squash');
        await wait(110, g);
      }
      me.bob = 0; me.rot = 0;
      await wait(250, g);
      await bubble.close();
      // A twinkle in his eye.
      Object.assign(p, { variant: null, eyes: 'center' });
      const eye = pointOf(me, [8, 5]);
      fx.star(eye.x, eye.y, 500);
      await wait(500, g);
    } finally {
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', variant: null, grip: null });
      me.bob = 0; me.rot = 0;
    }
  },
};
