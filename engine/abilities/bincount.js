// Counting in binary, Byte's favourite pastime: its cells go dark (zero), and it counts up, the
// cells lighting like a binary counter: one, two, three... slowly at first, with a little bob on
// each, then faster and faster, a blur of bits, up to 255, every cell lit. One more, and it
// overflows: every cell flashes white, "Overflow!", and it's back to zero, eyes wide. A blink, and
// it lights up again, all at once, with a little shake.

import { wait, animate } from '../core.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { ALL, showBits } from './bitcells.js';

const SLOW = 8;                  // it counts this far one by one
const STEP = 360;                // ms a step, counting slowly
const RUSH = 2200;               // ms from there up to 255, faster and faster
const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA', '#FFE38A'];

export default {
  label: 'Counts up',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    turn(me, 0);
    try {
      // Zero...
      p.eyes = 'up';
      showBits(me, 0);
      await wait(500, g);
      // ...one, two, three, with a bob on each...
      for (let n = 1; n < SLOW; n++) {
        showBits(me, n);
        squish(me, -1); await wait(90, g);
        squish(me, 0); await wait(STEP - 90, g);
      }
      // ...faster and faster, all the way up.
      await animate(RUSH, g, t => { showBits(me, Math.round(SLOW + (ALL - SLOW) * t * t)); });
      p.eyes = 'wide';
      squish(me, 1);
      await wait(500, g);
      // One more: overflow! Every cell flashes white, and back to zero.
      squish(me, -1);
      for (let k = 0; k < 3; k++) {
        showBits(me, 0, { white: ALL });
        if (k === 0) fx.burst(me.x, me.y - 5 * s, s, SPARK, 16, 12, 0, 500);
        await wait(90, g);
        showBits(me, 0);
        await wait(70, g);
      }
      squish(me, 0);
      await say(g, 'Overflow!', 1000);
      // A blink, and it's all lit again, with a shake.
      p.eyes = 'closed';
      await wait(180, g);
      p.eyes = 'center';
      showBits(me, ALL);
      fx.star(me.x + 8 * s, me.y - 10 * s, 400);
      await animate(360, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 4) * (1 - t); });
      me.rot = 0;
      await wobble(g, 1);
      await wait(250, g);
    } finally {
      showBits(me, ALL);
      squish(me, 0);
      me.rot = 0;
      p.eyes = 'center';
    }
  },
};
