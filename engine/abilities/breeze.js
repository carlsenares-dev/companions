// A breeze (Memo): a puff of wind comes by, little gusts streaking past, and lifts the note's
// corner. It flaps and flutters up, the note leans into the wind with its eyes squeezed shut and
// holds on, its corner flapping, until the breeze dies down and the corner settles again with a
// relieved little shake.

import { clockNow } from '../clock.js';
import { tick, wait, animate, rand, chance } from '../core.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';

const AIR = ['#FFFFFF', '#E3EEF7', '#CFE0EE'];
const GUST = 2600;               // ms of wind

// A streak of air going by, from the side the wind comes from.
function gust(me, from) {
  const s = me.s, y = me.y - rand(2, 13) * s;
  for (let i = 0; i < 4; i++) {
    fx.emit({ kind: 'square', x: me.x + from * (15 + i * 2) * s, y, vx: -from * rand(60, 80) * s, life: rand(380, 520), size: 0.5, color: AIR[i % AIR.length], fade: 0.9 });
  }
}

export default {
  label: 'Strong wind',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, from = chance(0.5) ? 1 : -1;
    standHere(me);
    me.rotAround = 'feet';
    try {
      p.eyes = from > 0 ? 'right' : 'left';
      for (let k = 0; k < 2; k++) { gust(me, from); await wait(160, g); }
      // Up goes its corner; it leans into the wind and holds on.
      p.eyes = 'closed';
      const t0 = clockNow();
      let next = 0;
      while (clockNow() - t0 < GUST) {
        await tick(g);
        const t = (clockNow() - t0) / GUST, now = clockNow();
        const strong = Math.sin(Math.PI * Math.min(1, t * 1.3));
        p.variant = strong > 0.35 ? (Math.floor(now / 110) % 2 ? 'lift2' : 'lift1') : strong > 0.1 ? 'lift1' : null;
        me.rot = from * 0.08 * strong + from * 0.02 * Math.sin(now / 70) * strong;
        if (now > next) { next = now + rand(120, 220); gust(me, from); }
      }
      // It dies down; the corner settles, and a little shake.
      p.variant = null;
      await animate(200, g, t => { me.rot = from * 0.08 * (1 - t) * 0.2; });
      p.eyes = 'center';
      await animate(360, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 4) * (1 - t); });
      await wait(300, g);
    } finally {
      me.rot = 0;
      p.variant = null;
      p.eyes = 'center';
    }
  },
};
