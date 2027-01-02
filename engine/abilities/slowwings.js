import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { flowerPx } from './blossoms.js';
import { turnedBehind } from './turnedbehind.js';

const PETALS = { I: '#E8ADC4', O: '#D68AA9', A: '#B65E86', C: '#E5B659', V: '#65905A', v: '#426344' };
const HINGES = [[2, 9], [9, 9], [2, 7], [9, 7]];

export default {
  label: 'Slow wings',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face, steady, jump } = me;
    const { eyes, blink, behindTurns, sit, cycleFrame } = p;
    let bloom = 0;
    const flower = { kind: 'perch-bloom', owner: me, draw(now) {
      blit(flowerPx('perch', PETALS, bloom), me.x, me.y, me.s, now, null);
    } };
    const fold = k => {
      p.cycleFrame = Math.min(me.x, env.W - me.x) < 14 * me.s ? 'flap' : '';
      p.behindTurns = turnedBehind(HINGES.map((at, i) => ({ at, angle: k * (i < 2 ? 0.65 : 1.05) * (i % 2 ? -1 : 1) })));
    };
    props.add(flower);
    try {
      setShape(me, 'normal', 'front');
      me.steady = true;
      p.sit = false;
      fold(0);
      await animate(1650, g, t => {
        bloom = easeInOut(t);
        me.jump = jump + Math.round(4 * bloom) * me.s;
        fold(0.1 * bloom);
      });
      p.eyes = 'closed';
      p.blink = false;
      await animate(1000, g, t => { me.jump = jump + Math.round(lerp(4, 2, easeInOut(t))) * me.s; });
      await animate(6200, g, t => fold(0.1 + 0.8 * Math.sin(Math.PI * 2 * t) ** 2));
      await wait(650, g);
      p.eyes = 'center';
      await animate(1650, g, t => {
        const k = easeInOut(t);
        fold(0.1 * (1 - k));
        bloom = 1 - k;
        me.jump = jump + Math.round(2 * (1 - k) + 3 * Math.sin(Math.PI * t)) * me.s;
      });
    } finally {
      props.delete(flower);
      Object.assign(p, { eyes, blink, behindTurns, sit, cycleFrame });
      Object.assign(me, { target, shape, view, face, steady, jump });
    }
  },
};
