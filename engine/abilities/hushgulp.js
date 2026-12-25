// Without a sound (Dusk): it lies down flat, just a shadow on the ground, and slides under the pest.
// The pest stands there and thinks nothing of it. Then the shadow comes up round it, closes over it
// and lies flat again, and there's no pest any more. Two pale eyes look left, and right. It wasn't
// anybody.

import { wait, animate, lerp, clamp, isCurrent, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { sized } from './shadowcast.js';

export default {
  label: 'Swallows it without a sound',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, { bw, bh } = me.shapes.normal, dir = Math.sign(mite.x - me.x) || 1;
    const geo = () => me.anchor && baseOf(me.anchor).geom();
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    await miteTo(g, mite, me.x + dir * 20 * s, 700);
    try {
      // Flat, and under it.
      me.moving = true;
      p.variant = 'flat';
      sized(me, bw, bh);
      await wait(260, g);
      const x0 = me.x, reach = () => { const q = geo(); return q ? clamp(mite.x, q.x1 + 4 * s, q.x2 - 4 * s) : mite.x; };
      await animate(620, g, t => {
        me.x = lerp(x0, reach(), easeInOut(t));
        sized(me, bw + 6 * Math.sin(Math.PI * t), bh);
      });
      me.view = 'front'; sized(me, bw, bh);
      await wait(mite.foe ? 120 : 420, g);
      // Up round it, and closed.
      const s0 = mite.s, y0 = mite.y;
      p.variant = null; p.eyes = 'wide';
      await animate(200, g, t => sized(me, bw - 2 * t, lerp(5, bh + 4, t)));
      p.eyes = 'closed';
      mite.ledge = null;
      await animate(170, g, t => { mite.s = Math.max(1, Math.round(s0 * (1 - 0.7 * t))); mite.y = y0 - s * t; mite.alpha = 1 - t; });
      mite.alive = false;
      props.delete(mite);
      await animate(260, g, t => sized(me, lerp(bw - 2, bw + 3, t), lerp(bh + 4, 3, t)));
      if (mite.foe) { mite.s = s0; mite.y = y0; mite.alpha = 1; }
      p.variant = 'flat';
      sized(me, bw, bh);
      await wait(mite.foe ? 200 : 700, g);
      // Nobody here but us shadows.
      p.variant = null; p.eyes = 'center';
      await animate(200, g, t => sized(me, bw, lerp(5, bh, t)));
      for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(mite.foe ? 120 : 300, g); }
    } finally {
      if (isCurrent(g)) { me.moving = false; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
    const q = geo();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  },
};
