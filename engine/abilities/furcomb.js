import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { handPoint, pointOf, setShape } from '../companion.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { COOKIE } from './cookies.js';
import { drawTurned, EMPTY } from './weapons.js';

const COMB = sprite(`
tttt
dtdt
.d.d
`, { t: '#78A4A0', d: '#315658' }, -1, -2);

export default {
  label: 'Combs fur',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, armsFront, armR, grip } = p, { target } = me;
    let comb = 0, cookie = 0, bite = 0, turn = 0;
    const grooming = { kind: 'furcomb', owner: me, drawFront(now) {
      const { x, y } = handPoint(me, 'R'), s = me.s;
      const mouth = pointOf(me, me.design.body.mouths[0]);
      if (comb) drawTurned(COMB.filter(([, r]) => r >= -comb), x - s, y, s, turn, null, now);
      if (cookie) {
        const X = lerp(x, mouth.x, bite), Y = lerp(y - 2 * s, mouth.y + s, bite);
        const { ctx } = env, alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * cookie;
        blit(COOKIE[1], X, Y, s, now, null);
        ctx.globalAlpha = alpha;
      }
    } };
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      Object.assign(p, { eyes: 'down', grip: EMPTY, armsFront: true });
      props.add(grooming);
      await animate(1250, g, t => {
        p.armR = -1.35 * easeInOut(t);
        comb = Math.ceil(3 * t);
      });
      for (let stroke = 0; stroke < 3; stroke++) {
        await animate(1350, g, t => {
          const k = Math.sin(Math.PI * t) ** 2;
          p.armR = -1.35 - 1.65 * k;
          turn = 0.6 * k;
        });
      }
      p.eyes = 'left';
      await animate(850, g, t => { cookie = easeInOut(t); });
      p.eyes = 'right';
      await wait(800, g);
      p.eyes = 'closed';
      await animate(1300, g, t => {
        bite = easeInOut(t);
        p.armR = -1.35 - 0.76 * bite;
        cookie = 1 - easeInOut(t);
      });
      cookie = 0;
      await animate(1400, g, t => {
        const k = 1 - easeInOut(t);
        p.armR = -2.11 * k;
        comb = Math.ceil(3 * k);
      });
      await wait(650, g);
    } finally {
      props.delete(grooming);
      Object.assign(p, { sit, eyes, armsFront, armR, grip });
      me.target = target;
    }
  },
};
