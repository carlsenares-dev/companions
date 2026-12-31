// The last of the loch curls over the lip and follows her down.
import { animate, clamp, lerp } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { apart, together, lochProp, plop } from './lochparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Loch falls',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    let lip, pool, top, tail = 0, left = 0;
    const falls = { owner: me, kind: 'waterfall', draw(now) {
      const s = me.s, px = [], high = Math.round((me.y - top.y) / s);
      const back = clamp((top.x - me.x) / s, -15, 15);
      for (let c = -5; c <= 5; c++) {
        const flow = Math.floor(now / 23) + c * c * 3;
        const end = Math.min(7, Math.floor(left), 4 + Math.round(3 * Math.sin(flow * 0.3)));
        for (let r = end - 1; r >= -high + tail + (tail ? flow % 6 : 0); r--) {
          const u = clamp(-r / (high || 1), 0, 1);
          const x = c + Math.round(back * u * u + Math.sign(c) * Math.max(0, r / 3));
          const foam = r === end - 1 || (flow - r) % 17 < 2;
          px.push([x, r, foam ? '@F' : c === -5 ? '@D' : c % 3 ? '@A' : '@H']);
        }
      }
      blit(px, me.x - s / 2, me.y, s, now, me.look);
    } };
    return letDown(spot, g, from, {
      sink: 39, opens: 200,
      leave(g) {
        lip = lochProp(me, { x: me.x, y: me.y, pace: 3 });
        lip.draw = lip.drawFront;
        delete lip.drawFront;
        return animate(260, g, t => { lip.fore = 7 + 7 * t; });
      },
      frame(frame) {
        top ??= lip ?? { x: me.x, y: me.y };
        props.add(falls);
        pool ??= apart(me, { pace: 4, fore: 10, back: 10 });
        const high = (me.y - top.y) / me.s;
        left = frame.left;
        tail = Math.max(0, Math.round(high - 34));
        if (lip) lip.w = clamp((32 - high) / 18, 0, 1);
        pool.things.forEach((h, i) => { h.up = 0.8 + 0.32 * Math.sin(frame.t / 105 + i * 2); });
        me.pose.eyes = left < 12 ? 'wide' : 'down';
      },
      async lands(g) {
        plop(me, 8); plop(me, -8);
        const start = tail;
        await animate(540, g, t => {
          tail = start + Math.round(40 * t);
          if (lip) lip.w = Math.min(lip.w, 1 - t);
          pool.fore = pool.back = lerp(10, 7, t) + 5 * Math.sin(t * Math.PI);
          me.sink = 0.25 * Math.sin(t * Math.PI);
        });
      },
      clean() { props.delete(lip); props.delete(falls); together(me, pool); },
    });
  },
};
