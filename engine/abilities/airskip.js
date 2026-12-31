// Each skip is a little flatter. The ring keeps spreading where it touched.
import { wait } from '../core.js';
import { lightness, mixHex } from '../color.js';
import { pulse, setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { ringAt, ringColors, ringHome } from './chromeparts.js';
import { flatten, ripples } from './skipstone.js';
import { letDown, steps } from './letdown.js';

export default {
  label: 'Skips down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    const colors = ringColors(me).map(c => {
      const l = lightness(c);
      return l > 0.84 ? mixHex(c, 0.67) : l < 0.4 ? mixHex(c, 1.34) : c;
    });
    let water, skips = 0, touched = 0;
    function tuck() {
      p.armL = p.armR = p.legs = 'none';
      flatten(me);
    }
    return letDown(spot, g, from, {
      async leave(g) { tuck(); await wait(160, g); },
      flight({ height }) {
        water = ripples(me);
        const count = height > 48 ? 4 : height > 15 ? 3 : 1;
        return steps(height, count, height > 95 ? 0.67 : 0.47, (i, t) => {
          skips = i;
          const arc = i ? (2 - i * 0.25) * t * (1 - t) : 0;
          return { drop: t * t - arc, rot: me.face * (t - 0.55) * 0.38,
            offset: me.face * 9 * Math.sin(Math.PI * (i + t) * 2 / count) };
        });
      },
      frame({ t }) {
        tuck();
        me.rotAround = 'center';
        p.eyes = 'down';
        ringAt(me, me.face * t / 360);
        if (skips > touched) {
          water.touch(me.x, me.y, me.s, colors[touched], 16 - 2 * touched);
          touched = skips;
        }
      },
      async lands(g) {
        water.touch(me.x, me.y, me.s, colors[3], 12);
        ringHome(me);
        setShape(me, 'normal');
        pulse(me, 'stretch');
        await wait(390, g);
      },
      clean() { props.delete(water); setShape(me, 'normal'); snapShape(me); },
    });
  },
};
