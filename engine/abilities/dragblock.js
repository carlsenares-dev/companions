import { animate, easeOut, env } from '../core.js';
import { pointOf, spotPoint } from '../companion.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { handle, box, BLUE, PAPER } from './notionparts.js';
import { letDown } from './letdown.js';

const hand = sprite(`
....ww........
....wsw.......
.bBwwwwwwwwwww
.bBWWWWsssssss
.bBwwwWWWs....
.bBwwwWsss....
.bBwwwwwws....
.bBwwwsss.....
...sssss......
`, { b: '#305994', B: BLUE, w: '#C4D8EC', W: PAPER, s: '#76889E' }, -13, -2);

export default {
  label: 'Six dot drop',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let grab = 0, line = 0;
    const cursor = { kind: 'drag', owner: me, drawFront(now) {
      const ctx = env.ctx, s = me.s, q = pointOf(me, [0, 5]), end = spotPoint(me, spot);
      const x = q.x - 4 * s, y = q.y - 2 * s;
      if (end && line) box(ctx, end.x - line * s, end.y - s, 2 * line * s, s, BLUE);
      blit(hand, x - Math.round(9 * (1 - grab)) * s, y + s, s, now, null);
      handle(ctx, x, y, s, BLUE);
    } };
    function take(k) {
      props.add(cursor);
      grab = easeOut(k);
      p.eyes = 'left'; p.armL = 'hold';
    }
    return letDown(spot, g, from, {
      sink: 38, opens: 280,
      bend: u => -6 * Math.sin(Math.PI * Math.min(1, u * 1.4)),
      async leave(g) { await animate(370, g, take); },
      frame({ open, left }) {
        if (!open) return;
        take(open);
        p.legs = 'spread';
        if (open === 1) p.eyes = 'down';
        line = Math.round(11 * Math.max(0, 1 - left / 17));
      },
      async lands(g) {
        if (!grab) return;
        await animate(340, g, t => {
          line = Math.round(11 * (1 - easeOut(t)));
          grab = 1 - t * t;
        });
      },
      clean: () => props.delete(cursor),
    });
  },
};
