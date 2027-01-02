// Trying to be scary: Krampus hunches down low, peeks round with a sly look, this way and that, and
// springs up big, arms up and claws out, eyes wide: "RAWR!" His chain rattles, a bell rings... and
// he can't keep it up: he giggles, eyes shut, shoulders bouncing.

import { wait, animate, chance, easeInOut, lerp, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { clank } from './chainrattle.js';
import { EMPTY } from './weapons.js';

// He crouches and peeks, rises with his claws out, then shakes with a little giggle.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target } = me, { armL, armR, eyes, grip, swap } = p;
  const { bh, bw } = me.shapes.normal;
  const crouch = t => { me.target.bw = bw + Math.round(t); me.target.bh = bh - Math.round(2 * t); };
  try {
    setShape(me, 'normal', 'front');
    p.grip = EMPTY;
    await animate(1000, g, t => crouch(easeInOut(t)));
    p.eyes = 'left'; await wait(800, g);
    p.eyes = 'right'; await wait(800, g);
    p.eyes = 'center';
    await animate(1500, g, t => {
      const k = easeInOut(t);
      crouch(1 - k);
      p.armL = p.armR = 2.8 * k;
    });
    p.swap = { T: 'W' };
    await wait(2100, g);
    p.eyes = 'closed';
    p.swap = swap;
    await animate(2600, g, t => {
      const giggle = Math.sin(2 * Math.PI * t) ** 2;
      p.armL = lerp(2.8, 0, easeInOut(t)) + 0.28 * giggle;
      p.armR = lerp(2.8, 0, easeInOut(t)) + 0.42 * giggle;
      crouch(giggle * 0.55);
    });
  } finally {
    Object.assign(p, { armL, armR, eyes, grip, swap });
    me.target = target;
  }
}

export default {
  label: 'Acts scary',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      // Down low, and a sly look round.
      me.target = { ...me.shapes.squash, bh: me.shapes.normal.bh - 2, view: 'front', face: me.face };
      Object.assign(p, { armL: 'down', armR: 'down' });
      for (const eyes of chance(0.5) ? ['left', 'right'] : ['right', 'left']) { p.eyes = eyes; await wait(480, g); }
      p.eyes = 'center';
      await wait(300, g);
      // Up he springs: RAWR!
      setShape(me, 'normal', 'front');
      pulse(me, 'stretch');
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide' });
      clank(me, { notes: 2, links: 3 });
      const roar = say(g, 'RAWR!', 900).catch(() => {});
      await animate(260, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      await roar;
      // ...and the giggles.
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
      await animate(900, g, t => { me.bob = -Math.round(Math.abs(Math.sin(t * 5 * Math.PI)) * 0.8 * s); });
      me.bob = 0;
      await wait(250, g);
    } finally {
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      me.bob = 0; me.jump = 0;
    }
  },
};
