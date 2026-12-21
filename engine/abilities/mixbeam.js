// Fighting with light (RGB), a different move each time. From further off, a beam of mixed light: the
// three face the pest and light up one after another, each glowing in its own color, and each shoots
// a thin beam of its light up from its top. The three beams meet up ahead of them in a burst and go
// on as one beam of white light that strikes the pest; it flashes white and is gone in sparks of red,
// green and blue.
// Up close, a dazzling flash: they huddle up into one white pixel that glows brighter and brighter
// and goes off like a camera flash, and the dazzled pest keels over.
//
// In a duel it keeps its distance ("range": "far"): the beam reaches far, the flash not so far.

import { env, wait, animate, lerp, clamp, weighted } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { linePx } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn } from './bounce.js';
import { trio, huddleDx, lookOf, barColor, mixColor } from './rgbbars.js';

const FAR = 24;                  // a pest further off than this (its pixels) is far
const BEAM_REACH = 80;           // how far apart the beam still lands in a duel (screen-size pixels)
const FLASH_REACH = 40;          // ...and the flash

// Where the pest (or the other, in a duel) is hit: its middle.
const aim = mite => (mite.foe?.bbox ? { x: (mite.foe.bbox.l + mite.foe.bbox.r) / 2, y: (mite.foe.bbox.t + mite.foe.bbox.b) / 2 } : { x: mite.x, y: mite.y - 2 * mite.s });

// A line of light in whole pixels of size s, from a to b (only the first `reach` of the way),
// with a soft glow along it, `wide` pixels thick.
function ray(ctx, a, b, reach, s, color, wide = 1) {
  if (reach <= 0) return;
  const c0 = Math.round(a.x / s), r0 = Math.round(a.y / s), c1 = Math.round(lerp(a.x, b.x, reach) / s), r1 = Math.round(lerp(a.y, b.y, reach) / s);
  const px = linePx(c0, r0, c1, r1, color), base = ctx.globalAlpha;
  ctx.fillStyle = color;
  ctx.globalAlpha = base * 0.25;
  for (const [c, r] of px) ctx.fillRect((c - wide) * s, (r - wide) * s, (2 * wide + 1) * s, (2 * wide + 1) * s);
  ctx.globalAlpha = base;
  for (const [c, r] of px) ctx.fillRect(c * s, r * s, wide * s, wide * s);
  ctx.fillStyle = '#FFFFFF';
  if (wide > 1) for (const [c, r] of px) ctx.fillRect(c * s + Math.floor(s / 2), r * s + Math.floor(s / 2), Math.max(1, Math.floor(s / 2)), Math.max(1, Math.floor(s / 2)));
}

const beam = {
  label: 'A beam of mixed light',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, look = lookOf(me);
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    const t = trio(me), rays = { kind: 'mixBeam', owner: me, colored: 0, white: 0, alpha: 1 };
    try {
      for (const b of t.bars) b.eyes = dir > 0 ? 'right' : 'left';
      // They light up one after another, each in its own color.
      for (const b of dir > 0 ? t.bars : [...t.bars].reverse()) {
        b.k = 1;
        await animate(150, g, u => { b.glow = u; });
        b.k = 0;
      }
      // Each shoots a beam of its light; the three meet ahead of them, and on goes one white beam.
      // (From the top of each, up to a point above and ahead of them, like three spotlights.)
      const H = me.shapes.normal.bh, from = b => ({ x: me.x + b.dx * s, y: me.y - (H + 1) * s });
      const meet = () => ({ x: me.x + dir * 15 * s, y: me.y - (H + 7) * s });
      rays.drawFront = now => {
        const ctx = env.ctx, base = ctx.globalAlpha, m = meet(), to = aim(mite);
        ctx.globalAlpha = base * rays.alpha;
        for (const b of t.bars) ray(ctx, from(b), m, rays.colored, s, barColor(look, b.i, now));
        ray(ctx, m, to, rays.white, s, mixColor(look, 'white', now), 2);
        ctx.globalAlpha = base;
      };
      props.add(rays);
      await animate(220, g, u => { rays.colored = u; });
      const m = meet();
      fx.burst(m.x, m.y, s, ['#FFFFFF', ...t.bars.map(b => barColor(look, b.i, 0))], 10, 8, 0, 300);
      const dist = Math.hypot(aim(mite).x - m.x, aim(mite).y - m.y) / s;
      await animate(clamp(dist * 6, 120, 320), g, u => { rays.white = u; });
      // It strikes: a flash of white, and the pest is gone in sparks of red, green and blue.
      const hit = aim(mite);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', '#FFFFFF', ...t.bars.map(b => barColor(look, b.i, 0))], 16, 12, 0, 460);
      fx.star(hit.x, hit.y - 3 * s, 380);
      mite.hit = 1;
      if (!mite.foe) killMite(mite);
      await wait(260, g);
      mite.hit = 0;
      await animate(220, g, u => { rays.alpha = 1 - u; for (const b of t.bars) b.glow = 1 - u; });
    } finally {
      props.delete(rays);
      t.end();
      p.eyes = 'center';
    }
    await wait(200, g);
  },
};

const flash = {
  label: 'A dazzling flash',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, look = lookOf(me);
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 18 * s, 500);
    const t = trio(me), white = mixColor(look, 'white', 0);
    const burst = { kind: 'rgbFlash', owner: me, r: 0, a: 0, drawFront() {
      if (burst.a <= 0) return;
      const ctx = env.ctx, base = ctx.globalAlpha, x = me.x + huddleDx(me, 1) * s, y = me.y - 8 * s;
      ctx.fillStyle = '#FFFFFF';
      for (const [k, a] of [[1, 0.35], [0.7, 0.5], [0.4, 0.8]]) {
        ctx.globalAlpha = base * burst.a * a;
        ctx.beginPath(); ctx.arc(x, y, burst.r * k, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.globalAlpha = base;
    } };
    try {
      // They huddle up into one white pixel, glowing brighter and brighter...
      for (const b of t.bars) b.eyes = 'shut';
      const from = t.bars.map(b => b.dx);
      await animate(160, g, u => { for (const b of t.bars) b.dx = lerp(from[b.i], huddleDx(me, b.i), u); });
      for (const b of t.bars) b.alpha = 0;
      t.pixel = { a: 1, glow: { color: white, a: 0.3 } };
      await animate(600, g, u => { t.pixel.glow.a = 0.3 + 0.7 * u; });
      // ...and it goes off like a camera flash.
      props.add(burst);
      fx.burst(me.x, me.y - 8 * s, s, ['#FFFFFF', white], 18, 16, 0, 420);
      mite.hit = 1;
      if (!mite.foe) killMite(mite);
      await animate(420, g, u => { burst.r = lerp(6, 34, u) * s; burst.a = 1 - u * u; });
      mite.hit = 0;
      // Three again, blinking.
      t.pixel = null;
      for (const b of t.bars) { b.alpha = 1; b.dx = from[b.i]; b.eyes = 'open'; b.k = 1; }
      await wait(90, g);
      for (const b of t.bars) b.k = 0;
      await wait(200, g);
    } finally {
      props.delete(burst);
      t.end();
      squish(me, 0);
      p.eyes = 'center';
    }
    await wait(200, g);
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'beam', move: beam, near: 1, far: 4, duel: 2, reach: BEAM_REACH },
  { id: 'flash', move: flash, near: 4, far: 1, duel: 1, reach: FLASH_REACH },
];

export default {
  label: 'Mixed light and a dazzling flash',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
