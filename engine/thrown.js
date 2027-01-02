// Thrown off a window that somebody shook (runtime/shake.js): how it flies, and what one does that floats. How a fall ends is in travel.js, for
// these as well. A file of its own: no website drags windows, and its script leaves this out (web/build.mjs).
import { clockNow } from './clock.js';
import { env, clamp, lerp, easeOut, tick, animate } from './core.js';
import { baseOf, groundLift, heightOf, highest, hoverBob, middleRow, putAt, reachOf, resetPose, rigOf, spotPoint, sunkBy } from './companion.js';
import { ceiling, FLOOR } from './world.js';
import { PULL, fallDown, goesTo, touchDown, travelTo, wayBack } from './travel.js';

// Where the middle of its body shows, however it is turned, sunk in or lifted just now.
export function middleAt(me, now) {
  const rig = rigOf(me, now), { s, rot } = me, at = putAt(me, rig, me.x, me.y - me.jump + me.bob + hoverBob(me, now) + sunkBy(me)), above = at.pivot - at.y - middleRow(rig) * s;
  return { x: at.x + Math.sin(rot) * above, y: at.pivot - Math.cos(rot) * above };
}
// From now on it is turned around its middle, and that is at (x, y). Its feet are then where they come to when it is upright.
export function aroundMiddle(me, { x, y }) { Object.assign(me, { rotAround: 'center', x, y: y + middleOf(me) * me.s }); }
// How far that middle is above its feet, in its pixels (putAt).
export const middleOf = me => { const { level } = me.design.body, { bh, leg } = me.shape; return leg + (level ? bh - level.at[1] : bh / 2); };

// Thrown off what it was on (me.fall.thrown): `up` and `away` to one side (its pixels a second), turning over `turns` times, until it is
// upright again on its way down, or its feet are on something before that. All of it stays on the screen, its hat and its arms too, however it
// is turned: from a side of that it bounces back a little, and from closer to one it comes in from there before it is turned far. (Where it would come down
// is looked for right below it all the way, and what rises under it takes it along: fallOn.)
const TURN = 2 * Math.PI, SIDEWAYS = 0.4;                      // how much of its pace it has left after it hit a side
export async function tumble(spot, g) {
  const me = g.me, p = me.pose, { s, fall } = me, { away, up, turns } = fall.thrown, dir = Math.sign(away) || 1;
  const mid = middleOf(me), reach = (Math.hypot(Math.max(me.shape.bw / 2 + 2, reachOf(me)), Math.max(mid, heightOf(me, 1) - mid)) + 1) * s;
  const x0 = me.x, top = Math.min(me.y, (ceiling() ?? 0) + reach + mid * s);
  // (Whoever hung there with the head down has less far to go: on to upright, the way it is thrown.)
  const from = Math.abs(me.rot) > TURN / 4 && me.rot * dir < 0 ? me.rot + dir * TURN : me.rot, lasts = 1700 * up / PULL;   // (a little before it is as high again as it began)
  const t0 = clockNow();
  let vx = away * s, vy = -up * s, last = t0;
  Object.assign(p, { legs: 'kick', armL: 'up', armR: 'up', eyes: 'wide' });
  for (;;) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), t = Math.min(1, (now - t0) / lasts), end = goesTo(me);
    last = now;
    me.rot = lerp(from, dir * TURN * turns, t);
    me.x += vx * (1 - t * t) * dt;
    const comes = Math.min(1, 4 * turns * t), lo = lerp(Math.min(x0, reach), reach, comes), hi = lerp(Math.max(x0, env.W - reach), env.W - reach, comes);
    if ((me.x < lo && vx < 0) || (me.x > hi && vx > 0)) vx *= -SIDEWAYS;
    me.x = clamp(me.x, lo, hi);
    vy += PULL * s * dt; me.y += vy * dt;
    if (me.y < top) { me.y = top; vy = Math.max(vy, 0); }
    fall.x = me.x;
    // (With this step it may have gone past the end of what was below it: then it goes on down beside that.)
    if (vy > 0 && end && me.y >= end.y && isOver(baseOf(me.dest), me.x)) { me.y = end.y; break; }
    if (t < 1) continue;
    Object.assign(me, { rot: 0, rotAround: 'feet' });
    if (!end || end.y - me.y > 4 * s) { fall.on = vy; return; }
  }
  // (Not quite around yet: the rest of it on the ground, none of it in there.)
  const left = me.rot - Math.round(me.rot / TURN) * TURN;
  await touchDown(g, 160, true, t => { if (left) { me.rot = left * (1 - t); me.jump = groundLift(me, me.rot) * s * Math.min(1, 3 * t); } });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
}
const isOver = (ledge, x) => { const { x1, x2 } = ledge.geom(); return ledge === FLOOR || (x >= x1 && x <= x2); };

// One that floats isn't thrown off what it was on: it is carried off a little (`up` and `away`, its pixels), hovers there until `calm()`
// says so, and goes back to its place, `spot`.
const HOVERS = 4000;                                          // ms, at most
export async function carriedOff(g, { away, up, spot, calm }) {
  const me = g.me, { s } = me, x0 = me.x, y0 = me.y, r0 = me.rot, reach = (reachOf(me) + 1) * s;
  const x = clamp(x0 + away * s, Math.min(x0, reach), Math.max(x0, env.W - reach)), y = Math.max(y0 - up * s, Math.min(y0, highest(me)));
  Object.assign(me, { moving: true, anchor: null, dest: wayBack(spot) ?? null });
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'wide' });
  await animate(600, g, t => { me.x = lerp(x0, x, easeOut(t)); me.y = lerp(y0, y, easeOut(t)); me.rot = r0 * (1 - t) + Math.sign(away) * 0.25 * Math.sin(Math.PI * t); });
  resetPose(me);
  const t0 = clockNow();
  while (clockNow() - t0 < HOVERS && !calm()) { await tick(g); me.bob = Math.round(Math.sin((clockNow() - t0) / 260) * s); }
  me.bob = 0;
  if (spot && spotPoint(me, spot)) await travelTo(spot, g, undefined, false, 'return');
  if (!me.anchor) { me.dest = null; await fallDown(g); }
}
