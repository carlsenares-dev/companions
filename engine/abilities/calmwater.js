import { animate, wait, easeInOut } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { CARGO } from './whaleparts.js';
import { endsOf } from './endsof.js';
import { inkAt } from '../ink.js';

// Keep the boxes in the drawing so the whole stack turns with the whale. What is painted on a box goes along.
function slide(body, lower, upper) {
  const rows = body.variants.bare.art.slice(0, 5).map(row => [...row]), inks = rows.map(() => []);
  for (const { at: [col, row] } of CARGO) {
    const x = col + (row ? lower : upper);
    for (let j = row; j < row + 2; j++) for (let i = 0; i < 2; i++) {
      rows[j][x + i] = body.art[j][col + i];
      inks[j][x + i] = inkAt(body, 'front', col + i, j);
    }
  }
  return { col: 0, row: 0, rows, inks };
}

export default {
  label: 'Calm water',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target, rot, rotAround, jump, steady } = me, { eyes, patch } = p;
    const q = endsOf(me);
    const room = q && Math.min(me.x - q.x1, q.x2 - me.x) >= 9 * me.s;
    const body = (me.look.design || me.design).body;
    try {
      setShape(me, 'normal');
      me.rotAround = 'center';
      me.steady = true;
      await animate(1500, g, t => { me.jump = me.s * easeInOut(t); });
      p.eyes = 'closed';
      let last;
      await animate(8800, g, t => {
        const a = 4 * Math.PI * t, k = Math.min(1, t * 10, (1 - t) * 10);
        me.rot = me.face * (room ? 0.13 : 0.045) * Math.sin(a) * k;
        me.jump = me.s * (1 + 0.8 * Math.sin(a) ** 2);
        // The two on top keep going a little longer.
        const lower = Math.round(Math.sin(a - 0.25) * k);
        const upper = Math.round(3 * Math.sin(a - 0.6) * k);
        const step = 10 * lower + upper;
        if (step !== last) {
          p.patch = slide(body, lower, upper);
          last = step;
        }
      });
      p.eyes = 'up';
      await wait(650, g);
      await animate(1400, g, t => { me.jump = me.s * (1 - easeInOut(t)); });
    } finally {
      Object.assign(me, { target, rot, rotAround, jump, steady });
      Object.assign(p, { eyes, patch });
    }
  },
};
