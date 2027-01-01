// Four leaves unfold in turn. He clicks his heels under the last one.
import { animate, clamp } from '../core.js';
import { handPoint } from '../companion.js';
import { blit, linePx, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

const leaf = sprite(`
...LLL
..LLGGG.LL
..LGGGGGGGD
..GGLGGGGGD
..GGGLGGGD
.GGGDDDDD
.GDD
`, { L: '#7BDD60', G: '#33B450', D: '#187C43' });

export default {
  label: 'Lucky lift',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let grow, glint;
    const clover = { owner: me, kind: 'clover', drawFront(now) {
      const s = me.s, h = handPoint(me, 'R'), rise = Math.min(1, grow * 2);
      const high = Math.round(((h.y - me.y) / s - me.rig.hatTop + 9) * rise);
      const bend = Math.round((h.x - me.x) / s * rise);
      const px = linePx(0, 0, 0, Math.min(0, 6 - high), '#187C43');
      px.push(...linePx(0, Math.min(0, 6 - high), -bend, -high, '#33B450'));
      for (let i = 0; i < 4; i++) {
        const f = clamp(grow * 4 - i * 0.65, 0, 1);
        if (!f) continue;
        for (const [x, y, color] of leaf) px.push([
          -bend + Math.round((i < 2 ? 1 : -1) * x * f),
          -high + Math.round((i % 2 ? 1 : -1) * (7 - y) * f), color]);
      }
      px.push([-bend, -high, '@Y']);
      if (glint) for (const d of [-1, 1]) px.push([d - bend, -high, '@Y'], [-bend, d - high, '@W']);
      blit(px, h.x - s / 2, h.y - s / 2, s, now, me.look);
    } };
    function lift(u) {
      props.add(clover);
      grow = u;
      Object.assign(p, { grip: 'none', armR: 1 + u, eyes: 'up' });
    }
    return letDown(spot, g, from, {
      opens: 520, sway: [5, 1350], tilt: 0.12,
      leave: g => animate(580, g, lift),
      frame({ t, open }) {
        if (!open) return;
        lift(open);
        glint = t % 660 < 160;
        p.legs = glint ? 'stand' : 'spread';
        p.variant = 'cheer';
      },
      async lands(g) {
        if (grow) await animate(440, g, t => lift(1 - t));
      },
      clean: () => props.delete(clover),
    });
  },
};
