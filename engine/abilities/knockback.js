// A pest (or, in a duel, the other one) knocked flying by a blow. Not an ability itself.

import { animate } from '../core.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';

export const IMPACT = ['#FFFFFF', '#FFF3A0', '#FFD84A'];

// Knocked flying `dir`-wards: it leaves the ground and tumbles through the air in an arc, `far`
// and `high` (its pixels), and it's beaten where it comes down. In a duel this throws the other one
// about (fights.js) until it lands: the blow that sends it off counts, coming down isn't another one. It may be
// started and awaited later: cut short before that, it just stops. turns: how often the other one goes over on its way (tumble).
export function knockFlying(...args) {
  const flight = fly(...args);
  flight.catch(() => {});
  return flight;
}
async function fly(g, mite, dir, { far = 18, high = 12, ms = 700, turns = 0 } = {}) {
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
    if (turns) tumble(mite, t, turns);
  });
  mite.y = y0;
  if (mite.foe) mite.down(); else killMite(mite);
}

// The other one in a duel, thrown: head over heels, `turns` times on the whole way (t: 0 to 1), so it comes down the right way
// up. (Left to itself it goes on turning until the attack that threw it is over: fights.js.)
export function tumble(mite, t, turns = 1) {
  if (mite.mode !== 'held') return;                   // (a pest, or somebody who wasn't there any more)
  const { foe } = mite;
  mite.still = true;
  foe.rotAround = 'center';
  foe.rot = t < 1 ? mite.foeSide * turns * 2 * Math.PI * t : 0;
  Object.assign(foe.pose, { armL: 'up', armR: 'up', legs: t < 1 ? 'kick' : 'stand', eyes: 'wide' });
}
