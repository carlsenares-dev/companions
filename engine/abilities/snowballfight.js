// A snowball fight (the Snowman): now and then he picks a friend standing about nearby, scoops up a
// snowball, pats it round and lets fly. Splat! The friend hops in surprise and shakes it off, then
// throws one back that lands right on his hat. He shakes it off too, gets the friend once more (it
// hops again), and they both have a good laugh. With nobody about (or not so soon again) he throws
// one straight up and it comes down on his own head.
//
// Playing with the friend needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, jumping, its eyes and arms, where its hand is). snowballFight is the
// game itself, with both run tokens (the snowman's first), for the gallery to show.

import { clockNow, later } from '../clock.js';
import { wait, animate, clamp } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { scoop, hurl, snowballProp, lob, splat } from './snowball.js';

const AGAIN = 3 * 60000;         // on its own, a fight at most once in this long (ms), at normal activity
const NEAR = 110;                // how far off a friend can be (its pixels)
const CLOSE = 18;                // and how close at least, to have room to throw

// Free to play: on screen, standing about (not upside down, nor evil), near enough and not too near.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping
  && !o.atHome && !o.dancing && !o.evil && Math.abs(o.x - me.x) < NEAR * me.s && Math.abs(o.x - me.x) > CLOSE * me.s
  && Math.abs(o.y - me.y) < 60 * me.s;

// Its middle, a little above (where a snowball hits it), and the top of its head.
const middleOf = o => ({ x: o.x, y: o.y - ((o.bbox ? o.y - o.bbox.t : (o.shape.bh + o.shape.leg) * o.s) * 0.6) });
const topOf = o => ({ x: o.x, y: o.bbox ? o.bbox.t + o.s : o.y - (o.shape.bh + o.shape.leg) * o.s });

// Hit! It jumps with its arms up, shakes the snow off and grins.
async function gotIt(g, from) {
  const me = g.me, p = me.pose, s = me.s;
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide' });
  pulse(me, 'stretch');
  await animate(360, g, t => { me.jump = 4 * 5 * s * t * (1 - t); });
  me.jump = 0;
  pulse(me, 'squash');
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
  me.rotAround = 'feet';
  await animate(420, g, t => { me.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  me.rot = 0;
  p.eyes = from.x < me.x ? 'left' : 'right';
}

// The friend throws one back: an arm up with a snowball in its hand, and a lob at the snowman's head.
async function throwBack(gF, G) {
  const F = gF.me, p = F.pose, s = F.s, dir = Math.sign(G.x - F.x) || 1, arm = dir > 0 ? 'armR' : 'armL', hand = dir > 0 ? 'R' : 'L';
  p.eyes = dir > 0 ? 'right' : 'left';
  p[arm] = 'up';
  const ball = snowballProp(F, { size: 2, held: () => handPoint(F, hand) });
  try {
    await wait(320, gF);
    p[arm] = 'hold';
    pulse(F, 'stretch');
    const from = handPoint(F, hand), to = topOf(G), far = Math.abs(to.x - from.x) / s;
    await lob(gF, ball, from, to, clamp(far * 16, 320, 760), clamp(far * 0.3, 5, 16));
    splat(ball.x, ball.y, G.s);
  } finally {
    props.delete(ball);
    p[arm] = 'side';
  }
}

// One of his: scooped, patted round, and thrown at the friend's middle. Splat.
async function throwAt(gG, F) {
  const G = gG.me, dir = Math.sign(F.x - G.x) || 1;
  const ball = await scoop(gG);
  try {
    await hurl(gG, ball, () => middleOf(F), dir);
    splat(ball.x, ball.y, F.s);
  } finally {
    props.delete(ball);
    Object.assign(G.pose, { armsFront: false, armL: 'side', armR: 'side', grip: null, eyes: dir > 0 ? 'right' : 'left' });
  }
}

// A good laugh: eyes shut, a little bounce, a heart.
async function laugh(g) {
  const me = g.me, s = me.s;
  me.pose.eyes = 'closed';
  later(() => fx.heart(me.x, me.y - 12 * s, s), 150);
  await animate(700, g, t => { me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 1.2 * s; });
  me.jump = 0;
  me.pose.eyes = 'center';
}

export async function snowballFight(gG, gF) {
  const G = gG.me, F = gF.me;
  setShape(G, 'normal', 'front');
  F.pose.eyes = 'center';
  await throwAt(gG, F);
  await gotIt(gF, G);
  await throwBack(gF, G);
  G.pose.eyes = 'closed';
  G.rotAround = 'feet';
  await animate(420, gG, t => { G.rot = 0.08 * Math.sin(t * 5 * Math.PI) * (1 - t); });
  G.rot = 0;
  await wait(250, gG);
  await throwAt(gG, F);
  await gotIt(gF, G);
  await Promise.all([laugh(gG), (async () => { await wait(120, gF); await laugh(gF); })()]);
}

// Nobody to play with: one straight up, and down it comes on his own head.
async function practise(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const ball = await scoop(g);
  try {
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'up', eyes: 'up' });
    ball.held = () => handPoint(me, 'R');
    await wait(300, g);
    const from = handPoint(me, 'R');
    await lob(g, ball, from, () => topOf(me), 900, 22);
    splat(ball.x, ball.y, s, { power: 0.8 });
    props.delete(ball);
    Object.assign(p, { armR: 'side', eyes: 'closed' });
    pulse(me, 'squash');
    me.rotAround = 'feet';
    await animate(500, g, t => { me.rot = 0.07 * Math.sin(t * 5 * Math.PI) * (1 - t); });
    me.rot = 0;
    p.blink = true; await wait(130, g); p.blink = false;
  } finally {
    props.delete(ball);
    Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false });
  }
}

export default {
  label: 'Has a snowball fight',
  async idle(g) {
    // On its own a friend only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), it always looks for one.
    const me = g.me, due = !me.idle || clockNow() - (me.snowballsAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gG, gF]) => snowballFight(gG, gF))) { me.snowballsAt = clockNow(); return; }
    await practise(g);
  },
};
