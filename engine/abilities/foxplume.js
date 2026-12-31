// The tip peels away first. The hotter middle follows, still tied to the rim.
import { animate, easeInOut, lerp } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { middleOf } from './fireroll.js';
import { letDown } from './letdown.js';

export default {
  label: 'Unfurl tail',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, world = (me.look.design || me.design).body.variants.world.art;
    let out = 0;
    const plume = { kind: 'plume', owner: me, draw(now) {
      const o = middleOf(me), px = new Map(), s = me.s;
      const high = Math.max(10, Math.round((o.y - me.y) / s - (me.rig?.hatTop ?? -me.shape.bh)) + 4);
      for (let i = 0; i <= 36; i++) {
        const u = i / 36, a = u * Math.PI, f = Math.sin(now / 145 + 8 * u);
        const x = Math.round(lerp(5 * Math.sin(a), (4 + 8 * Math.min(1, u * 5)) * Math.cos(a) + 2 * f * u - 5 * u ** 4, out));
        const y = Math.round(lerp(4 * Math.cos(a), 3 - (high + 3) * Math.sin(a * 0.6) + 2 * f * u, out));
        const r = Math.round(1 + 3 * Math.sin(a) * out - u);
        for (let c = -r; c <= r; c++) for (let j = -r; j <= r; j++) {
          if (c * c + j * j > r * (r + 1)) continue;
          const heat = Math.round(5 * u - 0.36 * (c + j));
          px.set((x + c) * 128 + y + j, [x + c, y + j, '@' + 'MRoOyY'[Math.max(0, Math.min(5, heat))]]);
        }
      }
      blit([...px.values()], o.x, o.y, s, now, me.look);
    } };
    function peel(k) {
      if (k === out) return;
      props.add(plume);
      out = k;
      const col = 14 - Math.round(7 * k);
      p.patch = { col, row: 0, rows: world.map(row => row.slice(col)) };
      p.eyes = k < 0.8 ? 'right' : 'up';
    }
    return letDown(spot, g, from, {
      opens: 660, delay: 80, sink: 24, sway: [6, 1480],
      async leave(g) { await animate(640, g, t => peel(easeInOut(t))); },
      frame({ open }) { if (open) peel(open); },
      async lands(g) {
        if (out) await animate(560, g, t => peel(1 - easeInOut(t)));
      },
      clean: () => props.delete(plume),
    });
  },
};
