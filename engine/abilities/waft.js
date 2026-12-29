// Wafting, as a sheet ghost goes about (Mallow): it turns side-on and floats straight to where
// it's going, rising and dipping in a gentle wave, right through any window in its way instead of
// round it, see-through while it's inside one, its hem rippling faster and faint wisps trailing
// behind it. A little way it just drifts over, facing you. It goes everywhere like this, even a
// step along its own surface ("walk": "none").
//
// waftTo is the float itself, for its other moves (sneaking up on a friend see-through: spook.js);
// inWindow and wisp are for its other ways of moving through windows (driftdown.js).

import { clockNow } from '../clock.js';
import { tick, clamp, lerp, rand, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { windowList } from '../world.js';
import * as fx from '../particles.js';

const SPEED = 15;                // its pixels per second (a shuffle is 12)
const SEE_THROUGH = 0.45;        // how solid it is inside a window
const WAVE = 1.2;                // how far it rises and dips on the way (its pixels)
const LEAN = 0.05;               // how far it leans into the way it goes (radians)
const SHORT = 8;                 // a way shorter than this (its pixels) it drifts, facing you

// Is its middle inside a window (any window: it drifts through them all)?
export function inWindow(me) {
  const y = me.y - (me.shape.bh / 2 + me.shape.leg) * me.s;
  return windowList().some(w => me.x > w.l && me.x < w.r && y > w.t && y < w.b);
}

// How solid it is, a little closer to `solid` (or to see-through inside a window) each frame.
export const fadeIn = (me, solid = 1) => { me.alpha = lerp(me.alpha, (inWindow(me) ? SEE_THROUGH : 1) * solid, 0.15); };

// A faint wisp of it left behind as it goes (dir: the way it goes), in its skin's color.
export function wisp(me, dir) {
  const s = me.s, color = me.look.color('@main', 0, 0, clockNow());
  fx.emit({ kind: 'square', x: me.x - dir * rand(4, 7) * s, y: me.y - rand(2, 7) * s + me.bob, vx: -dir * rand(3, 7) * s, vy: -rand(0.5, 2.5) * s,
    life: rand(380, 650), size: rand(0.5, 0.9), color, shrink: true, fade: 0.5 * me.alpha });
}

// Floats to the spot. solid: how solid it is on the way (outside windows), and stays at the end.
export async function waftTo(g, spot, { solid = 1 } = {}) {
  const me = g.me, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y;
  const dist = Math.hypot(end.x - x0, end.y - y0), dir = Math.sign(end.x - x0) || 1, turned = Math.abs(end.x - x0) > SHORT * s0;
  if (turned) setShape(me, 'side', 'side', dir); else setShape(me, 'normal', 'front');
  Object.assign(p, turned ? { armL: 'none', armR: 'down', eyes: 'center' } : { eyes: dir > 0 ? 'right' : 'left' });
  p.pace = 1.8;                                               // its hem ripples faster
  const dur = clamp(dist / (SPEED * s0), 0.5, 8) * (me.hurry ? 500 : 1000);
  const lift = Math.min(6 * s0, dist * 0.08), waves = Math.max(1, Math.round(dist / (30 * s0)));
  const t0 = clockNow();
  let nextWisp = 0;
  try {
    for (;;) {
      await tick(g);
      const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
      end = spotPoint(me, spot) || end;
      me.x = lerp(x0, end.x, k);
      me.y = lerp(y0, end.y, k) - Math.sin(Math.PI * t) * lift;            // a gentle arc
      me.bob = Math.round(Math.sin(2 * Math.PI * waves * t) * Math.sin(Math.PI * t) * WAVE * me.s);
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
      me.rot = turned ? dir * LEAN * Math.sin(Math.PI * t) : 0;
      fadeIn(me, solid);
      if (turned && now > nextWisp) { nextWisp = now + 120; wisp(me, dir); }
      if (t >= 1) break;
    }
  } finally {
    Object.assign(me, { bob: 0, rot: 0, alpha: solid });
    p.pace = 1;
  }
  setShape(me, 'normal', 'front');
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

export default {
  label: 'Through windows',
  size: 'medium',
  travel: (spot, g) => waftTo(g, spot),
};
