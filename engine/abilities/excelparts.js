// Excel's small worksheet props. Cells and selection borders are UI, not body outlines.
import { env } from '../core.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { unitOf, popIn } from './badge.js';

export const GREEN = '#107C41', PALE = '#DCF1E3', GRID = '#BDDAC8', INK = '#245B3C';
export const colorOf = (me, letter, now = 0) => me.look.color('@' + letter, 0, 0, now);

// The shared font has no hash; spreadsheet errors need one.
export function excelText(ctx, text, x, y, u, color = INK, compact = false) {
  for (const ch of text) {
    if (ch === '#') {
      ctx.fillStyle = color;
      for (const [c, r] of [[1,0],[3,0],[0,1],[1,1],[2,1],[3,1],[4,1],[1,2],[3,2],[0,3],[1,3],[2,3],[3,3],[4,3],[1,4],[3,4]])
        if (!compact || (c > 0 && c < 4)) ctx.fillRect(Math.round(x) + (compact ? c - 1 : c) * u, Math.round(y) + r * u, u, u);
      x += (compact ? 4 : 6) * u;
    } else { drawText(ctx, ch, x, y, u, color); x += (textWidth(ch) + 1) * u; }
  }
}

export function selection(ctx, { l, t, r, b }, u, color = GREEN, handle = true) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(l), Math.round(t), Math.round(r - l), u);
  ctx.fillRect(Math.round(l), Math.round(b - u), Math.round(r - l), u);
  ctx.fillRect(Math.round(l), Math.round(t), u, Math.round(b - t));
  ctx.fillRect(Math.round(r - u), Math.round(t), u, Math.round(b - t));
  if (handle) ctx.fillRect(Math.round(r - 2 * u), Math.round(b - 2 * u), 3 * u, 3 * u);
}

// A tiny sheet above it, never stuck to the person's document. Its content callback uses cells.
export function worksheet(me, { w = 34, h = 22, draw = () => {}, at = null, pixel = null, whole = false } = {}) {
  const sheet = { kind: 'excelSheet', owner: me, open: 0, alpha: 1, w, h,
    drawFront(now) {
      if (sheet.open <= 0) return;
      const ctx = env.ctx, u = whole ? me.s : unitOf(me.s), q = at?.() || { x: me.x, y: (me.bbox?.t ?? me.y - 12 * me.s) - me.s };
      ctx.save(); ctx.globalAlpha *= sheet.alpha;
      ctx.translate(Math.round(q.x), Math.round(q.y));
      if (!whole) { const k = popIn(sheet.open) * (pixel === null ? 1 : pixel * me.s / u); ctx.scale(k, k); }
      ctx.translate(-Math.floor((whole ? sheet.w : w) / 2) * u, -h * u);
      const box = (x, y, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x * u), Math.round(y * u), Math.round(bw * u), Math.round(bh * u)); };
      box(0, 0, whole ? sheet.w : w, h, '#F9FFFB'); box(0, 0, whole ? sheet.w : w, 2, colorOf(me, 'B', now));
      draw({ ctx, u, box, now, sheet });
      ctx.restore();
    }
  };
  props.add(sheet);
  return sheet;
}
