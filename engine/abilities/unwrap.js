// The striped header comes loose. One knot keeps it with the payload.
import { animate, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { ack } from './packetparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Unwrapped',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, rows = (me.look.design || me.design).body.art.slice(0, 4);
    let lift, offset = 0, check;
    const wrap = { owner: me, kind: 'wrapper', draw(now) {
      if (!me.rig) return;
      const s = me.s, h = pointOf(me, [5.5, 0]);
      const y = Math.round(((me.y - h.y) / s + me.rig.hatTop - 8) * lift);
      const x = Math.round(offset), w = Math.round(6 + 5 * lift);
      const px = linePx(0, 1, x, y, '#986343');
      for (let c = -w; c < w; c++) {
        const col = Math.floor((c + w) * 6 / w);
        const fold = Math.round(lift * (Math.abs(c) / w) ** 2 * 4);
        for (let r = 0; r < 4; r++) {
          const ink = rows[r][col];
          if (ink !== '.') px.push([x + c, y + r + fold - Math.round(lift * 3), '@' + ink]);
        }
      }
      px.push([x, y, '#824233'], [x - 1, y + 1, '#BF734C'], [x + 1, y + 1, '#BF734C']);
      blit(px, h.x, h.y - s / 2, s, now, me.look);
    } };
    function pop(u) {
      if (!props.has(wrap)) {
        props.add(wrap);
        p.swap = { h: 'L', H: 'L', w: 'B', O: 'B', o: 'B', k: 'L', K: 'B' };
      }
      lift = u;
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 240, sink: 31, sway: [3, 960],
      leave: g => animate(260, g, pop),
      frame({ open, swing }) {
        if (open) pop(open);
        offset = -5 * swing;
      },
      async lands(g) {
        if (!lift) return;
        await animate(240, g, t => { lift = 1 - t * t; });
        props.delete(wrap);
        p.swap = null;
        check = ack(me, { fade: 100, hold: 190 });
        await wait(400, g);
      },
      clean() { props.delete(wrap); props.delete(check); },
    });
  },
};
