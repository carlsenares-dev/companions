// A soldier's nap: it drives its spear into the ground beside it, sets its shield down leaning
// against its other side, sits down between them with its arms folded, and the glow of its eyes
// goes out. Waking, it gets up, pulls its spear out of the ground and takes up its shield again.
//
// It needs its own spear and shield (its arms' "grip" and "gripL", see weapons.js).

import { wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { itemPx, itemProp, plantSpear, pullSpear, onSurface } from './weapons.js';

const DUST = ['#EDE7DF', '#D8CFC2'];
const SPEAR_AT = 8, SHIELD_AT = -7;   // where they go, from its middle (its pixels): its right hand's side, its left's

export default {
  label: 'Naps between its spear and shield',
  sleep: {
    // Its z's rise from the top of its helmet.
    zeds: me => ({ x: me.x + 3 * me.s, y: me.y - (me.shape.bh + me.shape.leg - 2) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;                                           // (from leaning on a wall: upright)
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // The spear: up, and down into the ground beside it.
      const shield = me.design.body.arms?.gripL, y = me.y;
      const stuck = await plantSpear(g, SPEAR_AT);
      // The shield: off its arm and down on its rim, leaning against it.
      p.armL = 'hold';
      await wait(220, g);
      p.armL = 'none';
      const at = onSurface(me, me.x + SHIELD_AT * s);
      const below = Math.max(...itemPx(me, shield).map(([, r]) => r)) + 0.5;   // from its handle to its rim
      const leaning = shield && itemProp(me, shield, { x: at, y: y - below * s, angle: 0.18 });
      fx.burst(at, y, s, DUST, 4, 4, 10, 260);
      me.napGear = { stuck, leaning };
      // It sits down between them, arms folded, and the glow of its eyes goes out.
      Object.assign(p, { armR: 'crossed', sit: false, legs: 'none' });
      me.target = { ...me.shapes.normal, leg: 0, view: 'front', face: me.face };
      await wait(240, g);
      snapShape(me);
      await wait(300, g);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      // Up onto its legs, the shield back on its arm, the spear out of the ground.
      Object.assign(p, { legs: 'stand', armR: 'side', armL: 'none' });
      setShape(me, 'normal', 'front');
      await wait(260, g);
      const { stuck, leaning } = me.napGear || {};
      if (leaning) props.delete(leaning);
      p.armL = 'side';
      await wait(200, g);
      await pullSpear(g, stuck);
      me.napGear = null;
    },
  },
};
