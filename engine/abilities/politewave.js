// How the kappa meets a pest: he bows to it, deep and polite, as he does to everybody. All the water on his head
// goes over it in one big wave. It doesn't do him any good either: he sinks into a heap, until a small rain
// cloud comes by.

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { onFours } from './bluedye.js';
import { dish, bowOut, goLimp, getUp, refill } from './kappadish.js';

export default {
  label: 'Bows to a pest and washes it away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const o = dish(me);
    try {
      onFours(me, 'side', dir);
      if (!duel) { p.eyes = 'center'; await wait(420, g); }
      let hit = false;
      const wash = () => { if (!hit) { hit = true; mite.hit = 1; killMite(mite); } };
      const flow = bowOut(g, o, { at: { x: mite.x, y: mite.y }, ms: duel ? 170 : 420, hold: duel ? 380 : 620 });
      flow.catch(() => {});
      await wait(duel ? 300 : 670, g);
      wash();
      await flow;
      if (duel) { await animate(260, g, t => { o.full = t; }); return; }
      p.eyes = 'center'; await wait(500, g);
      await goLimp(g);
      await wait(500, g);
      await refill(g, o, { ladle: false, side: -dir });
      getUp(me);
      await wait(500, g);
    } finally {
      o.end();
      if (p.variant === 'flop') onFours(me);
      Object.assign(p, { nod: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
