// A leap along the surface it stands on, for the farm friends' moves: over a fence, onto a pest, back
// off it. It goes in an arc from where it is to x, tipping with its flight, and its place on the
// surface goes with it, so the next move starts from where it landed. Not an ability itself.

import { animate, clamp, lerp } from '../core.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';

export const DUST = ['#E9E2D8', '#D8CFC2'];

// Along its surface to x (screen; a function is read live), `over` of its pixels high at the top, in
// ms. tilt: how far it tips, nose up and then down, side-on (radians). onAir(t) runs every frame.
export async function leap(g, x, { over = 8, ms = 520, tilt = 0.18, dust = 5, onAir = () => {} } = {}) {
  const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), goal = typeof x === 'function' ? x : () => x;
  const x0 = me.x, dir = Math.sign(goal() - x0) || 1;
  const to = q => (q ? clamp(goal(), q.x1 + 6 * s, q.x2 - 6 * s) : x0);
  me.moving = true; me.rotAround = 'center';
  try {
    await animate(ms, g, t => {
      const q = base?.geom();
      me.x = lerp(x0, to(q), t);
      if (q) me.y = q.y;
      me.jump = 4 * over * s * t * (1 - t);
      me.rot = me.view === 'side' ? -dir * tilt * Math.cos(Math.PI * t) : 0;
      onAir(t);
    });
  } finally {
    me.moving = false; me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
    const q = base?.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
  if (dust) fx.burst(me.x, me.y, s, DUST, dust, 5, 0, 320);
}
