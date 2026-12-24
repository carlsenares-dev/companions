// Under the lid (Matryoshka), against a pest: its lid takes off, flies over and comes down on the pest, clonk. It
// rattles about in there. The one inside looks after the lid from its half of the big one, and doesn't know
// either. Then it's quiet under the lid, and it comes home.

import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { dollsOf } from './dolls.js';

const LOW = 9;                             // the rows its lid stands on at home

export default {
  label: 'Claps its lid over it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    const set = dollsOf(me), [big, one] = set.list, fly = { x: 0, y: -LOW, rot: 0 };
    // (Its lid goes on its own from here: the big one is two dolls for a while.)
    set.apart = fly;
    const over = () => ({ x: (mite.x - me.x) / s, y: duel && mite.foe.bbox ? (mite.foe.bbox.t - me.y) / s + 5 : (mite.y - me.y) / s });
    const flight = (from, to, ms, high, turn) => animate(ms, g, t => {
      const b = typeof to === 'function' ? to() : to;
      fly.x = lerp(from.x, b.x, t); fly.y = lerp(from.y, b.y, t) - 4 * high * t * (1 - t); fly.rot = turn * t * Math.PI * 2;
    });
    try {
      big.eyes = dir > 0 ? 'right' : 'left';
      one.eyes = 'closed';
      await animate(duel ? 90 : 260, g, t => { fly.y = -LOW - 3 * t; });
      one.eyes = 'center';
      if (!duel) await wait(160, g);
      await flight({ ...fly }, over, duel ? 240 : 460, duel ? 6 : 13, dir);
      fly.rot = 0;
      if (!duel) mite.still = true;
      one.eyes = dir > 0 ? 'right' : 'left';
      big.eyes = 'wide';
      fx.puff(mite.x, mite.y, s);
      const at = { ...over() };
      if (!duel) {
        // It rattles, the big one's eyes going round with it, and then it doesn't.
        for (const [ms, much] of [[520, 1], [380, 0.6], [240, 0.3]]) {
          await animate(ms, g, t => { fly.rot = 0.13 * much * Math.sin(t * ms / 24); fly.x = at.x + Math.round(Math.sin(t * ms / 40) * 1.4 * much); fly.y = at.y - Math.abs(Math.sin(t * ms / 60)) * 2 * much; big.eyes = Math.floor(t * ms / 110) % 2 ? 'left' : 'right'; });
          Object.assign(fly, { rot: 0, x: at.x, y: at.y });
          big.eyes = 'down';
          await wait(170, g);
        }
      }
      // It lifts a little, to see. Oh.
      if (!duel) await animate(240, g, t => { fly.y = at.y - 9 * t; });
      mite.hit = 1;
      killMite(mite);
      if (duel) fx.star(mite.x, mite.y - 11 * s, 300);
      big.eyes = 'center';
      if (!duel) await wait(420, g);
      await flight({ ...fly }, { x: 0, y: -LOW }, duel ? 220 : 420, 11, -dir);
      Object.assign(fly, { x: 0, y: -LOW, rot: 0 });
      set.clop(0);
      one.eyes = 'center'; big.eyes = 'closed';
      await wait(duel ? 60 : 260, g);
    } finally { set.done(); }
  },
};
