import { animate, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { holdAt } from './weapons.js';
import { letDown } from './letdown.js';

export default {
  label: 'Case below',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let spread;
    const umbrella = { owner: me, kind: 'umbrella', drawFront(now) {
      const s = me.s, h = handPoint(me, 'L'), w = 1 + Math.round(11 * spread);
      const y = Math.round((me.y - h.y) / s + me.rig.hatTop) - 8;
      const px = linePx(0, 0, 4, y - 1, '#94633D');
      px.push([0, 1, '@g'], [-1, 2, '@G'], [-2, 2, '@G'], [-3, 1, '@g']);
      for (let x = -w; x <= w; x++) {
        const d = Math.abs(x) / w, top = Math.round(5 * d ** 2);
        for (let r = top; r <= 5 + Math.round(Math.cos(d * 4 * Math.PI)); r++) {
          const fold = Math.round(d * 4);
          px.push([x + 4, r + y, r === top ? '#696B80' : fold % 2 ? '#20202C' : '#383849']);
        }
      }
      px.push([4, y - 1, '@G']);
      blit(px, h.x - s / 2, h.y - s / 2, s, now, me.look);
    } };
    function open(u) {
      props.add(umbrella);
      spread = easeOut(u);
      p.armL = 1.8;
      p.eyes = 'down';
    }
    return letDown(spot, g, from, {
      opens: 260, sink: 23, sway: [2, 2400],
      leave: g => animate(280, g, open),
      frame({ t, open: u }) {
        if (!u) return;
        open(u);
        const scan = Math.sin(t / 230);
        holdAt(me, 1.5 + scan * 0.22, 1.7 - scan * 0.23);
      },
      async lands(g) {
        if (!spread) return;
        await animate(380, g, t => {
          open(1 - t);
          holdAt(me, 1.5 + t * 0.5, 1.7 * (1 - t));
          if (t > 0.5) p.variant = 'aha';
        });
      },
      clean: () => props.delete(umbrella),
    });
  },
};
