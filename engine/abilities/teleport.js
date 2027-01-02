// Uses if present: no looks, points or letters (the specks take its main color).
//
// Teleporting: specks of light swirl in the space it takes up, it's gone in a blink with a trail of
// them streaming along the way it jumps, and it appears at the other end in a cloud of them. They're
// in its own color (its skin's), with soft white and gold.

import { clockNow } from '../clock.js';
import { animate, wait, rand, pick, lerp } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';

const LIGHT = ['#FFFFFF', '#FFF6DC', '#FFE3A0'];   // soft white and gold

function specksOf(me) {
  const now = clockNow();
  return [...LIGHT, me.look.color('@main', 0, 0, now), me.look.color('@+main', 0, 0, now)];
}

// n specks at random in the space its body takes up (also while it's invisible), drifting a little.
function cloud(me, n) {
  const s = me.s, w = (me.shape.bw / 2) * s, h = (me.shape.bh + me.shape.leg) * s, colors = specksOf(me);
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: me.x + rand(-w, w), y: me.y - rand(0, h), vx: rand(-3, 3) * s, vy: rand(-4, 2) * s, life: rand(450, 900),
      size: rand(0.6, 1), color: pick(colors), shrink: true, fade: 0.9 });
  }
}

// Specks strewn along the way from one place to the other, at its height.
function trail(me, from, to) {
  const s = me.s, h = (me.shape.bh + me.shape.leg) * s, w = (me.shape.bw / 2) * s, colors = specksOf(me);
  const n = Math.min(60, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / (2 * s)) + 10);
  for (let i = 0; i < n; i++) {
    const k = Math.random();
    fx.emit({ kind: 'square', x: lerp(from.x, to.x, k) + rand(-w, w), y: lerp(from.y, to.y, k) - rand(0, h), vx: rand(-2, 2) * s, vy: rand(-3, 1) * s,
      life: rand(500, 1000), size: rand(0.5, 0.9), color: pick(colors), shrink: true, fade: 0.85 });
  }
}

export default {
  label: 'Teleports',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, from = { x: me.x, y: me.y }, end = spotPoint(me, spot);
    if (!end) return;
    try {
      cloud(me, 24);                                    // gone in a blink
      await animate(110, g, t => { me.alpha = 1 - t; });
      trail(me, from, end);
      await wait(180, g);
      Object.assign(me, spotPoint(me, spot) || end, { s: spotScale(me, spot) });   // (the spot may have moved meanwhile)
      cloud(me, 24);                                    // and there
      await animate(110, g, t => { me.alpha = t; });
    } finally { me.alpha = 1; }
    await wait(120, g);
  },
};
