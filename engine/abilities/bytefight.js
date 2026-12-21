// Fighting the way a byte can (Byte), a different move each time. Up close it springs up over the
// pest, hangs there a moment like a falling block about to drop, and drops straight down on it: a
// thud, its cells flash white, dust flies. Or it shifts a bit out at it: its lit cells run along
// toward the pest, and the cell at that end shoots out and lands on the pest like a little block,
// then hops back into its place. From further off it streams ones and zeros at it, its cells
// flickering, the digits pelting the pest until the last one knocks it over.
//
// In a duel it fights up close ("range": "near") and picks among the three: the stream still lands
// from afar (reach), and the drop is its big one (it costs the other two hits).

import { env, wait, animate, lerp, clamp, rand, weighted } from '../core.js';
import { pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { glyph } from '../pixelfont.js';
import * as fx from '../particles.js';
import { squish, wobble, turn, arcHeight } from './bounce.js';
import { ALL, showBits, cellOrigin, cellsProp } from './bitcells.js';

const FAR = 24;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart its stream still lands in a duel (screen-size pixels)
const SPARK = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];
const DUST = ['#E9E2D8', '#D8CFC2'];
const DIGITS = ['@D', '@d', '@main'];   // the ones and zeros, in its own colors

// How tall what it lands on is, and where its middle is.
const topOf = mite => (mite.foe ? { x: mite.foe.x, h: (mite.foe.shape.bh + mite.foe.shape.leg) * mite.foe.s } : { x: mite.x, h: 4 * mite.s });

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// Up close: up over it, a moment hanging there, and down like a block.
const blockDrop = {
  label: 'Drops on it like a block',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 20 * s, 500);
    me.moving = true;
    try {
      squish(me, 2);
      await wait(150, g);
      // Up and over, keeping its shape: a block doesn't stretch.
      const on = topOf(mite), x0 = me.x, high = on.h + 14 * s, up = arcHeight(-high, 4 * s);
      squish(me, 0);
      p.eyes = 'down';
      await animate(420, g, t => { me.x = lerp(x0, on.x, t); me.jump = lerp(0, high, t) + 4 * up * t * (1 - t); });
      // A moment up there, trembling, like a block about to drop...
      await animate(260, g, t => { me.x = on.x + (Math.floor(t * 12) % 2 ? 0.5 : -0.5) * s * (t > 0.3 ? 1 : 0); });
      me.x = on.x;
      // ...and down: thud.
      await animate(130, g, t => { me.jump = lerp(high, on.h, t * t); });
      squish(me, 3);
      showBits(me, ALL, { white: ALL });
      fx.burst(me.x - 12 * s, me.y - on.h, s, DUST, 6, 8, 0, 360);
      fx.burst(me.x + 12 * s, me.y - on.h, s, DUST, 6, 8, 0, 360);
      fx.burst(me.x, me.y - on.h, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 10, 0, 320);
      mite.hit = 1;
      await wait(110, g);
      showBits(me, ALL);
      await wait(250, g);
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      // Off it hops, back the way it came.
      const lo = geo ? geo.x1 + 15 * s : -Infinity, hi = geo ? geo.x2 - 15 * s : Infinity;
      const x1 = clamp(on.x - dir * 20 * s, lo, hi), down = arcHeight(on.h, 5 * s);
      p.eyes = 'center';
      squish(me, 0);
      await animate(400, g, t => { me.x = lerp(on.x, x1, t); me.jump = lerp(on.h, 0, t) + 4 * down * t * (1 - t); });
      me.jump = 0;
      squish(me, 3);
      await wait(80, g);
      await wobble(g, 3);
    } finally {
      me.moving = false; me.jump = 0;
      squish(me, 0);
      showBits(me, ALL);
      p.eyes = 'center';
    }
    stayHere(me, base);
  },
};

// Up close: the lit cells shift along toward it, and the end cell shoots out onto it.
const bitShift = {
  label: 'Shifts a bit out at it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, W = me.shapes.normal.bw;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * (W / 2 + 8) * s, 500);
    const bit = dir > 0 ? 4 : 7;                          // the top cell at its end nearer the pest
    let cell = null;
    try {
      // Shift, shift, shift: a lit cell runs along each row to that end (bits 7-4 on top, 3-0 below).
      const steps = dir > 0 ? [0x88, 0x44, 0x22, 0x11] : [0x11, 0x22, 0x44, 0x88];
      for (const v of steps) { showBits(me, v); squish(me, 1); await wait(110, g); squish(me, 0); await wait(70, g); }
      // Out it shoots, over onto the pest, and lands on it like a little block.
      showBits(me, ALL);
      p.variant = dir > 0 ? 'popped' : 'popleft';
      const from = cellOrigin(me, bit), on = topOf(mite), to = { x: on.x - 3.5 * s, y: me.y - on.h - 7 * s }, k = { x: from.x, y: from.y, eyes: 'wide' };
      cell = cellsProp(me, b => (b === bit ? { ...k, s } : null));
      await animate(380, g, t => { k.x = lerp(from.x, to.x, t); k.y = lerp(from.y, to.y, t) - 4 * 6 * s * t * (1 - t); });
      fx.burst(on.x, me.y - on.h, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 9, 0, 300);
      mite.hit = 1;
      k.eyes = 'shut';
      await wait(280, g);
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      // Back it hops, into its place: click.
      k.eyes = 'open';
      const x1 = k.x, y1 = k.y;
      await animate(360, g, t => { const back = cellOrigin(me, bit); k.x = lerp(x1, back.x, t); k.y = lerp(y1, back.y, t) - 4 * 7 * s * t * (1 - t); });
      props.delete(cell); cell = null;
      p.variant = null;
      fx.star(cellOrigin(me, bit).x + 3.5 * s, me.y - 15 * s, 360);
      squish(me, 2);
      await wobble(g, 2);
    } finally {
      if (cell) props.delete(cell);
      p.variant = null;
      showBits(me, ALL);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// From afar: a stream of ones and zeros, drawn in front of everyone, flying at it.
function digitsProp(me) {
  const digits = [];
  const prop = { kind: 'dataStream', owner: me, digits, drawFront(now) {
    const ctx = env.ctx, k = Math.max(1, Math.round(me.s * 0.8));
    for (const d of digits) {
      if (!d.flying) continue;
      ctx.fillStyle = me.look.color(d.color, 0, 0, now);
      glyph(d.ch).forEach((row, r) => [...row].forEach((c, i) => { if (c === '#') ctx.fillRect(Math.round(d.x) + (i - 1) * k, Math.round(d.y) + (r - 2) * k, k, k); }));
    }
  } };
  props.add(prop);
  return prop;
}

const dataStream = {
  label: 'Streams ones and zeros at it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, W = me.design.body.art[0].length;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 34 * s, 500);
    const stream = digitsProp(me), n = 8;
    try {
      // Its cells flicker as it works it out...
      await animate(450, g, t => { showBits(me, Math.floor(rand(0, 256)) | (t > 0.9 ? ALL : 0)); });
      showBits(me, ALL);
      // ...and out they stream, one after another, in a little arc.
      const flights = [];
      for (let i = 0; i < n; i++) {
        const from = pointOf(me, [dir > 0 ? W - 1 : 0, 5]), d = { x: from.x, y: from.y, ch: Math.random() < 0.5 ? '1' : '0', color: DIGITS[i % 3], flying: true };
        stream.digits.push(d);
        squish(me, i % 2 ? 0 : 1);
        const to = { x: mite.x, y: mite.y - 2 * mite.s }, dist = Math.abs(to.x - from.x) / s;
        const flight = animate(clamp(dist * 11, 300, 560), g, t => {
          d.x = lerp(from.x, to.x, t);
          d.y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * clamp(dist * 0.25, 3, 10) * s;
        }).then(() => { d.flying = false; fx.burst(d.x, d.y, s, SPARK, 3, 5, 0, 200); });
        flight.catch(() => {});
        flights.push(flight);
        await wait(90, g);
      }
      squish(me, 0);
      await flights[n - 1];
      fx.burst(mite.x, mite.y - 2 * mite.s, s, [...SPARK, ...mite.colors.slice(0, 2)], 10, 9, 0, 300);
      mite.hit = 1;
      killMite(mite);
      await wait(350, g);
    } finally {
      props.delete(stream);
      showBits(me, ALL);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'drop', move: blockDrop, near: 3, far: 1, duel: 1.2, power: 2 },
  { id: 'shift', move: bitShift, near: 2.5, far: 0.5, duel: 1.5, reach: 20 },
  { id: 'stream', move: dataStream, near: 1, far: 4, duel: 2, reach: AFAR },
];

export default {
  label: 'Drops on it, shifts a bit out at it or streams ones and zeros',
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

