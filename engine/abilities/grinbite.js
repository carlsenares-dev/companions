// The grin gets it (the Cheshire Cat): there's a pest, and the cat goes, all but its grin. The pest has nobody to be
// afraid of any more. The grin has come down to it, and opens, and shuts. It chews for a while, and the cat comes
// back round it.

import { wait, animate, clamp, lerp, isCurrent, easeInOut, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { footing } from './footing.js';
import { inPieces, vanish, chatter, GRIN } from './vanishing.js';

export default {
  label: 'The grin bites',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, quick = !!mite.foe;
    const base = me.anchor && baseOf(me.anchor), geo = () => base?.geom();
    if (!geo()) return;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const cat = inPieces(me), [it] = cat.list, grin = it.off.grin;
    try {
      await Promise.all([vanish(g, it, quick ? 480 : 1100), miteTo(g, mite, me.x + dir * 15 * s, quick ? 480 : 1000)]);
      await wait(quick ? 60 : 500, g);
      // Over it, wide open.
      // (The spot it stands on moves along the surface, so its window takes it along at any time.)
      const stand = footing(me), from = me.anchor.dx, goTo = x => stand.by(x - from), to = () => { const q = geo(); return q ? clamp(mite.x, q.x1 + 3 * s, q.x2 - 3 * s) - GRIN.x * s - q.x1 : from; };
      await animate(quick ? 260 : 620, g, t => {
        const k = easeInOut(t);
        goTo(lerp(from, to(), k));
        grin.y = -7 * Math.sin(Math.PI * k * 0.6);
        it.jaw = Math.round(5 * k);
      });
      await wait(quick ? 50 : 260, g);
      const y0 = grin.y;
      await animate(110, g, t => { grin.y = lerp(y0, 1, t * t); });
      mite.ledge = null;
      mite.alive = false;
      props.delete(mite);
      await animate(80, g, t => { it.jaw = Math.round(5 * (1 - t)); grin.y = lerp(1, 3, t); });
      it.jaw = 0;
      fx.burst(me.x + GRIN.x * s, me.y - 3 * s, s, mite.colors, 8, 9, 20, 380);
      await wait(120, g);
      // It chews.
      const ms = quick ? 360 : 1150;
      await animate(ms, g, t => { it.jaw = t < 1 ? chatter(t * ms, 145, 1) : 0; grin.y = lerp(3, 0, t); });
      if (!quick) {
        await wait(220, g);
        it.jaw = 2; for (let k = 0; k < 4; k++) fx.emit({ kind: 'square', x: me.x + GRIN.x * s, y: me.y - 7 * s, vx: rand(-4, 4) * s, vy: -rand(4, 9) * s, life: 520, size: 0.6, color: mite.colors[k % mite.colors.length], shrink: true });
        await wait(170, g);
        it.jaw = 0; await wait(200, g);
      }
      const x1 = me.anchor?.dx ?? from, end = restingX(me, base, me.x) - (geo()?.x1 ?? 0);
      await animate(quick ? 300 : 800, g, t => { goTo(lerp(x1, end, t)); it.show.eyes = Math.min(1, t * 3); for (const k of ['ears', 'head', 'body', 'tail']) it.show[k] = clamp(t * 1.4 - 0.4, 0, 1); });
    } finally {
      cat.done();
      if (isCurrent(g)) p.eyes = 'center';
    }
    pulse(me, 'stretch');
    await wait(120, g);
  },
};
