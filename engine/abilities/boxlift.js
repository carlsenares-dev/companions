// Click, drag a selection round itself, grab it and let go at the bottom.
import { animate, lerp } from '../core.js';
import { props } from '../stage.js';
import { asArrow, become, clearTrail, clickRing, tipOf } from './cursorshapes.js';
import { boxProp } from './marquee.js';
import { letDown } from './letdown.js';

export default {
  label: 'Selection lift',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    let box, open;
    function fit() {
      const s = me.s, top = Math.min(-22, (me.rig?.hatTop ?? 0) - 2);
      box.x0 = me.x - 11 * s; box.y0 = me.y + top * s;
      box.x = box.x0 + Math.round(22 * open) * s;
      box.y = box.y0 + Math.round((1 - top) * open) * s;
    }
    function drag(t) {
      open = t;
      if (!box) {
        const tip = tipOf(me);
        clickRing(tip.x, tip.y, me.s);
        box = boxProp(me, tip.x, tip.y, 0.75);
        box.fit = fit;
      }
      me.pose.eyes = 'down';
      if (t === 1 && !me.pose.variant) become(me, 'grab');
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 28,
      async leave(g) { await animate(390, g, drag); },
      frame({ open }) { if (open) drag(open); },
      async lands(g) {
        if (!box) return;
        asArrow(me);
        await animate(270, g, t => {
          drag(1 - t);
          box.alpha = lerp(1, 0, t * t);
        });
      },
      clean() { props.delete(box); clearTrail(me); asArrow(me); },
    });
  },
};
