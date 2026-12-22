// Splitting into little Bits, a living pixel's game (Bit): it squashes down and, pop, it's four
// little Bits of half its size, stacked two on two where it stood. They hop down and out into a row,
// hop one after another like a ripple running along, twice, then hop back into their stack and
// click together into one again, which wobbles, pleased with itself.
//
// The little ones are it at half size, drawn the same way, so they squash and stretch as they hop,
// in its skin.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, rand } from '../core.js';
import { buildCompanion } from '../rig.js';
import { blit, bounds } from '../pixels.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { painted } from './anybody.js';
import { squish, wobble } from './bounce.js';

const N = 4;
const HOP = 420;                 // ms for one hop: crouch, spring, land
const POP = ['#FFFFFF', '#E9F8FF', '#BDE6FA'];

// A little one's squash (+1) or stretch (-1) and how high it is, t ms into a hop of height h.
function hopAt(t, h) {
  const u = t / HOP;
  if (u < 0.2) return { k: 1, up: 0, air: 0 };
  if (u < 0.85) { const a = (u - 0.2) / 0.65; return { k: a < 0.7 ? -1 : 0, up: 4 * h * a * (1 - a), air: a }; }
  return { k: 1, up: 0, air: 1 };
}

// Where a little one is t ms after the split: its x (from where the big one stood), how high (its
// feet, above the surface), its squash and where it looks.
function littleAt(m, t) {
  const hop = m.hops.find(h => t >= h.t0 && t < h.t0 + HOP);
  if (hop) {
    const { k, up, air } = hopAt(t - hop.t0, hop.h);
    return { x: lerp(hop.x0, hop.x1, air), y: lerp(hop.y0, hop.y1, air) + up, k, eyes: hop.x1 > hop.x0 + 1 ? 'right' : hop.x1 < hop.x0 - 1 ? 'left' : 'up' };
  }
  const done = m.hops.filter(h => t >= h.t0 + HOP).pop(), first = m.hops[0];
  const blink = (t + m.i * 530) % 2300 < 130;                // each blinks now and then, not all at once
  return { x: done ? done.x1 : first.x0, y: done ? done.y1 : first.y0, k: 0, eyes: blink ? 'closed' : 'center' };
}

// (In an outfit, the little ones wear it too.)
function littleRig(me, at, now) {
  const base = me.shapes.normal;
  return buildCompanion(me.look.design || me.design, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: at.eyes, outfit: { body: 'none', head: 'none' },
    view: 'front', face: 1, bw: base.bw + at.k, bh: base.bh - at.k, leg: base.leg, extra: me.look.extra, eyeColors: me.look.eyes }, now);
}

function drawLittle(me, m, t, X, Y, little, now) {
  const at = littleAt(m, t), rig = littleRig(me, at, now);
  // (Cells smaller than a point of the screen cover it only in part: drawn again, they fill it.)
  for (let n = little < 1 ? 3 : 1; n > 0; n--) blit(rig.px, X + at.x, Y - at.y, little, now, me.look);
}

export default {
  label: 'Splits into little ones',
  async idle(g) {
    const me = g.me, s = me.s, base = me.anchor && me.anchor.rest !== 'lean' ? baseOf(me.anchor) : null, q = base?.geom();
    if (!q || q.x2 - q.x1 < 44 * s) return;
    // A little one's pixel: half of its own, or less for somebody painted who is wide, so all four stay near.
    const { bw, bh } = me.shapes.normal, tight = painted(me) && (s < 2 || bw > 18);
    let little = tight ? Math.max(0.5, Math.round(s / 2 - 0.5)) : Math.max(1, Math.round(s / 2));
    // All four go in a row on its surface: smaller ones where that's too short for them, and near an end the row
    // moves over as a whole.
    // (Somebody painted counts with its arms: how far it's drawn to each side of its middle.)
    const b = painted(me) && bounds(littleRig(me, { eyes: 'center', k: 0 }, clockNow()).px), left = b ? b.c0 : -bw / 2, right = b ? b.c1 + 1 : bw / 2;
    const gap = () => (b ? little : 2 * s), step = () => (right - left) * little + gap(), long = () => N * step() - gap();
    while (long() > q.x2 - q.x1 && little > 0.25) little = little > 1 ? little - 1 : little / 2;
    const w = bw * little, h = bh * little, ends = (N - 1) / 2 * step();
    const over = clamp(0, q.x1 + ends - left * little - me.x, q.x2 - ends - right * little - me.x);
    // Places relative to where it stands: the stack (two on two, as it was) and the row.
    const stack = i => ({ x: (i % 2 ? 1 : -1) * w / 2, y: i < 2 ? h : 0 });
    const row = i => ({ x: (i - (N - 1) / 2) * step() + over, y: 0 });
    // Each one's hops: down and out into the row (the top two first), a ripple twice, and back.
    const minis = Array.from({ length: N }, (_, i) => {
      const a = stack(i), b = row([0, 3, 1, 2][i]), hops = [];
      const hop = (t0, from, to, height) => hops.push({ t0, x0: from.x, y0: from.y, x1: to.x, y1: to.y, h: height });
      hop(260 + (i < 2 ? 0 : 140) + rand(0, 40), a, b, (i < 2 ? 3 : 5) * little);
      const slot = [0, 3, 1, 2][i];
      for (const wave of [0, 1]) hop(1150 + wave * 820 + slot * 130, b, b, 4 * little);
      hop(3050 + (i < 2 ? 160 : 0) + rand(0, 40), b, a, (i < 2 ? 8 : 4) * little);
      return { i, hops };
    });
    const end = Math.max(...minis.flatMap(m => m.hops.map(hp => hp.t0 + HOP))) + 120;
    // It squashes down and pops apart.
    for (let k = 1; k <= 3; k++) { squish(me, k); await wait(70, g); }
    squish(me, 0);
    fx.burst(me.x, me.y - h / 2, s, POP, 12, 9, 0, 380);
    const t0 = clockNow(), x0 = q.x1, crowd = { kind: 'minibits', owner: me, draw: now => {
      const t = now - t0, at = base.geom() || q, X = me.x + at.x1 - x0, Y = at.y;   // (its surface may have moved)
      // Lower ones first, so a little one on top of another is drawn over it.
      for (const m of [...minis].sort((a, b) => littleAt(a, t).y - littleAt(b, t).y)) drawLittle(me, m, t, X, Y, little, now);
    } };
    props.add(crowd);
    me.alpha = 0;
    try {
      while (clockNow() - t0 < end) await tick(g);
    } finally {
      props.delete(crowd);
      me.alpha = 1;
    }
    // Click: one again, and it wobbles into shape.
    fx.burst(me.x, me.y - h / 2, s, POP, 10, 8, 0, 340);
    fx.star(me.x + 6 * s, me.y - (bh + 2) * s, 500);
    squish(me, 3);
    await wait(90, g);
    await wobble(g, 3);
    await wait(400, g);
  },
};
