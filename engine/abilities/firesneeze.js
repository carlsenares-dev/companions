// Sneezing little flames: something tickles its nose, a wisp of smoke curls out of it, its eyes
// squeeze shut and it draws in breath, "ah... ah...", stretching up a little more each time, then
// ACHOO: a puff of fire bursts out of its nose, or now and then only a smoke ring that floats up
// and widens. It blinks at it, surprised, and shakes its head.

import { wait, animate, rand, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { fireOf } from './fire.js';
import { noseOf, wisp, smokeRing, firePuff } from './smokering.js';

export default {
  label: 'Sneezes fire',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      // Something tickles: its nose twitches and smokes.
      await wait(250, g);
      wisp(me, noseOf(me), 2);
      p.eyes = 'up';
      await wait(500, g);
      // ah... ah...
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) {
        setShape(me, 'stretch'); wisp(me, noseOf(me), 1 + k);
        await wait(rand(320, 420), g);
        setShape(me, 'normal');
        await wait(220, g);
      }
      setShape(me, 'stretch');
      await wait(300, g);
      // ACHOO
      pulse(me, 'squash');
      p.variant = 'nom';
      const nose = noseOf(me);
      if (chance(0.7)) firePuff(me, nose.x, nose.y + s, fireOf(me), { size: 2.4 });
      else smokeRing(me, nose.x, nose.y, { rise: 16 });
      me.jump = -0.5 * s;
      await wait(160, g);
      me.jump = 0;
      // Oh! A blink, and a shake of its head.
      p.variant = null; p.eyes = 'wide';
      await wait(550, g);
      p.blink = true; await wait(110, g); p.blink = false;
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = 0.09 * Math.sin(t * 4 * Math.PI) * (1 - t); });
      await wait(250, g);
    } finally {
      me.rot = 0; me.jump = 0;
      Object.assign(p, { variant: null, eyes: 'center', blink: false });
    }
  },
};
