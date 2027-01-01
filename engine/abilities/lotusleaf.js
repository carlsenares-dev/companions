// The bead on top rolls to the middle. Not a drop out of his dish.
import { animate, clamp } from '../core.js';
import { handPoint } from '../companion.js';
import { blit, linePx, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

const leaf = sprite(`
.....LLLLLLLLLLLLLLL
..LLLGGLGGGGLGGGLGGGLLL
.LGGGGGGLGGGLGGLGGGGGGGL
GGGGGGGGGLLLLLLGGGGGGGGGG
gGGGGLLLLGGGLGGLGGGGGGGGg
.gggGGGGGGGLGGGGLL...ggg
....ggggggggggggggg
`, { L: '#A8D968', G: '#58AF58', g: '#277655' }, -12, -3);

export default {
  label: 'Lotus leaf',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let wide, dew;
    const lotus = { owner: me, kind: 'lotus', drawFront(now) {
      const s = me.s, h = handPoint(me, 'R');
      const y = Math.round((me.y - h.y) / s + me.rig.hatTop) - 6;
      const x = Math.round((me.x - h.x) / s);
      const px = linePx(0, 0, 0, y + 3, '#277655');
      px.push(...linePx(0, y + 3, x, y, '#58AF58'));
      for (const [c, r, color] of leaf) {
        const fold = Math.round(Math.abs(c) * (1 - wide) / 2);
        px.push([x + Math.round(c * wide), y + r - fold, color]);
      }
      if (wide > 0.9) px.push([x + dew, y - 5, '@1'], [x + dew, y - 4, '@w'], [x + dew + 1, y - 4, '@w']);
      blit(px, h.x - s / 2, h.y - s / 2, s, now, me.look);
    } };
    function unfold(t) {
      props.add(lotus);
      p.armR = 1.65; p.armL = 1.35;
      wide = t; dew = -6;
    }
    return letDown(spot, g, from, {
      opens: 490, sink: 16,
      leave: g => animate(490, g, unfold),
      frame({ t, open }) {
        if (!open) return;
        unfold(open);
        dew = Math.round(-6 * Math.cos(t / 250) * clamp(1 - t / 2600, 0, 1));
        p.eyes = dew ? 'up' : 'down';
      },
      async lands(g) {
        if (!wide) return;
        p.variant = 'smile';
        await animate(480, g, t => { unfold(1 - t); dew = 0; lotus.alpha = Math.min(1, (1 - t) * 4); });
      },
      clean: () => props.delete(lotus),
    });
  },
};
