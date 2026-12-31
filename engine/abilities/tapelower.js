// A loop from the two slots. When the tension goes it corkscrews back in.
import { animate, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { drawTape, runReels } from './tapereels.js';
import { letDown } from './letdown.js';

export default {
  label: 'Tape unwind',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, before = me.reelTurn;
    let reels, out, curl = 0;
    const tape = { kind: 'tape', owner: me, draw(now) {
      const s = me.s, pts = [];
      for (const d of [-1, 1]) {
        const a = pointOf(me, [d < 0 ? 4 : 11, 9]);
        const x = a.x - s / 2, y = a.y - s / 2;
        const side = [[x, y]];
        for (let i = 0; i <= 36; i++) {
          const u = i / 36, phase = 13 * u + now / 65;
          const r = 4 * curl * Math.sin(Math.PI * u);
          side.push([x + d * s * (8 * Math.min(1, out * 4) + r * Math.sin(phase)),
            y * (1 - u * out) - s * r * (1 - Math.cos(phase))]);
        }
        pts.push(...(d < 0 ? side : side.reverse()));
      }
      drawTape(me, pts, now);
    } };
    function unwind(k) {
      reels ??= runReels(g, 18);
      props.add(tape);
      out = k; curl = Math.sin(Math.PI * k);
      me.pose.eyes = k < 1 ? 'up' : 'down';
    }
    return letDown(spot, g, from, {
      sink: 32, opens: 400,
      async leave(g) { await animate(480, g, unwind); },
      frame({ open }) { if (open) unwind(open); },
      async lands(g) {
        if (!reels) return;
        reels.rate = -23;
        await animate(780, g, t => {
          out = (1 - t) ** 2; curl = Math.sin(t * Math.PI);
          me.pose.eyes = t < 0.6 ? 'wide' : 'closed';
        });
        props.delete(tape);
        reels.stop();
        await wait(120, g);
      },
      clean() { reels?.stop(); me.reelTurn = before; props.delete(tape); },
    });
  },
};
