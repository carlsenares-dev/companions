// Uses if present: side look "leap" (stretched out in the air, its legs trailing behind); a side "sized" drawing one wider and one lower (the crouch).
//
// Leaping, like a frog's long jump: it crouches low, springs off with its legs stretched out, its
// body following its flight (nose up going up, level at the top, nose down coming down: a smooth
// turn of the whole drawing) and lands in a crouch. It leaps side-on the way it goes; a jump on the
// spot, facing you, is a little hop as it stands.
//
// "hop": "leap" makes every small jump a leap, "travel": ["leap"] the far ones (long and high).
// A "leap" look may be wider than the side drawing: the extra width is behind it.

import { wait, animate, lerp, clamp } from '../core.js';
import { spotPoint, spotScale, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';

const TILT = 0.45;   // the most its body turns with its flight (radians)

// Side-on toward dir, at once: one of its shapes, or a side look at the size it's drawn.
function sideOn(me, dir, shape, variant = null) {
  const art = variant && me.design.body.side?.variants?.[variant]?.art;
  me.view = 'side'; me.face = dir; me.pose.variant = art ? variant : null;
  me.shape = art ? { bw: art[0].length, bh: art.length, leg: me.shapes.side.leg } : { ...me.shapes[shape] };
  me.target = { ...me.shape, view: 'side', face: dir };
}

// The jump itself: from where it is to target() along a thrown arc, while during(t) shapes it.
async function arc(target, g, { toScale, over, ms, shift = 0, dir = 0, during = () => {} }) {
  const me = g.me, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target() || { x: x0, y: y0 };
  const height = arcHeight(end.y - y0, over);
  await animate(ms, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t) - dir * shift;
    me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    // Which way it's flying: across evenly, up and down like a ball.
    const vx = Math.abs(end.x - x0) + 1e-6, vy = (y0 - end.y) + 4 * height * (1 - 2 * t);
    during(t, Math.atan2(vy, vx));
  });
  me.x = end.x; me.y = end.y; me.jump = 0;
}

async function leap(target, g, { toScale = g.me.s, big = false } = {}) {
  const me = g.me, s = me.s;
  const end = target();
  if (!end) return false;
  const dx = end.x - me.x, dist = Math.hypot(dx, end.y - me.y);
  const dir = Math.abs(dx) > 2 * s ? Math.sign(dx) : me.view === 'side' ? me.face : 0;
  const over = big ? clamp(dist * 0.15, 8 * s, 18 * s) : clamp(dist * 0.45, 3 * s, 10 * s);
  const ms = big ? clamp(dist / (60 * s), 0.6, 1.4) * 1000 : clamp(dist * 1.3, 320, 640);
  if (!dir) {                                                   // a little hop on the spot, facing you
    pulse(me, 'squash'); await wait(110, g);
    await arc(target, g, { toScale, over, ms });
    pulse(me, 'squash'); await wait(120, g);
    return true;
  }
  sideOn(me, dir, 'sideSquash');                                // down into a crouch
  await wait(big ? 260 : 150, g);
  const drawn = me.design.body.side?.variants?.leap?.art;
  sideOn(me, dir, 'side', 'leap');
  if (!drawn) me.pose.legs = 'walkB';                           // (without the look, one leg goes forward and one back)
  me.rotAround = 'center';
  await arc(target, g, { toScale, over, ms, dir, shift: drawn ? (drawn[0].length - me.shapes.side.bw) / 2 * s : 0,
    during: (t, angle) => { me.rot = -dir * clamp(angle, -TILT, TILT); } });
  me.rot = 0; me.rotAround = 'feet'; me.pose.legs = 'stand';
  sideOn(me, dir, 'sideSquash');                                // and lands in a crouch
  if (big) fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
  await wait(big ? 180 : 120, g);
  sideOn(me, dir, 'side');
  await wait(60, g);
  return true;
}

export default {
  label: 'Long jump',
  size: 'medium',
  hop: (target, g, toScale) => leap(target, g, { toScale }),
  async travel(spot, g) {
    const me = g.me;
    await leap(() => spotPoint(me, spot), g, { toScale: spotScale(me, spot), big: true });
  },
};
