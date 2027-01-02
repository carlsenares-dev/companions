// Sneezing little flames: something tickles its nose, a wisp of smoke curls out of it, its eyes
// squeeze shut and it draws in breath, "ah... ah...", stretching up a little more each time, then
// ACHOO: a puff of fire bursts out of its nose, or now and then only a smoke ring that floats up
// and widens. It blinks at it, surprised, and shakes its head.

import { may, wait, animate, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { another } from './another.js';
import { fireOf } from './fire.js';
import { noseOf, wisp, smokeRing, firePuff } from './smokering.js';

// A tickle, a long breath in, and just one curl of smoke to peer after.
async function almostSneeze(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { target } = me, { eyes, variant, swap } = p;
  setShape(me, 'normal');
  let smoke;
  try {
    await wait(600, g);
    p.variant = 'nom';
    await wait(800, g);
    p.variant = null; p.eyes = 'closed';
    await animate(2000, g, t => { me.target.bh = me.shapes.normal.bh + Math.round(2 * t); });
    await wait(700, g);
    setShape(me, 'stretch');
    smoke = wisp(me, noseOf(me), 5, ['#615C6E', '#777486', '#918DA0'], true);
    await animate(4200, g, t => {
      smoke.alpha = Math.min(1, t * 4, (1 - t) * 4);
      smoke.rise = 11 * t;
      if (t > 0.2 && p.eyes === 'closed') { p.eyes = 'up'; p.swap = { k: 'G' }; }
      if (t > 0.55 && me.target.bh !== me.shapes.normal.bh) setShape(me, 'normal');
    });
    p.swap = swap; p.eyes = 'center';
    await wait(600, g);
  } finally {
    if (smoke) props.delete(smoke);
    me.target = target;
    Object.assign(p, { eyes, variant, swap });
  }
}

export default {
  label: 'Sneezes fire',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return almostSneeze(g);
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
      if (another(me, 'firesneeze', { flame: 0.7, ring: 0.3 }) === 'flame') firePuff(me, nose.x, nose.y + s, fireOf(me), { size: 2.4 });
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
