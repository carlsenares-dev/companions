import { animate, easeInOut, wait } from '../core.js';
import { standHere } from '../companion.js';
import { props } from '../stage.js';
import { editor } from './coding.js';

export default {
  label: 'Folds code',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes } = p;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me;
    const ed = editor(me, { compact: true });
    try {
      p.eyes = 'up';
      await animate(1200, g, t => { ed.open = easeInOut(t); });
      await wait(600, g);
      for (let row = 0; row < 3; row++) {
        await animate(950, g, t => { ed.fold = row + easeInOut(t); });
        await wait(350, g);
      }
      p.eyes = 'sleep';
      me.target = { ...target, bh: target.bh - 1 };
      await wait(3100, g);
      await animate(1350, g, t => { ed.open = 1 - easeInOut(t); });
    } finally {
      props.delete(ed);
      p.eyes = eyes;
      me.target = target;
    }
  },
};
