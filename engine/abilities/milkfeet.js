import { env, animate, easeInOut, lerp, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';

const COLORS = { b: '#758CA0', r: '#A8C6D9', m: '#FDFBF0', w: '#DBE5E5', d: '#557183' };
const MILK = sprite(['..bbbbbb..', '.rrmmmmrr.', 'rmmmmmmmmr', '.wwwwwwww.'].join('\n'), COLORS, -5, -4);
const RIM = sprite('.dddddddd.', COLORS, -5, -1);

export default {
  label: 'Milk soak',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target, jump } = me, { eyes, legTurns } = p;
    const saucer = { kind: 'milkSaucer', owner: me, alpha: 0, ring: 0,
      draw(now) {
        const s = me.s;
        blit(MILK, me.x, me.y, s, now, null);
        const ctx = env.ctx, a = ctx.globalAlpha, wide = Math.round(saucer.ring * 6);
        ctx.globalAlpha *= saucer.ring * (1 - saucer.ring);
        ctx.fillStyle = COLORS.b;
        ctx.fillRect(Math.round(me.x - Math.floor(wide / 2) * s), Math.round(me.y - 2 * s), wide * s, s);
        ctx.globalAlpha = a;
      },
      drawFront(now) { blit(RIM, me.x, me.y, me.s, now, null); },
    };
    props.add(saucer);
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      await animate(1300, g, t => {
        saucer.alpha = easeInOut(t);
        const a = 0.65 * easeInOut(t);
        p.legTurns = [a, -a];
        me.jump = Math.round(t) * me.s;
      });
      const sit = me.target;
      me.target = { ...sit, bh: sit.bh - 1 };
      p.eyes = 'sleep';
      await animate(5300, g, t => {
        const flex = 0.2 * Math.sin(2 * Math.PI * t);
        p.legTurns = [0.65 + flex, -0.65 - flex];
        saucer.ring = Math.sin(Math.PI * t);
      });
      // That's long enough for a cookie.
      p.eyes = 'wide';
      await animate(1100, g, t => {
        const a = lerp(0.65, 1.4, easeInOut(t));
        p.legTurns = [a, -a];
        me.jump = (1 + Math.round(2 * t)) * me.s;
      });
      await wait(550, g);
      me.target = sit;
      await animate(1350, g, t => {
        saucer.alpha = 1 - easeInOut(t);
        const a = 1.4 * (1 - easeInOut(t));
        p.legTurns = [a, -a];
        me.jump = Math.round(3 * (1 - t)) * me.s;
      });
    } finally {
      props.delete(saucer);
      Object.assign(p, { eyes, legTurns });
      Object.assign(me, { target, jump });
      snapShape(me);
    }
  },
};
