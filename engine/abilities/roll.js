// Rolling over, like a playful puppy: side-on, it tucks in and does a forward roll along
// the ground, its whole body turning once around (a smooth rotation, rolling like a block, so
// its lowest point always touches the ground), and comes up on its feet a body length further.
// groundLift (companion.js) is for other rolls too (a lazy one rolling onto its back).

import { wait, animate, lerp, clamp, easeInOut, chance } from '../core.js';
import { setShape, groundLift } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';

export { groundLift };

export default {
  label: 'Rolls',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    if (!geo) return;
    const face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
    setShape(me, 'side', 'side', face);
    await wait(350, g);
    const x0 = me.x, x1 = clamp(x0 + face * me.shapes.side.bw * s, geo.x1 + 10 * s, geo.x2 - 10 * s);
    me.moving = true; me.rotAround = 'center';
    p.eyes = 'closed';
    try {
      await animate(1100, g, t => {
        const k = easeInOut(t), angle = face * 2 * Math.PI * k;
        me.rot = angle;
        me.x = lerp(x0, x1, k);
        me.jump = groundLift(me, angle) * s;
      });
    } finally { me.moving = false; me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    const q = base.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
    p.eyes = 'wide';
    await wait(400, g);
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(250, g);
  },
};
