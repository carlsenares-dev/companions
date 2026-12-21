// Building a stair of little voxels and tumbling up it (Voxel), its way to anywhere far: it looks
// over to where it's going, and step after step, two little voxels side by side pop into place in
// the air ahead of it, in an arc to the spot. It hops onto each, tumbling a quarter turn on the way
// like a thrown die, and behind it each step pops away in a twinkle. The last hop is onto the spot.
// Up, down or across.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { cubeOf, littleCube, lookOf, depthProp, spinAt } from './voxelcube.js';

const STEP = 13;                 // its pixels from one step to the next, along the way
const HOP = 320;                 // ms a hop from step to step
const LINGER = 450;              // ms a step stays after it hopped off it
const N = 7;                     // a little voxel's size, its pixels (front 6, and 1 deep)

// The stair: steps (each { x, y, s, at, left }: the middle of its top, where Voxel's front face stands)
// drawn behind it, each dropping into place as it's placed and popping away a while after it's left.
// Once it's `done` with it and every step has popped, it's gone.
function stairProp(me) {
  const stair = { kind: 'voxelStairs', owner: me, steps: [], done: false };
  stair.draw = now => {
    if (stair.done && stair.steps.every(st => st.gone)) { props.delete(stair); return; }
    const look = lookOf(me), px = littleCube(me, N), ctx = env.ctx, base = ctx.globalAlpha;
    for (const st of stair.steps) {
      if (st.gone) continue;
      if (st.left && now - st.left > LINGER) {
        st.gone = true;
        fx.burst(st.x, st.y + 2 * st.s, st.s, [look.color('@' + me.design.body.main, 0, 0, now), '#FFFFFF'], 6, 6, 0, 260);
        continue;
      }
      const u = clamp((now - st.at) / 110, 0, 1), drop = (1 - u) * 4 * st.s, s = st.s;
      ctx.globalAlpha = base * u;
      for (const k of [-1, 0]) blit(px, st.x + k * (N - 1) * s, st.y - s - drop, s, now, look, me.tint);
    }
    ctx.globalAlpha = base;
  };
  props.add(stair);
  return stair;
}

export default {
  label: 'Builds a stair of little voxels',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    turn(me, 0);
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1;
    const { F } = cubeOf(me), mid = (-Math.floor(me.shape.bw / 2) + F / 2) * s0;   // its front face's middle, from its feet
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    // The arc: from here to there, rising above the higher end.
    const lift = Math.max(10, Math.abs(end.x - x0) / s0 * 0.12) * s0;
    const at = t => ({ x: lerp(x0, end.x, t), y: lerp(y0, end.y, t) - Math.sin(Math.PI * t) * lift });
    let length = 0;
    for (let k = 1; k <= 12; k++) { const a = at((k - 1) / 12), b = at(k / 12); length += Math.hypot(b.x - a.x, b.y - a.y); }
    const n = clamp(Math.round(length / (STEP * s0)), 2, 60), stair = stairProp(me);
    let last = null;
    try {
      let from = { x: x0, y: y0 };
      for (let i = 1; i <= n; i++) {
        end = spotPoint(me, spot) || end;
        const to = at(i / n), onStair = i < n;
        // A step pops into place where it lands next (not for the last hop, onto the spot itself).
        const step = onStair ? { x: to.x + mid, y: to.y, s: me.s, at: clockNow(), left: 0 } : null;
        if (step) stair.steps.push(step);
        if (last) last.left = clockNow();
        // A hop onto it, tumbling a quarter turn.
        const depth = depthProp(me), h = (4 + Math.max(0, from.y - to.y) / s0 * 0.4) * s0;
        try {
          await animate(HOP, g, u => {
            const k = easeInOut(u);
            spinAt(me, dir * (Math.PI / 2) * k, lerp(from.x, to.x, u), lerp(from.y, to.y, u));
            me.jump += 4 * h * u * (1 - u);
            if (i / n > 0.7) me.s = Math.round(lerp(s0, s1, clamp((i / n - 0.7) / 0.25, 0, 1)));
          });
        } finally {
          depth.done();
          me.rot = 0; me.jump = 0;
        }
        me.x = to.x; me.y = to.y;
        squish(me, 1);
        fx.burst(me.x + mid, me.y, me.s, ['#FFFFFF'], 3, 4, 0, 200);
        await wait(70, g);
        squish(me, 0);
        last = step;
        from = to;
      }
      me.x = end.x; me.y = end.y; me.s = s1;
      await wobble(g, 1);
    } finally {
      for (const st of stair.steps) if (!st.left) st.left = clockNow();
      me.rot = 0; me.jump = 0;
      p.eyes = 'center';
      stair.done = true;
    }
  },
};
