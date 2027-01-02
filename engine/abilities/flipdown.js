// Somersaulting down, the Gingerbread Man's way off anything high: he runs to the edge, leaps off
// turning a somersault in the air (a smooth turn of his whole drawing) and lands on his feet with
// his arms up: ta-da! Dropped, he turns it from where he is.
//
// flipLeap() is the leap itself and leapTo() a whole trip of them (a run to the edge, the leap, a
// run on to the spot), for his other ways (wallrun.js) and his games.

import { wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { pulse, setShape, spotPoint, spotScale } from '../companion.js';
import { walkOn, baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { arcHeight } from './bounce.js';

const DUST = ['#E9E2D8', '#D8CFC2'];

// A leap to target() (a point, read live as he flies) turning `flips` somersaults forward, `over`
// (his pixels) above the higher end. From the ground he crouches first. He lands on his feet,
// with a ta-da (arms up, facing you) unless `tada` is false (then he stays turned the way he went).
export async function flipLeap(g, target, { toScale = g.me.s, over = null, flips = 1, tada = true, grounded = true } = {}) {
  const me = g.me, p = me.pose, read = typeof target === 'function' ? target : () => target;
  let end = read();
  if (!end) return false;
  const s0 = me.s, dir = Math.sign(end.x - me.x) || me.face || 1;
  // A crouch, side-on the way he goes...
  turnTo(me, dir);
  Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', legs: 'stand', armL: 'side', armR: 'side' });
  if (grounded) { pulse(me, 'sideSquash'); await wait(130, g); }
  // ...and off he goes, arms up and legs apart, turning over in the air.
  const x0 = me.x, y0 = me.y;
  end = read() || end;
  const dist = Math.hypot(end.x - x0, end.y - y0) / s0, drop = end.y - y0;
  const height = arcHeight(drop, (over ?? clamp(dist * 0.3, grounded ? 8 : 3, 22)) * s0);
  Object.assign(p, { armR: 'up', legs: 'walk', stride: Math.PI / 2 });
  me.rotAround = 'center';
  try {
    await animate(clamp(dist * 10, 520, 1300), g, t => {
      end = read() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      me.rot = dir * flips * 2 * Math.PI * easeInOut(clamp((t - 0.08) / 0.8, 0, 1));
    });
  } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
  me.x = end.x; me.y = end.y;
  // Down on his feet.
  Object.assign(p, { legs: 'stand', stride: 0, armR: 'side' });
  pulse(me, 'sideSquash');
  if (drop > 10 * s0) fx.burst(me.x, me.y, me.s, DUST, 6, 5, 0, 320);
  await wait(110, g);
  if (!tada) return true;
  // Ta-da!
  setShape(me, 'normal', 'front');
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
  fx.star(me.x - 7 * me.s, me.y - 11 * me.s, 420);
  fx.star(me.x + 7 * me.s, me.y - 13 * me.s, 480);
  await wait(420, g);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  return true;
}

// A trip by leaping: on a surface, he runs to where he takes off (toward the spot, at most to the
// edge), leaps with a somersault, and runs on to the spot if he had to land beside it (it was right
// under what he leapt off). Off the ground (dropped), he just turns his somersault on the way down.
export async function leapTo(spot, g, from) {
  const me = g.me, s = me.s;
  let end = spotPoint(me, spot);
  if (!end) return;
  const q = from?.geom(), on = q && Math.abs(q.y - me.y) < 2 * s;
  if (!on) { await flipLeap(g, () => spotPoint(me, spot) || end, { toScale: spotScale(me, spot), grounded: false, over: end.y > me.y ? 0 : null }); return; }   // (with nothing to push off from, straight down)
  const margin = 4 * s, lo = q.x1 + margin, hi = q.x2 - margin;
  const under = end.y > q.y && end.x > q.x1 - 6 * s && end.x < q.x2 + 6 * s;   // right under it: off the nearer end
  const off = under ? (me.x - q.x1 < q.x2 - me.x ? lo : hi) : clamp(end.x, lo, hi);
  if (Math.abs(off - me.x) > s && hi > lo) await walkOn(from, off, g, { stayTurned: true });
  // Under it, he lands beside it (on the spot's surface) and runs on from there.
  const tg = baseOf(spot).geom(), side = off === lo ? -1 : 1;
  const land = under && tg ? clamp((side < 0 ? q.x1 : q.x2) + side * 10 * s, tg.x1 + margin, tg.x2 - margin) : null;
  const to = () => (land === null ? spotPoint(me, spot) : { x: land, y: baseOf(spot).geom()?.y ?? end.y }) || end;
  await flipLeap(g, to, { toScale: spotScale(me, spot), tada: land === null });
  end = spotPoint(me, spot);
  if (land !== null && end) await walkOn(baseOf(spot), end.x, g);
}

export default {
  label: 'Flips down',
  size: 'medium',
  down: true,
  travel: leapTo,
};
