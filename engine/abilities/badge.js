// Little marks on a pill, the way apps show a state: tiny icons (a check, a cross, a running dot, a
// star, a download) on a colored pill, with an optional number ("42", "99%"), as a phone shows an
// update (the Android robot's). Not an ability itself: the drawings moves share.
// Numbers and icons only, no words, so they read the same in every language.

import { textWidth, drawText } from '../pixelfont.js';
import { CHECK } from './quickfix.js';

// Icons as rows ('#' drawn), each 5 rows tall.
const rows = s => s.split('/');
export const ICONS = {
  check: CHECK.map(([c, r]) => [c + 2, r + 2]),          // (as cells: see cellsOf)
  cross: rows('#...#/.#.#./..#../.#.#./#...#'),
  dot: rows('.###./#####/#####/#####/.###.'),             // something still running
  star: rows('..#../.###./#####/.###./.#.#.'),
  download: rows('..#../..#../#.#.#/.###./..#..'),
};

// An icon's cells, [col, row] from its top-left.
export function cellsOf(icon) {
  const art = ICONS[icon];
  if (!art) return [];
  if (typeof art[0] !== 'string') return art;
  return art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '#' ? [[c, r]] : [])));
}
const widthOf = icon => Math.max(...cellsOf(icon).map(([c]) => c)) + 1;

// Draws an icon with its top-left at (x, y), each of its pixels u screen pixels.
export function drawIcon(ctx, icon, x, y, u, color) {
  ctx.fillStyle = color;
  for (const [c, r] of cellsOf(icon)) ctx.fillRect(Math.round(x) + c * u, Math.round(y) + r * u, u, u);
}

// What a pill shows, left to right: its icons ([name, color], or one `icon` in `iconInk`), then its text.
const partsOf = ({ icons, icon, iconInk, ink = '#FFFFFF' }) => icons || (icon ? [[icon, iconInk || ink]] : []);

// The size of a pill, in its pixels: 2 around everything, 2 between its icons and text.
export function pillSize(opts) {
  const icons = partsOf(opts), text = opts.text || '';
  const w = icons.reduce((sum, [name]) => sum + widthOf(name) + 2, 0) + (text ? textWidth(text) : icons.length ? -2 : 0);
  return { w: w + 4, h: 9 };
}

// A pill standing on (x, y) (its bottom row's middle): its corners cut round, `color` behind, its
// icons and its text in `ink`. `k` scales it about that point (it pops in and out); `edge` draws a
// thin rim (a light pill on a light page).
export function drawPill(ctx, opts) {
  const { x, y, u, color, text = '', ink = '#FFFFFF', k = 1, edge = null } = opts;
  if (k <= 0) return;
  const { w, h } = pillSize(opts);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (k !== 1) ctx.scale(k, k);
  const L = -Math.round(w / 2) * u, T = -h * u;
  const box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(L + c * u, T + r * u, cw * u, ch * u); };
  if (edge) { box(1, 0, w - 2, h, edge); box(0, 1, w, h - 2, edge); box(2, 1, w - 4, h - 2, color); box(1, 2, w - 2, h - 4, color); }
  else { box(1, 0, w - 2, h, color); box(0, 1, w, h - 2, color); }
  let cx = 2;
  for (const [name, inkOf] of partsOf(opts)) { drawIcon(ctx, name, L + cx * u, T + 2 * u, u, inkOf); cx += widthOf(name) + 2; }
  if (text) drawText(ctx, text, L + cx * u, T + 2 * u, u, ink);
  ctx.restore();
}

// A quick pop: from nothing a little past full size and back, for t from 0 to 1.
export const popIn = t => (t < 0.7 ? (t / 0.7) * 1.15 : 1.15 - ((t - 0.7) / 0.3) * 0.15);

// The size of a badge's pixels for a companion at scale s: a little smaller than its own.
export const unitOf = s => Math.max(1, Math.round(s * 0.5));
