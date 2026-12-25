// Fighting the way a pixel can (Bit), a different move each time: up close it springs onto the pest
// and squashes it flat; further off it flicks pixels at it, one after another; and now and then it
// pixelates it: the pest breaks up into a coarse mosaic of its own colors, the blocks jitter, grow
// coarser and blink out one by one, and it's gone.
//
// In a duel it fights up close ("range": "near") and picks among the three: the flicked pixels still
// land from afar (reach), and the mosaic is its big one (it costs the other two hits).

import { env, wait, animate, lerp, clamp, hash, weighted } from '../core.js';
import { clockNow } from '../clock.js';
import { pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { topOf } from '../pests.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, wobble, turn, arcHeight } from './bounce.js';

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
  label: 'Squashes it flat',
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
  label: 'Flicks pixels at it',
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
// covers it, the blocks jitter and grow coarser, and blink out one by one; the pest is gone with them
// (in a duel the other takes a hard blow and pops back).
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

const pixelate = {
  label: 'Pixelates it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 16 * s, 500);
    let mosaic = null;
    try {
      // It stares, eyes wide, with a little squash.
      p.eyes = 'wide';
      squish(me, 1);
      await wait(260, g);
      squish(me, -1);
      // The mosaic: over the pest (or the other companion), in its colors.
      const foe = mite.foe, b = foe?.bbox;
      const at = () => (foe && foe.bbox ? { x: (foe.bbox.l + foe.bbox.r) / 2, y: (foe.bbox.t + foe.bbox.b) / 2 } : { x: mite.x, y: mite.y - 2 * mite.s });
      const cols = b ? clamp(Math.round((b.r - b.l) / (2 * s)), 3, 8) : 4, rows = b ? clamp(Math.round((b.b - b.t) / (2 * s)), 3, 9) : 3;
      mosaic = mosaicProp(me, at, cols, rows, mite.colors);
      await wait(200, g);
      // The pest is all mosaic now: gone. (In a duel: the blow.)
      if (foe) mite.hit = 1;
      else { mite.alive = false; props.delete(mite); }
      squish(me, 0);
      await animate(420, g, t => { mosaic.k = t; });
      // The blocks blink out one by one.
      await animate(520, g, t => { mosaic.gone = t; });
      fx.burst(at().x, at().y, s, SPARK, 8, 8, 0, 300);
      if (foe) mite.hit = 0;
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
  label: 'Squashes, flicks pixels, pixelates',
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
