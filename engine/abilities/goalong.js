// A few steps along the surface a companion is on in the middle of a move, still turned to the side and with whatever it holds
// up or has stuck out. Not an ability itself.

import { baseOf } from '../travel.js';
import { closeIn } from './anybody.js';

// To x (on screen) along `base`, and that's its place from then on. (Its window can be moved when it's there already and only
// ends its walk, with a turn or a jerk on the spot: so its place is where it was going, not where it is on screen by then.)
export async function goAlong(g, base, x) {
  const me = g.me, { anchor } = me, q0 = base.geom();
  let there = false;
  me.moving = true;
  try { there = await closeIn(g, base, x); } finally { me.moving = false; }
  const q = base.geom();
  if (q && anchor && me.anchor === anchor && baseOf(anchor) === base) me.anchor = { ...anchor, dx: there ? x - q0.x1 : me.x - q.x1 };
}
