// Swapping dimensions (Voxel with Bit): with Bit on screen and free, now and then Bit comes over and
// they look each other up and down, Voxel the 3D pixel and Bit the flat one. Then they swap: Voxel's
// top and side fold away into it until it's a flat square, and out of Bit's back grow a top and a side
// until Bit is a little cube. Bit looks itself over, amazed, and hops for joy; Voxel, all flat, peers
// round at its own side, which isn't there, and wobbles. Then they swap back, a heart between them,
// and both hop. Alone, it looks about for Bit.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, its shape, hopping, its eyes and its colors), so it works however Bit gets about.
// swapDimensions() is the meeting itself, with both run tokens (Voxel's first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { squish, turn, wobble } from './bounce.js';
import { cubeOf, depthProp, extrude } from './voxelcube.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity

// Depth growing out of a flat friend's back (how far: depth, 0..1 of Voxel's own), drawn behind it,
// lit like its light edge on top and shaded like its dark edge at the side.
function depthBehind(o, D) {
  const pal = o.design.body.palette || {}, main = '@' + (o.design.body.main || 'B');
  const prop = { kind: 'borrowedDepth', owner: o, depth: 0, draw(now) {
    if (prop.depth <= 0 || o.alpha <= 0) return;
    const s = o.s, w = o.shape.bw * s, h = (o.shape.bh + o.shape.leg) * s, x = Math.round(o.x) - Math.floor(o.shape.bw / 2) * s, y = Math.round(o.y - o.jump);
    const top = o.look.color(pal.L ? '@L' : main, 0, 0, now), side = o.look.color(pal.D ? '@D' : main, 0, 0, now);
    const ctx = env.ctx, base = ctx.globalAlpha;
    ctx.globalAlpha = base * o.alpha;
    extrude(ctx, [{ x, y: y - h }, { x: x + w, y: y - h }, { x: x + w, y }, { x, y }], prop.depth * D * s, top, side);
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

// The meeting, with Voxel's token first.
export async function swapDimensions(gV, gB) {
  const V = gV.me, B = gB.me;
  standHere(V); standHere(B);
  if (!V.anchor) return;
  // Bit comes over beside it.
  const side = Math.sign(B.x - V.x) || 1;
  turn(V, 0);
  setShape(V, 'normal', 'front');
  V.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(beside(V, side), gB);
  if (!sameSurface(B, V)) return;
  turnTo(B, -side);
  setShape(B, 'normal', 'front');
  const s = V.s, toBit = side > 0 ? 'right' : 'left', toIt = side > 0 ? 'left' : 'right';
  // They look each other up and down.
  for (const e of ['up', 'down', 'center']) { V.pose.eyes = e === 'center' ? toBit : e; B.pose.eyes = e === 'center' ? toIt : e; await wait(380, gV); }
  const mine = depthProp(V), its = depthBehind(B, cubeOf(V).D);
  try {
    // The swap: Voxel's depth folds away, and Bit's grows.
    V.pose.eyes = B.pose.eyes = 'closed';
    fx.burst((V.x + B.x) / 2, V.y - 7 * s, s, ['#FFFFFF', '#E9F8FF'], 10, 9, 0, 380);
    await animate(700, gV, t => { mine.depth = 1 - t; its.depth = t; });
    // Bit, a cube, looks itself over, amazed, and hops for joy...
    B.pose.eyes = 'wide';
    V.pose.eyes = 'wide';
    pulse(B, 'stretch');
    await wait(400, gB);
    for (const e of ['up', 'right', 'center']) { B.pose.eyes = e; await wait(300, gB); }   // (its new top, and its side)
    for (let k = 0; k < 2; k++) {
      await animate(300, gB, t => { B.jump = 4 * 3 * s * t * (1 - t); });
      B.jump = 0;
      if (k === 0) fx.star(B.x + 4 * s, B.y - 16 * s, 400);
    }
    // ...while Voxel, all flat, peers round at its own side and wobbles.
    V.pose.eyes = 'right';
    await animate(700, gV, t => { V.rot = 0.09 * Math.sin(t * Math.PI * 3); });
    V.rot = 0;
    V.pose.eyes = toBit;
    await wait(300, gV);
    // And back they swap, a heart between them.
    V.pose.eyes = B.pose.eyes = 'closed';
    await animate(600, gV, t => { mine.depth = t; its.depth = 1 - t; });
  } finally {
    mine.done();
    props.delete(its);
    V.rot = 0; B.jump = 0;
  }
  fx.heart((V.x + B.x) / 2, Math.min(V.y, B.y) - 16 * s, s);
  V.pose.eyes = toBit; B.pose.eyes = toIt;
  await Promise.all([[gV, V], [gB, B]].map(([g, o]) => animate(300, g, t => { o.jump = 4 * 2.5 * s * t * (1 - t); }).then(() => { o.jump = 0; })));
  squish(V, 1);
  await wait(70, gV);
  await wobble(gV, 1);
  await wait(300, gV);
  V.pose.eyes = 'center'; B.pose.eyes = 'center';
}

export default {
  label: 'Swaps with Bit',
  size: [null, 'medium'],
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.swappedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gV, gB]) => swapDimensions(gV, gB))) { me.swappedAt = clockNow(); return; }   // together from here
    // Not around: a look about for it.
    await lookAround(g);
  },
};
