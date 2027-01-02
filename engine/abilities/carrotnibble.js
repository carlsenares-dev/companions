import { animate, wait, easeInOut } from '../core.js';
import { standHere, setShape, liftUp, liftOf } from '../companion.js';
import { props } from '../stage.js';
import { moundOf } from './burrow.js';
import { carrotProp, mouthAt } from './handalong.js';
import { sideFor, roomFor } from './roomalong.js';

const side = me => roomFor(me, 1, 7) && roomFor(me, -1, 7) && sideFor(me, 16);

export default {
  label: 'Carrot snack',
  size: 'small',
  room: me => !!side(me),
  async idle(g) {
    const { me } = g;
    standHere(me);
    const dir = side(me);
    if (!dir) return;
    const { pose: p, target } = me, { eyes, armL, armR, armsFront } = p;
    const lift = liftOf(me), paw = dir > 0 ? 'armR' : 'armL';
    const mound = moundOf(me, { follows: true });
    const sit = k => {
      mound.w = Math.round(k * 14);
      liftUp(me, Math.round(2 * k) * me.s);
      me.target.leg = Math.round(1 - k);
    };
    let carrot;
    const hold = (out, up, slope) => {
      const q = mouthAt(me, dir);
      carrot.x = q.x + dir * Math.round(out) * me.s;
      carrot.y = q.y - (1 + Math.round(up)) * me.s;
      carrot.angle = dir * (Math.PI / 2 + slope);
    };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      p.armsFront = true;
      await animate(1650, g, t => sit(easeInOut(t)));
      carrot = carrotProp(me);
      carrot.ground = () => me.y;
      hold(1, -7, 0);
      await animate(1700, g, t => {
        const k = easeInOut(t);
        hold(1, -7 * (1 - k), 0.18 * k);
        p[paw] = -1.3 * k;
      });
      await wait(600, g);
      for (const left of [7, 5, 3, 1, 0]) {
        await animate(950, g, t => {
          const k = Math.sin(Math.PI * t) ** 2;
          p[paw] = -1.3 - 0.65 * k;
          hold(1 - 2 * k, 0, 0.18 - 0.12 * k);
          if (t >= 0.5) carrot.left = left;
        });
        await wait(230, g);
      }
      // Even the leaves.
      p.eyes = 'closed';
      await animate(1050, g, t => {
        const k = easeInOut(t);
        hold(1 - 2 * k, 0, 0.18);
        carrot.alpha = 1 - k;
        p[paw] = -1.3 * (1 - k);
      });
      await wait(500, g);
      await animate(1450, g, t => sit(1 - easeInOut(t)));
    } finally {
      props.delete(carrot);
      props.delete(mound);
      liftUp(me, lift);
      me.target = target;
      Object.assign(p, { eyes, armL, armR, armsFront });
    }
  },
};
