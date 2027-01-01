// The columns share a baseline. The workbook skids over each lip.
import { animate, clamp, env } from '../core.js';
import { props } from '../stage.js';
import { column } from './excelchart.js';
import { GREEN, INK } from './excelparts.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Chart slide',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let along, base, rise = 0;
    const chart = { owner: me, kind: 'columns', draw() {
      const ctx = env.ctx, s = me.s, left = Math.round(me.x - along * s), y = Math.round(me.y + base * s);
      const box = (x, r, w, h, ink) => {
        ctx.fillStyle = ink;
        ctx.fillRect(left + x * s, y + r * s, w * s, h * s);
      };
      box(-5, 0, 37, 1, INK);
      for (let i = 0; i < 4; i++) {
        const h = Math.round((12 - i * 3) * rise);
        column(box, i * 9, 0, h);
        if (h) box(i * 9 - 3, -h, 7, 1, GREEN);
      }
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        props.add(chart);
        return steps(height, 4, 0.62, (i, t) => {
          const u = Math.max(0, (t - 0.55) / 0.45);
          along = 9 * (i + t);
          rise = Math.min(1, along / 4);
          base = Math.round((4 - i - u) * 3);
          const drop = height > 12 ? t + (u - t) * 12 / height : u;
          return { drop, offset: -9 * Math.sin(Math.PI * (i + t) / 4), rot: 0.19 * u - 0.14 };
        });
      },
      frame() { p.armL = 'up'; p.armR = 'hold'; p.eyes = 'right'; },
      async lands(g) {
        p.eyes = 'left';
        await animate(370, g, t => { rise = 1 - t; });
      },
      clean: () => props.delete(chart),
    });
  },
};
