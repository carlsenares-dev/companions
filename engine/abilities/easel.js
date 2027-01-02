// A sheet of paper on a wooden easel, to paint a picture on square by square. Not an ability itself: Painty's
// pictures share it (onegap.js, paintsback.js).

import { env } from '../core.js';
import { props } from '../stage.js';

const WOOD = '#B07A45', DARK = '#87592F', PAPER = '#FFFFFF', EDGE = '#C9CED8';
export const STAND = 5;                      // how high the sheet's lower edge is (its pixels)

// The easel at `spot` ({ ledge, dx }: roomBeside's), the sheet `w` by `h` squares. `cells[r][c]` is a square's color, or
// null for bare paper; `up` how far it has been put up (0 to 1); `soaked` how much of the wood, from the top down, has
// taken on the color `ink`; `frame` a color for a frame round the sheet, or null.
export function easelProp(me, spot, w, h) {
  const prop = { kind: 'easel', owner: me, ledge: spot.ledge, dx: spot.dx, w, h, up: 0, alpha: 1, soaked: 0, ink: null, frame: null,
    cells: Array.from({ length: h }, () => Array(w).fill(null)),
    // The top left corner of a square on screen, or null with its surface gone.
    at(c, r) {
      const q = spot.ledge.geom(), s = me.s;
      return q && { x: Math.round(q.x1 + spot.dx) + Math.round((c - w / 2) * s), y: Math.round(q.y) - (STAND + h - r) * s };
    },
    draw() {
      const q = spot.ledge.geom(), o = prop.at(0, 0), s = me.s, ctx = env.ctx;
      if (!q || prop.up <= 0) return;
      const ground = Math.round(q.y), X = Math.round(q.x1 + spot.dx);
      const rect = (x, y, rw, rh, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, rw, rh); };
      ctx.save();
      ctx.translate(X, ground); ctx.scale(1, prop.up); ctx.translate(-X, -ground);
      // The wood: a leg to each side, one behind, the ledge the sheet stands on.
      const wood = (light, dark) => {
        rect(X - s / 2, o.y - 2 * s, s, ground - o.y + 2 * s, dark);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(X + side * (w * 0.26) * s, ground - (STAND + 1) * s); ctx.rotate(-side * 0.3);
          rect(-s / 2, 0, s, (STAND + 1) * s / Math.cos(0.3), light);
          ctx.restore();
        }
        rect(X - (w / 2 - 1) * s, ground - STAND * s, (w - 2) * s, s, light);
      };
      wood(WOOD, DARK);
      if (prop.soaked > 0 && prop.ink) {
        ctx.save();
        ctx.beginPath(); ctx.rect(X - w * s, o.y - 3 * s, 2 * w * s, (h + STAND + 3) * s * prop.soaked); ctx.clip();
        wood(prop.ink, prop.ink);
        ctx.restore();
      }
      const inked = prop.soaked > 0 && prop.ink, rim = inked || prop.frame;
      if (rim) rect(o.x - s, o.y - s, (w + 2) * s, (h + 2) * s, rim);
      else rect(o.x - Math.ceil(s / 2), o.y - Math.ceil(s / 2), w * s + 2 * Math.ceil(s / 2), h * s + 2 * Math.ceil(s / 2), EDGE);
      rect(o.x, o.y, w * s, h * s, PAPER);
      prop.cells.forEach((row, r) => row.forEach((color, c) => { if (color) rect(o.x + c * s, o.y + r * s, s, s, color); }));
      ctx.restore();
    } };
  props.add(prop);
  return prop;
}
