// A pocket of air seals the mouth of the bowl and squashes flat under it.
import { animate, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { air, neckOf, turned, slosh } from './bowlroll.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

// The pocket of air, so many rows deep: made once for each depth there is.
const pockets = new Map();
function pocketOf(depth) {
  if (!pockets.has(depth)) {
    const px = [];
    for (let r = 0; r < depth; r++) {
      const last = r === depth - 1, w = last ? 2 : r === depth - 2 ? 4 : 5;
      for (let c = -w; c < w; c++) px.push([c, -r - 1, last || c === -w || c === w - 1 ? '#438EC6' : r > 1 && c === w - 2 ? '#FFFFFF' : '#C5EEFA']);
    }
    pockets.set(depth, px);
  }
  return pockets.get(depth);
}

export default {
  label: 'Diving bell',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let bubbles, depth = 0;
    const seal = { owner: me, kind: 'airPocket', draw(now) {
      const ctx = env.ctx, s = me.s, q = neckOf(me);
      ctx.save();
      ctx.translate(Math.round(q.x), Math.round(q.y));
      ctx.rotate(me.rot);
      ctx.translate(0, s);
      drawTurned(pocketOf(depth), s / 2, s / 2, s, 0, null, now);   // (in one piece: row by row its seams would show)
      ctx.fillStyle = '#28779E';
      ctx.fillRect(-5 * s, -s, 10 * s, 3 * s);
      ctx.fillStyle = '#82DBEE';
      ctx.fillRect(-4 * s, -s, 8 * s, s);
      ctx.restore();
    } };
    function bell(k, h) {
      turned(me, me.face * Math.PI * k);
      me.jump += Math.round(h) * me.s;
      depth = Math.round(me.jump / me.s);    // enough air under a hat too
    }
    return letDown(spot, g, from, {
      sink: 26, sway: [3, 1800],
      frame({ t, u, swing }) {
        if (!bubbles) { bubbles = air(me); props.add(seal); }
        const k = easeInOut(Math.min(1, Math.max(u * 3, t / 580)));
        bell(k + 0.06 * swing, 6 * k);
        p.eyes = k < 1 ? 'wide' : 'down';
      },
      async lands(g) {
        p.eyes = 'wide';
        await animate(240, g, t => bell(1, 6 - 5 * Math.sin(Math.PI * t)));
        await wait(180, g);
        await animate(560, g, t => {
          bell(1 - easeInOut(t), 6 * (1 - t));
          me.jump += 4 * me.s * Math.sin(Math.PI * t);
        });
        props.delete(seal);
        if (!g.duel && !me.hurry) await slosh(g, me.face);
      },
      clean() { props.delete(seal); props.delete(bubbles); },
    });
  },
};
