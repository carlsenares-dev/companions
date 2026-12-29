// Burping up paper, like an overfull waste-paper basket: now and then it hiccups, its top opens wide and up
// comes a crumpled paper ball. The ball bounces onto the ground beside it, rolls a little, lies
// there a moment and crumples away. With no room beside it, the ball drops right back in.
//
// The crumpled paper (CRUMPLE) and paperBall() are shared by its other paper moves.

import { may, wait, animate, lerp, rand, isCurrent } from '../core.js';
import { pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

// A crumpled ball of paper, 3 pixels across, (0, 0) at its middle bottom.
const W = '#F2F2EC', w = '#BDBDB2', d = '#8E8E85';
export const CRUMPLE = [[-1, -3, w], [0, -3, W], [1, -3, w], [-2, -2, W], [-1, -2, w], [0, -2, W], [1, -2, d], [-1, -1, d], [0, -1, w], [1, -1, W]];
export const PAPER_BITS = [W, w, '#FFFFFF'];

// A paper ball prop at (x, y) of the owner's size, drawn behind the companions (so inside a
// see-through bin it shows through the glass).
export function paperBall(me, x, y, art = CRUMPLE) {
  const ball = { kind: 'crumple', owner: me, x, y, alpha: 1 };
  ball.draw = now => blit(art, ball.x, ball.y, me.s, now, null);
  return ball;
}

// Where its open top is: the middle of its drawing's top, two rows down.
export const mouthOf = me => ({ x: me.x, y: (me.bbox ? me.bbox.t : me.y - 14 * me.s) + 2 * me.s });

export default {
  label: 'Burps paper',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    const geo = me.anchor && baseOf(me.anchor).geom();
    if (!geo) return;
    const room = 14 * s, right = me.x + room < geo.x2, left = me.x - room > geo.x1;
    const side = !may(g, 'medium') ? 0 : right && left ? (Math.random() < 0.5 ? -1 : 1) : right ? 1 : left ? -1 : 0;   // 0: no room, it goes back in
    // A hiccup...
    p.eyes = 'closed'; pulse(me, 'squash');
    await wait(260, g);
    p.variant = 'open'; p.eyes = 'wide'; pulse(me, 'stretch');
    const from = mouthOf(me), ball = paperBall(me, from.x, from.y);
    props.add(ball);
    try {
      // ...and up it comes, over the rim and down beside it (or straight back in).
      const x1 = me.x + side * rand(9, 12) * s, y1 = side ? me.y : from.y;
      await animate(side ? 620 : 520, g, t => {
        ball.x = lerp(from.x, x1, t);
        ball.y = lerp(from.y, y1, t) - 4 * (side ? 9 : 6) * s * t * (1 - t);
      });
      p.variant = null;
      if (!side) { pulse(me, 'squash'); p.eyes = 'closed'; await wait(400, g); return; }
      p.eyes = side < 0 ? 'left' : 'right';
      fx.burst(ball.x, ball.y, s, PAPER_BITS, 4, 3, 0, 220);
      // A bounce and a little roll.
      const x2 = x1 + side * 4 * s;
      await animate(320, g, t => { ball.x = lerp(x1, x2, t); ball.y = y1 - 4 * 2 * s * t * (1 - t); });
      await wait(900, g);
      p.eyes = 'closed';                             // pardon me
      await wait(500, g);
      await animate(260, g, t => { ball.alpha = 1 - t; });
      fx.puff(ball.x, ball.y - s, s, W);
    } finally {
      props.delete(ball);
      if (isCurrent(g)) { if (p.variant === 'open') p.variant = null; p.eyes = 'center'; }
    }
    await wait(300, g);
  },
};
