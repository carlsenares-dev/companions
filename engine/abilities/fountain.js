// A fountain: it taps the ground beside it with the butt of its trident, and a fountain springs up
// there out of a little pool: a jet in the middle and arcs of water to either side, falling back in
// sparkling drops, with a rainbow in the spray. It admires it a moment, and the fountain sinks back
// into the ground.
//
// The water is its outfit's sea (water.js).

import { env, wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { onSurface } from './weapons.js';
import { waterOf, pool, column, stream, splash, drops, bezier } from './water.js';
import { painted } from './anybody.js';

const BANDS = ['#FF5A5A', '#FFB13D', '#FFE66B', '#6BE07A', '#5AB4FF', '#9A7BFF'];
const BESIDE = 10.5;              // how far its middle is from its side, its pixels (closer, partly behind it, for somebody painted)
const JET = 10;                   // the middle jet's height, its pixels

// A rainbow arc around (x, y), `r` of its pixels at its outer edge, `k` of the way shown (0..1).
function rainbow(me, x, y, r) {
  const s = me.s, cells = [];
  for (let yy = -r; yy < 0; yy++) for (let xx = -r; xx < r; xx++) {
    const band = Math.floor(r - Math.hypot(xx + 0.5, yy + 0.5));
    if (band >= 0 && band < BANDS.length) cells.push([xx, yy, BANDS[band]]);
  }
  const prop = { kind: 'rainbow', owner: me, alpha: 1, k: 0, draw() {
    if (prop.k <= 0) return;
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.5 * prop.k;
    for (const [c, rr, color] of cells) { ctx.fillStyle = color; ctx.fillRect(Math.round(x + c * s), Math.round(y + rr * s), s, s); }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Fountain',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me), side = Math.random() < 0.5 ? 1 : -1, half = me.shapes.normal.bw / 2;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const x = onSurface(me, me.x + side * (half + (painted(me) ? 7.5 : BESIDE)) * s), y = me.y;
    let basin = null, jet = null, bow = null, arcs = [];
    try {
      // A tap of the trident's butt on the ground, and a little pool wells up beside it.
      p.eyes = side > 0 ? 'right' : 'left';
      p.armR = 0.5; await wait(160, g);
      p.armR = 'side';
      fx.burst(me.x + (half + 0.5) * s, y, s, [water[0], water[1]], 5, 5, 10, 260);
      bow = rainbow(me, x, y - 5 * s, 9);
      basin = pool(me, x, y, water, { r: 0 });
      await animate(400, g, t => { basin.r = 6.5 * easeOut(t); });
      // Up springs the fountain: the jet, then the arcs to either side, and the rainbow in the spray.
      jet = column(me, x, y, water, { w: 1 });
      splash(me, x, y, water, 0.8);
      await animate(380, g, t => { jet.h = JET * easeOut(t); });
      arcs = [-1, 1].map(k => stream(me, t => bezier({ x, y: y - (JET - 2) * s }, { x: x + k * 3 * s, y: y - (JET + 4) * s }, { x: x + k * 7 * s, y: y - 8 * s }, { x: x + k * 8 * s, y: y - s }, t), water, { w: 1.6 }));
      await animate(500, g, t => { for (const a of arcs) a.to = easeOut(t); bow.k = t; });
      // It admires it a while: drops sparkle as they fall back into the pool.
      pulse(me, 'stretch');
      await animate(2000, g, t => {
        jet.h = JET + Math.sin(t * 20) * 0.8;
        if (Math.random() < 0.6) drops(me, x + rand(-8, 8) * s, y - rand(2, 8) * s, water, { n: 1, speed: 6, up: 0.5 });
        if (Math.random() < 0.08) fx.star(x + rand(-7, 7) * s, y - rand(4, 12) * s, 300);
      });
      fx.heart(me.x, me.bbox ? me.bbox.t : me.y - 20 * s, s);
      // And it sinks back into the ground.
      await animate(600, g, t => { jet.h = JET * (1 - t); for (const a of arcs) a.from = easeInOut(t); bow.k = 1 - t; });
      await animate(400, g, t => { basin.r = 6.5 * (1 - easeInOut(t)); });
    } finally {
      for (const q of [basin, jet, bow, ...arcs]) if (q) props.delete(q);
      p.eyes = 'center'; p.armR = 'side';
    }
    await wait(200, g);
  },
};
