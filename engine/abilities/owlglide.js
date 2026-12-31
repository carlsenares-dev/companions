import { animate, wait } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { featherArt } from './owlflight.js';
import { letDown } from './letdown.js';

export default {
  label: 'Owl glide',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    let drift = 0, side = dir;
    const plume = [...featherArt(me), [1, 0, '@L'], [2, 1, '@G'], [0, 1, '@g'], [2, 2, '@g']];
    const feather = { owner: me, kind: 'feather', drawFront(now) {
      const s = me.s, x = -side * (10 + 3 * Math.sin(drift * 10));
      blit(plume, me.x + (x - 1) * s, me.y - (10 - 6 * drift) * s, s, now, me.look);
    } };
    function spread(wings) {
      setShape(me, 'side', 'side', side);
      p.armR = 'none'; p.variant = wings;
    }
    return letDown(spot, g, from, {
      bend: u => dir * 17 * Math.sin(Math.PI * u),
      async leave(g) { spread('flyup'); await wait(240, g); },
      frame({ u, dx, open, left }) {
        if (!open) return;
        if (Math.abs(dx) > 0.03 * me.s && left > 9) side = Math.sign(dx);
        spread(open < 0.6 || left < 4 ? 'flyup' : 'fly');
        p.legs = left < 6 ? 'stand' : 'none';
        me.rot = dir * 0.25 * Math.sin(2 * Math.PI * u);
        if (left < 9 && u > 0.65) {
          props.add(feather);
          drift = (9 - left) / 30;
        }
      },
      async lands(g) {
        setShape(me, 'normal');
        p.variant = null;
        if (!props.has(feather)) return;
        p.eyes = side < 0 ? 'right' : 'left';
        await animate(540, g, t => { drift = 0.3 + 0.7 * t; });
        p.variant = 'stare';
        await wait(200, g);
      },
      clean: () => props.delete(feather),
    });
  },
};
