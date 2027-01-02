import { animate, easeInOut, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { cloud } from './cloud.js';
import { ownLook } from './ownlook.js';
import { tip } from './straighten.js';

const DUST = ['#DBB48B', '#C49A6C', '#A87B4F', '#8A6240'];

export default {
  label: 'Dust bath',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, legs, sit, variant } = p;
    const { target, rot, rotAround, jump } = me;
    let rise = 0, dust;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      p.sit = false;
      await wait(650, g);
      me.target = { ...me.target, leg: 1 };
      await wait(650, g);
      ownLook(me, 'brood', { view: 'front' });
      p.legs = 'none';
      dust = cloud(me, {
        w: 15, h: 4, colors: DUST, grow: 0, churn: 0,
        at: () => ({ x: me.x, y: me.y - (1 + Math.round(rise)) * me.s, s: me.s }),
      });
      p.eyes = 'closed';
      await animate(1250, g, t => { dust.grow = easeInOut(t); dust.alpha = 0.6 * t; });
      await animate(4200, g, t => {
        tip(me, 0.075 * Math.sin(4 * Math.PI * t));
        rise = 1.6 * Math.sin(2 * Math.PI * t) ** 2;
      });
      p.eyes = 'wide';
      await animate(1800, g, t => {
        const k = easeInOut(t);
        tip(me, 0.11 * Math.sin(2 * Math.PI * k));
        rise = 4 * Math.sin(Math.PI * k);
        dust.alpha = 0.6 * (1 - k);
      });
      p.eyes = 'center';
      p.legs = legs;
      p.variant = variant;
      me.target = target;
      await wait(1200, g);
    } finally {
      if (dust) props.delete(dust);
      Object.assign(p, { eyes, legs, sit, variant });
      Object.assign(me, { target, rot, rotAround, jump });
    }
  },
};
