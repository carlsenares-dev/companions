// Stretching as the resize arrows (Cursor): it turns into the up-and-down arrow and stretches
// itself tall, and back; then into the left-and-right one and stretches itself wide, and back,
// with a little wobble each time it snaps back; then it's the arrow again.

import { wait, animate } from '../core.js';
import { snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { become, asArrow } from './cursorshapes.js';

const MORE = 6;                  // how much longer it stretches itself, its pixels

// Longer by `more` rows (tall) or columns (wide), a step at a time, and back with a wobble.
async function stretch(g, tall) {
  const me = g.me, base = { ...me.target };
  me.target = tall ? { ...base, bh: base.bh + MORE } : { ...base, bw: base.bw + MORE };
  await wait(MORE * 45 + 400, g);                            // (the shape changes a pixel every 45 ms)
  me.target = base;
  await wait(MORE * 45 + 60, g);
  me.rotAround = 'center';
  try { await animate(300, g, t => { me.rot = 0.08 * Math.sin(t * Math.PI * 4) * (1 - t); }); } finally { me.rot = 0; me.rotAround = 'feet'; }
}

export default {
  label: 'Stretches as the resize arrows',
  async idle(g) {
    const me = g.me, s = me.s;
    fx.puff(me.x, me.y - 9 * s, s);
    become(me, 'resizeV');
    try {
      await wait(250, g);
      await stretch(g, true);
      become(me, 'resizeH');
      await wait(250, g);
      await stretch(g, false);
    } finally { snapShape(me); }
    fx.puff(me.x, me.y - 6 * s, s);
    asArrow(me);
    await wait(250, g);
  },
};
