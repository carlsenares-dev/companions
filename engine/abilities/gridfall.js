// The head takes the stairs. The tail has to take every corner too.
import { animate, clamp, lerp } from '../core.js';
import { asLine, corners, headOver, into, turnedNow } from './snakeline.js';
import { letDown } from './letdown.js';

export default {
  label: 'Square stairs',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, tint = me.tint;
    let line, last;
    return letDown(spot, g, from, {
      dip: 0,
      flight({ height, distance: far }) {
        const start = turnedNow(me) ? -1.5 : 2.5;
        const n = height > 36 ? 4 : 2, turns = [[start, -9.5]];
        for (let i = 0; i < n; i++) {
          const pair = 2 * Math.floor(i / 2);
          const x = far * (pair + (i % 2 || far > 0 ? 2 : 0)) / n + (i % 2 ? -14 : 14);
          for (const j of [i, i + 1]) turns.push([x, (height + 8) * j / n - 9.5]);
        }
        const path = corners(turns.map(q => () => q), 1);
        let x = 0, y = 0;
        const origin = () => ({ x: me.x - x * me.s, y: me.y - y * me.s });
        line = asLine(me, origin);
        const first = line.head;
        last = first + path.length;
        line.end = headOver(1);
        const home = into(path.at(-1), () => ({ x: far, y: height }), 1, 1);
        for (const at of [...path, ...home]) line.way.push(() => {
          const q = origin(), [c, r] = at();
          return [q.x + c * me.s, q.y + r * me.s];
        });
        const duration = Math.min(3.8, path.length * 0.095);
        return { duration, at(t) {
          const k = Math.min(path.length, t / duration * path.length), i = Math.floor(k);
          const a = i ? path[i - 1]() : turns[0], b = path[i]?.() ?? a;
          line.head = first + Math.round(k);
          line.eyes = a[0] === b[0] ? 'down' : a[0] < b[0] ? 'right' : 'left';
          const u = clamp((lerp(a[1], b[1], k - i) + 9.5) / (height + 8), 0, 1);
          x = lerp(a[0], b[0], k - i) - lerp(start, -14, k / path.length);
          y = height * u;
          return { down: y + Math.max(0, t - duration) * 55, across: k / path.length,
            offset: x - far * k / path.length, open: 1 };
        } };
      },
      async lands(g) {
        line.eyes = 'right';
        await animate(540, g, t => { line.head = Math.round(lerp(last, line.way.length - 1, t)); });
      },
      clean() { line?.done(); me.tint = tint; },
    });
  },
};
