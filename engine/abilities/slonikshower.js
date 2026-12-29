// A little elephant bath: a jet over its head and a faint rainbow in the spray.
import { env, wait, animate, lerp, rand } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stream, drops, bezier } from './water.js';
import { rainbowProp } from './rainbowarch.js';
import { trunkTip, WATER } from './slonikparts.js';

export default {
  label: 'Takes shower',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'side', 'side', me.face || 1);
    await wait(260, g);
    p.variant = 'trumpet'; p.eyes = 'up';
    const end = () => ({ x: me.x - 2 * me.face * s, y: me.y - 10 * s });
    const path = t => {
      const a = trunkTip(me), b = end(), top = Math.min(a.y, b.y) - 7 * s;
      return bezier(a, { x: a.x + me.face * 3 * s, y: top }, { x: b.x, y: top }, b, t);
    };
    const jet = stream(me, path, WATER, { w: 1.4, front: true, bright: true });
    let bow;
    try {
      await animate(380, g, t => { jet.to = t; });
      const b = end();
      bow = rainbowProp(me, { x: b.x - 5 * s, y: b.y - 2 * s }, { x: b.x + 5 * s, y: b.y - 2 * s }, b.y - 8 * s,
        Math.max(1, Math.round(s * 0.55)), ['#EE9EA8', '#F3CF91', '#C6DC9D', '#A5CDE7', '#C0B1DC']);
      const origin = { x: me.x, y: me.y }, drawBow = bow.draw;
      bow.draw = now => {
        const ctx = env.ctx;
        ctx.save(); ctx.translate(me.x - origin.x, me.y - origin.y); drawBow(now); ctx.restore();
      };
      bow.alpha = 0.45;
      p.eyes = 'closed';
      let next = 0;
      await animate(1900, g, t => {
        bow.shown = Math.min(1, t * 3);
        if (t >= next) {
          next = t + 0.065;
          const q = end();
          drops(me, q.x + rand(-3, 3) * s, q.y, WATER, { n: 2, speed: 5, up: 0, life: 480 });
        }
      });
      await animate(300, g, t => { jet.from = t; bow.alpha = lerp(0.45, 0, t); });
      props.delete(jet); props.delete(bow);
      p.variant = null;
      await animate(500, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 6) * (1 - t); });
      fx.star(me.x, me.y - 11 * s, 400);
    } finally {
      props.delete(jet); if (bow) props.delete(bow);
      me.rot = 0; p.variant = null; p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
