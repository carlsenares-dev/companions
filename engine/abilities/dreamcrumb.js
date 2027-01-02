import { animate, easeInOut, env, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { dreamProp, trunkTip } from './dreamparts.js';

const PUFFS = [[0, 0, 2], [1, -2, 3], [3, -3, 3], [5, -2, 2]];

export default {
  label: 'Dream crumb',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, variant } = p, { target } = me;
    const dir = me.x < env.W / 2 ? 1 : -1;
    let crumb;
    let up = 0;
    try {
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      p.variant = 'toot';
      p.eyes = 'up';
      await wait(800, g);
      if (!me.anchor) return;
      const tip = () => trunkTip(me);
      crumb = dreamProp(me, {
        at: () => {
          const { x, y } = tip();
          return { x: x - dir * me.s, y: y - Math.round(up) * me.s };
        },
        mood: 'crumb', still: true,
        puffs: PUFFS.map(([x, y, r]) => [-dir * x, y, r]),
      });
      await animate(1500, g, t => { crumb.k = t; up = 3 * easeInOut(t); });
      crumb.to = tip;
      for (let bite = 0; bite < 3; bite++) {
        await animate(1600, g, t => {
          const k = easeInOut(t);
          up = 3 - 2 * Math.sin(Math.PI * k);
          crumb.pull = (bite + k) / 3;
        });
      }
      p.eyes = 'closed';
      await wait(1250, g);
      p.variant = variant;
      p.eyes = eyes;
      me.target = target;
      await wait(600, g);
    } finally {
      if (crumb) props.delete(crumb);
      Object.assign(p, { sit, eyes, variant });
      me.target = target;
    }
  },
};
