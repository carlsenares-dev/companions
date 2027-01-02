// Waving hello as a hand (Cursor): it turns into the open hand, palm out, and waves, rocking from
// side to side at the wrist (a smooth turn of the whole drawing), eyes smiling; then it's the
// arrow again. Toward the pointer, if there is one.

import { wait, animate } from '../core.js';
import { pointerAt } from '../pointer.js';
import * as fx from '../particles.js';
import { become, asArrow } from './cursorshapes.js';

export default {
  label: 'Waves',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, at = pointerAt();
    fx.puff(me.x, me.y - 9 * s, s);
    become(me, 'hand');
    p.eyes = at ? (at.x < me.x ? 'left' : 'right') : 'center';
    try {
      await wait(250, g);
      await animate(1500, g, t => { me.rot = 0.28 * Math.sin(t * Math.PI * 6) * Math.sin(Math.PI * t); });
      me.rot = 0;
      p.eyes = 'closed';                                     // all smiles
      await wait(350, g);
    } finally { me.rot = 0; p.eyes = 'center'; }
    fx.puff(me.x, me.y - 9 * s, s);
    asArrow(me);
    await wait(250, g);
  },
};
