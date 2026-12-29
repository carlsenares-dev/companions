// Rolling off like a pumpkin (the Jack-o'-lantern): it tucks in its vine arms, rocks back once and
// rolls away, its whole round self turning, bumping over its own stem as it comes round (a pumpkin
// isn't a perfect ball), along its surface or bouncing over in an arc to somewhere else
// (ballroll.js). There it rocks to a stop the right way up, its vines come back out, and now and
// then it's a little dizzy.

import { wait, animate, chance } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { ballOf, rollTo, spin, dizzy } from './ballroll.js';
import { groundLift } from './roll.js';
import { settle } from './curlroll.js';

const R = 6;                     // its radius as it rolls, its pixels

// It rolls: the whole of it turns around its middle, resting on whatever is lowest (its stem, as
// that comes round). (For its attack too: seedspit.js.)
export const pumpkinBall = me => ballOf(me, R, b => { me.rot = b.angle; me.jump += groundLift(me, b.angle) * me.s; });

// Vines in, a rock back the other way, and it's rolling: the ball. Undo with unroll.
export async function tuckIn(g, dir) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { armL: 'none', armR: 'none', eyes: 'wide' });
  await wait(220, g);
  const ball = pumpkinBall(me);
  ball.dir = dir;
  me.rotAround = 'center';
  await animate(360, g, t => { ball.angle = -dir * 0.4 * Math.sin(Math.PI * t); spin(ball, 0); });
  ball.angle = 0;
  return ball;
}

export function unroll(me) {
  me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

export default {
  label: 'Rolls',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      const ball = await tuckIn(g, dir);
      await rollTo(spot, g, from, ball);
      await settle(g, ball);
    } finally { unroll(me); }
    if (chance(0.3)) await dizzy(g, 800);
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
