// Crumpling up when it's sad (Memo): now and then it sighs, looks down, and scrunches itself up into
// a crumpled ball of paper with a crinkle, and sits there a while, sulking. Then it peeks out,
// uncrumples, and smooths itself out flat again, the creases fading until it's good as new, with a
// little sparkle. Beaten in a duel it goes down this way ("fall": "crumple" in its design's
// "fight": fights.js): it crumples into a ball, tips over and is gone in a puff.
//
// It needs the looks "crumple" (half crumpled), "ball", "creased" and "creased2" (fewer creases).

import { wait, animate } from '../core.js';
import { pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import * as fx from '../particles.js';
import { paperDust } from './paperfall.js';

const crinkle = me => fx.burst(me.x, me.y - 5 * me.s, me.s, paperDust(me), 8, 6, 0, 280);

// Down into a crumpled ball.
async function crumpleUp(g) {
  const me = g.me, p = me.pose;
  p.variant = 'crumple';
  crinkle(me);
  await wait(160, g);
  p.variant = 'ball';
  pulse(me, 'squash');
  crinkle(me);
  await wait(200, g);
}

// Beaten in a duel: a crumpled ball that tips over and goes; afterwards it's gone (alpha 0), its
// pose put back for when it returns.
export async function crumpleDown(g) {
  const me = g.me, p = me.pose;
  p.eyes = 'wide';
  await wait(300, g);
  p.eyes = 'closed';
  await crumpleUp(g);
  me.rotAround = 'center';
  await animate(380, g, t => { me.rot = (me.face || 1) * (Math.PI / 2) * t * t; });
  fx.puff(me.x, me.y - 4 * me.s, me.s);
  me.alpha = 0;
  me.rot = 0; me.rotAround = 'feet';
  Object.assign(p, { variant: null, eyes: 'center' });
  await wait(200, g);
}

export default {
  label: 'Crumples up and smooths itself out',
  fall: g => crumpleDown(g),
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    try {
      // A sigh.
      p.eyes = 'down';
      await wait(500, g);
      fx.emit({ kind: 'square', x: me.x + 6 * s, y: me.y - 13 * s, vy: 3 * s, life: 700, size: 0.6, color: '#8FC8F2', fade: 1 });
      await wait(400, g);
      // Scrunched up into a ball, sulking a while.
      p.eyes = 'closed';
      await crumpleUp(g);
      p.eyes = 'down';
      await wait(1400, g);
      p.eyes = 'closed'; await wait(200, g);
      p.eyes = 'left'; await wait(500, g);
      p.eyes = 'right'; await wait(500, g);
      // It uncrumples and smooths itself out, the creases fading.
      p.eyes = 'center';
      p.variant = 'crumple';
      crinkle(me);
      await wait(200, g);
      for (const look of ['creased', 'creased', 'creased2', null]) {
        p.variant = look;
        pulse(me, 'stretch');
        await wait(280, g);
      }
      fx.star(me.x - 5 * s, me.y - 14 * s, 420);
      fx.star(me.x + 6 * s, me.y - 8 * s, 380);
      await happyHop(g, 1);
    } finally {
      p.variant = null;
      p.eyes = 'center';
    }
  },
};
