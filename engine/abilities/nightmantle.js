// The high collar opens all the way to two points. He folds it back in a bow.
import { animate, easeOut, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

export default {
  label: 'Night cloak',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let spread, bank = 0;
    const cloak = { owner: me, kind: 'mantle', draw(now) {
      const s = me.s, w = Math.round(15 * spread);
      for (const d of [-1, 1]) {
        const q = pointOf(me, [6 + d * 3, 6]), px = [];
        for (let x = 0; x < w; x++) {
          const u = x / w, fall = Math.round(bank * d * u);
          const tip = Math.round((4 + 9 * u ** 3) * spread);
          const hem = Math.round(5 - 8 * u ** 2 - 3 * Math.abs(Math.sin(u * Math.PI * 3)));
          for (let y = -tip; y <= hem; y++) {
            const lining = y > hem - 3;
            px.push([x * d, y + fall, lining ? '@L' : y <= 1 - tip ? '@c' : u < 0.4 ? '@k' : '@K']);
          }
        }
        blit(px, q.x - s / 2, q.y - s / 2, s, now, me.look);
      }
    } };
    function open(u) {
      props.add(cloak);
      spread = easeOut(u);
      p.eyes = 'center';
    }
    return letDown(spot, g, from, {
      opens: 270, sink: 34, sway: [8, 2450],
      leave: g => animate(320, g, open),
      frame({ open: u, swing, left }) {
        if (!u) return;
        open(u);
        bank = 3 * swing;
        p.eyes = left < 8 ? 'down' : swing > 0 ? 'left' : 'right';
      },
      async lands(g) {
        if (!spread) return;
        await animate(290, g, t => open(1 - t));
        p.variant = 'bow'; p.eyes = 'closed';
        await wait(340, g);
      },
      clean: () => props.delete(cloak),
    });
  },
};
