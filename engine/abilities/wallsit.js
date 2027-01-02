import { animate, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { wallProp } from './humptyparts.js';

const HIGH = 6;

export default {
  label: 'Wall sit',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, sit, legTurns } = p, { jump } = me;
    const wide = Math.max(5, Math.min(12, Math.floor(2 * Math.min(me.x, env.W - me.x) / me.s) - 2));
    const wall = wallProp(me, () => me, HIGH, wide);
    const seat = up => {
      const n = Math.round(HIGH * up);
      wall.up = up;
      p.sit = n >= 3 || sit;
      me.jump = n * me.s;
    };
    try {
      await wait(600, g);
      await animate(1950, g, t => seat(easeInOut(t)));
      p.variant = 'proud';
      await animate(5350, g, t => {
        const swing = 0.62 * Math.sin(4 * Math.PI * t) * Math.sin(Math.PI * t);
        p.legTurns = [swing, -swing];
      });
      await wait(700, g);
      await animate(1800, g, t => seat(1 - easeInOut(t)));
      p.variant = variant;
      await wait(550, g);
    } finally {
      props.delete(wall);
      Object.assign(p, { variant, sit, legTurns });
      me.jump = jump;
    }
  },
};
