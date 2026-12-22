// "Timber!", the panda's way with a pest: it comes close, stands up as tall as it can, paws in the air,
// sways like a tree that has just been sawn through, and lets itself fall flat onto it. Thump. Then it
// rocks back up and looks about as if nothing had happened.

import { wait, animate, clamp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { baseOf } from '../travel.js';
import { shove } from './weapons.js';
import { restingX } from './anybody.js';
import { rockUp } from './topple.js';
import { groundLift } from './roll.js';

const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];
const FLAT = Math.PI / 2;

export default {
  label: 'Falls on it like a tree',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, tall = me.shapes.normal.bh + me.shapes.normal.leg;
    const dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    // Close enough that its head comes down on the pest (its middle stays about where it stands).
    const near = restingX(me, me.anchor && baseOf(me.anchor), mite.x - dir * tall * 0.55 * s);
    if (Math.abs(near - me.x) > 2 * s) await shove(g, near, clamp(Math.abs(near - me.x) / (30 * s), 0.2, 0.9) * 1000);
    // Up tall, swaying.
    Object.assign(p, { armL: 'up', armR: 'up' });
    setShape(me, 'tall');
    say(g, 'Timber!', 700).catch(() => {});
    me.rotAround = 'feet';
    await animate(700, g, t => { me.rot = -dir * 0.12 * Math.sin(t * 2 * Math.PI); });
    try {
      // Down it comes.
      setShape(me, 'normal');
      me.rotAround = 'center';
      await animate(340, g, t => { const a = dir * FLAT * t * t * t; me.rot = a; me.jump = groundLift(me, a) * s; });
      if (mite.alive) { mite.hit = 1; killMite(mite); }
      fx.burst(me.x + dir * 5 * s, me.y, s, DUST, 14, 9, 0, 420);
      p.eyes = 'closed';
      await animate(220, g, t => { me.rot = dir * (FLAT - 0.14 * Math.sin(Math.PI * t)); me.jump = groundLift(me, me.rot) * s; });
      await wait(420, g);
      p.eyes = 'center';
      await rockUp(g, dir);
    } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); Object.assign(p, { armL: 'side', armR: 'side' }); }
    await animate(200, g, t => { me.bob = -Math.round(s * Math.sin(Math.PI * easeOut(t))); });
    me.bob = 0; p.eyes = 'center';
  },
};
