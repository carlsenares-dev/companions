import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { curl, paw } from './kobanbeckon.js';

const LAP = 4.87;
const BREATH = [[0, 0, '#B4A6A1'], [1, 0, '#CFC3B9'], [1, 1, '#8C8188'], [2, 0, '#CFC3B9']];

export default {
  label: 'Paw down',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { armL, armR } = p;
    const { shape: original, target, view, face } = me;
    const shape = { ...original };
    const beckon = Math.min(1, Math.max(0.25, me.x / me.s - 9));
    let breath = 0;
    const sigh = { kind: 'sigh', owner: me, drawFront(now) {
      if (!breath || breath >= 1) return;
      const s = me.s, from = pointOf(me, [10, 6]);
      env.ctx.save();
      env.ctx.globalAlpha *= 0.8 * Math.sin(Math.PI * breath);
      blit(BREATH, Math.min(env.W - 3 * s, from.x + Math.round(3 * breath) * s), from.y - Math.round(2 * breath) * s, s, now, null);
      env.ctx.restore();
    } };
    props.add(sigh);
    try {
      setShape(me, 'normal', 'front');
      await wait(600, g);
      await animate(1600, g, t => paw(me, lerp(curl(0), LAP, easeInOut(t))));
      // The coin paw props it up while it takes a breath.
      await animate(4000, g, t => {
        paw(me, LAP + 0.14 * Math.sin(Math.PI * t) ** 2);
        breath = Math.max(0, Math.min(1, (t - 0.32) * 2));
      });
      await wait(700, g);
      // The hinge starts up on its own.
      await animate(1800, g, t => paw(me, lerp(LAP, curl(0), easeInOut(t))));
      await animate(1800, g, t => paw(me, curl(beckon * Math.sin(Math.PI * t) ** 2)));
      setShape(me, 'normal', view, face);
      await wait(500, g);
    } finally {
      Object.assign(p, { armL, armR });
      props.delete(sigh);
      Object.assign(me, { shape, target, view, face });
    }
  },
};
