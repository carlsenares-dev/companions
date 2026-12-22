// Hopping as a folded frog (Origami), the kind that jumps when you press on its back: for any real
// hop it first folds itself into the frog, squats down flat and shoots off, its paper spring stretched
// out under it, and lands flat again. It stays a frog afterwards. A happy hop on the spot it does in
// whatever shape it is.

import { wait, animate, lerp, clamp } from '../core.js';
import { arcHeight } from './bounce.js';
import { shapeOf, refoldAs, bits } from './folding.js';

const NEAR = 3;                  // a hop shorter than this (its pixels) is on the spot

// One spring to target() (read live): down flat, off, and down flat again.
export async function spring(target, g, toScale = g.me.s, { over = 6, turns = 0 } = {}) {
  const me = g.me, p = me.pose, quick = me.hurry ? 2 : 1;
  let end = target();
  if (!end) return false;
  p.eyes = end.x < me.x - 2 ? 'left' : end.x > me.x + 2 ? 'right' : 'up';
  p.variant = 'press';
  await wait(170 / quick, g);
  bits(me, 4, 1);
  p.variant = 'leap';
  const x0 = me.x, y0 = me.y, s0 = me.s, dir = Math.sign(end.x - x0) || me.face || 1;
  const drop = end.y - y0, arc = arcHeight(drop, over * s0), dist = Math.hypot(end.x - x0, drop);
  if (turns) me.rotAround = 'center';
  try {
    await animate(clamp(300 + dist * 1.1, 360, 760) / quick, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * arc * t * (1 - t);
      me.rot = turns ? dir * turns * 2 * Math.PI * t : dir * 0.16 * (2 * t - 1) * Math.sin(Math.PI * t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    });
  } finally { me.jump = 0; me.rot = 0; me.rotAround = 'feet'; }
  p.variant = 'press';
  bits(me, 3, 1);
  await wait(110 / quick, g);
  p.variant = null; p.eyes = 'center';
  await wait(60 / quick, g);
  return true;
}

export default {
  label: 'Springs like a paper frog',
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, end = target();
    if (!end) return false;
    try {
      if (Math.hypot(end.x - me.x, end.y - me.y) >= NEAR * me.s) await refoldAs(g, 'frog', me.hurry ? 50 : 70);
      if (shapeOf(me) === 'frog') return await spring(target, g, toScale);
      await animate(260, g, t => { me.jump = 4 * 2.4 * me.s * t * (1 - t); });
      return true;
    } finally { me.jump = 0; me.pose.variant = null; }
  },
};
