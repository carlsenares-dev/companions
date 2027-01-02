import { animate, easeInOut, env, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { shutter } from './diskparts.js';

const DUST = ['.ll.', 'lHll', 'lddd', '.dd.'];
const COLORS = { H: '#C9BCAF', l: '#A99C91', d: '#766B65' };

export default {
  label: 'Dust puff',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, eyes } = p;
    const dir = me.view === 'side' && me.face < 0 ? 1 : -1;
    let drift = 0;
    const puff = { kind: 'dust', owner: me, drawFront(now) {
      if (!drift || drift >= 1) return;
      const s = me.s, from = pointOf(me, [3, 9]);
      const x = Math.max(2 * s, Math.min(env.W - 3 * s, from.x + dir * Math.round(7 * easeInOut(drift)) * s));
      const y = Math.min(me.y - 3 * s, from.y - Math.round(8 * drift * drift) * s);
      const rows = DUST.slice(0, Math.min(4, 1 + Math.floor(12 * drift)));
      const px = rows.flatMap((row, r) => [...row].flatMap((ch, c) => COLORS[ch] ? [[c - 2, r - 2, COLORS[ch]]] : []));
      env.ctx.save();
      env.ctx.globalAlpha *= Math.min(0.88, 5 * drift, 3 * (1 - drift));
      blit(px, x, y, s, now, null);
      env.ctx.restore();
    } };
    props.add(puff);
    try {
      await wait(750, g);
      p.eyes = 'down';
      shutter(me, 1);
      await wait(900, g);
      shutter(me, 2);
      p.eyes = 'closed';
      await animate(4950, g, t => { drift = t; });
      shutter(me, 1);
      await wait(900, g);
      shutter(me, 0);
      await wait(1150, g);
    } finally {
      props.delete(puff);
      Object.assign(p, { variant, eyes });
    }
  },
};
