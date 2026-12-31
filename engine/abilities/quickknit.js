// The newest row is always on the needles. The last two stitches trail down to her forelegs.
import { animate, easeOut } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { hatPx } from './knit.js';
import { drawStrand } from './wool.js';
import { headTop } from './ontop.js';
import { letDown } from './letdown.js';

export default {
  label: 'Quick knit',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let rows = 0, click = 0, lower = 0, off = 0;
    const cap = { owner: me, kind: 'woolCap', drawFront(now) {
      const s = me.s, head = headTop(me);
      const x = head.x + Math.round(off * 10) * s;
      const y = Math.round(head.y + (-6 + 8 * lower - 5 * Math.sin(off * Math.PI)) * s);
      const px = hatPx(me, true).filter(([, r]) => r < rows - 8).map(([c, r, color]) => [c, r + 8 - rows, color]);
      for (const d of [-1, 1]) {
        if (lower === 0) drawStrand(me, [pointOf(me, [d < 0 ? 1 : 13, 5]), { x: x + d * Math.min(7, rows) * s, y }]);
        if (rows < 8 && !lower) {
          const lift = click % 2 === (d > 0 ? 1 : 0) ? 1 : 0;
          for (let k = -2; k <= 6; k++) px.push([d * k, lift - Math.floor(k / 3), k === 6 ? '#AD6041' : '#C9A97B']);
        }
      }
      blit(px, x, y, s, now, me.look);
    } };
    return letDown(spot, g, from, {
      opens: 600, sink: 17, sway: [4, 1700],
      frame({ open, t, fell }) {
        if (!open) return;
        props.add(cap);
        rows = Math.floor(8 * (fell ? open : Math.min(1, t / 540)));
        click = Math.floor(t / 65);
        p.eyes = rows < 8 ? 'up' : 'down';
      },
      async lands(g) {
        if (!props.has(cap)) return;
        await animate(310, g, t => { lower = t * t; });
        p.eyes = 'wide';
        await animate(440, g, t => { off = easeOut(t); rows = 8 - Math.floor(8 * t ** 3); });
      },
      clean: () => props.delete(cap),
    });
  },
};
