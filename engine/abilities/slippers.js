// Turning in (Lodger): it goes inside, shuts the door with its big claw, and out come its slippers,
// two pairs of them, set down neatly in a row by the door. Its home breathes slowly up and down, and
// in the cottage the light goes out. In the morning the slippers hop back in, one after the other.

import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { castleLeft } from '../world.js';
import * as fx from '../particles.js';
import { HOME_H, homeOf, goIn, comeOut, swap } from './homes.js';

// One slipper from the side, a pompon on its toe.
const SLIPPER = sprite(`
..WW.
..BWB
bbBBB
ssss.
`, { W: '#FFFFFF', B: '#F59BB8', b: '#D06E92', s: '#8A5468' }, -2, -4);
const ROW = [9, 15, 22, 28];     // where they stand, from its middle: two pairs, its pixels

const rows = new WeakMap();
function putOut(me, side) {
  const row = ROW.map(at => ({ kind: 'slipper', redraw: 'still', owner: me, x: me.x, y: me.y, to: me.x + side * at * me.s, k: 0, draw(now) {
    if (this.k <= 0) return;
    blit(side > 0 ? SLIPPER : SLIPPER.map(([c, r, t]) => [-c, r, t]), this.x, this.y, me.s, now, null);
  } }));
  for (const o of row) props.add(o);
  rows.set(me, row);
  return row;
}
// One hops from x0 to x1, out of the door or back in.
const hop = (me, g, o, x0, x1, high) => animate(260, g, t => { o.k = 1; o.x = lerp(x0, x1, easeInOut(t)); o.y = me.y - high * me.s * 4 * t * (1 - t); });

export default {
  label: 'Goes to bed',
  sleep: {
    zeds: me => ({ x: me.x + 2 * me.s, y: me.y - (HOME_H + 2) * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, q = me.anchor?.ledge?.geom();
      await goIn(g);
      await wait(250, g);
      const hi = Math.min(q?.x2 ?? env.W, me.anchor?.ledge?.kind === 'floor' ? castleLeft() : Infinity);
      const row = putOut(me, me.x + 31 * s < hi ? 1 : -1);
      // The far one first, so nobody trips.
      for (const o of [...row].reverse()) { await hop(me, g, o, me.x, o.to, 3); await wait(70, g); }
      await wait(250, g);
      if (homeOf(me) === 'cottage') { swap(me, { Y: 'n' }); await wait(250, g); }
    },
    sleeping(me, now) {
      me.rotAround = 'feet';
      me.rot = 0.018 * Math.sin(now / 1100);
    },
    cutShort(me) {
      rows.delete(me);
      swap(me, { Y: 'Y' });                         // (the light)
    },
    async wakeUp(g) {
      const me = g.me, row = rows.get(me) || [];
      rows.delete(me);
      me.rot = 0;
      if (homeOf(me) === 'cottage') swap(me, { Y: 'Y' });
      await wait(200, g);
      for (const o of row) { if (props.has(o)) { await hop(me, g, o, o.x, me.x, 3); props.delete(o); } }
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      await comeOut(g, { peek: 800 });
    },
  },
};
