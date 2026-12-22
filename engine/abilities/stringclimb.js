// Up and across on its string (Yoyo). Up: it throws its finger loop to where it's going, the loop
// catches, and it climbs its own string, winding it up faster and faster until it pops up over the
// edge. Across (or down over a gap) the loop catches in the air above the middle of the way, and it
// swings over on it, turning all the while, winding itself up a little so it clears what's below.

import { clamp, lerp, animate, wait, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { hopTo } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, spinBy, upright, rewound } from './yoyostring.js';

const CLIMB = 62, SWING = 80;    // its pixels per second on average
const DUST = ['#E9E2D8', '#D8CFC2'];

export default {
  label: 'Climbs and swings on its string',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot), str = null;
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < 12 * s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    const up = end.y < me.y - 12 * s, dir = Math.sign(end.x - me.x) || 1, x0 = me.x, y0 = me.y;
    const live = () => (end = spotPoint(me, spot) || end);
    const high = Math.min(y0, end.y) - clamp(Math.abs(end.x - x0) / s * 0.4, 26, 44) * s;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      pulse(me, 'squash');
      await wait(180, g);
      str = stringProp(me, up ? () => live() : () => ({ x: (x0 + live().x) / 2, y: high }));
      str.reach = 0;
      unwind(me);
      pulse(me, 'stretch');
      await throwLoop(g, str, 320);
      fx.star(str.hold().x, str.hold().y, 300);
      p.eyes = 'center';
      await wait(120, g);
      const far = Math.hypot(end.x - x0, end.y - y0);
      let last = { x: x0, y: y0 };
      const turn = () => { spinBy(me, dir * Math.hypot(me.x - last.x, me.y - last.y)); last = { x: me.x, y: me.y }; };
      if (up) {
        // It winds itself up the string, slow at first, and shoots up over the edge.
        await animate(clamp(far / (CLIMB * s), 0.6, 2) * 1000, g, t => {
          live();
          const k = t ** 1.6;
          me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
          str.reach = t > 0.92 ? (1 - t) / 0.08 : 1;
          turn();
        });
        props.delete(str);
        await animate(420, g, t => { live(); me.x = end.x; me.y = end.y; me.jump = 4 * 8 * s * t * (1 - t); me.rot += dir * 0.22 * (1 - t); });
      } else {
        await animate(clamp(far / (SWING * s), 0.7, 2) * 1000, g, t => {
          live();
          const k = easeInOut(t);
          me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k) - 7 * s * Math.sin(Math.PI * k);
          turn();
        });
        await windIn(g, str);
        props.delete(str);
      }
      me.jump = 0; me.x = end.x; me.y = end.y;
      fx.burst(me.x, me.y, s, DUST, 6, 6, 0, 300);
      pulse(me, 'squash');
      await upright(g, dir);
      await wait(120, g);
    } finally {
      if (str) props.delete(str);
      me.jump = 0; p.eyes = 'center';
      rewound(me);
    }
  },
};
