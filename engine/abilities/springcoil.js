// Coming down like a snake dropping from a branch (Medusa): off the edge she goes, her tail
// hanging straight down under her (her "dangle" look), and she lands on it wound up tight like a
// spring ("coil"): squashed flat, a springy bounce, "boing", and she settles. A short drop is only
// the landing.
//
// It's only a way down ("down": true), so it also catches her when she's dropped; asked to go up,
// she takes the general way up she uses most, or jumps.

import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const G = 260;               // how fast she falls faster, her pixels per second per second
const SHORT = 10;            // a drop shorter than this (her pixels) is only the landing

// Wound up tight, she springs once on her coiled tail and settles.
export async function springLand(g) {
  const me = g.me, s = me.s, p = me.pose;
  p.variant = 'coil';
  pulse(me, 'squash');
  fx.burst(me.x, me.y, s, DUST, 7, 6, 0, 320);
  await wait(160, g);
  setShape(me, 'stretch');
  await animate(320, g, t => { me.jump = 5 * s * 4 * t * (1 - t); });
  me.jump = 0;
  setShape(me, 'normal');
  pulse(me, 'squash');
  await wait(220, g);
  p.variant = null;
}

export default {
  label: 'Drops down and lands in a coil',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    setShape(me, 'normal', 'front');
    try {
      if (end.y - me.y >= SHORT * me.s) {
        // Off she drops, her tail hanging under her, arms up.
        Object.assign(p, { variant: 'dangle', armL: 'up', armR: 'up', eyes: 'down' });
        const x0 = me.x, y0 = me.y, s = me.s;
        const ms = clamp(Math.sqrt((2 * (end.y - y0)) / (G * s)), 0.3, 1.4) * 1000;
        await animate(ms, g, t => {
          end = spotPoint(me, spot) || end;
          me.x = lerp(x0, end.x, easeOut(t)); me.y = lerp(y0, end.y, t * t);
        });
      }
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      await springLand(g);
    } finally {
      if (p.variant === 'dangle' || p.variant === 'coil') p.variant = null;
      me.jump = 0;
    }
  },
};
