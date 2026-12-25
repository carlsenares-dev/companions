// Boxed in (Ninety, the snake): it goes past the pest, no, over it: up, straight on and down behind it, longer and
// longer, and the pest is in a box. In there it runs to one side and to the other. Then it's a dot. Everything is, in the
// end. The snake goes in and eats it, and takes its tail along.
//
// In a duel there's no time for that: three squares, straight on, and a bite.

import { wait, animate, clamp, isCurrent } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { BODY, asLine, corners, dotProp, eaten, headOver, into, outOf, spot, straight } from './snakeline.js';

const HALF = 10, HIGH = 12;      // the box round the pest (its pixels): to either side of its middle, and up
const MS = 95;                   // a square

export default {
  label: 'Boxes the pest in',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor);
    if (!base?.geom()) return;
    setShape(me, 'normal', 'front');
    snapShape(me);
    const here = placeOn(base, me.x, me.y);
    let line = null, dot = null, turned;
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      if (mite.foe) {
        // Straight there and back.
        const x0 = me.x, near = () => Math.max(0, Math.abs(mite.x - x0) - 8 * s), n = clamp(Math.round(near() / (4 * s)), 1, 5);
        me.moving = true;
        for (let k = 1; k <= n; k++) { me.x = x0 + (dir * near() * k) / n; await wait(45, g); }
        mite.hit = 1;
        fx.burst(mite.x, me.y - 9 * s, s, [me.look.color('@R', 0, 0, 0), '#FFFFFF'], 6, 9, 20, 260);
        killMite(mite);
        await wait(110, g);
        const x1 = me.x;
        for (let k = 1; k <= n; k++) { me.x = x1 + ((x0 - x1) * k) / n; await wait(45, g); }
        return;
      }
      await wait(320, g);
      const geo = base.geom();
      if (!geo) return;
      // The pest's place, in whole squares from here, as far as the ground goes.
      const away = Math.max(HALF + 11, Math.round(Math.abs(mite.x - me.x) / s)), lim = dir > 0 ? geo.x2 : geo.x1;
      const mid = placeOn(base, dir > 0 ? Math.min(me.x + away * s, lim - (HALF + 2) * s) : Math.max(me.x - away * s, lim + (HALF + 2) * s), me.y);
      const at = (x, y) => spot(mid, dir * x, y - 1.5, s), near = at(-HALF, 0), roof = [near, at(-HALF, -HIGH), at(HALF, -HIGH), at(HALF, 0)];
      me.moving = true;
      line = asLine(me, here);
      const out = outOf(me, here, dir);
      const come = miteTo(g, mite, mid().x, 600);
      come.catch(() => {});
      await line.go(g, [...out, ...corners([out.at(-1), near], s)], MS);
      const over = corners(roof, s);
      await line.go(g, over, MS, k => { line.long = Math.max(line.long, Math.min(BODY + k, over.length)); });
      line.eyes = dir > 0 ? 'left' : 'right';
      // To one side, to the other side.
      const x0 = mid().x;
      for (const [x, ms] of [[4, 190], [-4, 300], [4, 260], [0, 160]]) { await miteTo(g, mite, x0 + x * dir * s, ms); await wait(60, g); }
      // A dot.
      const place = at(0, 0), color = mite.colors[0];
      for (let k = 0; k < 2; k++) { mite.hit = 1; await wait(80, g); mite.hit = 0; await wait(80, g); }
      mite.ledge = null; mite.alive = false; props.delete(mite);
      dot = dotProp(me, place, color);
      { const [x, y] = place(); fx.puff(x, y, s); }
      await wait(420, g);
      const home = straight(at(HALF, 0), place, s);
      await line.go(g, home, MS);
      eaten(me, place, [color, '#FFFFFF']);
      props.delete(dot); dot = null;
      line.eyes = 'closed'; await wait(300, g);
      // Home, and its tail comes along.
      line.end = headOver(-dir);
      await line.go(g, into(place, here, -dir, s), MS, () => { if (line.long > BODY) line.long--; });
      turned = -dir;
    } finally {
      if (dot) props.delete(dot);
      line?.done(turned);
      const e = here();
      if (isCurrent(g)) { me.moving = false; p.eyes = 'center'; me.x = e.x; me.y = e.y; }
    }
    await animate(200, g, () => {});
  },
};
