// What works on him works on others: he hops up to the pest, pulls a fresh paper slip out of his
// sleeve and slaps it on. It stops in the middle of whatever it was doing. He waits a moment, to be
// sure, and pokes it with both stiff arms, and over it goes.
//
// In a duel the other really stands still under the slip until the poke lands.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { stiffJump, quiver, dip } from './stiffhop.js';
import { slipProp } from './paperslip.js';

const REACH = 17;                    // from his middle to the end of his hands, his pixels
const PAPER = ['#FFD84A', '#FFF3B8', '#D8322E'];

export default {
  label: 'Slaps a paper slip on it',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor);
    let slip = null;
    me.moving = true;
    try {
      turnTo(me, dir);
      await miteTo(g, mite, me.x + dir * (REACH + 6) * s, 450);
      // One hop closer, arms up...
      const x0 = me.x, q = base?.geom(), near = mite.foe ? 0 : 5 * s, x1 = q ? clamp(x0 + dir * near, q.x1 + 7 * s, q.x2 - 7 * s) : x0;
      slip = slipProp(me);
      const hold = () => { const h = pointOf(me, [15, 10]); slip.x = h.x + dir * 2 * s; slip.y = h.y; };
      hold();
      await stiffJump(g, { x: x1, y: me.y }, { over: 5, ms: 280, look: t => { dip(me, -0.75 * t); hold(); slip.y -= 6 * s * t; slip.rot = -dir * 0.4 * t; } });
      // ...and slap!
      const on = () => (mite.foe ? { x: mite.x, y: mite.y - 4 * s } : { x: mite.x, y: mite.y - 5 * mite.s });
      const a = { x: slip.x, y: slip.y };
      await animate(110, g, t => { const b = on(); dip(me, -0.75 + 1.05 * t); slip.x = lerp(a.x, b.x, t); slip.y = lerp(a.y, b.y, t); slip.rot = -dir * 0.4 * (1 - t); });
      mite.hit = 1;
      fx.burst(slip.x, slip.y + 2 * s, s, PAPER, 9, 8, 0, 300);
      if (mite.foe) { mite.still = true; mite.x = mite.x; }           // (taking hold of it, if the slip landed)
      // Not a twitch.
      await wait(90, g);
      mite.hit = 0;
      dip(me, 0);
      await animate(620, g, () => { const b = on(); slip.x = b.x; slip.y = b.y; });
      // A stiff poke.
      me.rotAround = 'feet';
      await animate(130, g, t => { me.rot = -dir * 0.12 * t; });
      await animate(90, g, t => { me.rot = dir * lerp(-0.12, 0.2, t); });
      const b = on();
      fx.burst(b.x, b.y + 2 * s, s, [...PAPER.slice(0, 2), ...mite.colors.slice(0, 2)], 8, 9, 0, 320);
      killMite(mite);
      const from = { x: slip.x, y: slip.y }, ground = me.y - 2 * s;
      const fall = animate(620, g, t => {                             // the slip flutters down
        slip.x = from.x + Math.sin(t * Math.PI * 3) * 2 * s; slip.y = lerp(from.y, ground, t);
        slip.rot = Math.sin(t * Math.PI * 3) * 0.6; slip.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      });
      fall.catch(() => {});
      await animate(160, g, t => { me.rot = dir * 0.2 * (1 - t); });
      me.rot = 0;
      await quiver(g, 0.06, 460);
      await fall;
    } finally {
      if (slip) props.delete(slip);
      Object.assign(me, { moving: false, jump: 0, rot: 0, rotAround: 'feet' });
      dip(me, 0);
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
