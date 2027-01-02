// Notion's small paper controls, shared by its moves. No words: the slash, six-dot handle,
// checkbox and page icon do the talking. Props are deliberately smaller than the cube.
import { env } from '../core.js';
import { props } from '../stage.js';
import { drawIcon } from './badge.js';

export const PAPER = '#FAFAF7', INK = '#373B3B', GREY = '#A5AAA7', BLUE = '#529CCA';
export const COLORS = ['#529CCA', '#D9A552', '#C77F87'];

export function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

export function handle(ctx, x, y, u, color = GREY) {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) box(ctx, x + 2 * c * u, y + 2 * r * u, u, u, color);
}

export function checkbox(ctx, x, y, u, done = 0, size = 5, color = BLUE) {
  box(ctx, x, y, size * u, size * u, done >= 1 ? color : GREY);
  if (done < 1) box(ctx, x + u, y + u, (size - 2) * u, (size - 2) * u, PAPER);
  if (done > 0) {
    const mark = Array.from({ length: size }, (_, c) => [c, size - 2 - Math.abs(c - Math.floor(size / 3))]);
    for (const [c, r] of mark.slice(0, Math.ceil(done * mark.length))) box(ctx, x + c * u, y + r * u, u, u, done >= 1 ? PAPER : color);
  }
}

export function pageIcon(ctx, x, y, u, which = 0) {
  if (which % 3 === 0) drawIcon(ctx, 'star', x, y, u, '#D5A34D');
  else if (which % 3 === 1) {
    for (const [r, row] of ['.R.R.', 'RRRRR', 'RRRRR', '.RRR.', '..R..'].entries())
      for (const [c, ch] of [...row].entries()) if (ch === 'R') box(ctx, x + c * u, y + r * u, u, u, '#C77F87');
  } else {
    box(ctx, x, y, 5 * u, 5 * u, BLUE);
    box(ctx, x + u, y + u, 3 * u, 3 * u, PAPER);
    box(ctx, x + 2 * u, y + 2 * u, u, u, BLUE);
  }
}

// An unoutlined page with a shaded bottom edge, held just above its head. x/y can be functions
// for a page passed to a friend. All persistent ink belongs to the stage, including its fade.
export function panel(me, mode = 'todo') {
  const p = { kind: 'notionPanel', owner: me, mode, open: 1, alpha: 1, checks: [0, 0, 0],
    rows: [0, 1, 2], selected: 0, icon: 0, stamp: false, x: null, y: null, drawFront() {
      const ctx = env.ctx, u = Math.max(1, Math.round(me.s * 0.5));
      const x = typeof p.x === 'function' ? p.x() : p.x ?? me.x;
      const y = typeof p.y === 'function' ? p.y() : p.y ?? (me.bbox?.t ?? me.y - 14 * me.s) - 2 * me.s;
      const w = 20, h = Math.max(2, Math.round(22 * p.open)), L = Math.round(x - w / 2 * u), T = Math.round(y - h * u);
      ctx.save(); ctx.globalAlpha *= p.alpha;
      box(ctx, L + u, T + u, (w - 1) * u, h * u, '#CCD0CD');
      box(ctx, L, T, w * u, h * u, PAPER);
      if (p.open < 0.95) { ctx.restore(); return; }
      if (p.mode === 'slash') {
        box(ctx, L + 2 * u, T + u, 16 * u, 5 * u, '#EDEEEA');
        for (let r = 0; r < 3; r++) box(ctx, L + (5 - r) * u, T + (2 + r) * u, u, u, INK);
      } else {
        pageIcon(ctx, L + 2 * u, T + u, u, p.icon);
        box(ctx, L + 10 * u, T + 2 * u, 7 * u, 2 * u, INK);
      }
      for (let i = 0; i < 3; i++) {
        const r = 7 + 5 * p.rows[i];
        if (p.mode === 'blocks') {
          handle(ctx, L + u, T + r * u, u * 0.6, p.selected === i ? BLUE : GREY);
          box(ctx, L + 5 * u, T + r * u, (p.selected === i ? 14 : 13) * u, 3 * u, COLORS[i]);
          box(ctx, L + 7 * u, T + (r + 1) * u, (8 - i * 2) * u, u, PAPER);
        } else {
          if (p.mode === 'slash' && p.selected === i) box(ctx, L + u, T + (r - 1) * u, 18 * u, 5 * u, '#E3EFF7');
          if (p.mode === 'todo' || p.mode === 'share') checkbox(ctx, L + 2 * u, T + r * u, u * 0.8, p.checks[i]);
          else pageIcon(ctx, L + 2 * u, T + r * u, u * 0.8, i);
          box(ctx, L + 9 * u, T + (r + 1) * u, (9 - i * 2) * u, u, p.checks[i] >= 1 ? GREY : INK);
        }
      }
      if (p.stamp) pageIcon(ctx, L + 14 * u, T + 15 * u, u, 1);
      ctx.restore();
    } };
  props.add(p);
  return p;
}
