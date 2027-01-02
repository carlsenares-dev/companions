import { animate, clamp, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { heap } from './cushions.js';
import { bowlOf, soap } from './threepipes.js';
import { EMPTY } from './weapons.js';

const CUSHION = [[0, 0, 9, ['#BD8E40', '#805D36', '#E4BA66']]];

export default {
  label: 'Pipe bubbles',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, before = { ...p }, { jump } = me;
    const cushion = heap(me, CUSHION, 0);
    cushion.alpha = 0;
    const bubbles = [soap(me, '', { rim: '#638DA9' }), soap(me, '', { rim: '#8D799F' })];
    try {
      await wait(600, g);
      cushion.down[0] = 1;
      Object.assign(p, { variant: 'pipe', grip: EMPTY, armsFront: true });
      await animate(1650, g, t => {
        const k = easeInOut(t);
        const lift = Math.round(k * 3);
        cushion.alpha = k;
        p.sit = lift >= 2 || before.sit;
        p.armL = p.armR = -1.25 * k;
        const inwards = -Math.round(k);
        p.apart = { L: inwards, R: inwards, legs: 0 };
        p.legTurns = [1.05 * k, -1.05 * k];
        me.jump = lift * me.s;
      });
      p.eyes = 'closed';
      await animate(6100, g, t => {
        const q = bowlOf(me), s = me.s;
        for (const [i, bubble] of bubbles.entries()) {
          const u = clamp((t * 6100 - 1650 * i) / 4200, 0, 1);
          bubble.alpha = Math.min(1, u * 4, (1 - u) * 4);
          bubble.r = 1 + Math.round(2 * Math.min(1, 4 * u)) / 2;
          const across = Math.round(2 * Math.sin(Math.PI * u));
          const dir = me.view === 'side' ? me.face : -1;
          bubble.x = clamp(q.x + dir * across * s, 2 * s, env.W - 2 * s);
          bubble.y = q.y - (2 + Math.round(u * (i ? 7 : 9))) * s;
        }
      });
      await wait(500, g);
      p.eyes = before.eyes;
      await animate(1600, g, t => {
        const k = 1 - easeInOut(t), lift = Math.round(k * 3);
        cushion.alpha = k;
        p.sit = lift >= 2 || before.sit;
        p.armL = p.armR = -1.25 * k;
        const inwards = -Math.round(k);
        p.apart = { L: inwards, R: inwards, legs: 0 };
        p.legTurns = [1.05 * k, -1.05 * k];
        me.jump = lift * me.s;
      });
      Object.assign(p, before);
      await wait(450, g);
    } finally {
      for (const prop of [cushion, ...bubbles]) props.delete(prop);
      Object.assign(p, before);
      me.jump = jump;
    }
  },
};
