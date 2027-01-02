import { animate, easeInOut, env, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';

export default {
  label: 'Window sill',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, variant } = p, { target } = me;
    const dir = me.x < env.W / 2 ? 1 : -1;
    let angle = 0, drop = 0;
    const elbow = { kind: 'windowsill', owner: me, alpha: 0, drawFront(now) {
      const body = (me.look.design || me.design).body, c = dir > 0 ? 8 : 4;
      const from = (dx, dy) => [dx, dy, '@' + body.art[10 + dy][c + dx], inkAt(body, 'front', c + dx, 10 + dy)];
      const hand = [from(0, 0), from(dir, 0), [0, 1, '@F'], [dir, 1, '@f'], from(0, 2), [dir, 2, '@f'], [0, 3, '@F']];
      const { x, y } = pointOf(me, [c, 10 + Math.round(drop)]);
      drawTurned(hand, x, y, me.s, -dir * angle, me.look, now);
    } };
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      props.add(elbow);
      await animate(1650, g, t => {
        const k = easeInOut(t);
        elbow.alpha = k;
        angle = k * 1.25;
        drop = k;
      });
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(4500, g, t => { angle = 1.25 + 0.18 * Math.sin(Math.PI * t) ** 2; });
      p.variant = 'grin';
      await wait(1350, g);
      p.variant = variant;
      p.eyes = 'down';
      await animate(1700, g, t => {
        const k = 1 - easeInOut(t);
        angle = 1.25 * k;
        drop = k;
        elbow.alpha = k;
      });
      await wait(550, g);
    } finally {
      props.delete(elbow);
      Object.assign(p, { sit, eyes, variant });
      me.target = target;
    }
  },
};
