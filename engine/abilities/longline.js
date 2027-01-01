import { animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { ceiling } from '../world.js';
import { CELL, asLine, headOver, turnedNow } from './snakeline.js';
import { roomBeside } from './roombeside.js';

export default {
  label: 'Long line',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { pace } = p, { tint } = me;
    const here = () => me, { view, face } = me;
    const turned = turnedNow(me) !== (view === 'side' && face < 0), dir = turned ? -1 : 1;
    let line;
    try {
      await wait(650, g);
      p.pace = 0;
      const room = roomBeside(me, 17, { gap: -2, height: 9, prefer: dir });
      const vertical = !room && me.y - (ceiling() ?? 0) >= 38 * me.s;
      const side = room?.side ?? dir;
      line = asLine(me, here, null, { turned, view, face, elbows: true });
      const start = line.way.map((_, i) => line.place(i).map((v, k) => (v - (k ? me.y : me.x)) / me.s));
      const last = start.length - 1, low = start[0][1];
      const end = start.map((_, i) => {
        if (vertical) return [0.5, low - CELL * i];
        const fromHead = last - i, spacing = room ? CELL : 2;
        return [0.5 + side * (fromHead * spacing - (room ? 4 : 6)), low];
      });
      const straight = (part, tail) => {
        line.way = start.map(([x, y], i) => () => {
          const t = i === 0 ? tail : part, [a, b] = end[i];
          return [me.x + (Math.round(lerp(x, a, t) - 0.5) + 0.5) * me.s,
            me.y + (Math.round(lerp(y, b, t) + 0.5) - 0.5) * me.s];
        });
        line.headOffset = Math.round(headOver(dir) * (1 - part));
      };

      line.eyes = vertical ? 'up' : 'down';
      await animate(3900, g, t => {
        straight(easeInOut(t), 0.55 * easeInOut(clamp((t - 0.35) / 0.65, 0, 1)));
      });
      line.eyes = side > 0 ? 'right' : 'left';
      await wait(500, g);
      await animate(1250, g, t => straight(1, lerp(0.55, 1, easeInOut(t))));
      line.eyes = 'closed';
      await wait(2250, g);
      line.eyes = 'center';
      await animate(3100, g, t => {
        const part = 1 - easeInOut(t);
        straight(part, part);
      });
      line.done();
      line = null;
      me.tint = tint;
      await wait(650, g);
    } finally {
      line?.done();
      me.tint = tint;
      p.pace = pace;
    }
  },
};
