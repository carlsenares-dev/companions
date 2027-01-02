// A pocket of air seals the mouth of the bowl and squashes flat under it.
import { animate, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { air, neckOf, turned, slosh } from './bowlroll.js';
import { letDown } from './letdown.js';

export default {
  label: 'Diving bell',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let bubbles, depth = 0;
    const seal = { owner: me, kind: 'airPocket', draw() {
      const ctx = env.ctx, s = me.s, q = neckOf(me);
      ctx.save();
      ctx.translate(Math.round(q.x), Math.round(q.y));
      ctx.rotate(me.rot);
      ctx.translate(0, s);
      for (let r = 0; r < depth; r++) {
        const w = r === depth - 1 ? 2 : r === depth - 2 ? 4 : 5;
        ctx.fillStyle = '#438EC6';
        ctx.fillRect(-w * s, -(r + 1) * s, 2 * w * s, s);
        if (r === depth - 1) break;
        ctx.fillStyle = '#C5EEFA';
        ctx.fillRect((1 - w) * s, -(r + 1) * s, (2 * w - 2) * s, s);
        ctx.fillStyle = '#FFFFFF';
        if (r > 1) ctx.fillRect((w - 2) * s, -(r + 1) * s, s, s);
      }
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
