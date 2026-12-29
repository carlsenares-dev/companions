// A color-mixing dance (RGB): the three pop apart and step out a little, and then two by two they
// hop together and glow in the color they make: red and green yellow, green and blue cyan; then
// green springs high up out of the middle, and red and blue slide together under it, magenta, and
// part again just in time for green to land back between them. Last, all three huddle up close and
// glow into one white pixel, which gives a happy little bounce, and they pop back apart and bow,
// one after another.

import { may, wait, animate, lerp, rand, easeInOut, clockNow } from '../core.js';
import { blendHex } from '../color.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { trio, hop, homeDx, huddleDx, lookOf, barColor, mixColor, mixLetters, W } from './rgbbars.js';

const OUT = 3;                   // how far the outer two step out, its pixels

// Bars `bs` light up in `mix` together: a glow comes up round them, a little burst of their color,
// a happy hop together with eyes shut, and the glow goes down again.
export async function glowTogether(g, t, bs, mix, hold = 520) {
  const me = g.me, look = lookOf(me), s = me.s;
  for (const b of bs) { b.mix = mix; b.eyes = 'shut'; }
  const x = me.x + (bs.reduce((a, b) => a + b.dx, 0) / bs.length) * s, y = me.y - 6 * s;
  fx.burst(x, y, s, [mixColor(look, mix, 0), '#FFFFFF'], 10, 8, 0, 380);
  await animate(180, g, u => { for (const b of bs) b.glow = u; });
  await Promise.all(bs.map(b => hop(g, b, b.dx, 0, { height: 2.5, ms: 300 })));
  for (const b of bs) b.eyes = 'shut';
  await wait(hold, g);
  await animate(200, g, u => { for (const b of bs) b.glow = 1 - u; });
  for (const b of bs) { b.mix = null; b.glow = 0; b.eyes = 'open'; }
}

// All three huddle up close and glow into one white pixel, hold it with a happy bounce, and pop
// back apart where they stood together. (With `heart`: a heart floats up from it, made up.)
export async function huddleUp(g, t, { heart = false, bounce = true } = {}) {
  const me = g.me, look = lookOf(me), s = me.s, from = t.bars.map(b => b.dx);
  for (const b of t.bars) b.eyes = 'shut';
  await animate(160, g, u => { for (const b of t.bars) b.dx = lerp(from[b.i], huddleDx(me, b.i), u); });
  const white = mixColor(look, 'white', 0);
  for (const b of t.bars) b.alpha = 0;
  t.pixel = { a: 1, up: 0, glow: { color: white, a: 1 } };
  fx.burst(me.x, me.y - 5 * s, s, [white, '#FFFFFF', ...[0, 1, 2].map(i => barColor(look, i, 0))], 14, 11, 0, 420);
  fx.star(me.x + 6 * s, me.y - 10 * s, 420);
  if (heart) fx.heart(me.x, me.y - 13 * s, s);
  await wait(200, g);
  if (bounce) await animate(340, g, u => { t.pixel.up = 4 * 2.5 * u * (1 - u); });
  await animate(420, g, u => { t.pixel.glow.a = 1 - 0.6 * u; });
  // Pop: three again, each where it stood.
  t.pixel = null;
  for (const b of t.bars) { b.alpha = 1; b.dx = homeDx(me, b.i); b.k = 1; b.eyes = 'open'; }
  fx.burst(me.x, me.y - 5 * s, s, [0, 1, 2].map(i => barColor(look, i, 0)), 9, 9, 0, 300);
  await wait(80, g);
  for (const b of t.bars) b.k = 0;
}

// Two bars at a time warm to their shared color, then all three turn white and cool.
async function quiet(g) {
  const me = g.me, tint = me.tint, eyes = me.pose.eyes;
  if (!me.anchor) return;
  try {
    for (const [bars, mix] of [[[0, 1], 'yellow'], [[1, 2], 'cyan'], [[0, 2], 'magenta'], [[0, 1, 2], 'white']]) {
      const letters = bars.flatMap(i => Object.entries(mixLetters(i, mix)));
      const paint = k => {
        const look = lookOf(me), now = clockNow();
        const colors = new Map(letters.map(([a, b]) => {
          const from = look.color('@' + a, 0, 0, now), to = look.color('@' + b, 0, 0, now);
          return [from, blendHex(from, to, k)];
        }));
        me.tint = c => {
          const color = colors.get(c) ?? c;
          return tint ? tint(color) : color;
        };
      };
      await animate(1050, g, t => paint(easeInOut(t)));
      if (mix === 'white') me.pose.eyes = 'closed';
      await wait(mix === 'white' ? 1000 : 550, g);
      await animate(1050, g, t => paint(1 - easeInOut(t)));
    }
  } finally {
    me.tint = tint;
    me.pose.eyes = eyes;
  }
}

export default {
  label: 'Mixes colors',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    turn(me, 0);
    setShape(me, 'normal', 'front');
    const q = baseOf(me.anchor).geom(), s = me.s;
    // Room to step out a little either side (else they dance where they stand).
    const out = q && me.x - q.x1 > 12 * s && q.x2 - me.x > 12 * s ? OUT : 0;
    squish(me, 1);
    await wait(120, g);
    squish(me, 0);
    const t = trio(me), [R, G, B] = t.bars;
    try {
      // Out they step, the outer two.
      await Promise.all([hop(g, R, homeDx(me, 0) - out, 0, { height: 3 }), hop(g, B, homeDx(me, 2) + out, 0, { height: 3 })]);
      for (const b of t.bars) b.eyes = 'open';
      await wait(250, g);
      // Red and green: green hops over to red, and they glow yellow.
      await hop(g, G, R.dx + W, 0, { height: 3 });
      await glowTogether(g, t, [R, G], 'yellow');
      // Green and blue: over it hops to blue, cyan.
      await hop(g, G, B.dx - W, 0, { height: 3.5 });
      await glowTogether(g, t, [G, B], 'cyan');
      // Red and blue: green springs high out of the middle, and they slide together under it.
      const mid = (R.dx + B.dx) / 2, rx = R.dx, bx = B.dx;
      G.eyes = 'up';
      const leap = hop(g, G, homeDx(me, 1), 0, { height: 18, ms: 1500, flip: rand(0, 1) < 0.5 ? 1 : -1 });
      leap.catch(() => {});
      await wait(250, g);
      await animate(220, g, u => { R.dx = lerp(rx, mid - W / 2, u); B.dx = lerp(bx, mid + W / 2, u); });
      R.mix = B.mix = 'magenta'; R.eyes = B.eyes = 'shut';
      fx.burst(me.x + mid * s, me.y - 6 * s, s, [mixColor(lookOf(me), 'magenta', 0), '#FFFFFF'], 10, 8, 0, 380);
      await animate(160, g, u => { R.glow = B.glow = u; });
      await wait(320, g);
      await animate(160, g, u => { R.glow = B.glow = 1 - u; });
      R.mix = B.mix = null; R.glow = B.glow = 0; R.eyes = 'left'; B.eyes = 'right';
      await animate(200, g, u => { R.dx = lerp(mid - W / 2, rx, u); B.dx = lerp(mid + W / 2, bx, u); });
      await leap;
      for (const b of t.bars) b.eyes = 'open';
      await wait(200, g);
      // Back together, and all three: one white pixel.
      await Promise.all([hop(g, R, homeDx(me, 0), 0, { height: 2 }), hop(g, B, homeDx(me, 2), 0, { height: 2 })]);
      await huddleUp(g, t);
      // A bow each, one after another.
      for (const b of t.bars) { b.eyes = 'shut'; b.k = 2; await wait(170, g); b.k = 0; b.eyes = 'open'; }
    } finally {
      t.end();
    }
    await wobble(g, 1);
    await wait(300, g);
  },
};
