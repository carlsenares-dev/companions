// Somersaulting away, as young pandas do: side-on it ducks its head, tucks up into a ball (its
// design's side look "ball") and rolls head over heels to the spot, along its surface or bouncing over
// in an arc (ballroll.js), black and white turning over and over. There it rocks to a stop, sits up a
// little dizzy and carries on.

import { wait, animate, chance } from '../core.js';
import { setShape, snapShape, spotPoint, pulse } from '../companion.js';
import { ballOf, rollTo, dizzy } from './ballroll.js';
import { groundLift } from './roll.js';
import { settle } from './curlroll.js';

export default {
  label: 'Rolls',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, end = spotPoint(me, spot), art = me.design.body.side.variants.ball.art;
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    // Head down, tail up, and it's a ball.
    me.rotAround = 'feet';
    await animate(200, g, t => { me.rot = dir * 0.4 * t * t; });
    me.rot = 0;
    Object.assign(p, { variant: 'ball', legs: 'none', armL: 'none', armR: 'none' });
    me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir };
    snapShape(me);
    me.rotAround = 'center';
    const ball = ballOf(me, art.length / 2, b => { me.rot = b.angle; me.jump += groundLift(me, b.angle) * me.s; });
    try {
      await rollTo(spot, g, from, ball);
      await settle(g, ball);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
    }
    // Up it sits.
    setShape(me, 'normal', 'front');
    snapShape(me);
    pulse(me, 'squash');
    if (chance(0.5)) await dizzy(g, 900);
    await wait(180, g);
  },
};
