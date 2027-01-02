// A pest: it thinks about it for a moment, and then it's crossed out. In two strokes.

import { env, wait, animate, clamp, isCurrent, onPixel } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo, killMite } from '../acts.js';
import { topOf } from '../pests.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundOf } from './weapons.js';
import { itself } from './heavyblow.js';
import { RED, think, yes } from './notaparts.js';

const STROKE = 110;              // how long one takes (ms)

// A cross over at() ({ x, y } its middle), `half` of its pixels to every side: k 0 to 1 the first stroke, to 2 the second.
function crossProp(me, at, half) {
  const o = { kind: 'notacross', owner: me, alpha: 1, k: 0 };
  o.drawFront = () => {
    const q = at(), s = me.s, ctx = env.ctx, X = Math.round(q.x), Y = Math.round(q.y);
    ctx.fillStyle = RED;
    for (const [d, part] of [[1, o.k], [-1, o.k - 1]]) for (let i = 0; i < 2 * half * clamp(part, 0, 1); i++) {
      const thick = i === 0 || i === 2 * half - 1 ? 2 : 3;
      ctx.fillRect(onPixel(X + (d * (i - half + 0.5) - thick / 2) * s), onPixel(Y + (i - half) * s), thick * s, s);
    }
  };
  props.add(o);
  return o;
}

export default {
  label: 'Crosses out',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let o = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      const near = duel ? null : miteTo(g, mite, me.x + dir * 19 * s, 900);
      near?.catch(() => {});
      if (!duel) { p.variant = 'empty'; await wait(320, g); }
      await think(g, duel ? 460 : 780);
      await near;
      p.variant = 'cross';
      const high = topOf(mite).h / s, half = Math.round(clamp(high * 0.62, 4, 9));
      const last = { x: mite.x, y: groundOf(mite) - (high / 2) * s };
      // (Whoever hops aside: it stays as far from that one as the tips of it would touch.)
      const foe = duel && itself(mite), clear = q => {
        if (!foe?.bbox || mite.mode !== 'off') return q;
        const aside = Math.sign(foe.x - q.x) || dir, into = (half + 1.5) * s + aside * (q.x - (aside > 0 ? foe.bbox.l : foe.bbox.r));
        return { x: q.x - aside * clamp(into, 0, 4 * s), y: q.y };
      };
      o = crossProp(me, () => clear(mite.alive ? Object.assign(last, { x: mite.x, y: groundOf(mite) - (high / 2) * s }) : last), half);
      const each = STROKE;
      await animate(each, g, t => { o.k = t; me.jump = 2 * s * 4 * t * (1 - t); });
      await wait(duel ? 60 : 110, g);
      await animate(each, g, t => { o.k = 1 + t; me.jump = 2 * s * 4 * t * (1 - t); });
      me.jump = 0;
      if (mite.alive) { mite.hit = 1; killMite(mite); }
      fx.burst(last.x, last.y, s, [RED, '#FF9B8E', '#FFFFFF'], 12, 14, 20, 460);
      await wait(duel ? 260 : 520, g);
      await animate(duel ? 120 : 260, g, t => { o.alpha = 1 - t; });
      props.delete(o); o = null;
      if (!duel) { await yes(g); p.eyes = 'center'; await wait(420, g); }
    } finally {
      if (o) props.delete(o);
      me.jump = 0;
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
