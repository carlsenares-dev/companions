// Pixel helpers.
//
// A pixel is [col, row, tag]. A tag is a body tag that the companion's skin colors ('@...' for the
// body, 'E' an eye, 'C' a closed eye), or a literal color (props, outfits): any CSS color, best a
// '#rrggbb', which can be mixed (color.js). A square of a drawing a person painted has a fourth value, its ink
// (ink.js); what copies squares takes it along.

import { density, env } from './core.js';

// The color of one pixel: a literal color, or a body tag that the companion's look resolves
// (see skins.js).
const isBodyTag = tag => tag[0] === '@' || tag === 'E' || tag === 'C';
export const colorOf = (tag, c, r, now, look, ink) => (isBodyTag(tag) ? look.color(tag, c, r, now, ink) : tag);

// One square, with its ink if it has one.
export const square = (c, r, tag, ink) => (ink === undefined ? [c, r, tag] : [c, r, tag, ink]);

// How big an eye is: [columns, rows] (drawEyes in rig.js draws them).
export const eyeSize = ({ style = 'pupil', w = 2, h = 3 }) => ({ none: [0, 0], pupil: [2, 2], block: [w, 1], bead: [w, h] }[style] || [1, 1]);

// Parse ASCII art into pixels. '.' and ' ' are empty; legend maps characters to tags.
// (ox, oy) is the art's top-left cell in body coordinates.
export function sprite(art, legend, ox = 0, oy = 0) {
  const rows = art.replace(/^\n+|\n+\s*$/g, '').split('\n');
  const px = [];
  rows.forEach((line, r) => [...line].forEach((ch, c) => {
    if (ch === '.' || ch === ' ') return;
    const tag = legend[ch];
    if (tag) px.push([c + ox, r + oy, tag]);
  }));
  return px;
}

// Art (its rows) made w wide and h tall: larger by repeating its column `col` and its row `row`, smaller
// by leaving out its middle, so its edges and corners stay as they were drawn. For a prop that has to fit
// a companion of any size.
export function fitArt(rows, w, h, { col = rows[0].length >> 1, row = rows.length >> 1 } = {}) {
  const from = (n, to, mid) => Array.from({ length: to }, (_, i) => (to >= n ? (i <= mid ? i : Math.max(mid, i - (to - n))) : i < to / 2 ? i : i + n - to));
  const cols = from(rows[0].length, w, col);
  return from(rows.length, h, row).map(r => cols.map(c => rows[r][c]).join(''));
}

export const mirror = px => px.map(q => square(-1 - q[0], q[1], q[2], q[3]));
export const shift = (px, dc, dr) => px.map(([c, r, t, ink]) => square(c + dc, r + dr, t, ink));

// Draw pixels with their (0, 0) at screen point (x, y). look colors the body tags (null when
// there are only literal colors); tint(color) can recolor (for effects), but a see-through pixel
// ('#rrggbb00': a part a skin leaves out) stays see-through.
// Pixels of one color that follow each other in a row are painted as one rectangle, since every
// rectangle costs the same, however wide it is.
// On a turned canvas they go down in one piece (inOnePiece).
// (It runs for every square of everyone in every frame, so it leaves no small lists or functions behind.)
export function blit(px, x, y, s, now, look, tint, ctx = env.ctx) {
  const X = Math.round(x), Y = Math.round(y), m = ctx.getTransform?.();
  if (m && (m.b || m.c)) inOnePiece(px, X, Y, s, now, look, tint, ctx, m);
  else lay(px, X, Y, s, now, look, tint, ctx, seamless(m, X, Y, s));
}
// (`joins`: those of one color side by side go down as one rectangle.)
function lay(px, X, Y, s, now, look, tint, ctx, joins) {
  if (!joins) {
    for (const one of px) paint(ctx, colored(one, now, look, tint), X + one[0] * s, Y + one[1] * s, s, s);
    return;
  }
  let from = 0, to = 0, row = 0, color = null;                     // the rectangle so far: its columns (up to `to`: none yet), row and color
  for (const one of px) {
    const c = one[0], r = one[1], col = colored(one, now, look, tint);
    if (col === color && r === row && (c === to || c === from - 1) && Number.isInteger(c) && Number.isInteger(r)) {
      if (c === to) to++; else from--;
      continue;
    }
    if (to > from) paint(ctx, color, X + from * s, Y + row * s, (to - from) * s, s);
    from = c; to = c + 1; row = r; color = col;
  }
  if (to > from) paint(ctx, color, X + from * s, Y + row * s, (to - from) * s, s);
}
function colored(one, now, look, tint) {
  const own = colorOf(one[2], one[0], one[1], now, look, one[3]);
  return tint && !(own.length === 9 && own.endsWith('00')) ? tint(own) : own;
}
function paint(ctx, color, x, y, w, h) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }

// Whether the edges between pixels lie on whole pixels of the canvas (`m`: how it is turned and scaled). Elsewhere (halfway)
// each edge is drawn soft, and two pixels side by side don't look like one twice as wide. A canvas
// that can't tell (a stand-in for one) gets every pixel by itself.
function seamless(m, X, Y, s) {
  const whole = Number.isInteger;
  return !!m && whole(m.a * s) && whole(m.d * s) && whole(m.a * X + m.e) && whole(m.d * Y + m.f);
}

// The same pixels as one picture, (0, 0) at exactly (x, y): painted upright on a spare canvas first, each a whole number of
// its pixels wide, and that put down. Turned one by one, each would have soft edges, and what is behind them would show
// between any two like a pale net.
let spare = null;
export function inOnePiece(px, x, y, s, now, look, tint, ctx = env.ctx, m = ctx.getTransform?.()) {
  if (!px.length) return;
  const { c0, c1, r0, r1 } = bounds(px), wide = Math.ceil(c1 - c0) + 1, high = Math.ceil(r1 - r0) + 1;
  // (A hair more, so that a half goes up at every angle: turning, it would flicker between two sizes.)
  const k = Math.round(s * (m ? Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) : density()) + 1e-6) || 1;
  spare ??= document.createElement('canvas');
  const pen = spare.getContext('2d');
  if (spare.width !== wide * k) spare.width = wide * k;             // (set anew, even to the same size, a canvas starts from nothing)
  if (spare.height !== high * k) spare.height = high * k;
  pen.clearRect(0, 0, wide * k, high * k);
  lay(px, -c0 * k, -r0 * k, k, now, look, tint, pen, true);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(spare, x + c0 * s, y + r0 * s, wide * s, high * s);
  ctx.restore();
}

export function bounds(px, counts = () => true) {
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (const q of px) {
    const c = q[0], r = q[1];
    if ((c >= c0 && c <= c1 && r >= r0 && r <= r1) || !counts(q)) continue;
    c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r);
  }
  return { c0, c1, r0, r1 };
}

// Bresenham line, for parachute strings and similar.
export function linePx(c0, r0, c1, r1, tag) {
  const px = [], dx = Math.abs(c1 - c0), sx = c0 < c1 ? 1 : -1, dy = -Math.abs(r1 - r0), sy = r0 < r1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 400; guard++) {
    px.push([c0, r0, tag]);
    if (c0 === c1 && r0 === r1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; c0 += sx; }
    if (e2 <= dx) { err += dx; r0 += sy; }
  }
  return px;
}
