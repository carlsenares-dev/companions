// A friend who is to watch, with room for something between the two of them (a trumpet, a word on legs). Not an ability itself.

import { onScreen } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { beside } from './company.js';

export const halfOf = o => Math.max(o.shapes.normal.bw, o.shapes.side.bw) / 2 * o.s;
// Where F stands for that: `clear` of me's pixels between his middle and it, on the side `dir` or on the other one. Null when it stands well
// where it is, and right beside him where there is no room for more.
export function seatFor(me, dir, F, clear) {
  const base = baseOf(me.anchor), q = base.geom(), off = clear * me.s + halfOf(F), now = Math.abs(F.x - me.x);
  if (!q || (now >= off && now < off + 20 * me.s)) return null;
  const [lo, hi] = onScreen(F, F.s, q.x1 + halfOf(F), (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - halfOf(F)), d = [dir, -dir].find(k => me.x + k * off >= lo && me.x + k * off <= hi);
  return d ? { ledge: base, dx: me.x + d * off - q.x1, rest: 'stand' } : beside(me, dir, F);
}
