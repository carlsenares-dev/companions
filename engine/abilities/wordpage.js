// Word's little document. A white page, folded corner, blue ribbon and typed lines;
// shared by its typing, formatting and Clippy scene. It stays on its own surface.
import { clockNow } from '../clock.js';
import { env, animate, wait } from '../core.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { spoken } from '../speech.js';
import { roomBeside } from './roombeside.js';
import { caretProp } from './glyphlooks.js';

export const INK = '#31558B', BLUE = '#2266CD', PAPER = '#FCFDFF';
export const PAGE_W = 22, PAGE_H = 26;

export function drawPage(ctx, x, y, u, { typed = 0, format = '', greet = true } = {}) {
  const rect = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * u, y + r * u, w * u, h * u); };
  rect(1, 1, PAGE_W, PAGE_H, '#B9CDE6');
  rect(0, 0, PAGE_W - 3, PAGE_H, PAPER);
  rect(PAGE_W - 3, 3, 3, PAGE_H - 3, PAPER);
  rect(PAGE_W - 3, 0, 1, 3, '#DBE7F8'); rect(PAGE_W - 2, 1, 1, 2, '#DBE7F8'); rect(PAGE_W - 1, 2, 1, 1, '#DBE7F8');
  rect(2, 2, 12, 1, BLUE);
  if (greet && typed > 0) {
    const hello = spoken('Hi!'), inkUnit = Math.min(u, (PAGE_W - 4) * u / Math.max(1, textWidth(hello)));
    drawText(ctx, hello, x + 2 * u, y + 5 * u, inkUnit, INK);
  }
  const widths = [15, 12, 16, 9];
  let left = typed;
  widths.forEach((w, i) => {
    const n = Math.min(w, Math.max(0, left));
    for (let c = 0; c < n; c++) if (c % 5 !== 4) rect(2 + c, 13 + i * 3, 1, 1, i === 3 ? '#7591B8' : INK);
    left -= w;
  });
  if (format) {
    // Each letter is a whole drawing: bold duplicates columns, italic turns the letter.
    ctx.save(); ctx.translate(x + 11 * u, y + 8 * u);
    if (format.includes('I')) ctx.rotate(-0.16);
    const w = textWidth('A') * u;
    drawText(ctx, 'A', -w / 2, -2 * u, u, INK);
    if (format.includes('B')) drawText(ctx, 'A', -w / 2 + u, -2 * u, u, INK);
    ctx.restore();
    if (format.includes('U')) rect(8, 12, 7, 1, BLUE);
  }
}

export function pageProp(me, { at = null, greet = true } = {}) {
  const s = me.s, u = Math.max(1, Math.round(s * 0.5)), room = roomBeside(me, PAGE_W * u / s + 2, { gap: 2 });
  const pos = at || (() => room ? { x: room.x, y: me.y - s } : { x: me.x, y: me.y - 20 * s });
  const page = { kind: 'wordDocument', owner: me, typed: 0, open: 0, alpha: 1, format: '', greet, u,
    point() { const p = pos(); return { x: Math.round(p.x - PAGE_W / 2 * u), y: Math.round(p.y - PAGE_H * u) }; },
    drawFront() {
      if (page.open <= 0) return;
      const p = page.point(), ctx = env.ctx;
      ctx.save(); ctx.globalAlpha *= page.alpha;
      // Reveal whole rows as the page unrolls. The body is never sheared.
      ctx.beginPath(); ctx.rect(p.x, p.y + PAGE_H * u * (1 - page.open), (PAGE_W + 1) * u, (PAGE_H + 1) * u * page.open); ctx.clip();
      drawPage(ctx, p.x, p.y, u, page);
      ctx.restore();
    } };
  props.add(page);
  return page;
}

export const openPage = (g, page) => animate(260, g, t => { page.open = t; });
export const closePage = (g, page) => animate(240, g, t => { page.open = 1 - t; });

export async function typePage(g, page, from = 0, to = 52, ms = 2200) {
  const me = g.me, p = me.pose, u = page.u;
  const caret = caretProp(me, me.x, me.y, 2 * u / me.s);
  try {
    caret.steady = true;
    await animate(ms, g, t => {
      page.typed = Math.round(from + (to - from) * t);
      const widths = [15, 12, 16, 9];
      let left = page.typed, row = 0;
      while (row < widths.length - 1 && left > widths[row]) left -= widths[row++];
      const q = page.point();
      caret.x = q.x + (2.5 + left) * u; caret.y = q.y + (14 + row * 3) * u;
      const phase = Math.floor(clockNow() / 120) % 2;
      p.armL = phase ? -0.9 : -0.55; p.armR = phase ? 0.55 : 0.9;
    });
    caret.steady = false;
    await wait(300, g);
  } finally { props.delete(caret); p.armL = p.armR = 'side'; }
}
