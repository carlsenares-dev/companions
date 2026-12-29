// A binky, the jump of a happy rabbit: down into a crouch, then up it springs, high, stretched out
// side-on, and twists in the air, its body kinking one way and the other as it flips round to face
// the other way, and lands; now and then it does another one straight after. Then it sits there,
// pleased with itself.

import { wait, animate, chance } from '../core.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { hopPose } from './bunnyhop.js';

const HIGH = 8;                  // how high it springs, its pixels
const DUST = ['#E9E2D8', '#D8CFC2'];

export async function binky(g, times = chance(0.35) ? 2 : 1) {
  const me = g.me, s = me.s, first = chance(0.5) ? 1 : -1;
  for (let k = 0; k < times; k++) {
    const dir = k % 2 ? -first : first;
    hopPose(me, 0, 'crouch');
    await wait(170, g);
    hopPose(me, dir, 'leap');
    me.rotAround = 'center';
    try {
      await animate(600, g, t => {
        me.jump = 4 * HIGH * s * t * (1 - t);
        if (t > 0.5 && me.face === dir) hopPose(me, -dir, 'leap');      // the twist, at the top
        me.rot = -dir * 0.4 * Math.sin(t * 2 * Math.PI);                 // kinked one way, then the other
      });
    } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    hopPose(me, 0, 'crouch');
    fx.burst(me.x, me.y, s, DUST, 4, 4, 0, 260);
    await wait(150, g);
  }
  hopPose(me, 0, 'normal');
  me.pose.eyes = 'closed';
  fx.heart(me.x, (me.bbox ? me.bbox.t : me.y - 14 * s) - s, s);
  await wait(700, g);
  me.pose.eyes = 'center';
}

export default {
  label: 'Happy jumps',
  size: 'small',
  idle: g => { standHere(g.me); return binky(g); },
};
