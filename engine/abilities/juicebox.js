// A little box of tomato juice, the vampire's favorite: in a puff of smoke it's the vampire (if it
// was a bat: shapeshift.js), a juice box pops out of nowhere, and it sips it through the straw
// with its eyes shut, a few happy sips, then a contented sigh and a heart, and the empty box goes
// poof.
//
// The design draws it sipping as its "vsip" look (the box in its hands, the straw at its mouth).

import { rand, wait } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import * as fx from '../particles.js';
import { shift } from './shapeshift.js';

const SLURP = ['#FFFFFF', '#F7D9E0'];

export default {
  label: 'Tomato juice',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    await shift(g, 'vampire');
    const box = () => pointOf(me, [6, 9]);         // (where the box is in its "vsip" look)
    fx.star(box().x + 2 * s, box().y - 2 * s, 380);
    p.variant = 'vsip';
    await wait(450, g);
    p.eyes = 'closed';
    for (let k = 0; k < 3; k++) {
      pulse(me, 'squash');
      const at = box();
      fx.emit({ kind: 'square', x: at.x + rand(1, 2) * s, y: at.y - 2.5 * s, vx: rand(2, 5) * s, vy: -6 * s, life: 420, size: 0.5, color: SLURP[k % 2], shrink: true, fade: 0.8 });
      await wait(rand(650, 900), g);
    }
    // Ahh. The empty box goes poof.
    p.variant = null; p.eyes = 'closed';
    fx.puff(box().x, box().y, s * 0.6);
    fx.heart(me.x, me.y - (me.shape.bh + me.shape.leg) * s - 2 * s, s);
    await wait(700, g);
    p.eyes = 'center';
  },
};
