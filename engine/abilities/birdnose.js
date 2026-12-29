// Birds sit on Pinocchio's nose. "I don't see any birds," he says, out it grows, and there they come: one, two, three. Each
// one weighs it down a little more, and the last one is one too many: over he goes, until the tip is on the ground and he
// stands on his toes. All right, he sees them. The nose goes in, and he's on his face.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeInOut, easeOut, isCurrent, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { birdVisit } from './birds.js';
import { longNose, pop, sideOn } from './longnose.js';

const LONG = 21;                 // his nose with room for four (his pixels)
const SEATS = [15, 8.5, 2.5, 20]; // where they sit on it, in the order they come
const KINDS = ['bluebird', 'sparrow', 'whiteeye', 'chick'];

// His nose grows a little, a bluebird perches and looks back, then both go away.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target, rot, nextBlink } = me, { eyes, legs, sit, swap, blink } = p;
  const dir = me.x <= env.W / 2 ? 1 : -1;
  let nose, bird;
  try {
    sideOn(me, dir);
    me.rot = 0;
    me.nextBlink = Infinity;
    p.blink = false;
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(700, g);
    nose = longNose(me, 0, true);
    await animate(1500, g, t => { nose.len = Math.round(7 * easeInOut(t)); });
    bird = birdVisit(me, () => {
      const q = nose.at(5);
      return { x: q.x - me.s / 2, y: q.y - me.s };
    }, { kind: KINDS[0], from: dir, perched: true });
    bird.alpha = 0;
    await animate(1100, g, t => { bird.alpha = easeInOut(t); });
    await wait(1550, g);
    bird.head = -bird.dir;
    await wait(900, g);
    bird.head = bird.dir;
    await animate(1100, g, t => { bird.alpha = 1 - easeInOut(t); });
    props.delete(bird);
    await animate(1450, g, t => { nose.len = Math.round(7 * (1 - easeInOut(t))); });
  } finally {
    if (bird) props.delete(bird);
    nose?.end();
    Object.assign(p, { eyes, legs, sit, swap, blink });
    Object.assign(me, { target, rot, nextBlink });
  }
}

export default {
  label: 'Birds on nose',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const q = me.anchor && baseOf(me.anchor).geom();
    if (!q) return;
    const dir = me.x - q.x1 < q.x2 - me.x ? 1 : -1, birds = [];
    let nose = null, sat = true;
    // How far he has to lean over his toes until the tip of a nose this long is on the ground.
    const { bh, leg } = me.shapes.side, [c, r] = me.design.body.side.nose, up = bh + leg - r - 0.5, out = c + 0.5 - me.shapes.side.bw / 2;
    const over = len => Math.atan2(up - 0.5, out + len);
    try {
      sideOn(me, dir);
      nose = longNose(me);
      p.eyes = 'up'; await wait(500, g); p.eyes = 'center';
      await say(g, "I don't see any birds.", 1100);
      p.eyes = 'wide';
      await pop(g, nose, LONG);
      await wait(400, g);
      // One after the other, and he sinks a little with every one.
      const lean = [0.05, 0.11, 0.17];
      for (let k = 0; k < 3; k++) {
        birds.push(birdVisit(me, () => (sat ? nose.at(SEATS[k]) : null), { stay: 60000, kind: KINDS[k], from: k === 1 ? -dir : dir }));
        p.eyes = 'up';
        await wait(1080, g);
        const a = me.rot;
        nose.shake(0.05);
        p.eyes = k === 2 ? 'wide' : 'center';
        await animate(420, g, t => { me.rot = lerp(a, dir * lean[k], easeOut(t)) + dir * 0.03 * Math.sin(t * 9) * (1 - t); });
        await wait(260, g);
      }
      // He holds it, he trembles, he paddles with his arm. And there comes a very small one.
      const a = me.rot;
      birds.push(birdVisit(me, () => (sat ? nose.at(SEATS[3]) : null), { stay: 60000, kind: KINDS[3], from: dir }));
      await animate(1100, g, t => { me.rot = a + dir * 0.02 * Math.sin(clockNow() / 28); p.armR = -1.2 - 0.9 * Math.sin(t * 22); });
      p.armR = -2.2;
      await animate(480, g, t => { me.rot = lerp(a, dir * over(LONG), t * t); });
      nose.shake(0.04);
      fx.puff(nose.tip().x, me.y, s);
      p.legs = 'kick';
      await animate(1500, g, () => { p.stride = clockNow() / 210; p.armR = -1.6 - 0.4 * Math.sin(clockNow() / 160); });
      p.legs = 'stand'; p.eyes = 'closed'; p.armR = 'side';
      await say(g, 'All right, I see them.', 1100);
      // The truth: the nose goes in, and nothing holds him up any more.
      sat = false;
      p.eyes = 'wide';
      await animate(560, g, t => { nose.len = LONG * (1 - easeInOut(t)); me.rot = dir * over(nose.len); });
      for (const side of [-1, 1]) fx.puff(me.x + dir * 9 * s + side * 3 * s, me.y - s, s);
      p.eyes = 'closed';
      await wait(900, g);
      const b = me.rot;
      await animate(520, g, t => { me.rot = b * (1 - easeOut(t)); });
      me.rot = 0;
      pulse(me, 'stretch');
      p.eyes = 'center';
      await wait(400, g);
    } finally {
      sat = false;
      nose?.end();
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', legs: 'stand', armR: 'side' }); setShape(me, 'normal', 'front'); }
      else for (const b of birds) props.delete(b);
    }
  },
};
