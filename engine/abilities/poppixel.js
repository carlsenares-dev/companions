// A pixel popping off, a living pixel's little mishap (Bit): pip! a bit of its top corner pops off
// (its look "popped": the corner gone) and flies off in a little arc to the ground beside it. Its
// eyes go wide and follow it; the stray pixel hops back to it, twice, jumps up into the gap and
// clicks into place, and it gives a relieved wobble. (The same pixel pops off its corner in the
// app's icon.)

import { env, wait, animate, lerp, clamp } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { squareColor } from '../drawings.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';

// The piece that pops off: the cells of its drawing that its "popped" look leaves out, as
// [col, row], and the middle of them (in cells, as pointOf takes it), and how many rows high it is.
function pieceOf(design) {
  const art = design.body.art, gone = design.body.variants?.popped?.art;
  if (!gone) return null;
  const cells = [];
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.' && gone[r][c] === '.') cells.push([c, r]); }));
  if (!cells.length) return null;
  const rows = cells.map(q => q[1]), high = Math.max(...rows) - Math.min(...rows) + 1;
  const mid = [cells.reduce((a, q) => a + q[0], 0) / cells.length, cells.reduce((a, q) => a + q[1], 0) / cells.length];
  return { cells, mid, high };
}

// The piece on its own, drawn in front: its cells around (x, y), in its colors.
function pieceProp(me, piece) {
  const prop = { kind: 'poppedPixel', owner: me, x: 0, y: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s;
    for (const [c, r] of piece.cells) {
      ctx.fillStyle = squareColor(me, 'front', c, r, now);
      ctx.fillRect(Math.round(prop.x + (c - piece.mid[0]) * s - s / 2), Math.round(prop.y + (r - piece.mid[1]) * s - s / 2), s, s);
    }
  } };
  props.add(prop);
  return prop;
}

// Over an arc `up` of its pixels high, from (x0, y0) to (x1, y1), over ms.
const hop = (g, piece, x0, y0, x1, y1, up, ms) => animate(ms, g, t => {
  piece.x = lerp(x0, x1, t); piece.y = lerp(y0, y1, t) - 4 * up * g.me.s * t * (1 - t);
});

export default {
  label: 'Lost pixel',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, piece = pieceOf(me.look.design || me.design);
    if (!piece) return;
    turn(me, 0);
    setShape(me, 'normal', 'front');
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    // It lands beside it, on the side with room (or on the ground right there).
    const half = me.shapes.normal.bw / 2, room = q ? q.x2 - (me.x + (half + 9) * s) > 0 : true, dir = room ? 1 : -1;
    const off = me.x + dir * (half + 6) * s, ground = q ? clamp(off, q.x1 + 2 * s, q.x2 - 2 * s) : off, low = piece.high / 2 * s;
    let flying = null;
    try {
      // Pip! Off it pops.
      const from = pointOf(me, piece.mid);
      p.variant = 'popped';
      flying = pieceProp(me, piece);
      Object.assign(flying, from);
      fx.burst(from.x, from.y, s, ['#FFFFFF', '#E9F8FF'], 6, 7, 0, 260);
      p.eyes = 'wide';
      squish(me, 1);
      await hop(g, flying, from.x, from.y, ground, me.y - low, 7, 460);
      squish(me, 0);
      p.eyes = dir > 0 ? 'right' : 'left';
      await hop(g, flying, ground, me.y - low, ground + dir * 2 * s, me.y - low, 1.5, 200);
      await wait(500, g);
      // It hops back, twice, and up into the gap: click.
      const x0 = flying.x;
      await hop(g, flying, x0, me.y - low, lerp(x0, me.x, 0.4), me.y - low, 2, 260);
      await hop(g, flying, flying.x, me.y - low, lerp(x0, me.x, 0.7), me.y - low, 2, 260);
      p.eyes = 'up';
      const to = pointOf(me, piece.mid);
      await hop(g, flying, flying.x, me.y - low, to.x, to.y, 5, 380);
      props.delete(flying); flying = null;
      p.variant = null;
      fx.star(to.x + dir * s, to.y - 2 * s, 380);
      p.eyes = 'center';
      squish(me, 2);
      await wobble(g, 2);
      await wait(300, g);
    } finally {
      if (flying) props.delete(flying);
      p.variant = null;
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};
