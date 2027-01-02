// The disc becomes its locomotive wheel: pressure builds, then it rolls and bounds over.
import { clockNow } from '../clock.js';
import { wait, animate } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { ballOf, rollTo } from './ballroll.js';
import { crank, exhaust } from './steamparts.js';

export default {
  label: 'Steam roll',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let next = 0;
    setShape(me, 'normal', 'front');
    await animate(420, g, t => { crank(me, t * 12); if (clockNow() > next) { next = clockNow() + 130; exhaust(me, 3); } });
    // Tuck the limbs into the wheel. Whole drawing rotates smoothly, never row by row.
    p.armL = p.armR = 'none'; p.legs = 'none'; p.variant = null;
    snapShape(me); me.shape.leg = 0; me.target.leg = 0;
    me.rotAround = 'center';
    const ball = ballOf(me, 7, b => {
      me.rot = b.angle;
      if (clockNow() > next) { next = clockNow() + 160; exhaust(me, 3); }
    });
    try {
      await rollTo(spot, g, from, ball);
      const a = me.rot, end = Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      await animate(260, g, t => { me.rot = a + (end - a) * t; });
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', legs: 'stand' });
      setShape(me, 'normal', 'front'); snapShape(me);
    }
    exhaust(me, 4);
    await wait(200, g);
  },
};
