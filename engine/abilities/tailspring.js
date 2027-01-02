// Boing: the pig sits up on its curly tail, which winds down into a spring under it. For fun it
// bounces on it, each time higher, and does a somersault at the top of the last one. For a pest it
// winds right down, takes aim, and one great bounce brings the whole round weight of it down on top.
//
// springUp, bounceTo and springOff are for its other moves (over the fence: countsheep.js).

import { wait, animate, clamp, lerp, easeInOut, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo, standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { springProp } from './curlytail.js';
import { DUST, leap } from './farmhop.js';

const SIT = 4;                   // how high it sits on its spring, its pixels
const HANG = 6;                  // how long the spring is in the air

// Up onto its spring, facing you.
export async function springUp(g) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  await wait(me.view === 'side' ? 320 : 120, g);
  Object.assign(p, { variant: 'bare', legs: 'none' });
  const spring = springProp(me);
  await animate(180, g, t => { me.jump = SIT * s * t; });
  return spring;
}

// Down on the spring, `ms` long, deeper than it sits.
async function windDown(g, ms) {
  const me = g.me, s = me.s;
  setShape(me, 'squash');
  await animate(ms, g, t => { me.jump = lerp(SIT, 0, easeInOut(t)) * s; });
}

// Boing: from the spring to x (screen, read live), `over` of its pixels high, and down on it again.
export async function bounceTo(g, spring, x, { over = 10, ms = 560, wind = 120, flip = false } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  await windDown(g, wind);
  setShape(me, 'stretch');
  p.eyes = 'up';
  const dir = Math.sign((typeof x === 'function' ? x() : x) - me.x) || 1;
  // It leaves the ground with the spring stretched out under it, then trailing.
  await leap(g, x, { over, ms, dust: 4, onAir: t => {
    spring.hang = Math.round(lerp(HANG, 3, Math.abs(2 * t - 1)));
    if (t > 0.35 && me.target.bw !== me.shapes.normal.bw) setShape(me, 'normal');
    if (flip) me.rot = dir * 2 * Math.PI * easeInOut(clamp((t - 0.15) / 0.7, 0, 1));
    if (t > 0.6) p.eyes = 'down';
  } });
  spring.hang = null;
  pulse(me, 'squash');
  await animate(110, g, t => { me.jump = SIT * s * t; });
}

// Off it again: down on its feet, and the tail springs back into a curl.
export async function springOff(g, spring) {
  const me = g.me, p = me.pose, s = me.s, j = me.jump;
  await animate(140, g, t => { me.jump = j * (1 - t); });
  putAway(me, spring);
  fx.star(me.x + 8 * s, me.y - 7 * s, 380);
  pulse(me, 'squash');
  p.eyes = 'center';
}
function putAway(me, spring) {
  props.delete(spring);
  me.jump = 0;
  me.pose.legs = 'stand';
  if (me.pose.variant === 'bare') me.pose.variant = null;
}

export default {
  label: 'Tail bounce',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, x = me.x;
    standHere(me);
    if (!me.anchor) return;
    const spring = await springUp(g);
    try {
      for (const over of [3, 5, 8]) await bounceTo(g, spring, x, { over, ms: 260 + over * 28, wind: 90 });
      await bounceTo(g, spring, x, { over: 13, ms: 780, wind: 260, flip: true });
      await springOff(g, spring);
    } finally { putAway(me, spring); setShape(me, 'normal', 'front'); }
    p.eyes = 'closed';
    if (chance(0.5)) fx.heart(me.x, me.y - (me.shapes.normal.bh + 4) * s, s);
    await wait(700, g);
    p.eyes = 'center';
  },

  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    p.eyes = dir > 0 ? 'right' : 'left';
    miteTo(g, mite, me.x + dir * 15 * s, 700).catch(() => {});
    const spring = await springUp(g);
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      // Winding down, trembling, its eyes on it...
      await animate(420, g, t => { me.jump = lerp(SIT, 0.5, t) * s; me.rot = 0.04 * Math.sin(t * Math.PI * 10) * t; });
      me.rot = 0;
      // ...and boing, up and right down on top of it.
      await bounceTo(g, spring, () => mite.x, { over: 15, ms: 620, wind: 60 });
      mite.hit = 1;
      fx.burst(me.x, me.y - s, s, [...DUST, mite.colors[0]], 14, 12, 20, 400);
      killMite(mite);
      // It bounces on a little, pleased.
      await bounceTo(g, spring, me.x - dir * 5 * s, { over: 4, ms: 330, wind: 70 });
      await springOff(g, spring);
    } finally { putAway(me, spring); me.rot = 0; setShape(me, 'normal', 'front'); }
    await wait(200, g);
  },
};
