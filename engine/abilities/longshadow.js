// The long shadow (Dusk): for a far trip it does what shadows do in the evening, it gets long. Its
// front end, eyes and all, stretches away from it over everything in between, all the way to where
// it's going, a long band of dark behind it; there it holds on, and the far end lets go and slides
// after it.

import { wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { band, sized } from './shadowcast.js';

export default {
  label: 'Stretches out like an evening shadow',
  async travel(spot, g) {
    const me = g.me, { bw, bh } = me.shapes.normal, x0 = me.x, y0 = me.y, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const toScale = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1, dist = Math.hypot(end.x - x0, end.y - y0);
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    const ms = clamp(dist / (60 * s0), 0.8, 1.7) * 1000;
    const tail = { x: x0, y: y0, s: s0 };
    const rect = (x, y, s, w = bw - 3, h = bh - 3) => ({ x, y: y - 0.5 * s, w: w * s, h: h * s });
    const trail = { kind: 'longShadow', owner: me, draw(now) { band(me, now, rect(tail.x, tail.y, tail.s), rect(me.x, me.y, me.s), 0.62); } };
    try {
      await animate(220, g, t => sized(me, lerp(bw, bw - 5, t), bh));
      props.add(trail);
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
        me.s = k > 0.5 ? toScale : s0;
        sized(me, bw - 5, bh - 1);
      });
      await wait(240, g);
      await animate(ms * 0.6, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = end.x; me.y = end.y;
        const k = t * t;
        tail.x = lerp(x0, end.x, k); tail.y = lerp(y0, end.y, k); tail.s = k > 0.5 ? toScale : s0;
        sized(me, lerp(bw - 5, bw, k), bh);
      });
    } finally { props.delete(trail); }
    Object.assign(me, { x: end.x, y: end.y, s: toScale });
    await animate(110, g, t => sized(me, lerp(bw, bw + 4, t), lerp(bh, bh - 2, t)));
    await animate(180, g, t => sized(me, lerp(bw + 4, bw, t), lerp(bh - 2, bh, t)));
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
