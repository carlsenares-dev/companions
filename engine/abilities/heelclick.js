// Clicking its heels, for the joy of it: a little crouch, up it hops with its arms up and its legs
// apart, and at the top it clicks its heels together, a twinkle and a jingle, and lands with a big
// smile. Now and then twice in a row.

import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { jingle } from './jingle.js';

const HIGH = 5;                  // how high it hops (its pixels)

async function click(g) {
  const me = g.me, p = me.pose, s = me.s;
  pulse(me, 'squash');
  await wait(140, g);
  Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', variant: 'cheer' });
  let clicked = false;
  await animate(560, g, t => {
    me.jump = 4 * HIGH * s * t * (1 - t);
    if (!clicked && t > 0.45) {
      // Click: heels together, a twinkle at its feet.
      clicked = true;
      p.legs = 'stand';
      fx.star(me.x, me.y - me.jump + s, 380);
      fx.burst(me.x, me.y - me.jump, s, ['#FFFFFF', '#FFE27A'], 5, 6, 0, 240);
      jingle(me);
    }
  });
  me.jump = 0;
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  pulse(me, 'squash');
  await wait(160, g);
}

export default {
  label: 'Clicks heels',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    try {
      await click(g);
      if (chance(0.4)) await click(g);
      p.eyes = 'closed';
      await wait(500, g);
    } finally {
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', variant: null, eyes: 'center' });
      me.jump = 0;
    }
  },
};
