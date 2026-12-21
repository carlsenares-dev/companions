// Jumping: a quick crouch, then up it goes with a fist punched up and its legs apart, along a thrown
// arc, and down with a little squash. It jumps side-on the way it goes (a jump on the spot faces
// you). Not an ability itself: jump() is for other abilities, on any companion's run token (a high
// five, a jump into a chimney).
//
//   await jump(g, { x: me.x, y: me.y }, { over: 14 })          straight up 14 of its pixels, and down
//   await jump(g, () => spotPoint(me, spot), { toScale })      onto a spot (a function is read live)
//
// Options: over (how high it goes above the higher end, its pixels), ms (how long it's in the air),
// crouch (ms of crouching first; 0: it's off at once), fist (false: arms out instead), face (-1 or
// 1: side-on that way for a jump on the spot), toScale (its size when it lands), onPeak() (at the
// top). It lands facing you, unless stayTurned.

import { wait, animate, lerp, clamp } from '../core.js';
import { pulse, setShape } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';

const DUST = ['#E9E2D8', '#D8CFC2'];

// Side-on toward dir (-1, 1) at once, or facing you (0), at its normal size.
export function turnTo(me, dir) {
  if (dir) { me.view = 'side'; me.face = dir; } else me.view = 'front';
  me.shape = { ...(dir ? me.shapes.side : me.shapes.normal) };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// In the air: a fist punched up (side-on, up and forward, in front of its face) and the legs apart
// (side-on, one forward and one back), or both arms out.
function airPose(me, fist = true) {
  const p = me.pose, side = me.view === 'side';
  Object.assign(p, { armR: fist ? (side ? 'reach' : 'up') : 'hold', armL: fist ? 'side' : 'hold', legs: side ? 'walk' : 'spread', stride: side ? Math.PI / 2 : 0 });
}

// Back on its feet: arms down, legs together.
function standPose(me) {
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', stride: 0 });
}

export async function jump(g, target, { toScale = g.me.s, over, ms, crouch = 100, fist = true, face = 0,
  onPeak = null, stayTurned = false } = {}) {
  const me = g.me, p = me.pose, read = typeof target === 'function' ? target : () => target;
  let end = read();
  if (!end) return false;
  const s0 = me.s, dx = end.x - me.x;
  const dir = Math.abs(dx) > 2 * s0 ? Math.sign(dx) : face;
  // Down into a crouch, turning the way it goes.
  if (crouch > 0) {
    turnTo(me, dir);
    pulse(me, dir ? 'sideSquash' : 'squash');
    p.eyes = dir ? (dir > 0 ? 'right' : 'left') : end.y < me.y - 2 ? 'up' : 'center';
    await wait(crouch, g);
  }
  turnTo(me, dir);
  airPose(me, fist);
  const x0 = me.x, y0 = me.y;
  end = read() || end;
  const dist = Math.hypot(end.x - x0, end.y - y0), drop = end.y - y0;
  const height = arcHeight(drop, over != null ? over * s0 : clamp(dist * 0.28, 5 * s0, 12 * s0));
  const time = ms ?? clamp(dist * 1.4, 360, 760);
  let peaked = false;
  await animate(time, g, t => {
    end = read() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    if (!peaked && t >= 0.5) { peaked = true; onPeak?.(); }
  });
  me.x = end.x; me.y = end.y; me.jump = 0;
  // Down with a squash (and a puff of dust after a long fall).
  standPose(me);
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  if (drop > 10 * s0 || height > 14 * s0) fx.burst(me.x, me.y, me.s, DUST, 6, 5, 0, 320);
  await wait(90, g);
  if (!stayTurned) setShape(me, 'normal', 'front');
  p.eyes = 'center';
  return true;
}
