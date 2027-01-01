import { animate } from '../core.js';
import { trio, homeDx } from './rgbbars.js';
import { letDown } from './letdown.js';

export default {
  label: 'Three speeds',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, veil = me.veil;
    let lights;
    return letDown(spot, g, from, {
      sink: 26, opens: 240,
      frame({ t, open, left }) {
        if (!open) return;
        if (!lights) {
          lights = trio(me);
          // Green carries the hat. Keep its feet visible to the landing check.
          me.alpha = lights.alpha;
          me.veil = rig => [{ px: rig.px.filter(([, y]) => y < rig.top) }];
        }
        const lead = Math.min(6, t / 320) * open;
        for (const b of lights.bars) {
          const ahead = [2, 0, 1][b.i] * lead;
          b.up = -Math.min(left, ahead);
          b.dx = homeDx(me, b.i) + (b.i - 1) * Math.min(3, lead, left / 4);
          b.eyes = left > ahead ? 'down' : 'up';
          b.glow = ahead / 12;
        }
      },
      async lands(g) {
        if (!lights) return;
        await animate(470, g, t => {
          const white = Math.sin(t * Math.PI) ** 2;
          for (const b of lights.bars) {
            b.eyes = 'shut';
            b.glow = white;
            b.alpha = 1 - white;
          }
          lights.pixel = { a: white };
        });
      },
      clean() { lights?.end(); me.veil = veil; },
    });
  },
};
