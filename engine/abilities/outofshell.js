import { animate, clamp, easeInOut, env, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { endsOf } from './endsof.js';
import { footing } from './footing.js';
import { homeOf, homeProp } from './homes.js';
import { tip } from './straighten.js';

export default {
  label: 'Airs tail',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, variant, form, armR } = p;
    const { target, rot, rotAround, jump } = me;
    if (!me.anchor) return;
    const stood = footing(me), bounds = endsOf(me);
    const left = (me.x - (bounds?.x1 ?? 0)) / me.s, right = ((bounds?.x2 ?? env.W) - me.x) / me.s;
    const dir = left >= right ? 1 : -1;
    const back = Math.round(clamp(Math.max(left, right) - 6, 0, 7));
    const forward = Math.round(clamp(Math.min(left, right) - 8, 0, 3));
    const home = homeOf(me);
    let shell;
    try {
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      await wait(850, g);
      if (!me.anchor) return;
      shell = homeProp(me, home, me.x, me.y);
      shell.alpha = 0;
      const settle = k => {
        const { x, y } = stood.at(), s = me.s;
        shell.x = x - dir * Math.round(back * k) * s;
        shell.y = y - Math.round(3 * (1 - k)) * s;
        shell.alpha = Math.min(1, k * 3);
        p.armR = 1.45 * Math.min(1, k * 2);
        stood.by(dir * Math.round(forward * k) * s);
        me.target = { ...me.target, leg: Math.round(2 - k) };
      };
      p.variant = 'bare';
      await animate(1950, g, t => settle(easeInOut(t)));
      p.eyes = 'closed';
      await animate(4300, g, t => {
        const lean = Math.sin(Math.PI * t) ** 2, { x, y } = stood.at();
        Object.assign(shell, { x: x - dir * back * me.s, y });   // (what it stands on may be moved meanwhile)
        tip(me, -dir * (0.03 + 0.1 * lean));
        me.jump += me.s;
        p.armR = 1.45 + 0.3 * lean;
      });
      p.eyes = 'down';
      await animate(1800, g, t => {
        const k = easeInOut(t);
        settle(1 - k);
        tip(me, -dir * 0.03 * (1 - k));
        me.jump += k < 1 ? me.s : 0;
      });
      p.variant = variant;
      me.target = target;
      await wait(700, g);
    } finally {
      if (shell) props.delete(shell);
      stood.restore();
      Object.assign(p, { sit, eyes, variant, form, armR });
      Object.assign(me, { target, rot, rotAround, jump });
    }
  },
};
