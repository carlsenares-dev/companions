import { wait } from '../core.js';
import { piecesOf, HOME, clatter } from './toolpieces.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Tools in order',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, { veil, alpha } = me;
    let tools;
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        tools = piecesOf(me);
        me.alpha = alpha;
        me.veil = () => [];
        tools.eyes = 'down';
        tools.variant = 'oh';
        const duration = fallTime(height, pace);
        return { duration, at(t) {
          const u = Math.min(1, t / (duration || 1)), spread = Math.sin(u * Math.PI / 2);
          tools.order.forEach((name, i) => {
            const [x, y] = HOME[name], q = tools.list[name];
            q.x = x + Math.sign(x) * (i ? spread : Math.sin(u * Math.PI)) * (i < 3 ? 3 : 7);
            q.y = y - spread * [0, 3, 7, 9, 12, 16][i];
            q.rot = name === 'bucket' ? -0.22 * spread : Math.sign(x) * u * Math.PI * (i ? 1.7 : 2);
            if (u === 1 && x) q.rot -= Math.sign(x) * 2 * Math.PI;
          });
          return { down: fallen(t, pace), open: 1 };
        } };
      },
      async lands(g) {
        await tools.move(g, HOME, { gap: 135, ms: 290, high: 1, order: tools.order.slice(1),
          land: (name, q) => clatter(me, me.x + q.x * me.s, me.y + q.y * me.s, 2) });
        tools.eyes = 'center';
        tools.variant = 'grin';
        await wait(260, g);
      },
      clean() { tools?.done(); me.alpha = alpha; me.veil = veil; },
    });
  },
};
