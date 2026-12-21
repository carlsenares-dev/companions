// Apollo the healer: now and then he walks over to a friend on his surface and raises his hand, and a
// warm shaft of sunlight slants down onto the friend, golden motes drifting in it. Little lights of
// healing rise round the friend, who shuts its eyes happily and gives a little hop; a heart, and
// the light fades. With nobody about, he stands in the sunbeam himself a moment, eyes shut.
//
// Getting together needs the host's hooks.playWith (runtime/index.js) and is paced for the whole
// screen (gatherings() in activity.js). The light is his outfit's (sunlight.js's sunbeam).

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { sunbeam, motes } from './sunlight.js';
import { sunOf } from './apollosun.js';

const AGAIN = 2.5 * 60000;       // at most one visit in this long (ms), at normal activity
const AROUND = 170;              // how far away a friend can be, his pixels
const GREEN = '#B8F5C8';         // a touch of green in the healing light

// The friend's healing: little lights rising round it, stars over its head and a heart.
function healing(me, o) {
  const s = me.s, sun = sunOf(me), h = (o.shape.bh + o.shape.leg) * o.s, colors = [sun[0], sun[1], sun[2], GREEN];
  for (let k = 0; k < 20; k++) fx.emit({ kind: 'square', x: o.x + rand(-8, 8) * s, y: o.y - rand(0, h), vx: rand(-1.5, 1.5) * s, vy: -rand(6, 12) * s,
    life: rand(600, 1000), size: rand(0.4, 0.7), color: pick(colors), shrink: true, fade: 0.95 });
  for (let k = 0; k < 3; k++) fx.star(o.x + rand(-7, 7) * s, o.y - h - rand(0, 5) * s, 500 + k * 160);
}

// Apollo (gA) heals his friend (gF), together.
export async function heal(gA, gF) {
  const A = gA.me, F = gF.me, s = A.s, side = Math.sign(A.x - F.x) || 1;
  standHere(F);
  if (sameSurface(A, F)) await travelTo(beside(F, side), gA, 'walk');
  standHere(A);
  if (!F.anchor) return;
  setShape(A, 'normal', 'front');
  const toward = F.x > A.x ? 'right' : 'left';
  A.pose.eyes = toward; F.pose.eyes = F.x > A.x ? 'left' : 'right';
  const beam = sunbeam(A, () => ({ x: F.x, y: F.y }), { w: 16 });
  try {
    A.pose.armR = 'up';
    await animate(500, gA, t => { beam.alpha = t; });
    F.pose.eyes = 'closed';
    healing(A, F);
    await wait(700, gA);
    pulse(F, 'squash');
    await wait(140, gA);
    pulse(F, 'tall');
    fx.heart(F.x, F.y - (F.shape.bh + F.shape.leg + 3) * F.s, s);
    await wait(700, gA);
    A.pose.armR = 'side';
    await animate(600, gA, t => { beam.alpha = 1 - t; });
  } finally {
    props.delete(beam);
    A.pose.armR = 'side'; A.pose.eyes = 'center'; F.pose.eyes = 'center';
  }
}

// Alone: a moment in his own sunbeam.
async function bask(g) {
  const me = g.me, s = me.s, beam = sunbeam(me, () => ({ x: me.x, y: me.y }), { w: 14 });
  try {
    await animate(500, g, t => { beam.alpha = t; });
    me.pose.eyes = 'closed';
    motes(me, me.x, me.y - 10 * s, { n: 8, spread: 6 });
    await wait(1600, g);
    me.pose.eyes = 'center';
    await animate(500, g, t => { beam.alpha = 1 - t; });
  } finally { props.delete(beam); me.pose.eyes = 'center'; }
}

export default {
  label: 'Heals a friend with sunlight',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (as the screen's pace for getting together says); asked to, any time.
    const due = !me.idle || clockNow() - (me.healedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const near = due ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < AROUND * me.s) : [];
    const friend = near.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gA, gF]) => heal(gA, gF))) { me.healedAt = clockNow(); return; }   // together from here
    await bask(g);
  },
};
