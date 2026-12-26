// A pair of brackets, the thing the Lisp Alien's whole language is made of: drawn as two pieces of
// pixel art that slide, open and close around whatever is between them. Not an ability itself: the
// pair its travel (emptylist.js), its attack (niltrap.js) and its nap (bracketnap.js) share.
//
// There's only ever one pair at a time, and it never goes around another companion.

import { env } from '../core.js';
import { props } from '../stage.js';

export const THICK = 4;                 // how wide one bracket is, its curve and all (its pixels)

// The cells of "(" `h` rows tall: [col, row, shaded], col 0 its outer edge, row 0 its top.
const shapes = new Map();
export function bracketCells(h) {
  if (!shapes.has(h)) {
    const cells = [];
    for (let r = 0; r < h; r++) {
      const end = Math.min(r, h - 1 - r), off = end < 1 ? 2 : end < Math.max(2, h * 0.24) ? 1 : 0;
      cells.push([off, r, false], [off + 1, r, true]);
    }
    shapes.set(h, cells);
  }
  return shapes.get(h);
}

// One bracket of it with the middle of its foot's inner edge at (x, y): side -1 is "(", 1 is ")".
// It's `h` of its pixels tall, in the colors of its flag.
export function drawBracket(me, side, x, y, h, s = me.s, alpha = 1) {
  const ctx = env.ctx, rows = Math.round(h);
  if (rows < 2 || alpha <= 0) return;
  const X = Math.round(x), Y = Math.round(y), a = ctx.globalAlpha, light = me.look.color('@m', 0, 0, 0), dark = me.look.color('@B', 0, 0, 0);
  ctx.globalAlpha = a * alpha;
  for (const [c, r, shaded] of bracketCells(rows)) {
    ctx.fillStyle = shaded ? dark : light;
    ctx.fillRect(side < 0 ? X + (c - THICK) * s : X + (THICK - 1 - c) * s, Y + (r - rows) * s, s, s);
  }
  ctx.globalAlpha = a;
}

// The pair on stage. Each has its own place, `left` and `right`: { x, y (the inner edge of its
// foot, on screen), h (its pixels, tall) }; change them as it goes, or both with around().
export function bracketsProp(me, { front = true } = {}) {
  const pair = { kind: 'brackets', redraw: () => me.sleeping && 'calm', owner: me, alpha: 1, left: { x: me.x, y: me.y, h: 0 }, right: { x: me.x, y: me.y, h: 0 } };
  pair[front ? 'drawFront' : 'draw'] = () => {
    drawBracket(me, -1, pair.left.x, pair.left.y, pair.left.h, me.s, pair.alpha);
    drawBracket(me, 1, pair.right.x, pair.right.y, pair.right.h, me.s, pair.alpha);
  };
  props.add(pair);
  return pair;
}

// Both at once: standing on y around x, `gap` of its pixels free on either side, `h` tall.
export function around(me, pair, x, y, gap, h) {
  Object.assign(pair.left, { x: x - gap * me.s, y, h });
  Object.assign(pair.right, { x: x + gap * me.s, y, h });
}
