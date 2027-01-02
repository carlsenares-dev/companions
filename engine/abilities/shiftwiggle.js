// A bit-shift wiggle, Byte's little dance: it lights the middle two cells of each row and shifts
// them round, a step at a time, twice to the left, four times to the right and twice back, the
// lit cells running along its rows; with every shift it hops a little and leans that way, its eyes
// going with it. Then it lights up again and wobbles.

import { wait, animate } from '../core.js';
import { squish, turn, wobble } from './bounce.js';
import { ALL, showBits } from './bitcells.js';

const SHIFTS = [-1, -1, 1, 1, 1, 1, -1, -1];   // -1: a shift to the left
const STEP = 300;                // ms a shift
const LEAN = 0.06;               // how far it leans with a shift (radians)

// Its rows, the same 4 bits each (bit 3 the leftmost), turned round one step to the left or right.
const roll = (row, dir) => (dir < 0 ? (row << 1 | row >> 3) : (row >> 1 | row << 3)) & 0xF;

export default {
  label: 'Running lights',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    turn(me, 0);
    me.rotAround = 'feet';
    let row = 0b0110;
    try {
      showBits(me, row << 4 | row);
      await wait(400, g);
      for (const dir of SHIFTS) {
        row = roll(row, dir);
        showBits(me, row << 4 | row);
        p.eyes = dir < 0 ? 'left' : 'right';
        await animate(STEP, g, t => {
          me.jump = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 1.2 * s;
          me.rot = dir * LEAN * Math.sin(t * Math.PI);
        });
      }
      me.jump = 0; me.rot = 0;
      p.eyes = 'center';
      await wait(200, g);
      showBits(me, ALL);
      squish(me, 2);
      await wobble(g, 2);
      await wait(250, g);
    } finally {
      showBits(me, ALL);
      me.jump = 0; me.rot = 0;
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};
