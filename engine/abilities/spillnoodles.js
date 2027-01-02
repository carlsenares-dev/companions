import { animate, clamp, easeInOut, env, lerp, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { tentacleProp } from './tentacle.js';

const ARMS = [
  [1, -8, 2, 0.22], [10, 7, 2, 0.3], [3, -7, 1, 0.43, [3, 12]], [8, 8, 1, 0.52, [8, 12]],
  [1, -10, 3, 0.48, [0, 11]], [10, 10, 3, 0.4, [11, 11]], [4, -4, 1, 0.48, [5, 12]], [7, 5, 1, 0.4],
];

export default {
  label: 'Goes limp',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face } = me;
    const { eyes, blink, pace, sit } = p;
    const arms = ARMS.map(([col, tip, up, bend, source]) => {
      const arm = tentacleProp(me, {
        from: () => pointOf(me, [col, 9.5]),
        to: () => {
          const s = me.s, q = me.anchor && baseOf(me.anchor)?.geom(), limit = Math.sign(tip);
          const edge = limit < 0 ? Math.max(0, q?.x1 ?? 0) : Math.min(env.W, q?.x2 ?? env.W);
          const room = Math.max(3, Math.floor(limit * (edge - me.x) / s) - 1);
          const x = limit * Math.min(Math.abs(tip), room);
          return {
            x: me.x + Math.round(lerp(col - 5.5, x, arm.slack)) * s,
            y: me.y - Math.round(lerp(6, up, arm.slack)) * s - s / 2,
          };
        },
        bend: -Math.sign(tip) * bend, still: true,
        tipStyle: source && (tag => {
          const [c, r] = source, { body } = me.look.design || me.design, ch = body.art[r][c];
          return [ch === me.design.body.art[r][c] ? tag : '@' + ch, inkAt(body, 'front', c, r)];
        }),
      });
      arm.slack = 0;
      return arm;
    });
    const relax = progress => arms.forEach((arm, i) => {
      arm.slack = easeInOut(clamp(progress - i * 0.6, 0, 1));
      arm.reach = arm.slack;
    });
    try {
      setShape(me, 'normal', 'front');
      p.sit = false;
      p.pace = 0;
      await wait(600, g);
      p.eyes = 'closed';
      p.blink = false;
      await animate(4950, g, t => {
        relax(t * 5.2);
        me.target = { ...me.target, bh: me.shapes.normal.bh - Math.round(2 * easeInOut(t)) };
      });
      await wait(1600, g);
      p.eyes = 'down';
      await animate(3550, g, t => {
        relax((1 - t) * 5.2);
        me.target = { ...me.target, bh: me.shapes.normal.bh - Math.round(2 * (1 - easeInOut(t))) };
      });
      await wait(550, g);
    } finally {
      for (const arm of arms) props.delete(arm);
      Object.assign(p, { eyes, blink, pace, sit });
      Object.assign(me, { target, shape, view, face });
    }
  },
};
