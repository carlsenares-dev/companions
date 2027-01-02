// Down a rabbit hole and up out of another, the way a rabbit gets about underground: side-on it
// digs at the ground with its front paws, earth flying behind it, until a hole opens; it hops up and
// dives in head first, and the hole closes after it. Where it's going a few crumbs of earth jump,
// a hole opens, and up come its ears first, twitching, then its eyes: a look this way and that, and
// it pops out and hops onto the spot, the hole closing behind it.
//
// me.sink (0..1) is how far down the hole it is: it's drawn lower and cut off at the surface.

import { env, wait, animate, clamp, lerp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { hopPose, hop } from './bunnyhop.js';

const EARTH = ['#9A6A3E', '#B58352', '#7A4E2C'];   // middle, light, dark
const HOLE = '#2A1A10';
const GREENS = ['#6DBB4A', '#4E9A3A', '#8FD86A'];
const HALF = 5;                  // the hole's half width, its pixels
const OFF = 7;                   // how far in front of it it digs, and from where it hops out to the spot

// A hole at x on `ledge` (it stays there when the window moves; null: where it is, in the air):
// the dark opening and its far rim behind whoever goes in, a lip of earth with grass at its ends
// in front. h.open (0..1): how wide open it is.
function holeAt(me, x, ledge) {
  const q = ledge?.geom(), seed = Math.floor(rand(0, 999));
  const h = { kind: 'rabbithole', owner: me, x, y: q ? q.y : me.y, s: me.s, open: 0, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0 };
  const cell = (c, r, col) => { env.ctx.fillStyle = col; env.ctx.fillRect(Math.round(h.x) + c * h.s, Math.round(h.y) + r * h.s, h.s, h.s); };
  const earth = (c, r) => EARTH[hash(c, r, seed) < 0.25 ? 2 : hash(c, r, seed + 1) < 0.3 ? 1 : 0];
  h.draw = () => {
    const w = Math.round(HALF * h.open);
    if (w < 1) return;
    for (let c = -w + 1; c < w - 1; c++) cell(c, -3, earth(c, -3));                 // the far rim
    for (let c = -w; c < w; c++) cell(c, -2, Math.abs(c + 0.5) > w - 1.5 ? earth(c, -2) : HOLE);
  };
  h.drawFront = () => {
    const w = Math.round(HALF * h.open);
    if (w < 1) return;
    for (let c = -w - 1; c <= w; c++) cell(c, -1, earth(c, -1));                     // the near lip
    for (const [c, n] of [[-w - 2, 2], [-w - 1, 3], [w, 3], [w + 1, 2], [w + 2, 1]]) for (let k = 1; k <= Math.round(n * h.open); k++) cell(c, -k, GREENS[(c + k + 9) % 3]);
  };
  props.add(h);
  return h;
}

// Earth flying up out of the hole (behind it, while it digs: dir).
function earth(h, n, dir = 0) {
  const s = h.s;
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: h.x + rand(-3, 3) * s, y: h.y - 2 * s, vx: (dir ? -dir * rand(6, 16) : rand(-9, 9)) * s, vy: -rand(10, 20) * s, g: 90 * s,
      life: rand(320, 520), size: rand(0.45, 0.8), color: pick(EARTH), fade: 1 });
  }
}

// Where on a surface the hole goes: `off` in front of x (dir), or at x when that's past its end.
function holeX(ledge, x, dir, s) {
  const q = ledge?.geom();
  if (!q) return x;
  const lo = q.x1 + (HALF + 2) * s, hi = q.x2 - (HALF + 2) * s, there = x + dir * OFF * s;
  return there >= lo && there <= hi ? there : clamp(x, lo, Math.max(lo, hi));
}

export default {
  label: 'Rabbit hole',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    let here = null, there = null;
    try {
      // It digs: front paws going, earth flying behind it, the hole opening in front of it.
      here = holeAt(me, holeX(from, me.x, dir, s0), from);
      hopPose(me, dir, 'side');
      await wait(200, g);
      for (let k = 0; k < 6; k++) {
        hopPose(me, dir, k % 2 ? 'side' : 'crouch');
        here.open = Math.min(1, (k + 1) / 5);
        earth(here, 2, dir);
        await wait(110, g);
      }
      hopPose(me, dir, 'side');
      await wait(160, g);
      // In it dives, head first: up, nose down, and down out of sight.
      const x0 = me.x, ddir = Math.sign(here.x - x0) || dir;
      hopPose(me, ddir, 'crouch');
      await wait(140, g);
      hopPose(me, ddir, 'leap');
      me.rotAround = 'center';
      await animate(520, g, t => {
        const q = here.ledge?.geom();
        if (q) here.y = q.y;
        me.x = lerp(x0, here.x, easeOut(Math.min(1, t * 1.6)));
        me.y = here.y;
        me.jump = 6 * s0 * Math.sin(Math.PI * Math.min(1, t * 1.25));
        me.rot = ddir * lerp(-0.3, 1.25, easeInOut(t));
        me.sink = clamp((t - 0.45) / 0.55, 0, 1);
        if (t > 0.6 && Math.random() < 0.3) earth(here, 1);
      });
      Object.assign(me, { sink: 1, jump: 0, rot: 0, rotAround: 'feet', alpha: 0 });
      earth(here, 4);
      await animate(260, g, t => { here.open = 1 - t; });
      props.delete(here); here = null;
      // Through the ground, longer the further it goes; a few crumbs jump where it'll come up.
      end = spotPoint(me, spot) || end;
      const to = baseOf(spot), s1 = spotScale(me, spot);
      const away = clamp(Math.hypot(end.x - me.x, end.y - me.y) / (110 * s0), 0.35, 1.1) * 1000;
      await wait(away - 300, g);
      end = spotPoint(me, spot) || end;
      there = holeAt(me, holeX(to, end.x, -dir, s1), to);
      there.s = s1;
      for (let k = 0; k < 3; k++) { earth(there, 1); await wait(100, g); }
      // Out: the hole opens, its ears come up first, twitching, then its eyes, a look round.
      Object.assign(me, { x: there.x, y: there.y, s: s1, alpha: 1, sink: 1 });
      hopPose(me, 0, 'normal');
      await animate(240, g, t => { there.open = easeOut(t); });
      earth(there, 5);
      await animate(500, g, t => { me.sink = 1 - 0.34 * easeOut(t); });
      me.rotAround = 'feet';
      await animate(420, g, t => { me.rot = 0.07 * Math.sin(t * 6 * Math.PI); });
      me.rot = 0;
      await animate(260, g, t => { me.sink = 0.66 - 0.28 * easeOut(t); });
      for (const e of Math.random() < 0.5 ? ['left', 'right'] : ['right', 'left']) { me.pose.eyes = e; await wait(rand(300, 460), g); }
      me.pose.eyes = 'center';
      // It pops out, onto the rim, and hops over to the spot as the hole closes.
      await animate(240, g, t => { me.sink = 0.38 * (1 - easeOut(t)); me.jump = 5 * s1 * Math.sin(t * Math.PI / 2); });
      me.sink = 0;
      await animate(200, g, t => { me.jump = 5 * s1 * (1 - t * t); });
      me.jump = 0;
      hopPose(me, 0, 'crouch');
      await wait(110, g);
      const closing = animate(380, g, t => { there.open = 1 - t; });
      closing.catch(() => {});
      if (Math.abs(end.x - there.x) > 2 * s1) await hop(g, () => spotPoint(me, spot), { over: 3, ms: 320, crouch: 60, land: 90, toScale: s1 });
      await closing;
    } finally {
      if (here) props.delete(here);
      if (there) props.delete(there);
      Object.assign(me, { sink: 0, jump: 0, rot: 0, rotAround: 'feet', alpha: 1 });
      me.pose.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
  },
};
