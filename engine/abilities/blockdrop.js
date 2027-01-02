// Dropping down like a block (Voxel), its way down from high up: it tumbles to the end of what it's
// on and over the edge, one last roll out into thin air, and drops straight down, faster and faster,
// and lands with a thump: squashed flat a moment, dust puffing out on both sides, and a little bounce
// before it wobbles back into shape. A short drop is just a hop down.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most, or
// jumps. Let go up in the air, it just drops from where it is.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { upInstead, walkOn, hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { squish, wobble, turn } from './bounce.js';
import { cubeOf, rollOver } from './voxelcube.js';

const SHORT = 16;                // a drop shorter than this (its pixels) is a hop down
const FALL = 1100;               // its pixels per second per second, falling
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];

// Down onto (the live point of) the spot from where it is, straight down with x easing over.
export async function drop(g, spot) {
  const me = g.me, s0 = me.s, x1 = me.x, y1 = me.y;
  let end = spotPoint(me, spot), v = 0, y = y1, last = clockNow();
  if (!end) return;
  me.pose.eyes = 'down';
  for (;;) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    end = spotPoint(me, spot) || end;
    v += FALL * s0 * dt; y += v * dt;
    const k = clamp((y - y1) / Math.max(1, end.y - y1), 0, 1);
    me.x = lerp(x1, end.x, easeInOut(k));
    me.y = Math.min(y, end.y);
    me.s = Math.round(lerp(s0, spotScale(me, spot), k));
    squish(me, k < 0.2 ? 0 : -1);
    if (y >= end.y) break;
  }
  // Thump: flat a moment, dust out to both sides, a little bounce, and back into shape.
  squish(me, 3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: me.x + side * 4 * me.s, y: me.y - me.s, vx: side * (8 + i * 4) * me.s, vy: -(2 + i) * me.s,
      g: 20 * me.s, life: 420, size: 0.9, color: DUST[i % DUST.length], shrink: true, fade: 0.9 });
  }
  me.pose.eyes = 'closed';
  await wait(150, g);
  await animate(240, g, t => { me.jump = 4 * 3 * me.s * t * (1 - t); squish(me, t < 0.7 ? -1 : 0); });
  me.jump = 0;
  squish(me, 2);
  await wait(60, g);
  await wobble(g, 2);
  me.pose.eyes = 'center';
}

export default {
  label: 'Straight down',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    const end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const geo = from?.geom?.();
    if (!geo) { await drop(g, spot); return; }                 // let go in the air: down from here
    if (end.y - me.y < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    turn(me, 0);
    // To the end of its surface nearer the spot, its front corner at the edge...
    const { F } = cubeOf(me), L0 = -Math.floor(me.shape.bw / 2), s = me.s;
    const dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
    const edge = dir > 0 ? geo.x2 : geo.x1, corner = (dir > 0 ? L0 + F : L0) * s;
    if (!(await walkOn(from, edge - corner, g))) return;
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(150, g);
    // ...one last roll, out over the edge into thin air...
    if (!(await rollOver(g, dir, 420, from))) return;
    me.pose.eyes = 'wide';
    await wait(90, g);
    // ...and down it drops.
    await drop(g, spot);
  },
};
