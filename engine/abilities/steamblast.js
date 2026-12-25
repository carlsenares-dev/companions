// A pressure release: wind the piston up, then three thick puffs race toward the aimed point.
import { clockNow } from '../clock.js';
import { wait, animate, lerp, env, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { crank, exhaust, cloudAt, VAPOR } from './steamparts.js';

export default {
  label: 'Lets off steam',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    let shot = null;
    try {
      await animate(650, g, t => { crank(me, t * t * 18); me.rot = -dir * 0.1 * t; });
      const s = me.s, a = { x: me.x + dir * 4 * s, y: me.y - 7 * s }, b = { x: mite.x, y: mite.y - 2 * mite.s };
      const start = clockNow();
      shot = { kind: 'steamBlast', owner: me, drawFront(now) {
        for (let i = 0; i < 3; i++) {
          const t = (now - start - i * 110) / 420;
          if (t < 0 || t > 1.5) continue;
          const k = Math.min(1.15, t), u = Math.max(1, Math.round(s * (0.5 + i * 0.15)));
          env.ctx.save();
          env.ctx.globalAlpha *= clamp((1.5 - t) / 0.5, 0, 1);
          cloudAt(lerp(a.x, b.x, k), lerp(a.y, b.y, k) - Math.sin(k * Math.PI) * s, u, now);
          env.ctx.restore();
        }
      } };
      props.add(shot);
      p.variant = 'crank2'; p.eyes = 'wide'; exhaust(me, 5);
      await animate(420, g, t => { me.rot = -dir * 0.1 * (1 - t); });
      // The normal pest/duel blow check judges the shot at its destination.
      killMite(mite);
      fx.burst(b.x, b.y, s, VAPOR, 10, 9, 0, 420);
      await wait(450, g);
    } finally {
      if (shot) props.delete(shot);
      me.rot = 0; Object.assign(p, { variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
  },
};
