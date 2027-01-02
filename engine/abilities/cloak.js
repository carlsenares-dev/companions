// Hiding in its wings: as a bat it wraps itself up in them, as the vampire it draws its cape up
// over its nose (shapeshift.js: whichever it is), only its eyes peeking out. It looks left and
// right, ducks in for a moment, and comes back out; the vampire throws its cape open with a
// flourish.
//
// The design's looks: "wrap" (the bat in its wings), "vcloak" and "vswirl" (the vampire's cape up,
// and thrown open).

import { rand, wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { formOf, smoke } from './shapeshift.js';

export default {
  label: 'Hides in wings',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, vampire = formOf(me) === 'vampire';
    setShape(me, 'normal', 'front');
    await wait(150, g);
    p.variant = vampire ? 'vcloak' : 'wrap';
    pulse(me, 'squash');
    await wait(500, g);
    for (const e of ['left', 'center', 'right', 'center']) { p.eyes = e; await wait(rand(380, 650), g); }
    // In it ducks for a moment (a little shiver), and out again.
    p.eyes = 'closed';
    await animate(700, g, t => { me.rot = 0.04 * Math.sin(t * Math.PI * 8); });
    me.rot = 0; p.eyes = 'center';
    await wait(400, g);
    if (vampire) {
      p.variant = 'vswirl'; pulse(me, 'stretch'); smoke(me, 6);
      await wait(650, g);
    }
    p.variant = null; p.eyes = 'center';
    await wait(200, g);
  },
};
