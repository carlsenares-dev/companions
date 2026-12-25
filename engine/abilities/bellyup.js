// Asleep flat on its back, all four paws in the air (the panda): it sways, drowsy, and simply falls
// over backwards. Its tummy rises and falls with its breath, and now and then a paw twitches in a
// dream. Waking, it rolls onto its feet with a shake.
//
// Its design's side looks "nap" and "napin" (its tummy a little higher).

import { wait, animate, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { standHere } from '../acts.js';

const BREATH = 2600;             // ms in and out

export default {
  label: 'Sleeps on its back, paws up',
  sleep: {
    // Its z's rise from its head, at the front.
    zeds: me => ({ x: me.x + me.face * 7 * me.s, y: me.y - 11 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1, art = me.design.body.side.variants.nap.art;
      standHere(me);
      setShape(me, 'side', 'side', face);
      await wait(320, g);
      p.eyes = 'closed';
      me.rotAround = 'feet';
      await animate(700, g, t => { me.rot = -face * 0.1 * Math.sin(t * 2 * Math.PI) * t; });
      await animate(260, g, t => { me.rot = -face * 0.7 * t * t; });
      me.rot = 0;
      Object.assign(p, { variant: 'nap', legs: 'none', armL: 'none', armR: 'none', sit: false });
      me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
      snapShape(me);
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 9, 6, 0, 340);
      await wait(300, g);
    },
    sleeping(me, now) {
      me.pose.variant = Math.sin(now * 2 * Math.PI / BREATH) > 0.1 ? 'napin' : 'nap';
      const k = (now % 5300) / 5300;                       // a dream: a quick wiggle every few seconds
      me.rot = k > 0.93 ? 0.035 * Math.sin((k - 0.93) / 0.07 * Math.PI * 4) : 0;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, face = me.face;
      me.rot = 0;
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'side', 'side', face);
      snapShape(me);
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = face * 0.16 * Math.sin(t * 4 * Math.PI) * (1 - t); });
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
