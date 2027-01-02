import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { BED_OF_CLOUD, dreamProp, gulp, trunkTip } from './dreamparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Dream snack',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, tip = () => trunkTip(me);
    let bed;
    function blow(open) {
      setShape(me, 'side', 'side');
      p.variant = 'inhale';
      if (!bed) {
        const at = () => {
          if (bed.k === 1) return { x: me.x, y: me.y - me.jump + me.s };
          const nose = tip(), k = easeInOut(bed.k);
          return { x: lerp(nose.x, me.x, k), y: lerp(nose.y, me.y - me.jump + me.s, k) };
        };
        bed = dreamProp(me, { at, front: false, puffs: BED_OF_CLOUD, mood: 'soft', size: 0.84 });
        bed.to = tip;
      }
      bed.k = open;
      me.jump = 8 * me.s * open;
    }
    return letDown(spot, g, from, {
      opens: 470, sink: 19, sway: [2, 2600],
      async leave(g) {
        setShape(me, 'side', 'side');
        await wait(240, g);
        await animate(470, g, blow);
      },
      frame({ open, u, left }) {
        if (!open) return;
        blow(open);
        const bites = Math.max(0, u ** 2 * 4.5 - 0.5), chew = bites % 1;
        bed.pull = (Math.floor(bites) + easeInOut(chew)) / 4;
        me.jump *= Math.min(1, left / 9, (1 - u) * 9);
        p.eyes = chew > 0.55 ? 'closed' : 'down';
        me.rotAround = 'feet';
        me.rot = me.face * 0.18 * Math.sin(chew * Math.PI);
      },
      async lands(g) {
        if (bed) await gulp(g);
      },
      clean: () => props.delete(bed),
    });
  },
};
