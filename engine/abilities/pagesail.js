// The paper slides up through the clip. Two loops catch the bottom corners.
import { animate, easeOut } from '../core.js';
import { pointOf } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { sheetPx } from './loosesheets.js';
import { raiseBrows } from './brows.js';
import { letDown } from './letdown.js';

export default {
  label: 'Loose sheet',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let slide, wind = 0;
    const sheet = { owner: me, kind: 'sheet', draw(now) {
      if (!me.rig) return;
      const s = me.s, y = Math.round(me.rig.hatTop * slide);
      const px = sheetPx(undefined, r => Math.round(wind * ((13 - r) / 13) ** 2));
      for (const d of [-1, 1]) {
        const h = pointOf(me, [d < 0 ? 1 : 7, 2]);
        const x = Math.round((h.x - me.x) / s), r = Math.round((h.y - me.y) / s) - y;
        px.push(...linePx(x, r, 5 * d, -4, '@D'), [4 * d, -4, '@W'], [4 * d, -3, '@W']);
      }
      blit(px, me.x - s / 2, me.y + y * s, s, now, me.look);
    } };
    function feed(u) {
      props.add(sheet);
      slide = easeOut(u);
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 390, sink: 17, sway: [8, 1770],
      leave: g => animate(390, g, feed),
      frame({ open, swing, t }) {
        if (!open) return;
        feed(open);
        wind = 4 * swing + 1.5 * Math.sin(t / 95);
        p.variant = Math.abs(swing) > 0.75 ? 'brows' : null;
      },
      async lands(g) {
        if (!slide) return;
        wind = 0;
        await animate(280, g, t => feed(1 - t));
        await raiseBrows(g, 240);
        await animate(210, g, t => { sheet.alpha = 1 - t; });
      },
      clean: () => props.delete(sheet),
    });
  },
};
