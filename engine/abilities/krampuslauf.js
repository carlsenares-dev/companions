// The Krampuslauf, the Krampus run through Alpine towns on the nights around St. Nicholas: he
// stamps off along his surface in a march, knees high, swinging his switches up and down in time,
// a bell clanging and a puff of dust with every stamp; turns, marches back, and ends with one big
// rattle of his chains, pleased with himself.

import { wait, lerp, clamp, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { holdAt, shove } from './weapons.js';
import { clank, shake } from './chainrattle.js';

const STEP = 3.5;                // how far one stamp takes him (his pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];

// One stamp of the march toward dir: a high step, the switches swung up (or down: k), a clang.
async function stamp(g, dir, k) {
  const me = g.me, p = me.pose, s = me.s, a0 = p.stride || 0;
  const out0 = k % 2 ? 2.4 : 0.6, out1 = k % 2 ? 0.6 : 2.4;
  await shove(g, me.x + dir * STEP * s, 300, t => t, t => {
    p.stride = a0 + Math.PI * t;
    me.bob = -Math.round(Math.sin(Math.PI * t) * 1.6 * s);
    const out = lerp(out0, out1, t);
    holdAt(me, out, Math.PI - out);
  });
  me.bob = 0;
  fx.burst(me.x, me.y, s, DUST, 3, 4, 0, 240);
  clank(me, { notes: 1, links: 2 });
}

export default {
  label: 'Krampus run',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const q = me.anchor && baseOf(me.anchor)?.geom();
    if (!q) return;
    const dir = q.x2 - me.x >= me.x - q.x1 ? 1 : -1, room = (dir > 0 ? q.x2 - me.x : me.x - q.x1) / s - 12;
    const n = clamp(Math.floor(room / STEP), 0, 6);
    try {
      p.grip = 'rute';
      p.legs = 'walk';
      // Off he marches, and back.
      for (const way of [dir, -dir]) {
        setShape(me, 'side', 'side', way);
        await wait(220, g);
        for (let k = 0; k < Math.max(2, n); k++) await stamp(g, n ? way : 0, k);   // (no room: on the spot)
        p.stride = 0;
      }
      // A last big rattle of the chains, and he's pleased with himself.
      Object.assign(p, { legs: 'stand', stride: 0, grip: null, wrist: 0 });
      setShape(me, 'normal', 'front');
      await wait(200, g);
      await shake(g, 650);
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(450, g);
      if (chance(0.5)) await happyHop(g, 1);
    } finally {
      Object.assign(p, { grip: null, wrist: 0, legs: 'stand', stride: 0, armL: 'side', armR: 'side', eyes: 'center' });
      me.bob = 0;
    }
  },
};
