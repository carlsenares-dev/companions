// An arrow that splits in three: she shoots one arrow up over the pest; at the top of its flight it
// flashes with moonlight and three silver arrows come down out of it, fanned out: the middle one
// strikes the pest, the others stick in the ground either side of it.
//
// It needs her bow and arrow (archery.js).

import { wait, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import { onSurfaceOf, groundOf } from './weapons.js';
import { takeBow, putAway, swing, aimAt, drawBow, loose, fly, arrowProp, markOf, lodge, lower } from './archery.js';
import { moonOf, flare } from './moonlight.js';

const FAN = 7;            // how far apart the three come down, her pixels

export default {
  label: 'An arrow that splits in three',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me);
    const live = new Set();
    try {
      await takeBow(g, dir);
      // Up over the pest, a little short of it.
      const top = () => { const at = markOf(mite); return { x: lerp(me.x, at.x, 0.6), y: Math.min(me.y, at.y) - clamp(Math.abs(at.x - me.x) * 0.45, 12 * s, 30 * s) }; };
      await swing(g, aimAt(me, top()), 280);
      await drawBow(g, 420);
      me.pose.armR = aimAt(me, top());
      const one = await loose(g);
      live.add(one);
      const peak = top();
      await fly(g, one, () => peak, { speed: 280 });
      // It flashes, and three come down out of it.
      props.delete(one); live.delete(one);
      flare(me, peak.x, peak.y, light, { n: 12, speed: 12, arm: 3 });
      await wait(110, g);
      const at = markOf(mite), ground = groundOf(mite);
      const three = [-1, 0, 1].map(k => {
        const a = arrowProp(me, { x: peak.x, y: peak.y, angle: dir * (Math.PI / 2 + 0.6) });
        live.add(a);
        const x = k ? onSurfaceOf(mite, at.x + k * FAN * s, 3 * s) : at.x;
        return fly(g, a, k ? () => ({ x, y: ground - s }) : () => markOf(mite), { speed: 300, lift: 3 * s }).then(() => {
          if (!k && mite.alive) { mite.hit = 1; flare(me, a.x, a.y, light, { n: 10, speed: 10, arm: 2 }); killMite(mite); }
          lodge(me, a, mite, { life: 1400 });
          live.delete(a);
        });
      });
      for (const f of three) f.catch(() => {});
      await Promise.all(three);
      await wait(380, g);
      await lower(g);
    } finally {
      for (const a of live) props.delete(a);
      putAway(me);
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
