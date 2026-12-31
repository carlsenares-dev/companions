// Its tick goes into each empty tile. The last one is its own.
import { env, lerp, wait } from '../core.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { inkOf, yes } from './notaparts.js';
import { TICK } from './notawalk.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Ticks the tiles',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, tick = sprite(TICK, { '#': inkOf(me, 'G') });
    let checked, dx, dy;
    const tile = { owner: me, kind: 'tile', draw(now) {
      const ctx = env.ctx, s = me.s;
      const x = Math.round(me.x + (Math.round(dx) - 9) * s), y = Math.round(me.y + Math.round(dy) * s);
      ctx.fillStyle = inkOf(me, 'B'); ctx.fillRect(x, y, 18 * s, 9 * s);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + s, y + s, 16 * s, 7 * s);
      ctx.fillStyle = inkOf(me, 'C'); ctx.fillRect(x + 9 * s, y + 3 * s, 6 * s, s);
      ctx.fillRect(x + 9 * s, y + 5 * s, 4 * s, s);
      if (checked) blit(tick, x + 2 * s, y + 2 * s, s, now, null);
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        const n = height > 40 ? 4 : 2;
        p.variant = 'empty';
        const side = i => i && i < n ? (i % 2 ? 6 : -6) : 0;
        return steps(height, n, 0.73, (i, t) => {
          const u = i ? Math.max(0, (t - 0.44) / 0.56) : t;
          checked = i && !u;
          dx = (side(i + 1) - side(i)) * (checked ? 0 : 1 - u);
          dy = checked ? 0 : (1 - u) * 13;
          if (checked || i < n - 1) props.add(tile);
          else props.delete(tile);
          p.legs = u ? 'walk' : 'stand'; p.stride = u * Math.PI * 2;
          return { drop: u * u, offset: lerp(side(i), side(i + 1), u), across: (i + u) / n };
        });
      },
      frame() { p.eyes = 'down'; },
      async lands(g) { await yes(g); await wait(230, g); },
      clean: () => props.delete(tile),
    });
  },
};
