import { clamp, env, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { footholds } from './alwayssideways.js';
import { letDown } from './letdown.js';

export default {
  label: 'Side steps',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let ground, right, step = -1;
    return letDown(spot, g, from, {
      flight({ height }) {
        ground = footholds(me, true);
        const duration = clamp(height / 24, 1.5, 4), wide = Math.min(34, duration * 9);
        const x = me.x, goal = spotPoint(me, spot)?.x ?? x;
        return { duration, at(t) {
          const u = Math.min(1, t / duration), a = u * 2 * Math.PI;
          right = Math.cos(a) > 0;
          const space = (u < 0.5 ? env.W - Math.max(x, goal) : Math.min(x, goal)) / me.s - 14;
          const offset = Math.sin(a) * Math.max(0, Math.min(space, wide));
          return { down: height * (t / duration - 0.06 * Math.sin(2 * a)), open: 1, offset };
        } };
      },
      frame({ t }) {
        p.armR = right ? Math.PI / 2 : Math.PI;
        p.armL = right ? Math.PI : Math.PI / 2;
        p.eyes = right ? 'right' : 'left';
        const beat = Math.floor(t / 85);
        if (beat === step) return;
        step = beat;
        p.legs = step % 2 ? 'walkA' : 'walkB';
        ground.marks.push({ x: me.x + (step % 2 ? 5 : -5) * me.s, y: me.y, rot: 0, s: me.s, at: clockNow() });
      },
      async lands(g) {
        p.eyes = 'down';
        await wait(240, g);
        p.eyes = 'center';
        await wait(190, g);
      },
      clean: () => props.delete(ground),
    });
  },
};
