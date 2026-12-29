// Practising its roar: it plants its feet, puffs itself up as big as it can, wings up, and roars...
// a tiny "RAWR". Then a hiccup, "HIC!", and a little puff of flame pops out of its mouth, which
// startles it.

import { wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { fireOf } from './fire.js';
import { mouthOf } from './firebreath.js';
import { firePuff } from './smokering.js';

export default {
  label: 'Tiny roar',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      // Feet planted, and it puffs itself up as big as it can.
      p.eyes = 'center';
      pulse(me, 'squash');
      await wait(200, g);
      p.variant = 'flapUp';
      setShape(me, 'tall');
      await wait(450, g);
      // RAWR (a small one).
      p.variant = 'roar';
      const roar = say(g, 'RAWR', 800).catch(() => {});
      await animate(800, g, t => { me.bob = Math.round(Math.sin(t * 50) * 0.4 * s); });
      me.bob = 0;
      await roar;
      p.variant = null;
      setShape(me, 'normal');
      await wait(400, g);
      // ...hic!
      p.variant = 'nom';
      pulse(me, 'stretch');
      const m = mouthOf(me);
      firePuff(me, m.x, m.y, fireOf(me), { size: 1.6 });
      await animate(200, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      const hic = say(g, 'HIC!', 600).catch(() => {});
      p.variant = null; p.eyes = 'wide';
      await hic;
      p.blink = true; await wait(120, g); p.blink = false;
      await wait(300, g);
    } finally {
      me.bob = 0; me.jump = 0;
      Object.assign(p, { variant: null, eyes: 'center', blink: false });
      setShape(me, 'normal');
    }
  },
};
