import { wait } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { FOLDS, foldUp, unfold, refoldAs, shapeOf } from './folding.js';
import { tug } from './craneflight.js';
import { letDown } from './letdown.js';

export default {
  label: 'Sailing crane',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, was = shapeOf(me);
    const dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    const folds = [...FOLDS[was]].reverse().concat('tri', FOLDS.crane);
    return letDown(spot, g, from, {
      opens: 510, sink: 15, sway: [8, 2400], tilt: 0.21,
      async leave(g) {
        await unfold(g);
        await foldUp(g, 'crane');
        setShape(me, 'normal', 'front', dir);
        await wait(180, g);
      },
      frame({ open, left, swing }) {
        if (!open) return;
        setShape(me, 'normal', 'front', dir);
        me.rotAround = 'center';
        p.form = null;
        p.variant = open < 1 ? folds[Math.floor(open * folds.length)] :
          left < 4 || swing * dir > 0.48 ? null : 'flymid';
      },
      async lands(g) {
        if (p.form) return;
        await tug(g, dir);
        await refoldAs(g, was);
      },
    });
  },
};
