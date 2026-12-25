// Fighting the way a pixel can (Bit), a different move each time: up close it springs onto the pest
// and squashes it flat; further off it flicks pixels at it, one after another; and now and then it
// pixelates it: the pest breaks up into a coarse mosaic of its own colors, the blocks jitter, grow
// coarser and blink out one by one, and it's gone.
//
// In a duel it fights up close ("range": "near") and picks among the three: the flicked pixels still
// land from afar (reach), and the mosaic is its big one (it costs the other two hits): the other itself turns into
// coarse pixels where it stands, coarser and coarser, until they burst off it.

import { env, wait, animate, lerp, clamp, hash, weighted } from '../core.js';
import { clockNow } from '../clock.js';
import { drawCompanion, pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { topOf } from '../pests.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, wobble, turn, arcHeight } from './bounce.js';
import { grab, homeOf, put, sizeOf, throwOut } from './caught.js';

const FAR = 20;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart its flicked pixels still land in a duel (screen-size pixels)
const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// Up close: down it squashes, springs over onto the pest and lands on it flat as a pancake. A bug is
// squashed (in a duel the other is knocked back), and it springs back off and wobbles into shape.
const squashFlat = {
  label: 'Squash',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 13 * s, 500);
    me.moving = true;
    try {
      squish(me, 2);
      await wait(130, g);
      const on = topOf(mite), x0 = me.x, up = arcHeight(-on.h, 8 * s);
      p.eyes = 'down';
      await animate(440, g, t => {
        me.x = lerp(x0, on.x, t);
        me.jump = lerp(0, on.h, t) + 4 * up * t * (1 - t);
        squish(me, t < 0.15 ? -1 : t < 0.6 ? -2 : -1);
      });
      // Splat on top of it.
      squish(me, 4);
      fx.burst(me.x, me.y - on.h, s, [...SPARK, ...mite.colors.slice(0, 2)], 12, 10, 0, 320);
      mite.hit = 1;
      await wait(320, g);                                           // flat on it a moment
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      // Off it springs, back the way it came.
      const lo = geo ? geo.x1 + 8 * s : -Infinity, hi = geo ? geo.x2 - 8 * s : Infinity;
      const x1 = clamp(on.x - dir * 13 * s, lo, hi), down = arcHeight(on.h, 6 * s);
      p.eyes = 'center';
      await animate(420, g, t => {
        me.x = lerp(on.x, x1, t);
        me.jump = lerp(on.h, 0, t) + 4 * down * t * (1 - t);
        squish(me, t < 0.8 ? -1 : 0);
      });
      me.jump = 0;
      squish(me, 3);
      await wait(80, g);
      await wobble(g, 3);
    } finally {
      me.moving = false; me.jump = 0;
      squish(me, 0);
      p.eyes = 'center';
    }
    stayHere(me, base);
  },
};

// A pixel in flight, drawn in front of everyone: a square of `color` at (x, y), `s` big (a big one is lit from above).
function pixelProp(me) {
  const pixels = [];
  const prop = { kind: 'flickedPixels', owner: me, pixels, drawFront(now) {
    const ctx = env.ctx;
    for (const q of pixels) {
      if (!q.flying) continue;
      const x = Math.round(q.x - q.s / 2), y = Math.round(q.y - q.s / 2), e = me.s;
      ctx.fillStyle = q.color(now);
      ctx.fillRect(x, y, q.s, q.s);
      if (q.s < 3 * e) continue;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'; ctx.fillRect(x, y, q.s, e);
      ctx.fillStyle = 'rgba(0, 20, 60, 0.28)'; ctx.fillRect(x, y + q.s - e, q.s, e);
    }
  } };
  props.add(prop);
  return prop;
}

// In a duel the other has to see them come: a handful of big ones (CHUNK of its pixels each), the next on its way before the
// one before it is there, so that they strike as one. Once the other is out of the way, those still flying fall down.
const CHUNK = 4, NEXT = 120;
async function handful(g, mite, shots, from) {
  const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, flights = [], color = now => me.look.color('@main', 0, 0, now);
  for (let k = 0; k < 3 && !mite.missed; k++) {
    const a = from(), shot = { x: a.x, y: a.y, s: CHUNK * s, color, flying: true }, dist = Math.abs(mite.x - a.x) / s, up = clamp(dist * 0.25, 3, 9) * s;
    shots.pixels.push(shot);
    squish(me, -1);
    const flight = animate(clamp(dist * 12, 260, 480), g, t => {
      if (!shot.flying) return;
      if (mite.missed) {
        shot.flying = false;
        fx.emit({ kind: 'square', x: shot.x, y: shot.y, vx: dir * 10 * s, vy: -6 * s, g: 110 * s, life: 420, size: CHUNK * s / env.S, color: color(clockNow()), shrink: true, fade: 1 });
        return;
      }
      shot.x = lerp(a.x, mite.x, t);
      shot.y = lerp(a.y, mite.y - 2 * mite.s, t) - Math.sin(Math.PI * t) * up;
      fx.emit({ kind: 'square', x: shot.x - dir * CHUNK * s / 2, y: shot.y, life: 200, size: 1.6, color: SPARK[2], shrink: true, fade: 0.6 });
    }).then(() => {
      if (!shot.flying) return;
      shot.flying = false;
      mite.hit = 1; mite.hit = 0;
      fx.burst(shot.x, shot.y, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 10, 0, 300);
    });
    flight.catch(() => {});                                       // (cut short: whoever waits for it below says so)
    flights.push(flight);
    await wait(NEXT / 2, g);
    squish(me, 1);
    await wait(NEXT / 2, g);
  }
  await Promise.all(flights);
}

// From afar: three of its pixels, flicked off its top corner one after another, each in a little
// arc at the pest; the last one knocks it over.
const flick = {
  label: 'Pixel shots',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    const W = me.design.body.art[0].length, corner = dir > 0 ? W - 2 : 1;
    const shots = pixelProp(me), color = now => me.look.color('@main', 0, 0, now);
    try {
      squish(me, 1);
      await wait(200, g);
      if (mite.foe) await handful(g, mite, shots, () => pointOf(me, [corner, 1]));
      else for (let k = 0; k < 3; k++) {
        const from = pointOf(me, [corner, 1]), shot = { x: from.x, y: from.y, s, color, flying: true };
        shots.pixels.push(shot);
        squish(me, -1);
        fx.emit({ kind: 'square', x: from.x, y: from.y, vx: dir * 6 * s, vy: -4 * s, life: 220, size: 0.5, color: '#FFFFFF', shrink: true, fade: 0.9 });
        const to = { x: mite.x, y: mite.y - 2 * mite.s }, dist = Math.abs(to.x - from.x) / s;
        const flight = animate(clamp(dist * 14, 340, 640), g, t => {
          shot.x = lerp(from.x, to.x, t);
          shot.y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * clamp(dist * 0.3, 3, 12) * s;
        });
        if (k < 2) {
          flight.then(() => { shot.flying = false; fx.burst(shot.x, shot.y, s, SPARK, 5, 6, 0, 220); }).catch(() => {});
          await wait(200, g);
          squish(me, 1);
          await wait(140, g);
          continue;
        }
        await flight;
        shot.flying = false;
        fx.burst(shot.x, shot.y, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 9, 0, 300);
        mite.hit = 1;
        killMite(mite);
      }
      squish(me, 0);
      await wait(300, g);
    } finally {
      props.delete(shots);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// The big one: its eyes go wide and the pest pixelates. A coarse mosaic of the pest's own colors
// covers it, the blocks jitter and grow coarser, and blink out one by one; the pest is gone with them.
function mosaicProp(me, at, cols, rows, colors) {
  const prop = { kind: 'mosaic', owner: me, k: 0, gone: 0, drawFront(now) {
    const ctx = env.ctx, base = ctx.globalAlpha, s = me.s, size = Math.round(lerp(2, 3, prop.k)) * s;
    const c0 = at().x - (cols * size) / 2, r0 = at().y - (rows * size) / 2, tick = Math.floor(now / 90);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (hash(c, r, 5) < prop.gone) continue;                     // blinked out already
      const h = hash(c + 9, r + 9, tick);
      ctx.globalAlpha = base * (h < 0.12 ? 0.6 : 1);
      ctx.fillStyle = colors[Math.floor(hash(c, r, tick) * colors.length)];
      ctx.fillRect(Math.round(c0 + c * size + (h < 0.2 ? s : 0)), Math.round(r0 + r * size), size, size);
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

// In a duel: the other one as it stands there, in squares of `size` of its own pixels, the colors its own, every other one a bit
// lighter or darker (one of a single color would only be a block). The rows shake.
const fine = document.createElement('canvas'), fineCtx = fine.getContext('2d'), tiles = document.createElement('canvas'), tilesCtx = tiles.getContext('2d');
function coarseProp(me, mite) {
  const copy = {}, prop = { kind: 'coarse', owner: me, size: 2, drawFront(now) {
    const F = mite.foe, { w, h } = sizeOf(F), n = prop.size, k = F.s, cols = Math.ceil((w + 12) / n), rows = Math.ceil((h + 10) / n);
    if (mite.mode !== 'held') return;
    // (One of its pixels is one of the canvas's here: small, then square by square. Its feet are at a square's lower edge.)
    fine.width = cols * n; fine.height = rows * n;
    const ctx = env.ctx;
    env.ctx = fineCtx;
    try { drawCompanion(Object.assign(copy, F, { x: fine.width / 2, y: fine.height - n, s: 1, rot: 0, alpha: 1, jump: 0, bob: 0, sink: 0, chute: 0, think: false, tint: null }), now); } finally { env.ctx = ctx; }
    tiles.width = cols; tiles.height = rows;
    tilesCtx.imageSmoothingEnabled = false;
    tilesCtx.drawImage(fine, -0.25 / n, -0.25 / n, cols, rows);      // (of each square the pixel in its middle: a hair past it, never between two)
    tilesCtx.globalCompositeOperation = 'source-atop';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const h = hash(c, r, n); if (h < 0.6) { tilesCtx.fillStyle = h < 0.3 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(0, 0, 0, 0.18)'; tilesCtx.fillRect(c, r, 1, 1); } }
    const x0 = F.x - (fine.width / 2) * k, y0 = F.y - (fine.height - n) * k, tick = Math.floor(now / 70);
    for (let r = 0; r < rows; r++) {
      const off = hash(r, tick, 3) < 0.3 ? (hash(r, tick, 7) < 0.5 ? -k : k) : 0;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.beginPath(); ctx.rect(Math.round(x0) - k, Math.round(y0) + r * n * k, cols * n * k + 2 * k, n * k); ctx.clip();
      ctx.drawImage(tiles, Math.round(x0) + off, Math.round(y0), cols * n * k, rows * n * k);
      ctx.restore();
    }
  } };
  props.add(prop);
  mite.alpha = 0;
  return prop;
}
async function pixelateOther(g, mite) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, dir = Math.sign(F.x - me.x) || 1;
  let coarse = null;
  try {
    // It stares, eyes wide, and pixels run over to the other.
    p.eyes = 'wide';
    squish(me, 1);
    await wait(200, g);
    squish(me, -1);
    const near = () => F.x - dir * (sizeOf(F).w / 2) * F.s, x0 = me.x + dir * (me.shape.bw / 2) * s;
    for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: x0 - dir * (k * 5 % 8) * s, y: me.y - (3 + k % 4 * 2) * s, vx: (near() - x0 + dir * 4 * s) / 0.24, vy: (k % 3 - 1) * 5 * s, life: 260, size: 1, color: SPARK[k % 3] });
    await wait(240, g);
    if (!grab(mite)) { squish(me, 0); await wait(300, g); return; }
    const home = homeOf(mite), s0 = mite.s;
    coarse = coarseProp(me, mite);
    // Coarser and coarser.
    for (const size of [2, 3, 4]) {
      coarse.size = size;
      squish(me, size % 2 ? 0 : -1);
      fx.burst(F.x, F.y - (sizeOf(F).h / 2) * s0, s, SPARK, 5, 9, 0, 220);
      await animate(190, g, t => { put(mite, { x: home().x + (Math.floor(t * 6) % 2 ? 1 : -1) * 0.5 * s, y: home().y, s: s0 }); });
    }
    // They burst off it: there it is again, in one piece.
    props.delete(coarse); coarse = null;
    squish(me, 2);
    const { w, h } = sizeOf(F);
    for (let k = 0; k < 18; k++) fx.emit({ kind: 'square', x: F.x + (hash(k, 1, 2) - 0.5) * w * s0, y: F.y - hash(k, 3, 4) * h * s0, vx: (hash(k, 5, 6) - 0.5) * 60 * s, vy: -(4 + 18 * hash(k, 7, 8)) * s, g: 90 * s, life: 420, size: 2.6, color: mite.colors[k % mite.colors.length], shrink: true, fade: 1 });
    await throwOut(g, mite, home, { ms: 340, high: 6 });
    mite.down();
    squish(me, 0);
    await wait(60, g);
  } finally {
    if (coarse) props.delete(coarse);
    squish(me, 0);
    p.eyes = 'center';
  }
}

const pixelate = {
  label: 'Pixelate',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    if (mite.foe) { await pixelateOther(g, mite); return; }
    await miteTo(g, mite, me.x + dir * 16 * s, 500);
    let mosaic = null;
    try {
      // It stares, eyes wide, with a little squash.
      p.eyes = 'wide';
      squish(me, 1);
      await wait(260, g);
      squish(me, -1);
      // The mosaic: over the pest, in its colors.
      const at = () => ({ x: mite.x, y: mite.y - 2 * mite.s });
      mosaic = mosaicProp(me, at, 4, 3, mite.colors);
      await wait(200, g);
      // The pest is all mosaic now: gone.
      mite.alive = false; props.delete(mite);
      squish(me, 0);
      await animate(420, g, t => { mosaic.k = t; });
      // The blocks blink out one by one.
      await animate(520, g, t => { mosaic.gone = t; });
      fx.burst(at().x, at().y, s, SPARK, 8, 8, 0, 300);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      if (mosaic) props.delete(mosaic);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'squash', move: squashFlat, near: 4, far: 1, duel: 2 },
  { id: 'flick', move: flick, near: 1, far: 4, duel: 2, reach: AFAR },
  { id: 'pixelate', move: pixelate, near: 1.5, far: 1, duel: 1.2, power: 2 },
];

export default {
  label: 'Pixel attacks',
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
