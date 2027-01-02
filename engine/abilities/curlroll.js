// Rolling off curled up, like a hedgehog: it tucks into its ball of spines (curlball.js), rocks back
// once to get going and rolls away, along its surface or bouncing over in an arc to somewhere else
// (ballroll.js), a brown bristly ball tumbling along, not a blur. There it rocks to a stop, peeks
// out and unrolls; now and then a leaf it rolled over is stuck on its spines (its "leaf" form), or
// it's a little dizzy.

import { lerp, chance, wait, animate, easeInOut } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { ballOf, rollTo, spin, dizzy } from './ballroll.js';
import { groundLift } from './roll.js';
import { curlUp, uncurl, ballRadius } from './curlball.js';

// The ball rolling: the whole of it turns, resting on its lowest spine.
export const curledBall = me => ballOf(me, ballRadius(me), b => { me.rot = b.angle; me.jump += groundLift(me, b.angle) * me.s; });

// It rocks to a stop the right way up (the nearest whole turn), rocking `rock` radians first.
export async function settle(g, ball, rock = 0.25, ms = 420) {
  const a0 = ball.angle, a1 = Math.round(a0 / (2 * Math.PI)) * 2 * Math.PI;
  await animate(ms, g, t => { ball.angle = lerp(a0, a1, easeInOut(t)) + ball.dir * rock * Math.sin(t * 2 * Math.PI) * (1 - t); spin(ball, 0); });
}

export default {
  label: 'Rolls',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face;
    await curlUp(g, dir);
    const ball = curledBall(me);
    me.rotAround = 'center';
    try {
      // A rock back, and off it goes.
      await animate(380, g, t => { ball.angle = -dir * 0.45 * Math.sin(Math.PI * t); spin(ball, 0); });
      ball.angle = 0;
      await rollTo(spot, g, from, ball);
      await settle(g, ball);
    } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    const leaf = chance(0.25);
    if (leaf) me.pose.form = 'leaf';                     // (shown as it unrolls)
    await uncurl(g);
    if (!leaf && chance(0.3)) await dizzy(g, 800);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
