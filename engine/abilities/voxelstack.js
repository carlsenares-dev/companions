// Stacking itself up (Voxel): now and then it tumbles over to a friend standing about and hops up on
// top of it, a cube on its head, and sits there balancing, rocking a little, looking down at the
// friend, who looks up at it; a heart, and it hops down again. With nobody about it stacks itself up
// on its own: little voxels pop up under it, two by two, lifting it up a step at a time, and it teeters
// on top and looks round proudly, until they pop away under it and down it drops, thump.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, where its top is, its eyes, a squash). stack() is the visit itself, with both
// run tokens (Voxel's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, chance } from '../core.js';
import { cast, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { topLedge } from './ontop.js';
import { squish, turn, wobble } from './bounce.js';
import { cubeOf, littleCube, lookOf } from './voxelcube.js';

const AGAIN = 2.5 * 60000;       // a friend at most once in this long (ms), at normal activity
const N = 5;                     // a little voxel's size, its pixels (two side by side are as wide as its front)
const UP = 2;                    // how many little voxels high it stacks itself alone

// It rocks a little, balancing, for ms.
const balance = (g, ms) => animate(ms, g, t => { g.me.rot = 0.07 * Math.sin(t * Math.PI * 2 * (ms / 700)); }).finally(() => { g.me.rot = 0; });

// The visit, with Voxel's token first.
export async function stack(gV, gF) {
  const V = gV.me, F = gF.me;
  standHere(V); standHere(F);
  if (!V.anchor || !F.anchor) return;
  const side = Math.sign(V.x - F.x) || 1;
  // Over it tumbles, beside the friend, who turns to look.
  await travelTo(beside(F, side), gV);
  if (!sameSurface(V, F)) return;
  F.pose.eyes = side > 0 ? 'right' : 'left';
  V.pose.eyes = side > 0 ? 'left' : 'right';
  await wait(300, gV);
  // Up it hops, on top of the friend's head.
  await travelTo({ ledge: topLedge(F, 0), dx: 0, rest: 'stand' }, gV, 'hop');
  if (V.anchor?.ledge?.kind !== 'top') return;
  F.pose.eyes = 'up';
  V.pose.eyes = 'down';
  pulse(F, 'squash');
  try {
    await balance(gV, 1400);
    fx.heart(V.x, V.y - (V.shapes.normal.bh + 3) * V.s, V.s);
    V.pose.eyes = 'closed'; F.pose.eyes = 'closed';
    await wait(600, gV);
  } finally {
    V.rot = 0;
    F.pose.eyes = 'center';
  }
  // And down again, where it came from.
  V.pose.eyes = 'center';
  await travelTo(beside(F, side), gV, 'hop');
}

// Alone: it stacks itself up on little voxels of its own, and drops back down.
async function stackAlone(g) {
  const me = g.me, s = me.s, { F } = cubeOf(me), mid = (-Math.floor(me.shape.bw / 2) + F / 2) * s, step = (N - 1) * s;
  turn(me, 0);
  const tower = { kind: 'voxelTower', owner: me, n: 0, at: 0, draw(now) {
    const px = littleCube(me, N), look = lookOf(me);
    for (let k = 0; k < tower.n; k++) for (const c of [-1, 0]) blit(px, me.x + mid + c * step, me.y - (k + 1) * step - s, s, now, look, me.tint);
  } };
  props.add(tower);
  try {
    for (let k = 1; k <= UP; k++) {
      squish(me, 1);
      await wait(120, g);
      tower.n = k;
      fx.burst(me.x + mid, me.y - (k - 1) * step, s, ['#FFFFFF'], 4, 5, 0, 200);
      await animate(160, g, t => { me.jump = (k - 1 + t) * step; squish(me, -1); });
      squish(me, 0);
      await wait(150, g);
    }
    await balance(g, 1600);
    for (const e of ['left', 'right', 'center']) { me.pose.eyes = e; await wait(380, g); }
    me.pose.eyes = 'closed';
    await wait(400, g);
    // They pop away, and down it drops.
    tower.n = 0;
    fx.burst(me.x + mid, me.y - step, s, [lookOf(me).color('@' + me.design.body.main, 0, 0, clockNow()), '#FFFFFF'], 10, 8, 0, 300);
    me.pose.eyes = 'wide';
    const h = me.jump;
    await animate(200, g, t => { me.jump = h * (1 - t * t); });
    me.jump = 0;
    squish(me, 3);
    await wait(90, g);
    await wobble(g, 3);
  } finally {
    props.delete(tower);
    me.jump = 0; me.rot = 0;
    me.pose.eyes = 'center';
  }
}

export default {
  label: 'Sits on friend',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.stackedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], ([gV, gF]) => stack(gV, gF))) { me.stackedAt = clockNow(); return; }   // together from here
    await stackAlone(g);
  },
};

