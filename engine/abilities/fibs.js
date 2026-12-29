// Pinocchio can't tell a fib without everybody seeing it. He tells a friend one, out shoots his nose and pushes the
// friend back. He tells another. The friend pushes the nose in again, and it comes out at the back of his head. In the end
// a woodpecker sees to it, as in the book. It won't happen again, he says. (It goes in by itself when he tells the truth.)
//
// With nobody about he tells you. Friends need the host's hooks.playWith (runtime/index.js), and only what every companion
// has. scene() is the one with a friend, with every run token, his own first, for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, pick, easeOut, easeInOut, isCurrent, may, env } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { layOver, takeOff } from '../look-over.js';
import { say, saying, bubbleOf } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { footing } from './footing.js';
import { longNose, pop, sideOn } from './longnose.js';
import { woodpecker, drumOff, flyOff } from './woodpecker.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far off a friend may stand (his pixels)
const GAP = 4;                   // from the tip of his nose to the friend, before it grows (his pixels)
const FIRST = 9, SECOND = 17;    // how long his nose is after a fib, and after another one
const SMALL = [saying('I never nap.'), saying("It wasn't me."), saying("I'm on my way."), saying('I was just about to do it.'), saying('It was like that before.')];
const BIG = [saying('I have read all the terms.'), saying('I only have one tab open.'), saying('It works on my computer.'), saying('I always make backups.')];

const halfOf = o => (o.shapes.normal.bw / 2) * o.s;
// From his middle to the tip of the nose in his drawing.
const reachOf = me => (me.shapes.side.bw / 2) * me.s;

// Where a friend stands for it: on `side` of him, with room to be pushed back, or null.
function place(me, F, side) {
  const base = baseOf(me.anchor), q = base.geom();
  if (!q || q.at) return null;
  const x = me.x + side * (reachOf(me) + GAP * me.s + halfOf(F)), end = x + side * ((SECOND - GAP + 3) * me.s + halfOf(F));
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2) ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}

// A fib, and what comes of it.
async function fib(g, nose, text, to, fn) {
  const p = g.me.pose;
  p.eyes = 'center';
  await say(g, text, 1050);
  p.eyes = 'wide';
  await pop(g, nose, to, { fn });
}
// The last one. And then the truth, which is the other thing that helps.
async function never(g, nose, fn) {
  const p = g.me.pose;
  await wait(350, g);
  p.eyes = 'closed'; await wait(260, g); p.eyes = 'center';
  await say(g, "It won't happen again.", 1000);
  p.eyes = 'wide';
  await pop(g, nose, 11, { fn });
  await wait(900, g);
  p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g);
  p.eyes = 'closed';
  await say(g, 'All right, it will.', 900);
  await pop(g, nose, 0, { ms: 200 });
  nose.angle = 0;
  p.eyes = 'center';
  await wait(350, g);
}

export async function scene([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const want = Math.sign(F.x - me.x) || 1, to = place(me, F, want) || place(me, F, -want);
  if (!to) return;
  let nose = null, bird = null;
  try {
    p.eyes = want > 0 ? 'right' : 'left';
    await travelTo(to, fF);
    if (!sameSurface(me, F)) return;
    const side = Math.sign(F.x - me.x) || 1, mine = side > 0 ? 'left' : 'right';
    sideOn(me, side);
    F.pose.eyes = mine;
    nose = longNose(me);
    // The nose pushes the friend before it, who leans back from it.
    const foot = footing(F);
    let pushed = 0;
    F.rotAround = 'feet';
    // It goes straight for the friend's face, and down to a small one.
    const high = Math.min((F.shapes.normal.bh + F.shapes.normal.leg) * F.s * 0.62, me.y - nose.root().y);
    const push = () => {
      const q = nose.root();
      nose.angle = -Math.asin(Math.min(0.75, Math.max(0, me.y - high - q.y) / Math.max(6 * s, nose.len * s)));
      const need = side * (nose.tip().x - foot.at().x) + halfOf(F);
      if (need > pushed) { pushed = need; foot.by(side * pushed); }
    };
    const shoved = t => { push(); F.rot = side * 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.05)); };
    await wait(350, g);
    await fib(g, nose, pick(SMALL), FIRST, shoved);
    F.rot = 0; F.pose.eyes = 'wide';
    await wait(500, g);
    F.pose.eyes = mine;
    await say(fF, 'Really?', 750);
    await fib(g, nose, pick(BIG), SECOND, shoved);
    F.rot = 0; F.pose.eyes = 'wide';
    fx.puff(F.x + side * halfOf(F), F.y, F.s);
    await wait(650, g);
    // That's enough. The friend pushes it in again, step by step. It has to go somewhere.
    F.pose.eyes = 'closed';
    p.eyes = 'wide';
    const far = pushed, in1 = SECOND * 0.42, in2 = SECOND * 0.8;
    for (const [a, b] of [[0, in1], [in1, in2]]) {
      await animate(520, g, t => {
        const k = a + (b - a) * easeInOut(t);
        nose.len = SECOND - k; nose.back = k * 0.9;
        foot.by(side * (far - k * s));
        F.rot = -side * 0.14 * Math.sin(Math.PI * t);
        push();
        me.rot = -side * 0.03 * Math.sin(clockNow() / 22) * Math.sin(Math.PI * t);
      });
      await wait(140, g);
    }
    F.rot = 0; me.rot = 0;
    F.pose.eyes = mine;
    await wait(750, g);
    p.eyes = 'left'; await wait(280, g); p.eyes = 'right'; await wait(280, g);
    // The friend lets go.
    p.eyes = 'wide';
    const b0 = nose.back, l0 = nose.len;
    await animate(150, g, t => {
      nose.back = b0 * (1 - t); nose.len = l0 + (SECOND - l0) * easeOut(t);
      foot.by(side * (far - in2 * s * (1 - easeOut(t)))); push(); F.jump = 5 * F.s * 4 * t * (1 - t);
    });
    nose.back = 0; F.jump = 0; nose.shake(0.12); pulse(F, 'squash');
    fx.puff(F.x, F.y, F.s);
    F.pose.eyes = 'wide';
    await wait(600, g);
    // Somebody who knows about wood.
    bird = woodpecker(me);
    F.pose.eyes = 'up'; p.eyes = 'up';
    await drumOff(g, nose, bird, { each: () => { p.eyes = nose.len > 7 ? 'center' : 'wide'; F.pose.eyes = mine; } });
    p.eyes = 'closed';
    const off = flyOff(g, bird);
    off.catch(() => {});
    bird = null;
    await say(g, 'Thank you!', 700);
    await off;
    await never(g, nose, push);
    pulse(F, 'stretch');
    await wait(300, g);
  } finally {
    nose?.end();
    if (bird) props.delete(bird);
    if (isCurrent(g)) { me.rot = 0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    if (isCurrent(fF)) { F.rot = 0; F.jump = 0; F.pose.eyes = 'center'; }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, q = me.anchor && baseOf(me.anchor).geom();
  if (!q) return;
  let nose = null, bird = null;
  try {
    p.eyes = 'left'; await wait(350, g); p.eyes = 'right'; await wait(350, g);
    sideOn(me, me.x - q.x1 < q.x2 - me.x ? 1 : -1);
    nose = longNose(me);
    await wait(250, g);
    await fib(g, nose, pick(SMALL), FIRST);
    await wait(500, g);
    await fib(g, nose, pick(BIG), SECOND);
    await wait(700, g);
    p.eyes = 'up';
    bird = woodpecker(me);
    await drumOff(g, nose, bird, { each: () => { p.eyes = nose.len > 7 ? 'center' : 'wide'; } });
    p.eyes = 'closed';
    const off = flyOff(g, bird);
    off.catch(() => {});
    bird = null;
    await say(g, 'Thank you!', 700);
    await off;
    await never(g, nose);
  } finally {
    nose?.end();
    if (bird) props.delete(bird);
    if (isCurrent(g)) { me.rot = 0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
  }
}

// One little fib stretches his nose just far enough for him to notice.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes, legs, sit, swap } = p;
  const dir = me.x < env.W / 2 ? 1 : -1, bubble = bubbleOf(me, SMALL[0]);
  const squint = { make: own => Object.assign(Object.create(own), { eyes: { ...own.eyes, h: 2 } }) };
  let nose;
  try {
    sideOn(me, dir);
    await wait(700, g);
    props.add(bubble);
    await animate(750, g, t => { bubble.alpha = easeInOut(t); });
    await wait(1200, g);
    await animate(750, g, t => { bubble.alpha = 1 - easeInOut(t); });
    props.delete(bubble);
    nose = longNose(me);
    await animate(1800, g, t => { nose.len = 4 * easeInOut(t); });
    p.eyes = dir > 0 ? 'right' : 'left'; await wait(850, g);
    layOver(me, squint); await wait(1000, g);
    takeOff(me, squint);
    p.eyes = dir > 0 ? 'left' : 'right'; await wait(900, g);
    await animate(1900, g, t => { nose.len = 4 * (1 - easeInOut(t)); });
  } finally {
    props.delete(bubble);
    takeOff(me, squint);
    nose?.end();
    Object.assign(p, { eyes, legs, sit, swap });
    me.target = target;
  }
}

export default {
  label: 'Tells lies',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s && (place(me, o, 1) || place(me, o, -1)))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (F && hooks.playWith?.(me, [F], scene)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
