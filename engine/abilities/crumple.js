// Crumpling up when it's sad (Memo): now and then it sighs, looks down, and scrunches itself up into
// a crumpled ball of paper with a crinkle, and sits there a while, sulking. Then it peeks out,
// uncrumples, and smooths itself out flat again, the creases fading until it's good as new, with a
// little sparkle. Beaten in a duel it goes down this way ("fall": "crumple" in its design's
// "fight": fights.js): it crumples into a ball and rolls away from the blow, comes open once more, and
// a draught picks up the sheet and carries it off.
//
// It needs the looks "crumple" (half crumpled), "ball", "creased" and "creased2" (fewer creases).

import { wait, animate } from '../core.js';
import { pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { baseOf } from '../travel.js';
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

// Beaten in a duel (by `from`): afterwards it's gone (alpha 0), its pose put back for when it returns.
const BALL = 4.5, WIDE = 2;      // how far the ball's middle is above the ground, its pixels; so much more when it's on its side
const ROLL = 2;                  // turns it rolls at most
export async function crumpleDown(g, from) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x, geo = me.anchor && baseOf(me.anchor).geom();
  const dir = Math.sign(x0 - (from?.x ?? x0)) || me.face || 1;
  // As far as there's ground, in whole turns, so it comes to rest the right way up.
  const free = geo ? Math.max(0, (dir > 0 ? geo.x2 - x0 : x0 - geo.x1) - 9 * s) : 0;
  const turns = Math.min(ROLL, Math.floor(free / (2 * Math.PI * BALL * s))), far = turns * 2 * Math.PI * BALL * s;
  me.moving = true;
  try {
    p.eyes = 'wide';
    await wait(300, g);
    p.eyes = 'closed';
    await crumpleUp(g);
    if (turns) {
      // It turns about the ball's own middle, which is lower than the body's.
      const lower = me.shape.leg + me.shape.bh / 2 - BALL;
      me.rotAround = 'center';
      await animate(420 * turns, g, t => {
        const k = 1 - (1 - t) ** 2, a = dir * k * turns * 2 * Math.PI;
        me.rot = a;
        me.x = x0 + dir * far * k + Math.sin(a) * lower * s;
        me.jump = ((Math.cos(a) - 1) * lower + WIDE * Math.abs(Math.sin(a))) * s;
      });
      Object.assign(me, { rot: 0, jump: 0, x: x0 + dir * far });
    }
    // Open once more, creased all over, for a last look.
    p.eyes = 'center';
    p.variant = 'crumple'; crinkle(me);
    await wait(180, g);
    p.variant = 'creased';
    pulse(me, 'stretch');
    await wait(320, g);
    p.eyes = 'closed';
    await wait(200, g);
    // The draught: up it swings, to and fro, and it's gone.
    const x1 = me.x;
    me.rotAround = 'center';
    await animate(900, g, t => {
      me.x = x1 + (dir * 16 * t * t + 3 * Math.sin(t * Math.PI * 3)) * s;
      me.jump = 26 * t * t * s;
      me.rot = 0.3 * Math.sin(t * Math.PI * 3) * Math.min(1, 3 * t);
      me.alpha = t < 0.55 ? 1 : (1 - t) / 0.45;
    });
  } finally {
    Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet', moving: false });
    Object.assign(p, { variant: null, eyes: 'center' });
  }
  me.alpha = 0;
  await wait(200, g);
}

export default {
  label: 'Crumples up and smooths itself out',
  fall: (g, from) => crumpleDown(g, from),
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
