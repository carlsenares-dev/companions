// The wind gets under the hem. She keeps the basket level.
import { animate, easeOut } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

export default {
  label: 'Billowing cloak',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let air, breeze = 0;
    const cloak = { owner: me, kind: 'cloak', draw(now) {
      if (!me.rig) return;
      const s = me.s, neck = pointOf(me, [6, 11]), px = [];
      const high = Math.round(((neck.y - me.y) / s - me.rig.hatTop + 4) * air);
      for (let r = -high; r <= 2; r++) {
        const u = (r + high) / (high + 2);
        const w = Math.round(3 + 10 * air * Math.sin(Math.PI * u) ** 0.6);
        const lean = Math.round((1 - u) * (8 + breeze) * air);
        for (let x = -w; x <= w; x++) {
          const fold = (x + w) / (2 * w);
          const shade = x + lean < 5 || fold > 0.88 || Math.abs(fold - 0.72) < 0.07 || fold < 0.08;
          px.push([x + lean, r, r === -high || fold < 0.4 && !shade ? '@L' : shade ? '@r' : '@R']);
        }
      }
      blit(px, neck.x - s / 2, neck.y - s / 2, s, now, me.look);
    } };
    function fill(u) {
      props.add(cloak);
      air = u;
      p.armR = 1.8 * u;
      p.armL = 1.25 + 0.1 * breeze;
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 20, sway: [6, 2000],
      leave: g => animate(280, g, t => fill(t * 0.3)),
      frame({ open, fell, t, swing }) {
        if (!open) return;
        breeze = swing * 4;
        fill(fell ? easeOut(open) : 0.3 + 0.7 * easeOut(Math.min(1, t / 400)));
        p.legs = 'walk'; p.stride = t / 90;
        p.eyes = swing < -0.5 ? 'left' : 'down';
      },
      async lands(g) {
        if (!air) return;
        p.eyes = 'left';
        await animate(480, g, t => { fill(1 - t * t); p.armL += 0.7 * Math.sin(t * Math.PI); });
      },
      clean: () => props.delete(cloak),
    });
  },
};
