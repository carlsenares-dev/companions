// Leaping like a frog, every hop of it: down into a crouch, off with its long legs trailing out
// behind it and its nose following the flight (up, level, down: a smooth turn of the whole drawing),
// and down in a crouch again. It leaps side-on the way it goes; on the spot it's a little hop facing you.
//
// Its design draws the crouch as its side view at the squashed size ("sized") and the leap as the
// side look "leap", longer than the rest of it: its legs stretch out behind.

import { wait, animate, lerp, clamp } from '../core.js';
import { pulse } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { ownLook, plainLook } from './ownlook.js';

const TILT = 0.45;   // the most its body turns with its flight (radians)

// Down in a crouch, side-on toward dir, at once.
function crouch(me, dir) {
  plainLook(me, dir);
  me.shape = { ...me.shapes.sideSquash };
  me.target = { ...me.shape, view: 'side', face: dir };
}

// The jump itself: from where it is to target() along a thrown arc, while during(angle) shapes it.
async function arc(target, g, { toScale, over, ms, back = 0, during = () => {} }) {
  const me = g.me, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target() || { x: x0, y: y0 };
  const height = arcHeight(end.y - y0, over);
  await animate(ms, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t) - back * Math.min(1, t * 8, (1 - t) * 8);
    me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    during(Math.atan2((y0 - end.y) + 4 * height * (1 - 2 * t), Math.abs(end.x - x0) + 1e-6));
  });
  Object.assign(me, { x: end.x, y: end.y, jump: 0 });
}

// One leap to target() (a point on screen, read live). quick: how much less it crouches (0..1).
export async function leap(target, g, { toScale = g.me.s, quick = 0, over = null } = {}) {
  const me = g.me, s = me.s, end = target();
  if (!end) return false;
  const dx = end.x - me.x, dist = Math.hypot(dx, end.y - me.y);
  const dir = Math.abs(dx) > 2 * s ? Math.sign(dx) : 0;
  const high = over != null ? over * s : clamp(dist * 0.4, 3 * s, 11 * s), ms = clamp(dist / s * 14 + 180, 300, 720);
  if (!dir) {
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    await wait(110, g);
    await arc(target, g, { toScale, over: high, ms });
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    await wait(110, g);
    return true;
  }
  const { rotAround } = me;
  try {
    crouch(me, dir);
    await wait(150 * (1 - quick * 0.6), g);
    const wide = me.design.body.side?.variants?.leap?.art[0].length || me.shapes.side.bw;
    ownLook(me, 'leap', { view: 'side', face: dir });
    me.rotAround = 'center';
    await arc(target, g, { toScale, over: high, ms, back: dir * (wide - me.shapes.side.bw) / 2 * s, during: angle => { me.rot = -dir * clamp(angle, -TILT, TILT); } });
  } finally { me.rot = 0; me.rotAround = rotAround; plainLook(me, dir); }
  crouch(me, dir);
  await wait(110 * (1 - quick * 0.5), g);
  plainLook(me, dir);
  await wait(50, g);
  return true;
}

export default {
  label: 'Leaps along',
  hop: (target, g, toScale) => leap(target, g, { toScale }),
};
