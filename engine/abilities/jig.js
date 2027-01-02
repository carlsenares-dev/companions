// A jig, the Irish step dance: he plants his shillelagh in the ground beside him and dances with
// his arms held stiff at his sides, all in the feet: little hops from foot to foot, then turned one
// way and the other, kicking out in front and behind, and a heel click to finish, arms up. Notes
// float up all the while. Then he pulls his stick out of the ground again.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear } from './weapons.js';
import { turnTo } from './jump.js';

const BEAT = 230;                // ms a step
const NOTE = ['#2E9E4A', '#4CBB5E', '#D9A21E'];

// A note floating up off him now and then (tune.next: when the next one comes).
function note(me, tune) {
  if (clockNow() < tune.next) return;
  tune.next = clockNow() + rand(350, 600);
  const s = me.s;
  fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, pick(NOTE)]), x: me.x + rand(-6, 6) * s, y: me.y - rand(17, 20) * s,
    vx: rand(-3, 3) * s, vy: -rand(4, 7) * s, life: 900, scale: Math.max(1, Math.round(s * 0.55)) });
}

// One step: a little hop, the legs as `legs` (and its stride: one foot out front, the other back).
async function step(g, tune, legs, stride = 0, h = 2) {
  const me = g.me, p = me.pose;
  Object.assign(p, { legs, stride });
  await animate(BEAT, g, t => { me.jump = 4 * h * me.s * t * (1 - t); note(me, tune); });
  me.jump = 0;
}

export default {
  label: 'Irish dance',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1, tune = { next: 0 };
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    turnTo(me, 0);
    let stuck = null;
    try {
      stuck = await plantSpear(g, 8);
      Object.assign(p, { armL: 'side', armR: 'side', variant: 'cheer' });
      await wait(200, g);
      // From foot to foot...
      for (let k = 0; k < 4; k++) await step(g, tune, k % 2 ? 'walkA' : 'walkB');
      // ...turned one way and the other, kicking out front and back...
      for (const d of [dir, -dir]) {
        turnTo(me, d);
        for (let k = 0; k < 4; k++) await step(g, tune, 'walk', (k % 2 ? 1 : -1) * Math.PI / 2, 2.5);
      }
      // ...and a heel click, arms up.
      turnTo(me, 0);
      p.legs = 'stand';
      pulse(me, 'squash');
      await wait(140, g);
      Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread' });
      let clicked = false;
      await animate(520, g, t => {
        me.jump = 4 * 6 * me.s * t * (1 - t);
        if (!clicked && t > 0.45) { clicked = true; p.legs = 'stand'; fx.star(me.x, me.y - me.jump + me.s, 380); fx.burst(me.x, me.y - me.jump, me.s, ['#FFFFFF', '#FFE98A'], 5, 6, 0, 240); }
      });
      me.jump = 0;
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(500, g);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', variant: null });
      await pullSpear(g, stuck);
      stuck = null;
    } finally {
      if (stuck) props.delete(stuck);
      Object.assign(p, { legs: 'stand', stride: 0, armL: 'side', armR: 'side', variant: null, grip: null });
      me.jump = 0;
    }
    setShape(me, 'normal', 'front');
  },
};
