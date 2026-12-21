// Obsidian's note paper, graph ink and [[brackets]]. Shared by its own moves.
import { env } from '../core.js';
import { props } from '../stage.js';
import { letterColor } from './fire.js';

export const PAPER = '#F2EDF8', EDGE = '#D6CCE4', INK = '#8A75A6';
export const colorsOf = me => ['Q', 'A', 'C'].map((ch, i) => letterColor(me, ch) || ['#E9DCFF', '#B897F2', '#7345BB'][i]);
export const crown = me => ({ x: me.x, y: (me.bbox?.t ?? me.y - 17 * me.s) - 3 * me.s });

// Thin pixel line, never a body transform. Its fractional progress also carries graph signals.
export function edge(a, b, color, s, progress = 1, alpha = 1) {
  const ctx = env.ctx, base = ctx.globalAlpha, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
  ctx.globalAlpha = base * alpha; ctx.fillStyle = color;
  const k = Math.max(1, Math.round(s * 0.28));
  for (let i = 0; i <= n * progress; i += k) {
    const t = i / n;
    ctx.fillRect(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), k, k);
  }
  ctx.globalAlpha = base;
}

export function node(at, color, s, size = 1) {
  const ctx = env.ctx, k = Math.max(1, Math.round(s * size));
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(at.x - k / 2), Math.round(at.y - k / 2), k, k);
}

// Brackets frame empty space, a note, or a companion, with two separate '[' on each side.
export function brackets(me, at, { w = 10, h = 16, s = me.s } = {}) {
  const color = colorsOf(me)[2];
  const prop = { kind: 'obsidianbrackets', owner: me, open: 0, alpha: 1, drawFront() {
    if (prop.open <= 0) return;
    const q = at(), ctx = env.ctx, base = ctx.globalAlpha, k = Math.max(1, Math.round(s * 0.65));
    const height = Math.round(h * s * prop.open), y = Math.round(q.y - h * s / 2 - height / 2);
    ctx.globalAlpha = base * prop.alpha; ctx.fillStyle = color;
    for (const dir of [-1, 1]) for (const gap of [0, 2]) {
      const x = Math.round(q.x + dir * (w / 2 + gap) * s);
      ctx.fillRect(x, y, k, height);
      ctx.fillRect(x + (dir < 0 ? 0 : -k), y, 2 * k, k);
      ctx.fillRect(x + (dir < 0 ? 0 : -k), y + height - k, 2 * k, k);
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

// A small folded note; the marks are lines of ink, with a purple wikilink on the last line.
export function note(x, y, s, { typed = 1, color = INK, w = 12, h = 14 } = {}) {
  const ctx = env.ctx;
  const box = (c, r, ww, hh, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x + c * s), Math.round(y + r * s), Math.round(ww * s), Math.round(hh * s)); };
  box(0, 0, w - 2, h, PAPER); box(w - 2, 2, 2, h - 2, PAPER);
  box(w - 2, 2, 2, 1, EDGE); box(0, h - 1, w, 1, EDGE);
  for (let i = 0; i < 3; i++) box(2, 3 + i * 3, Math.max(0, Math.round((w - 4 - i) * Math.min(1, Math.max(0, typed * 3 - i)))), 1, i === 2 ? color : INK);
}
