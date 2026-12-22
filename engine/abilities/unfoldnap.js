// Sleeping unfolded (Origami): it comes undone into a flat sheet, lies down on the ground, creases
// and all, and pulls one corner over itself, which rises and falls as it breathes. It wakes up, stands
// on its corner again and folds itself into something new for the day.

import { wait, pick } from '../core.js';
import { setShape } from '../companion.js';
import { SHAPES, shapeOf, unfold, foldUp, bits } from './folding.js';

const BREATH = 1800;             // ms in, and the same out

export default {
  label: 'Sleeps unfolded',
  sleep: {
    zeds: me => ({ x: me.x - (me.face || 1) * 5 * me.s, y: me.y - 8 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      setShape(me, 'normal', 'front');
      p.sit = false;
      await unfold(g, { open: true, ms: 190 });
      await wait(450, g);
      p.variant = 'lay';
      bits(me, 4, 1);
      await wait(420, g);
      p.variant = 'flat2';
      await wait(240, g);
      p.variant = 'flat';
    },
    sleeping(me, now) { me.pose.variant = Math.floor(now / BREATH) % 2 ? 'flat2' : 'flat'; },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      try {
        p.variant = 'lay';
        await wait(380, g);
        p.variant = 'sheet';
        bits(me, 5, 4);
        await wait(520, g);
        await foldUp(g, pick(SHAPES.filter(k => k !== shapeOf(me))), { open: true, ms: 130 });
      } finally { p.variant = null; }
    },
  },
};
