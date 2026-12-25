// Kushing down to sleep, as llamas and guanacos do (Koro): it goes down on its front knees first,
// its rump still up in the air, then folds its hind legs under it and settles, legs tucked away and
// its neck upright. It dozes like that: its head sinks slowly forward, further and further... and up
// it jerks again, still asleep. Waking, it gets up the way it lay down, rump first.
//
// Its design draws it lying as the side look "kush" (legs and all) and gives its side view a "neck".

import { wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { headTop } from './ontop.js';

const KNEEL = 0.17;              // how far it tips forward on its front knees (radians)
const DROOP = 0.3;               // how far its head sinks (of a full nod)
const DOZE = 5600;               // ms from one jerk of its head to the next

// Down (lying) or up on its legs, at once.
function lying(me, on) {
  const art = me.design.body.side.variants.kush.art;
  me.pose.variant = on ? 'kush' : null;
  me.pose.legs = on ? 'none' : 'stand';
  me.target = on ? { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: me.face } : { ...me.shapes.side, view: 'side', face: me.face };
  snapShape(me);
}
// How much lower its back is lying down, its pixels.
const lower = me => me.shapes.side.bh + me.shapes.side.leg - me.design.body.side.variants.kush.art.length;

export default {
  label: 'Folds its legs and sleeps upright',
  sleep: {
    zeds: me => { const q = headTop(me); return { x: q.x + me.face * 3 * me.s, y: q.y - me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, face = me.face || 1;
      p.sit = false;                                            // up on its feet first, even on an edge
      setShape(me, 'side', 'side', face);
      await wait(320, g);
      p.eyes = 'closed';
      // Onto its front knees...
      await animate(420, g, t => { me.rot = face * KNEEL * easeInOut(t); p.nod = 0.12 * t; });
      await wait(180, g);
      // ...and down with the rest of it.
      const drop = lower(me) * me.s;
      lying(me, true);
      await animate(320, g, t => { me.rot = face * KNEEL * (1 - easeOut(t)); me.jump = drop * (1 - easeInOut(t)); p.nod = 0.12 * (1 - t); });
      me.rot = 0; me.jump = 0; p.nod = 0;
      fx.burst(me.x, me.y - me.s, me.s, ['#E9E2D8', '#D8CFC2'], 5, 5, 10, 280);
      await wait(250, g);
      me.dozeFrom = null;
    },
    // Its head sinks, and up it jerks.
    sleeping(me, now) {
      me.dozeFrom ??= now;
      const k = ((now - me.dozeFrom) % DOZE) / DOZE;
      me.pose.nod = k < 0.82 ? DROOP * easeInOut(k / 0.82) : DROOP * Math.max(0, 1 - (k - 0.82) / 0.035);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, face = me.face || 1, nod = p.nod, drop = lower(me) * me.s;
      p.eyes = 'wide';
      await animate(160, g, t => { p.nod = nod * (1 - t); });
      await wait(260, g);
      // Rump first, then up off its knees.
      lying(me, false);
      await animate(300, g, t => { me.rot = face * KNEEL * easeOut(t); me.jump = -drop * (1 - easeOut(t)); });
      me.jump = 0;
      await wait(120, g);
      await animate(320, g, t => { me.rot = face * KNEEL * (1 - easeInOut(t)); });
      me.rot = 0; p.nod = 0;
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
