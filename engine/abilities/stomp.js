// Uses if present: "goo" in its moves (the splash's colors, else its main color); "sized" drawings for its squashes (see bounce.js).
//
// Stomping: it turns to the pest, lets it come a little closer, then squashes down, jumps high and
// comes down right on top of it with a splat. It bounces up once more and lands on it again, and
// the pest is squashed. Its jumps are bounces (see bounce.js), so it squashes and stretches all the
// way.

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { bounce, turn } from './bounce.js';
import { restingX } from './anybody.js';

export default {
  label: 'Stomps',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, dir);
    await miteTo(g, mite, me.x + dir * 18 * s, 520);
    await wait(120, g);
    // It lands on the pest, a wide one near the end of its surface only with its side: it stays there.
    const base = me.anchor && baseOf(me.anchor), on = () => ({ x: restingX(me, base, mite.x), y: mite.y });
    me.moving = true;
    await bounce(on, g, { big: true, onLand: () => { mite.hit = 1; } });
    await bounce(on, g, { onLand: () => killMite(mite) });
    me.moving = false;
    const geo = base?.geom();
    if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
    await wait(200, g);
    setShape(me, 'normal', 'front');                                 // and it turns back to you
    await wait(100, g);
  },
};
