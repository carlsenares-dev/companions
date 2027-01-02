// Her snakes squabble (Medusa). Two of the snakes on top of her head turn on each other, face to
// face, flicking their tongues and hissing (her "squabble" and "squabble2" looks), until she rolls
// her eyes up at them, reaches up and taps them apart; then they sulk, turned away from each other
// ("sulk"), and soon go back to looking about.

import { wait, animate, lerp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { snakeHeads } from './snakehair.js';

const REACH = 2.9;               // her arm's turn, reaching up to the top of her head

export default {
  label: 'Snakes argue',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (me.anchor?.rest === 'lean') return;                // (not while leaning on a wall)
    setShape(me, 'normal', 'front');
    const top = () => { const h = snakeHeads(me); return h[1] || { x: me.x, y: me.y - 15 * s }; };
    try {
      // Face to face, tongues flicking.
      for (let k = 0; k < 6; k++) {
        p.variant = k % 2 ? 'squabble2' : 'squabble';
        if (k % 2) fx.emit({ kind: 'square', x: top().x - 1.5 * s, y: top().y - 2 * s, vx: (k % 4 ? 1 : -1) * 4 * s, vy: -6 * s, life: 260, size: 0.45, color: '#FFFFFF', fade: 0.8 });
        if (k === 3) p.eyes = 'up';
        await wait(220, g);
      }
      // She reaches up and taps them apart.
      p.armsFront = true;
      await animate(260, g, t => { p.armL = lerp(0, REACH, t); });
      pulse(me, 'squash');
      fx.star(top().x - 2 * s, top().y, 300);
      p.variant = 'sulk';
      await wait(200, g);
      await animate(240, g, t => { p.armL = lerp(REACH, 0, t); });
      Object.assign(p, { armL: 'side', armsFront: false, eyes: 'closed' });
      fx.puff(top().x, top().y - 2 * s, s * 0.5);             // hmph
      await wait(1200, g);
    } finally {
      Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armsFront: false });
    }
    await wait(200, g);
  },
};
