// A link forks. The crystal takes the lit branch and draws the next one.
import { animate, clamp, easeInOut, lerp } from '../core.js';
import { props } from '../stage.js';
import { colorsOf, edge, node } from './obsidianparts.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Link to link',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, [light, mid, dark] = colorsOf(me);
    let links = [], grow, fade = 1;
    const graph = { owner: me, kind: 'graph', draw() {
      const s = me.s;
      const at = ([x, y]) => ({ x: me.x + x * s, y: me.y + (y - 6) * s });
      for (const [a, b, side] of links) {
        const to = at(b), ink = side ? mid : dark;
        const reach = side === 2 ? Math.max(0, 3 * grow - 2) : Math.min(1, grow * 1.5);
        if (!reach) continue;
        edge(at(a), to, ink, 3 * s, reach, fade);
        if (reach < 1 || fade < 0.3) continue;
        if (!side) node(at(a), dark, s, 4);
        node(to, dark, s, side ? 3 : 5);
        node(to, side ? mid : light, s, side ? 1 : 3);
      }
    } };
    return letDown(spot, g, from, {
      flight({ height, distance }) {
        props.add(graph);
        const n = clamp(Math.round(height / 16), 2, 5);
        const step = clamp(height / n, 9, 18);
        const dx = clamp(distance / n, -8, 8);
        const x = i => !i || i === n ? 0 : (i % 2 ? 10 : -10);
        return steps(height, n, 0.77, (i, t) => {
          grow = Math.min(1, t / 0.32);
          const u = easeInOut(Math.max(0, (t - 0.32) / 0.68));
          const d = Math.sign(x(i + 1) - x(i)), offset = lerp(x(i), x(i + 1), u);
          const point = j => [x(j) - offset + dx * (j - i - u), step * (j - i - u)];
          const a = point(i), b = point(i + 1);
          links = [[a, b], [a, [a[0] - d * 9, a[1] + 8], 1], [b, [b[0] + d * 7, b[1] - 6], 2]];
          p.eyes = d > 0 ? 'right' : 'left';
          return { drop: u, across: (i + u) / n, offset, rot: d * Math.sin(u * Math.PI) * 0.22 };
        });
      },
      frame() { me.rotAround = 'center'; },
      async lands(g) { await animate(310, g, t => { fade = 1 - t; }); },
      clean: () => props.delete(graph),
    });
  },
};
