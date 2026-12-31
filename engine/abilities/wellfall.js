import { animate, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';
import { gasps } from './lateparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Time to spare',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let spread = 0, tilt = 0;
    const fan = { kind: 'fan', owner: me, drawFront(now) {
      const hand = handPoint(me, 'L'), px = [];
      for (let y = 0; y <= 9; y++) for (let x = -8; x <= 8; x++) {
        const d = Math.hypot(x, y), a = Math.atan2(x, y);
        if (d > 9 || Math.abs(a) > spread * 0.9) continue;
        const fold = Math.round(a * 4);
        px.push([x, -y, d < 3 ? '@g' : d > 8 ? '@G' : fold % 2 ? '@j' : '@P']);
      }
      drawTurned(px, hand.x, hand.y, me.s, tilt, me.look, now);
    } };
    function read(open, t) {
      props.add(fan);
      spread = easeOut(open);
      tilt = -0.94 + 0.21 * Math.sin(t / 215);
      p.armL = 1.5;
      p.armR = 1.96 + 0.28 * Math.sin(t / 420);
      p.eyes = 'right';
    }
    return letDown(spot, g, from, {
      sink: 15, sway: [3, 2800], tilt: 0.09,
      leave: g => animate(390, g, t => read(t, 0)),
      frame({ t, open }) {
        p.legs = 'spread';
        if (open) read(open, t);
      },
      async lands(g) {
        if (!props.has(fan)) return;
        p.armL = 1.5;
        await animate(240, g, t => { spread = 1 - t; });
        props.delete(fan);
        await gasps(g);
      },
      clean: () => props.delete(fan),
    });
  },
};
