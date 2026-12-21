// Fighting the way a cube can (Voxel), a different move each time. Up close it drops on the pest like
// a block: it turns its grumpy face to the front, springs up high over it, tumbling a whole turn, and
// comes straight down on it, thump, dust puffing out, and the pest is squashed flat; then it hops
// back off. Further off it voxelizes it: the pest is turned into little cubes in its own colors,
// which hang a moment, then tumble apart, bounce and are gone.
//
// In a duel it fights up close ("range": "near") and picks between the two: the voxelizing still
// lands from afar (reach), and takes the other away a moment (it pops back).

import { env, wait, animate, lerp, clamp, rand, weighted } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, wobble, turn, arcHeight } from './bounce.js';
import { cubeOf, depthProp, spinAt, coloredCube } from './voxelcube.js';

const FAR = 20;                  // a pest further off than this (its pixels) is far
const AFAR = 70;                 // how far apart the voxelizing still lands in a duel (screen-size pixels)
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];

// How tall what it lands on is, and where its middle is.
const topOf = mite => (mite.foe ? { x: mite.foe.x, h: (mite.foe.shape.bh + mite.foe.shape.leg) * mite.foe.s } : { x: mite.x, h: 3 * mite.s });

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

const blockDrop = {
  label: 'Drops on it like a block',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom(), { F } = cubeOf(me);
    const mid = (-Math.floor(me.shape.bw / 2) + F / 2) * s;           // its front face's middle, from its feet
    turn(me, 0);
    p.variant = 'grumpy';
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 16 * s, 500);
    me.moving = true;
    let depth = null;
    try {
      squish(me, 2);
      await wait(160, g);
      squish(me, 0);
      // Up high over it, tumbling a whole turn...
      const on = topOf(mite), x0 = me.x, y0 = me.y, over = on.x - mid, high = on.h + 22 * s;
      depth = depthProp(me);
      p.variant = 'flat';
      await animate(520, g, t => {
        spinAt(me, dir * 2 * Math.PI * t, lerp(x0, over, t), y0);
        me.jump += high * Math.sin(t * Math.PI / 2);
      });
      depth.done(); depth = null;
      me.rot = 0; me.x = over; me.jump = high;
      p.variant = 'grumpy';
      p.eyes = 'down';
      await wait(140, g);
      // ...and straight down on it: thump.
      await animate(170, g, t => { me.jump = lerp(high, on.h, t * t); squish(me, -1); });
      squish(me, 4);
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: me.x + mid + side * 6 * s, y: me.y - on.h, vx: side * (7 + i * 4) * s,
        vy: -(1 + i) * s, g: 20 * s, life: 400, size: 0.8, color: DUST[i % DUST.length], shrink: true, fade: 0.9 });
      fx.burst(me.x + mid, me.y - on.h, s, mite.colors.slice(0, 2), 6, 7, 0, 300);
      mite.hit = 1;
      await wait(300, g);
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      // Off it hops, back the way it came.
      const lo = geo ? geo.x1 + 9 * s : -Infinity, hi = geo ? geo.x2 - 9 * s : Infinity;
      const x1 = clamp(over - dir * 16 * s, lo, hi), down = arcHeight(on.h, 6 * s);
      p.eyes = 'center';
      p.variant = null;
      await animate(420, g, t => {
        me.x = lerp(over, x1, t);
        me.jump = lerp(on.h, 0, t) + 4 * down * t * (1 - t);
        squish(me, t < 0.8 ? -1 : 0);
      });
      me.jump = 0;
      squish(me, 3);
      await wait(80, g);
      await wobble(g, 3);
    } finally {
      depth?.done();
      me.moving = false; me.jump = 0; me.rot = 0;
      squish(me, 0);
      p.variant = null;
      p.eyes = 'center';
    }
    stayHere(me, base);
  },
};

// The pest made of little cubes: a few in its own colors, in its shape (or the other's, in a duel),
// each hanging where it was a moment, then tumbling off and bouncing away.
function cubesProp(me, at, cols, rows, colors) {
  const s = me.s, n = 4, size = (n - 1) * s;
  const cubes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    cubes.push({ dx: (c - (cols - 1) / 2) * size, dy: (r - (rows - 1) / 2) * size, px: coloredCube(n, colors[(c * 7 + r * 3) % colors.length]),
      vx: rand(-14, 14) * s, vy: rand(-22, -10) * s, spin: rand(-8, 8), wait: rand(0, 200) });
  }
  const prop = { kind: 'voxelized', owner: me, k: 0, t: 0, drawFront(now) {
    const ctx = env.ctx, base = ctx.globalAlpha, o = at();
    for (const q of cubes) {
      const t = Math.max(0, prop.t - q.wait) / 1000;
      const x = o.x + q.dx + q.vx * t, y = o.y + q.dy + q.vy * t + 0.5 * 160 * s * t * t;
      ctx.globalAlpha = base * prop.k * clamp(1 - t / 0.9, 0, 1);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(q.spin * t);
      blit(q.px, -size / 2, -size / 2, s, now, null);
      ctx.restore();
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

const voxelize = {
  label: 'Turns it into little cubes',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 22 * s, 500);
    let cubes = null;
    try {
      // It stares, grumpy, and squashes down...
      p.variant = 'grumpy';
      squish(me, 2);
      await wait(320, g);
      squish(me, -1);
      // ...and the pest is little cubes, in its own colors.
      const foe = mite.foe, b = foe?.bbox;
      const at = () => (foe && foe.bbox ? { x: (foe.bbox.l + foe.bbox.r) / 2, y: (foe.bbox.t + foe.bbox.b) / 2 } : { x: mite.x, y: mite.y - 2 * mite.s });
      const cols = b ? clamp(Math.round((b.r - b.l) / (3 * s)), 2, 6) : 3, rows = b ? clamp(Math.round((b.b - b.t) / (3 * s)), 2, 6) : 2;
      cubes = cubesProp(me, at, cols, rows, mite.colors);
      fx.burst(at().x, at().y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 8, 0, 260);
      if (foe) mite.hit = 1;
      else { mite.alive = false; props.delete(mite); }
      squish(me, 0);
      await animate(140, g, t => { cubes.k = t; });
      await wait(260, g);
      // They tumble apart and are gone.
      p.variant = null;
      p.eyes = 'center';
      await animate(1000, g, t => { cubes.t = t * 1000; });
      if (foe) mite.hit = 0;
      await wait(200, g);
    } finally {
      if (cubes) props.delete(cubes);
      squish(me, 0);
      p.variant = null;
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'drop', move: blockDrop, near: 4, far: 1, duel: 2 },
  { id: 'voxelize', move: voxelize, near: 1, far: 4, duel: 1.5, reach: AFAR },
];

export default {
  label: 'Drops like a block, voxelizes',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
