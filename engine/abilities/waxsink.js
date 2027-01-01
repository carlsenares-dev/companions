import { animate, clamp, easeInOut, wait } from '../core.js';
import { takeWax, giveBack, lightDown, lightUp, drifting } from './waxwork.js';
import { heaped } from './waxlift.js';
import { letDown } from './letdown.js';

export default {
  label: 'Cooling wax',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, tint = me.tint, dim = 0.48;
    let wax, light;
    function gather() {
      wax ??= takeWax(g, { aim: heaped(1), ms: 160, mouth: 'oh' });
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      async leave(g) { gather(); await wait(520, g); },
      flight({ height }) {
        gather();
        light = lightDown(me);
        const duration = clamp(height / 18 + 0.6, 1.65, 5.8);
        const high = heaped(1), low = heaped(-1);
        let cool = 0;
        wax.aim = (b, i) => (cool > [0.51, 0.65, 0.31, 0.25, 0.17][i] ? low : high)(b, i);
        return { duration, at(t) {
          cool = t / duration;
          light.level = dim * Math.min(1, cool * 1.5);
          wax.ms = duration * 50;
          wax.mouth = cool < 0.5 ? 'oh' : 'smile';
          const small = easeInOut(Math.min(1, cool * 2));
          const big = easeInOut(clamp((cool - 0.4) / 0.6, 0, 1));
          const down = height * (0.12 * cool + 0.21 * small + 0.67 * big);
          return { down, open: 1, offset: 3 * (small - big) };
        } };
      },
      frame({ t }) {
        p.legs = 'none';
        p.eyes = t < 370 ? 'up' : 'center';
      },
      async lands(g) {
        p.eyes = 'closed';
        await animate(320, g, t => { light.level = dim * (1 - t); });
        p.eyes = 'center';
        await drifting(g, wax, 520);
      },
      clean() {
        if (wax) giveBack(wax);
        if (light) lightUp(me, light);
        me.tint = tint;
      },
    });
  },
};
