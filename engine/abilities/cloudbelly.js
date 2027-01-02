import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { strike } from './catposes.js';
import { screenShift } from './endsof.js';
import { cloud } from './cloud.js';
import { turnedBehind } from './turnedbehind.js';

const COLORS = ['#FFFFFF', '#ECF3FF', '#CBD9FA', '#A4B5E4'];

// Taller curls at the ends, a hollow for his tummy.
function cushion(w, h) {
  return [
    [-9.5, 3.3, 2.5], [-7.3, 5.6, 3.3], [-5, 3.3, 3.2],
    [-1, 4, 2.7], [2, 3.5, 3.5], [6.8, 4.7, 3.3], [9.5, 3.2, 2.5],
  ].map(([x, y, r]) => ({ x: x * w / 24, y: -y * h / 8, r: r * h / 8 }));
}

export default {
  label: 'Cloud lounge',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, dir = me.face || 1;
    const shape = { ...me.shape }, { target, view, face, steady, jump, rot, rotAround } = me;
    const { pace, eyes, blink, variant, legs, sit, armL, armR, behindTurns } = p;
    const seat = cloud(me, {
      w: 24, h: 8, shape: cushion, colors: COLORS, grow: 0, front: false, churn: 0,
      at: () => ({ x: me.x + (screenShift(me, 12, 5) + 0.5) * me.s, y: me.y - me.s / 2, s: me.s }),
    });
    try {
      me.steady = true;
      me.rotAround = 'center';
      p.sit = false;
      p.pace = 0;
      setShape(me, 'side', 'side', dir);
      await animate(1850, g, t => {
        seat.grow = easeInOut(t);
        me.jump = jump + Math.round(6 * easeInOut(t)) * me.s;
        me.rot = dir * 0.26 * easeInOut(t);
      });
      strike(me, 'belly', dir);
      me.rot = 0;
      Object.assign(p, { armL: 'none', armR: 'none', eyes: 'closed', blink: false });
      await animate(6750, g, t => {
        p.behindTurns = turnedBehind([
          { at: [3, 8], angle: 0.52 * Math.sin(6 * Math.PI * t) },
          { at: [5, 7], angle: 0.42 * Math.sin(6 * Math.PI * t + 0.8) * Math.sin(Math.PI * t) },
        ]);
      });
      await wait(550, g);
      p.eyes = 'center';
      p.variant = 'tuck';
      Object.assign(p, { armL, armR, legs, behindTurns });
      setShape(me, 'side', 'side', dir);
      await animate(1650, g, t => {
        const k = easeInOut(t);
        seat.grow = 1 - k;
        me.jump = jump + Math.round(lerp(6, 0, k) + 2 * Math.sin(Math.PI * t)) * me.s;
      });
    } finally {
      props.delete(seat);
      Object.assign(p, { pace, eyes, blink, variant, legs, sit, armL, armR, behindTurns });
      Object.assign(me, { target, shape, view, face, steady, jump, rot, rotAround });
    }
  },
};
