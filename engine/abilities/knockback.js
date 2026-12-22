// A pest (or, in a duel, the other one) knocked flying by a blow. Not an ability itself.

import { animate } from '../core.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';

export const IMPACT = ['#FFFFFF', '#FFF3A0', '#FFD84A'];

// Knocked flying `dir`-wards: it leaves the ground and tumbles through the air in an arc, `far`
// and `high` (its pixels), and it's beaten where it comes down. In a duel this throws the other one
// about (fights.js) until it lands: the blow that sends it off counts, coming down isn't another one. It may be
// started and awaited later: cut short before that, it just stops.
export function knockFlying(...args) {
  const flight = fly(...args);
  flight.catch(() => {});
  return flight;
}
async function fly(g, mite, dir, { far = 18, high = 12, ms = 700 } = {}) {
  const s = mite.s, x0 = mite.x, y0 = mite.y;
  mite.hit = 1;
  mite.ledge = null;
  fx.burst(x0, y0 - 2 * s, s, IMPACT, 10, 12, 0, 360);
  fx.star(x0 + dir * 2 * s, y0 - 4 * s, 420);
  await animate(ms, g, t => {
    mite.x = x0 + dir * far * s * t;
    mite.y = y0 - 4 * high * s * t * (1 - t);
    mite.face = Math.floor(t * 12) % 2 ? 1 : -1;      // tumbling
    mite.hit = t < 0.3 ? 1 : 0;
  });
  mite.y = y0;
  if (mite.foe) mite.down(); else killMite(mite);
}
