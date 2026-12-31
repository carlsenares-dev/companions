// Enter. The old prompt stays on the line above, the cursor comes along.
import { env, clamp, animate } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { cursorAway, letterPx } from './commandline.js';
import { letDown, steps } from './letdown.js';

const prompt = letterPx('>').map(([x, y]) => [x, y, '@P']);

export default {
  label: 'New line',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, rows = [];
    let line = -1, index, typing;
    const history = { kind: 'prompts', owner: me, draw(now) {
      const ctx = env.ctx, s = me.s;
      for (const q of rows) {
        const x = Math.round(q.x - s * 15), y = Math.round(q.y - s * 9);
        ctx.fillStyle = me.look.color('@D', 0, 0, now); ctx.fillRect(x, y, 10 * s, 7 * s);
        ctx.fillStyle = me.look.color('@L', 0, 0, now); ctx.fillRect(x, y, s, 7 * s);
        blit(prompt, x + 2 * s, y + s, s, now, me.look);
        if (typing && q === rows.at(-1)) {
          ctx.fillStyle = me.look.color('@C', 0, 0, now); ctx.fillRect(x + 6 * s, y + 5 * s, 3 * s, s);
        }
      }
    } };
    return letDown(spot, g, from, {
      flight({ height }) {
        const n = clamp(Math.round(height / 11), 2, 9);
        props.add(history);
        return steps(height, n, 0.39, (i, t) => {
          index = i; typing = t < 0.48;
          const drop = Math.max(0, (t - 0.48) / 0.52);
          return { drop, across: (i + drop) / n };
        });
      },
      frame() {
        if (line !== index) {
          line = index;
          rows.push({ x: me.x, y: me.y });
          if (rows.length > 2) rows.shift();
        }
        cursorAway(me, typing);
        p.eyes = typing ? 'left' : 'down';
        p.armL = typing ? 'hold' : 'down';
      },
      async lands(g) {
        cursorAway(me, false);
        await animate(380, g, t => { if (rows.length > Math.round(2 * (1 - t))) rows.shift(); });
      },
      clean: () => props.delete(history),
    });
  },
};
