// Running and jumping like Dino, as the T-Rex of Chrome's offline game does: side-on, its legs
// flipping between two drawn frames as it goes (its looks "run1" and "run2", as the game draws
// them), and jumps straight up and over with its legs together and its arms still, as in the
// game. A design runs this way with "walk": "runner" and jumps this way with "hop": "runner".
//
// For its other moves too: showLook() puts on a look drawn at a size of its own at once, like a
// sprite (ducking, lying down), and spriteJump() is the jump:
//
//   await spriteJump(g, { x: me.x, y: me.y }, { over: 20 })   straight up 20 of its pixels, and down
//   await spriteJump(g, () => spotPoint(me, spot))           onto a spot (a function is read live)
//
// Options: over (how high above the higher end, its pixels), ms (how long it's in the air),
// toScale (its size when it lands), onPeak() and onLand(), stayTurned (it lands still side-on;
// else it's back to its standing look), dust (a puff where it takes off and lands).

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';
import { DUST } from './runnergame.js';

const SPEED = 14;                // its pixels per second: a jog, calm for a companion
const STEP = 1.8;                // its pixels per frame of its legs

// Its legs' frame after running `stride` frames' worth.
export const runLook = stride => (Math.floor(stride) % 2 ? 'run2' : 'run1');

// A look drawn at its own size (ducking is longer and lower than standing), put on at once like
// a sprite, side-on the way it faces; null puts its standing drawing back. Its arms hide in a look
// like that (the drawing has them). keepBack: its back end stays where it was (its tail stays in
// place when it ducks, and its head pokes forward): it moves along by the
// difference, which is returned (in screen pixels). Only while it isn't held to its spot (moving).
export function showLook(me, name, { keepBack = false } = {}) {
  const art = name && me.design.body.variants?.[name]?.art;
  const size = art ? { bw: art[0].length, bh: art.length, leg: 0 } : { ...me.shapes.side };
  const shift = keepBack ? ((size.bw - me.shape.bw) / 2) * me.face * me.s : 0;
  me.x += shift;
  Object.assign(me.pose, { variant: name || null, ...(art ? { armL: 'none', armR: 'none' } : { armL: 'side', armR: 'side' }) });
  me.view = 'side';
  me.shape = { ...size };
  me.target = { ...size, view: 'side', face: me.face };
  return shift;
}

// The jump, from where it is to target (read live, if a function): side-on the way it goes
// (straight up, it keeps facing as it is), its legs together and its arms still the whole way.
export async function spriteJump(g, target, { toScale = g.me.s, over, ms, onPeak = null, onLand = null, stayTurned = false, dust = false } = {}) {
  const me = g.me, p = me.pose, read = typeof target === 'function' ? target : () => target;
  let end = read();
  if (!end) return false;
  const s0 = me.s, dx = end.x - me.x;
  turnTo(me, Math.abs(dx) > 2 * s0 ? Math.sign(dx) : me.face || 1);
  p.variant = null;
  const x0 = me.x, y0 = me.y;
  const dist = Math.hypot(dx, end.y - y0), drop = end.y - y0;
  const height = arcHeight(drop, over != null ? over * s0 : clamp(dist * 0.3, 6 * s0, 14 * s0));
  const time = ms ?? clamp(dist * 1.3, 380, 720);
  if (dust) fx.burst(me.x, me.y, s0, DUST, 5, 5, 0, 300);
  let peaked = false;
  await animate(time, g, t => {
    end = read() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    if (!peaked && t >= 0.5) { peaked = true; onPeak?.(); }
  });
  me.x = end.x; me.y = end.y; me.jump = 0;
  onLand?.();
  if (dust || drop > 10 * s0) fx.burst(me.x, me.y, me.s, DUST, 6, 5, 0, 320);
  await wait(60, g);
  if (!stayTurned) setShape(me, 'normal', 'front');
  return true;
}

export default {
  label: 'Runs',
  // Side-on the way it goes, its legs flipping between their two frames as it covers the ground.
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const speed = SPEED * me.s * (me.hurry ? 1.8 : 1) * (me.design.moves?.pace ?? 1);
    const turning = me.face !== dir;
    setShape(me, 'side', 'side', dir);
    if (turning) await wait(160, g);
    let last = clockNow(), stride = 0;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const stepX = dir * Math.min(Math.abs(goal - dx), speed * dt);
        dx += stepX;
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + dx; me.y = geo.y;
        stride += Math.abs(stepX) / (STEP * me.s);
        p.variant = runLook(stride);
      }
    } finally { p.variant = null; }
    if (!stayTurned) setShape(me, 'normal', 'front', dir);
    return true;
  },
  hop: (target, g, toScale) => spriteJump(g, target, { toScale }),
};
