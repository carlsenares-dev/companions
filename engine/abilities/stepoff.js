// How one leaves the window it stands on for somewhere below: at its end, so that it doesn't sink through what it stood on.
import { animate, env, lerp } from '../core.js';
import { reachOf, setShape } from '../companion.js';
import { walkOn } from '../travel.js';
import { visibleOn } from '../world.js';

// Less far down than this (its pixels) it is a hop, from where it stands.
export const LOW = 16;
// So far past its end (its pixels) it is beside the window.
export const PAST = 6;

// The end of a window to step off at, -1 or 1: the one closer to where it is going, if it isn't a long walk away, all of
// it stays on the screen there, and no window in front hides it there or on the way. Else the other one, or 0 for none.
const FAR = 80;                                                      // its pixels
export const edgeOf = (q, dir) => (dir > 0 ? q.x2 : q.x1);
function edgeToLeave(me, from, geo, end) {
  const s = me.s, half = reachOf(me) * s, near = end.x - geo.x1 < geo.x2 - end.x ? -1 : 1;
  return [near, -near].find(dir => {
    const x = edgeOf(geo, dir) + dir * PAST * s;
    return Math.abs(x - me.x) <= FAR * s && x >= half && x <= env.W - half
      && [0.25, 0.5, 0.75, 1].every(t => visibleOn(from, lerp(me.x, x, t), geo.y, s));
  }) ?? 0;
}

// To that end of the window, on foot. Which one it is at then, 0 if there is none, null if the window went away on the way.
export async function toEnd(from, geo, end, g, style) {
  const me = g.me, dir = edgeToLeave(me, from, geo, end);
  if (!dir) return 0;
  const walked = await walkOn(from, edgeOf(geo, dir) - dir * Math.min(4 * me.s, (geo.x2 - geo.x1) / 2), g, { style });
  setShape(me, 'normal');
  return walked ? dir : null;
}

// Off the window: a step over its end, or a little hop forward, down in front of it.
export async function stepOff(from, geo, end, g, own = {}) {
  const me = g.me, s = me.s, dir = await toEnd(from, geo, end, g, own.walk);
  if (dir === null || !from.geom()) return;
  me.pose.eyes = 'down';
  await own.leave?.(g);
  const x = me.x, y = me.y, q = from.geom(), dip = own.dip ?? 2;
  if (q) await animate(240, g, t => {
    if (dir) me.x = lerp(x, edgeOf(q, dir) + dir * PAST * s, t);
    me.y = y + (dip * t * t - (dir ? 0 : 12 * t * (1 - t))) * s;
  });
}
