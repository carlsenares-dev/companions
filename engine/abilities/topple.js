// Toppling over, like a roly-poly toy (the panda): facing you it sways, further each time, tips past
// the point of no return and lands on its side with a thump (a long one goes over its head onto its
// back). It lies there a moment, quite happy, blinks, and rocks back up on its feet. Every tilt is a smooth turn of the whole drawing, resting on
// its lowest side.
//
// tipOver(), lieThere() and rockUp() are for its other moves too (its dominoes: dominoes.js).

import { may, wait, animate, chance, rand, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
// Lying down: flat on its side, or on its back for one that is long (on its side it would stand on its nose).
const lying = me => (me.shape.bw > 1.5 * (me.shape.bh + me.shape.leg) ? Math.PI : Math.PI / 2);

// Turned by `a` around its middle, its lowest side on the ground.
function lean(me, a) {
  me.rotAround = 'center';
  me.rot = a;
  me.jump = groundLift(me, a) * me.s;
}

// Over it goes to `dir` (1 right, -1 left): slowly at first, then all at once, with a thump and a
// small bounce. `down`: how far it turns.
export async function tipOver(g, dir, ms = 420, down = lying(g.me)) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'wide';
  Object.assign(p, { armL: 'up', armR: 'up' });
  await animate(ms * down / (Math.PI / 2), g, t => lean(me, dir * down * t * t * t));
  fx.burst(me.x + dir * 6 * s, me.y, s, DUST, 8, 6, 0, 340);
  await animate(200, g, t => lean(me, dir * (down - 0.12 * Math.sin(Math.PI * t))));
  lean(me, dir * down);
}

// Lying there on its `dir` side, happy: its eyes shut, the paw on top waving (it lies on the other).
export async function lieThere(g, dir, ms = 1500) {
  const me = g.me, p = me.pose, top = dir > 0 ? 'armL' : 'armR';
  p.eyes = 'closed';
  for (let k = 0; k < ms / 380; k++) {
    p[top] = k % 2 ? 'up' : 'hold';
    await wait(380, g);
  }
  p.eyes = 'center';
  await wait(260, g);
}

// And up again: a little rock the other way for a swing, then upright, swaying to a stop.
export async function rockUp(g, dir) {
  const me = g.me, p = me.pose, from = me.rot;
  Object.assign(p, { armL: 'side', armR: 'side' });
  await animate(620, g, t => lean(me, from * (1 - easeInOut(t))));
  await animate(760, g, t => lean(me, -dir * 0.3 * Math.sin(t * 3 * Math.PI) * (1 - easeOut(t))));
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  p.eyes = 'center';
}

// A widening sway, a long rest on one side looking at you, and slowly upright again.
async function lieDown(g) {
  const me = g.me, p = me.pose, dir = chance(0.5) ? 1 : -1;
  standHere(me);
  const { target, rot, rotAround, jump } = me, { eyes } = p;
  setShape(me, 'normal');
  try {
    await wait(400, g);
    for (const [to, ms] of [[0.1, 900], [-0.19, 1300], [0.29, 1500], [-0.36, 1600], [Math.PI / 2, 3000]]) {
      const from = me.rot;
      p.eyes = dir * to > 0 ? 'right' : 'left';
      await animate(ms, g, t => lean(me, from + (dir * to - from) * easeInOut(t)));
    }
    p.eyes = 'center';
    await wait(2600, g);
    await animate(2600, g, t => lean(me, dir * Math.PI / 2 * (1 - easeInOut(t))));
  } finally {
    Object.assign(me, { target, rot, rotAround, jump });
    p.eyes = eyes;
  }
}

export default {
  label: 'Falls over',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return lieDown(g);
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const dir = chance(0.5) ? 1 : -1;
    try {
      // It sways, a little further each time...
      for (const [to, ms] of [[0.1, 420], [-0.16, 480], [0.24, 520], [-0.3, 560]]) {
        p.eyes = to * dir > 0 ? 'right' : 'left';
        await animate(ms, g, t => lean(me, dir * to * Math.sin(Math.PI * t)));
      }
      // ...and over.
      await tipOver(g, dir);
      await lieThere(g, dir, rand(1200, 2200));
      if (chance(0.4) && me.bbox) fx.heart(me.x, me.bbox.t - 2 * me.s, me.s);
      await rockUp(g, dir);
    } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); }
    await wait(200, g);
  },
};
