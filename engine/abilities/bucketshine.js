import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape, handPoint, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';

const rag = sprite(`
.rrr.
rrRrr
rRrRR
.RRR.
`, { r: '@r', R: '@R' }, -3, -3);

export default {
  label: 'Bucket shine',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target } = me, { eyes, armR, armsFront, variant } = p;
    const cloth = { kind: 'polish', owner: me, alpha: 0, drawFront(now) {
      const q = handPoint(me, 'R');
      blit(rag, q.x - me.s / 2, q.y - me.s / 2, me.s, now, me.look);
    } };
    const shine = { kind: 'gleam', owner: me, alpha: 0, drawFront(now) {
      const q = pointOf(me, [9, 8]), { s } = me;
      blit([[-1, 0, '@L'], [1, 0, '@L'], [0, -1, '@L'], [0, 1, '@L'], [0, 0, '#FFFFFF']],
        q.x - s / 2, q.y - s / 2, s, now, me.look);
    } };
    props.add(shine);
    props.add(cloth);
    const reach = (a, b, ms) => animate(ms, g, t => { p.armR = lerp(a, b, easeInOut(t)); });
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      p.armsFront = true;
      await reach(0, -1.6, 1050);
      await animate(750, g, t => { cloth.alpha = easeInOut(t); });
      p.eyes = 'right';
      await reach(-1.6, -2.4, 800);
      for (let i = 0; i < 3; i++) {
        await reach(-2.4, -3.08, 950);
        await reach(-3.08, -2.4, 850);
      }
      await reach(-2.4, -1.6, 700);
      p.variant = 'grin';
      await animate(1100, g, t => {
        shine.alpha = easeInOut(t);
        cloth.alpha = 1 - shine.alpha;
      });
      await wait(600, g);
      await animate(1300, g, t => {
        shine.alpha = 1 - easeInOut(t);
        p.armR = -1.6 * shine.alpha;
      });
    } finally {
      props.delete(cloth);
      props.delete(shine);
      Object.assign(p, { eyes, armR, armsFront, variant });
      me.target = target;
    }
  },
};
