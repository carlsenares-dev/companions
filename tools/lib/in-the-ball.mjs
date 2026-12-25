// How a companion is drawn that sits in a snowball, for the tests of that (weather-big.test.mjs, weather-caught.test.mjs).
import { canSee } from '../../engine/clickable.js';
import { env } from '../../engine/core.js';

// What is drawn turned in a frame: where the point is that it's turned around, and how far. nearest(x, y): the one of these there, as the ball is where its middle is.
export function watchDrawing() {
  const { ctx } = env, { translate, rotate } = ctx, all = [];
  let at = null;
  Object.assign(ctx, { translate(x, y) { at = { x, y, rot: 0 }; all.push(at); }, rotate(rot) { at.rot = rot; } });
  const nearest = (x, y) => all.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
  return { all, nearest, clear: () => { all.length = 0; }, stop: () => Object.assign(ctx, { translate, rotate }) };
}
export const spin = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
// How far down the screen the lowest of it gets that is drawn and can be seen, turned as it is.
export function lowestOf(me) {
  const { rig, s, rot, rotAround } = me, mid = rotAround === 'center' ? rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2 : 0, y = Math.round(me.y - me.jump) + mid * s, seen = canSee(me.look, 0), cos = Math.cos(rot), sin = Math.sin(rot);
  let low = -Infinity;
  // (What stays level in it, a goldfish's bowl of water, only goes round.)
  const still = rig.layers.find(one => one.level), [lx, ly] = still?.level ?? [];
  for (const q of rig.px) if (seen(q) && !still?.px.includes(q)) for (const [c, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) low = Math.max(low, (q[0] + c) * s * sin + (q[1] + r - mid) * s * cos);
  for (const q of still?.px ?? []) if (seen(q)) low = Math.max(low, (lx * sin + (ly - mid) * cos + q[1] + 1 - ly) * s);
  return y + low;
}
