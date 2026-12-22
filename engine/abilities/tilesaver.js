// The screen saver's own screen saver (Corner): it dozes off on its feet, its face goes dark like a
// screen, and a tiny tile drifts about on it, straight diagonals, a new color at every edge, as it
// does itself on the big one. The tiny one hits a corner every other time (the glass is that small),
// and it wakes up to that: "How?"
//
// It needs a "screen" look (its face dark) and, in its body, "glass": the columns and rows of the
// dark part, [left, top, right, bottom].

import { env, wait, rand } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { colorsOf } from './edgecolors.js';

const STEP = 130;                // ms from one pixel to the next
const LONG = 46;                 // how many steps it drifts for at most
const W = 2, H = 1;              // the tiny tile, in its pixels

export default {
  label: 'Has a screen saver of its own',
  async idle(g) {
    const me = g.me, p = me.pose, glass = me.design.body.glass;
    if (!glass || !me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const [l, t, r, b] = glass, colors = colorsOf(me), wide = r - l + 1 - W, tall = b - t + 1 - H;
    // Its lids get heavy...
    for (const ms of [500, 260]) { p.eyes = 'closed'; await wait(ms, g); p.eyes = 'center'; await wait(ms, g); }
    p.eyes = 'closed';
    await wait(700, g);
    // ...and its face goes dark. The tiny tile starts anywhere, and goes where that takes it.
    const tiny = { x: Math.floor(rand(0, wide + 1)), y: Math.floor(rand(1, tall)), dx: Math.random() < 0.5 ? 1 : -1, dy: Math.random() < 0.5 ? 1 : -1, n: 0, bits: [] };
    const prop = { kind: 'tilesaver', owner: me, drawFront() {
      const s = me.s, dot = (c, row, color) => { const q = pointOf(me, [c, row]); env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s); };
      for (let c = 0; c < W; c++) for (let row = 0; row < H; row++) dot(l + tiny.x + c, t + tiny.y + row, colors[tiny.n % colors.length]);
      for (const [c, row, color] of tiny.bits) if (c >= l && c <= r && row >= t && row <= b) dot(c, row, color);
    } };
    p.variant = 'screen';
    props.add(prop);
    let hit = false;
    try {
      await wait(500, g);
      for (let k = 0; k < LONG && !hit; k++) {
        const x = tiny.x === 0 || tiny.x === wide, y = tiny.y === 0 || tiny.y === tall;
        if (tiny.x + tiny.dx < 0 || tiny.x + tiny.dx > wide) tiny.dx *= -1;
        if (tiny.y + tiny.dy < 0 || tiny.y + tiny.dy > tall) tiny.dy *= -1;
        if (k && (x || y)) tiny.n++;
        hit = k > 0 && x && y;
        if (hit) break;
        await wait(STEP, g);
        tiny.x += tiny.dx; tiny.y += tiny.dy;
      }
      if (hit) {
        // Its own confetti, a few pixels of it.
        const from = [l + tiny.x + (tiny.x ? 0 : 1), t + tiny.y], sx = tiny.x ? -1 : 1, sy = tiny.y ? -1 : 1;
        for (let k = 1; k <= 7; k++) {
          tiny.bits = [[1, 0], [1, 1], [0, 1], [2, 1], [1, 2]].map(([a, c], i) => [from[0] + sx * Math.round(a * k * 0.7), from[1] + sy * Math.round(c * k * 0.55), colors[(i + 1 + (k >> 1)) % colors.length]]);
          await wait(110, g);
        }
        tiny.bits = [];
        await wait(350, g);
      } else await wait(300, g);
    } finally { props.delete(prop); p.variant = null; }
    if (hit) {
      p.eyes = 'wide';
      await wait(500, g);
      await say(g, 'How?', 1500);
      p.eyes = 'left'; await wait(400, g);
      p.eyes = 'right'; await wait(400, g);
    } else {
      p.eyes = 'closed'; await wait(350, g);
    }
    p.eyes = 'center';
    fx.star(me.x + 7 * me.s, me.y - 11 * me.s, 350);
    await wait(300, g);
  },
};
