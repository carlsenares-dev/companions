// Trying on colors, a living pixel's game (Bit): a pixel can be any color, so now and then it blinks
// and turns red, then green, then blue (the three a screen mixes every color from), one after
// another with a little squash each time, then all of them at once in a rainbow, sparkling, and back
// to itself with a happy hop. The colors are the shared skins, on its own drawing; a look chosen in
// the settings meanwhile is kept.

import { wait, animate, rand, pick } from '../core.js';
import { inSkin, layOver, takeOff } from '../look-over.js';
import * as fx from '../particles.js';
import { squish, wobble } from './bounce.js';

const STEPS = ['red', 'green', 'blue'];
const SPARKLE = ['#FF5B5B', '#4CD964', '#4DA3FF', '#FFFFFF'];

export default {
  label: 'Changes color',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, back = () => { if (color) takeOff(me, color); };
    let color = null;                                        // the one it has on
    try {
      for (const key of [...STEPS, 'rainbow']) {
        // A blink, and it's that color.
        p.eyes = 'closed';
        squish(me, 1);
        await wait(110, g);
        back();
        layOver(me, color = inSkin(key));
        p.eyes = 'center';
        squish(me, -1);
        await wait(90, g);
        squish(me, 0);
        if (key !== 'rainbow') { await wait(420, g); continue; }
        // All of them at once, sparkling.
        p.eyes = 'wide';
        await animate(1100, g, () => {
          if (Math.random() < 0.25) fx.emit({ kind: 'square', x: me.x + rand(-8, 8) * s, y: me.y - rand(2, 14) * s, vx: rand(-3, 3) * s, vy: -rand(4, 8) * s,
            life: rand(300, 500), size: rand(0.4, 0.7), color: pick(SPARKLE), shrink: true, fade: 0.9 });
        });
      }
      // Back to itself, and a happy hop.
      p.eyes = 'closed';
      await wait(110, g);
      back();
      p.eyes = 'center';
      await animate(280, g, t => { me.jump = 2.5 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      squish(me, 2);
      await wobble(g, 2);
      await wait(300, g);
    } finally {
      back();
      me.jump = 0;
      squish(me, 0);
    }
  },
};
