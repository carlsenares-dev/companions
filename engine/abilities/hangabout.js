// Hanging about, as sloths do: now and then it climbs up its vines under something close above it
// (a window's bottom edge, a title bar: hang.js) and hangs there by its claws a while, legs
// dangling, swaying ever so slowly and looking about. It curls up for a little doze, opens its eyes
// again, has a look down, and lowers itself back down. With nothing to hang under (a website), the
// vines come down from up high and it hangs from them, a little way up, instead.

import { clockNow } from '../clock.js';
import { wait, rand, animate } from '../core.js';
import { spotPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { hangAbove, climbUp, climbDown, hangUnder, hangFromVines } from './liana.js';

// Hanging under something, a slow swing from its claws for `ms`.
export function swayUnder(g, ms, push = 0.06) {
  const me = g.me, t0 = clockNow();
  return animate(ms, g, () => { me.rot = push * Math.sin((clockNow() - t0) / 900); }).finally(() => { me.rot = 0; });
}

// Up there: it looks about, dozes off for a moment curled up (`curl`), and has a look down.
async function upThere(g, sway, curl) {
  const me = g.me, p = me.pose, s = me.s;
  for (const e of ['left', 'center', 'right', 'center']) { p.eyes = e; await sway(rand(900, 1300)); }
  curl(true);
  p.eyes = 'closed';
  if (me.bbox) fx.zed(me.bbox.r - 3 * s, me.bbox.t + 6 * s, s);
  await sway(2600);
  curl(false);
  p.eyes = 'center';
  await wait(500, g);
  p.eyes = 'down';
  await sway(1200);
  p.eyes = 'center';
}

export default {
  label: 'Hangs under things for a while',
  hangs: true,                                  // (the gallery gives it something to hang from)
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const spot = hangAbove(me), base = baseOf(me.anchor), q = base.geom(), pt = spot && spotPoint(me, spot);
    if (!pt || !q) {
      await hangFromVines(g, (g2, sway) => upThere(g2, sway, () => {}));
      return;
    }
    await travelTo({ ledge: base, dx: pt.x - q.x1, rest: 'stand' }, g, 'walk');
    if (!(await climbUp(g, spot))) return;
    await upThere(g, ms => swayUnder(g, ms), on => hangUnder(me, on ? 'hug' : 'hang'));
    await climbDown(g);
  },
};
