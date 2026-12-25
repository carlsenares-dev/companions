// A horn charge (the Unicorn): side-on, it lowers its head and paws the ground, once, twice, then
// charges horn first, sparkles flying off its hooves, and tosses the pest high with a flick of its
// head, a twinkle on its horn; the pest tumbles through the air and lands on its back. In a duel it
// throws the other one about.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';
import { hornSparkle, maneOf } from './hornmagic.js';

const SPEED = 70;                // its top speed charging (its pixels per second)
const REACH = 3;                 // from its nose to the pest when it tosses it (its pixels)
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const GLINT = ['#FFFFFF', '#FFF6C8'];

// Sparkles off its hooves as it charges, in its mane's colors.
function sparkles(me, dir) {
  const s = me.s;
  fx.emit({ kind: 'square', x: me.x - dir * 5 * s, y: me.y - s, vx: -dir * rand(4, 10) * s, vy: -rand(3, 8) * s, g: 30 * s,
    life: rand(240, 400), size: rand(0.4, 0.7), color: pick([...GLINT, ...maneOf(me)]), shrink: true, fade: 0.85 });
}

async function charge(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
  const inside = x => (geo ? clamp(x, geo.x1 + 8 * s, geo.x2 - 8 * s) : x);
  setShape(me, 'side', 'side', dir);
  p.eyes = dir > 0 ? 'right' : 'left';
  await wait(200, g);
  let flying = null;
  me.moving = true;
  try {
    // Head down, and it paws the ground.
    await animate(240, g, t => { p.nod = 0.85 * t; });
    for (let k = 0; k < 2; k++) {
      Object.assign(p, { legs: 'walk', stride: -Math.PI / 2 });
      await wait(150, g);
      Object.assign(p, { stride: 0, legs: 'stand' });
      fx.burst(me.x + dir * 4 * s, me.y - s, s, DUST, 5, 6, 30, 320);
      await wait(170, g);
    }
    // The charge, faster and faster, until its horn is at it.
    const front = () => me.x + dir * (me.shape.bw / 2 - 1) * s;
    const goal = inside(mite.x - dir * (me.shape.bw / 2 + REACH) * s);
    let last = clockNow(), v = 0;
    p.legs = 'walk';
    // (In a duel it's there as soon as its horn is at the other: the two never get closer.)
    while (dir * (goal - me.x) > 0.5 && dir * (mite.x - front()) > REACH * s && !mite.touched) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      v = Math.min(SPEED * s, v + SPEED * s * dt * 3);
      const step = Math.min(dir * (goal - me.x), v * dt);
      me.x += dir * step;
      if (geo) me.y = base.geom()?.y ?? me.y;
      p.stride = (p.stride || 0) + step / (1.6 * s);
      if (Math.random() < 0.5) sparkles(me, dir);
    }
    Object.assign(p, { legs: 'stand', stride: 0 });
    // A flick of its head: up it goes, tumbling high through the air.
    if (mite.alive) {
      flying = knockFlying(g, mite, dir, { far: 16, high: 18, ms: 760 });
      flying.catch(() => {});                              // awaited below
    }
    hornSparkle(me, 8, 8);
    pulse(me, 'sideSquash');
    await animate(160, g, t => { p.nod = 0.85 - 1.25 * t; });
    await wait(300, g);
    await animate(260, g, t => { p.nod = -0.4 * (1 - t); });
    p.nod = 0;
    await flying;
  } finally {
    Object.assign(p, { legs: 'stand', stride: 0, nod: 0, eyes: 'center' });
    me.moving = false;
  }
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it stopped
  if (mite.alive) killMite(mite);
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'A horn charge',
  attack: charge,
};
