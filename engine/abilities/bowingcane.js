// The last tuft catches her feet. The cane bows, then snaps upright as she hops clear.
import { animate, easeOut, clamp } from '../core.js';
import { spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { caneProp, shed } from './bamboobend.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Bamboo bow',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let cane, bend, side, base;
    function root() {
      const q = spotPoint(me, spot);
      if (q) base = { x: q.x + side * 19 * me.s, y: q.y };
    }
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        side = Math.sign(me.x - spotPoint(me, spot).x) || -me.face;
        const drop = Math.min(height / 3, 10), catchAt = fallTime(drop, pace);
        cane = caneProp(me, () => base, Math.max(20, height - drop), () => me);
        cane.low = true;
        const bow = clamp(height / 52, 1, 3);
        return { duration: catchAt + bow, at(t) {
          const u = clamp((t - catchAt) / bow, 0, 1);
          bend = Math.sin(u * Math.PI / 2);
          // Keep moving if the landing is lower by the time the cane is bent.
          const down = t < catchAt ? fallen(t, pace) : drop + (height - drop) * bend ** 2 + 32 * Math.max(0, t - catchAt - bow);
          return { down, open: Math.min(1, t / (catchAt || 1)), rot: -side * 0.23 * Math.sin(u * Math.PI) };
        } };
      },
      frame({ open }) {
        root();
        me.rotAround = 'feet';
        cane.s = me.s; cane.tip = me; cane.grown = easeOut(open); cane.bend = bend;
        p.eyes = bend > 0.55 ? 'wide' : 'down';
        p.armL = p.armR = 0.5 + bend * 2;
      },
      async lands(g) {
        cane.tip = null;
        shed(me.x, me.y - 2 * me.s, me.s);
        p.eyes = 'up';
        await animate(760, g, t => {
          root();
          me.jump = 3 * me.s * Math.sin(Math.PI * Math.min(1, t * 2));
          cane.bend = Math.cos(12 * t) * (1 - t) ** 3;
          cane.grown = Math.min(1, (1 - t) * 2.5);
        });
      },
      clean: () => props.delete(cane),
    });
  },
};
