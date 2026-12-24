// Pictures as somebody might drop them, for tests of maker/picture.js: all of them made here, nobody's own.
//   sprites()                      our companions as sprites, { id, rows }: a color or null for each square
//   pictureOf(rows, how)           a sprite drawn larger: at any scale, off its corner, on one color, with soft edges, as a JPEG
//   jpeg(picture, quality)         the picture as it comes back out of a JPEG
//   noSprite(seed)                 a picture by chance that isn't a sprite: { kind, picture }
// A picture is { width, height, data }, data four bytes a pixel (red, green, blue, opacity), as in a canvas's ImageData.
import { readFileSync } from 'node:fs';
import { randomFrom } from '../../preview/gallery/random.js';
import { paintedCompanions } from './painted-companions.mjs';

const range = n => Array.from({ length: n }, (_, i) => i);
export const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const hexOf = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// What painted-companions.mjs paints limbs and eyes with, as colors.
const LIMBS = { '\u0101': '#1b2a40', '\u0102': '#fdfdfb', '\u0103': '#7a5c46', '\u0104': '#e8b796', '\u0105': '#54606e', '\u0106': '#2f3742' };

// Only the part of a sprite that something is painted in.
export function trimmed(rows) {
  const lines = range(rows.length).filter(r => rows[r].some(Boolean)), columns = range(rows[0].length).filter(c => rows.some(row => row[c]));
  return rows.slice(lines[0], lines.at(-1) + 1).map(row => row.slice(columns[0], columns.at(-1) + 1));
}
export function sprites() {
  return paintedCompanions().map(({ id, art }) => {
    const { palette } = JSON.parse(readFileSync(new URL(`../../companions/${id}/design.json`, import.meta.url))).body;
    const color = ch => { const hex = LIMBS[ch] ?? palette[ch]; return ch === '.' || !hex || (hex.length === 9 && hex.endsWith('00')) ? null : hex.slice(0, 7).toLowerCase(); };
    return { id, rows: trimmed(art.map(row => [...row].map(color))) };
  });
}
// A color none of a sprite's squares has, light or dark.
export function groundFor(rows, wanted = ['#ffffff', '#20242c', '#8fd3a9', '#ff00ff', '#00ffff']) {
  const used = new Set(rows.flat().filter(Boolean).map(rgbOf).map(String)), far = hex => [...used].every(rgb => Math.hypot(...rgb.split(',').map((v, i) => v - rgbOf(hex)[i])) > 60);
  return wanted.find(far) ?? wanted.find(hex => !used.has(String(rgbOf(hex))));
}

// pitch: pixels a square, one number or [across, down]. margin: pixels around it, [left, top, right, bottom], also broken.
// ground: what is around it, a color or null for nothing. soft: how much of a square its edges are blurred over.
export function pictureOf(rows, { pitch = 1, margin = [0, 0, 0, 0], ground = null, soft = 0, quality = 0 } = {}) {
  const [px, py] = [pitch].flat().length === 2 ? pitch : [pitch, pitch], w = rows[0].length, h = rows.length;
  const width = Math.round(margin[0] + w * px + margin[2]), height = Math.round(margin[1] + h * py + margin[3]), data = new Uint8ClampedArray(width * height * 4);
  // Which squares each pixel shows, and how much of each.
  const seen = (n, from, p, most) => range(n).map(i => {
    const at = (i + 0.5 - from) / p;
    if (!soft) { const k = Math.floor(at); return [[k >= 0 && k < most ? k : -1, 1]]; }
    const a = at - soft / 2, b = at + soft / 2, k = Math.floor(b), left = Math.min(1, Math.max(0, (k - a) / (b - a)));
    return [[k - 1, left], [k, 1 - left]].map(([c, part]) => [c >= 0 && c < most ? c : -1, part]).filter(([, part]) => part > 0);
  });
  const columns = seen(width, margin[0], px, w), lines = seen(height, margin[1], py, h), around = ground ? [...rgbOf(ground), 255] : [0, 0, 0, 0];
  const cells = rows.map(row => row.map(hex => (hex ? [...rgbOf(hex), 255] : around)));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const [k, down] of lines[y]) for (const [c, across] of columns[x]) {
      const color = k < 0 || c < 0 ? around : cells[k][c], part = down * across * color[3];
      r += color[0] * part; g += color[1] * part; b += color[2] * part; a += part;
    }
    if (a) data.set([r / a, g / a, b / a, a], (y * width + x) * 4);
  }
  return quality ? jpeg({ width, height, data }, quality) : { width, height, data };
}

// ---------- a JPEG ----------
const BRIGHT = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const TINT = [17, 18, 24, 47, 18, 21, 26, 66, 24, 26, 56, 99, 47, 66, 99, 99].reduce((all, v, i) => { all[(i >> 2) * 8 + (i & 3)] = v; return all; }, Array(64).fill(99));
const COS = Float64Array.from({ length: 64 }, (_, i) => Math.cos((((i & 7) * 2 + 1) * (i >> 3) * Math.PI) / 16) * ((i >> 3) ? 0.5 : Math.SQRT1_2 / 2));
// One channel, 8 x 8 pixels at a time, rounded the way a JPEG of that quality does.
function rounded({ w, h, v }, table, quality) {
  const scale = quality < 50 ? 5000 / quality : 200 - 2 * quality, steps = table.map(q => Math.min(255, Math.max(1, Math.floor((q * scale + 50) / 100))));
  const out = new Float64Array(w * h), block = new Float64Array(64), half = new Float64Array(64);
  const turn = (from, to, back) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { let sum = 0; for (let k = 0; k < 8; k++) sum += back ? COS[k * 8 + j] * from[k * 8 + i] : COS[j * 8 + k] * from[i * 8 + k]; to[back ? i * 8 + j : i * 8 + j] = sum; } };
  const flip = block => { for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) [block[i * 8 + j], block[j * 8 + i]] = [block[j * 8 + i], block[i * 8 + j]]; };
  for (let y0 = 0; y0 < h; y0 += 8) for (let x0 = 0; x0 < w; x0 += 8) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) block[y * 8 + x] = v[Math.min(h - 1, y0 + y) * w + Math.min(w - 1, x0 + x)] - 128;
    turn(block, half, false); flip(half); turn(half, block, false); flip(block);                       // rows, then columns
    for (let i = 0; i < 64; i++) block[i] = Math.round(block[i] / steps[i]) * steps[i];
    turn(block, half, true); turn(half, block, true);                                                   // (each turns it on its side: twice is upright)
    for (let y = 0; y < 8 && y0 + y < h; y++) for (let x = 0; x < 8 && x0 + x < w; x++) out[(y0 + y) * w + x0 + x] = Math.min(255, Math.max(0, Math.round(block[y * 8 + x] + 128)));
  }
  return { w, h, v: out };
}
// With colors at half the size, as nearly every JPEG has them. What is see-through comes out on white.
export function jpeg({ width: w, height: h, data }, quality = 75) {
  const planes = [0, 1, 2].map(() => new Float64Array(w * h)), W = Math.ceil(w / 2), H = Math.ceil(h / 2);
  for (let i = 0; i < w * h; i++) {
    const a = data[i * 4 + 3] / 255, [r, g, b] = [0, 1, 2].map(k => data[i * 4 + k] * a + 255 * (1 - a));
    planes[0][i] = 0.299 * r + 0.587 * g + 0.114 * b; planes[1][i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b; planes[2][i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  }
  const small = v => ({ w: W, h: H, v: Float64Array.from({ length: W * H }, (_, i) => {
    const x = (i % W) * 2, y = Math.floor(i / W) * 2, x1 = Math.min(w - 1, x + 1), y1 = Math.min(h - 1, y + 1);
    return (v[y * w + x] + v[y * w + x1] + v[y1 * w + x] + v[y1 * w + x1]) / 4;
  }) });
  const [Y, B, R] = [rounded({ w, h, v: planes[0] }, BRIGHT, quality), rounded(small(planes[1]), TINT, quality), rounded(small(planes[2]), TINT, quality)];
  const large = ({ v }, x, y) => {                                                                      // three parts of the nearer one, one of the next
    const c = x >> 1, r = y >> 1, c1 = Math.min(W - 1, Math.max(0, c + (x & 1 ? 1 : -1))), r1 = Math.min(H - 1, Math.max(0, r + (y & 1 ? 1 : -1)));
    return (9 * v[r * W + c] + 3 * v[r * W + c1] + 3 * v[r1 * W + c] + v[r1 * W + c1]) / 16;
  };
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = Y.v[y * w + x], b = large(B, x, y) - 128, r = large(R, x, y) - 128;
    out.set([l + 1.402 * r, l - 0.344136 * b - 0.714136 * r, l + 1.772 * b, 255], (y * w + x) * 4);
  }
  return { width: w, height: h, data: out };
}

// ---------- drawing without squares ----------
// A picture from a function: (x, y) -> [red, green, blue, opacity], looked at in four places a pixel, so that edges are soft.
export function drawn(width, height, colorAt, smooth = true) {
  const data = new Uint8ClampedArray(width * height * 4), places = smooth ? [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] : [[0.5, 0.5]];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const [dx, dy] of places) { const color = colorAt(x + dx, y + dy), part = color[3] ?? 255; r += color[0] * part; g += color[1] * part; b += color[2] * part; a += part; }
    if (a) data.set([r / a, g / a, b / a, a / places.length], (y * width + x) * 4);
  }
  return { width, height, data };
}
const toLine = ([x0, y0, x1, y1], x, y) => { const dx = x1 - x0, dy = y1 - y0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - x0 - t * dx, y - y0 - t * dy); };
// Signs of a made-up script, each a few strokes in a box of 1 by 1.
const SIGNS = [[[0, 0, 0, 1], [0, 0.5, 0.7, 0.5], [0.7, 0, 0.7, 1]], [[0, 1, 0.35, 0], [0.35, 0, 0.7, 1]], [[0, 0, 0.6, 0], [0.3, 0, 0.3, 1]], [[0.6, 0.1, 0, 0.4], [0, 0.4, 0.6, 0.9]],
  [[0, 0, 0, 1], [0, 1, 0.6, 1]], [[0, 0.4, 0.5, 0.4], [0.5, 0.4, 0.5, 1], [0, 1, 0.5, 1], [0, 0.4, 0, 1]], [[0.3, 0.4, 0.3, 1], [0.3, 0.05, 0.3, 0.15]], [[0, 0.4, 0.3, 1], [0.3, 1, 0.6, 0.4]]];

const KINDS = {
  // Discs, eggs and beans in flat colors, as a sticker or a logo has them.
  shapes(random, w, h, color) {
    const ground = random() < 0.4 ? [0, 0, 0, 0] : color(), all = range(3 + Math.floor(random() * 8)).map(() => ({ x: random() * w, y: random() * h, a: (0.05 + random() * 0.3) * w, b: (0.05 + random() * 0.3) * h, turn: random() * 3, color: color() }));
    return drawn(w, h, (x, y) => all.reduce((under, q) => { const c = Math.cos(q.turn), s = Math.sin(q.turn), dx = x - q.x, dy = y - q.y; return Math.hypot((dx * c + dy * s) / q.a, (dy * c - dx * s) / q.b) < 1 ? q.color : under; }, ground));
  },
  // Light: soft spots that fade into each other.
  light(random, w, h, color) {
    const all = range(4).map(() => ({ x: random() * w, y: random() * h, far: (0.2 + random() * 0.5) * w, color: color() })), ground = color();
    return drawn(w, h, (x, y) => ground.map((v, i) => all.reduce((sum, q) => sum + (q.color[i] - sum) * Math.exp(-(((x - q.x) ** 2 + (y - q.y) ** 2) / q.far ** 2)), v)), false);
  },
  noise(random, w, h, color) {
    const a = color(), b = color(), step = random() < 0.5 ? 0 : 5 + random() * 30, spots = range(4096).map(() => random());
    const at = (x, y) => spots[(x + y * 61) & 4095], ease = t => t * t * (3 - 2 * t), mix = (p, q, t) => p + (q - p) * t;
    return drawn(w, h, (x, y) => {
      if (!step) return a.map(() => random() * 255);
      const c = Math.floor(x / step), r = Math.floor(y / step), u = ease(x / step - c), v = ease(y / step - r), t = mix(mix(at(c, r), at(c + 1, r), u), mix(at(c, r + 1), at(c + 1, r + 1), u), v);
      return a.map((q, i) => mix(q, b[i], t) + (random() - 0.5) * 12);
    }, false);
  },
  stripes(random, w, h, color) {
    const colors = range(2 + Math.floor(random() * 3)).map(color), wide = 3 + Math.floor(random() * 20), turn = [0, Math.PI / 2, random() * 3][Math.floor(random() * 3)], c = Math.cos(turn), s = Math.sin(turn);
    return drawn(w, h, (x, y) => colors[((Math.floor((x * c + y * s) / wide) % colors.length) + colors.length) % colors.length], random() < 0.5);
  },
  // Lines of writing, one size and weight, on one color.
  text(random, w, h, color) {
    const ground = [250, 250, 248], ink = color().map(v => v * 0.4), size = 9 + random() * 30, thick = size * (0.05 + random() * 0.06), marks = [];
    for (let y = size * 0.7; y < h - size; y += size * 1.6) for (let x = size * 0.6; x < w - size; x += size * (0.55 + random() * 0.25)) if (random() < 0.85) marks.push(...SIGNS[Math.floor(random() * SIGNS.length)].map(([a, b, c, d]) => [x + a * size * 0.7, y + b * size, x + c * size * 0.7, y + d * size]));
    const rows = new Map();
    for (const mark of marks) for (let r = Math.floor((Math.min(mark[1], mark[3]) - 4) / 16); r <= Math.floor((Math.max(mark[1], mark[3]) + 4) / 16); r++) { if (!rows.has(r)) rows.set(r, []); rows.get(r).push(mark); }
    return drawn(w, h, (x, y) => ((rows.get(Math.floor(y / 16)) ?? []).some(mark => Math.abs(x - mark[0]) < size && toLine(mark, x, y) < thick) ? ink : ground));
  },
  // Boxes side by side and in each other, as in a drawn page or a chart. Whole pixels, no soft edges.
  boxes(random, w, h, color) {
    const ground = color(), all = range(3 + Math.floor(random() * 6)).map(() => { const x = Math.floor(random() * w * 0.8), y = Math.floor(random() * h * 0.8); return { x, y, x1: x + 4 + Math.floor(random() * w * 0.5), y1: y + 4 + Math.floor(random() * h * 0.5), color: color() }; });
    return drawn(w, h, (x, y) => all.reduce((under, q) => (x > q.x && x < q.x1 && y > q.y && y < q.y1 ? q.color : under), ground), false);
  },
  // A sprite that isn't upright.
  turned(random, w, h) {
    const all = (KINDS.all ??= sprites()), { rows } = all[Math.floor(random() * all.length)], pitch = 6 + random() * 14, turn = ((random() < 0.5 ? 7 : -7) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
    const wide = rows[0].length, high = rows.length, W = Math.ceil((wide * c + high * Math.abs(s)) * pitch) + 6, H = Math.ceil((high * c + wide * Math.abs(s)) * pitch) + 6, ground = random() < 0.5 ? [0, 0, 0, 0] : [255, 255, 255, 255];
    return drawn(W, H, (x, y) => { const dx = x - W / 2, dy = y - H / 2, hex = rows[Math.floor((dy * c - dx * s) / pitch + high / 2)]?.[Math.floor((dx * c + dy * s) / pitch + wide / 2)]; return hex ? rgbOf(hex) : ground; }, random() < 0.7);
  },
};
export const NO_SPRITES = ['shapes', 'light', 'noise', 'stripes', 'text', 'boxes', 'turned'];
export function noSprite(seed, kind = NO_SPRITES[seed % NO_SPRITES.length]) {
  const random = randomFrom(seed * 7919 + 13), side = () => 60 + Math.floor(random() * 300), color = () => [random(), random(), random()].map(v => Math.floor(v * 256));
  const picture = KINDS[kind](random, side(), side(), color);
  return { kind, picture: random() < 0.35 ? jpeg(picture, 60 + Math.floor(random() * 35)) : picture };
}

// ---------- figures ----------
// Drawn from round and straight pieces, the first at the back, in a box of 100 by 100, `size` pixels wide:
//   { egg: [x, y, half its width, half its height], color }   { box: [x, y, x, y], color }   { line: [x, y, x, y, ...], wide, color }
// rim: { color, wide } around all of it. around: a color or nothing, or a function (x, y) -> color. shade: (x, y) -> how much light.
export function figure(pieces, { size = 400, rim = null, around = null, shade = null, smooth = true } = {}) {
  const scale = 100 / size, behind = typeof around === 'function' ? around : () => (around ? [...rgbOf(around), 255] : [0, 0, 0, 0]);
  const ready = pieces.map(q => ({ ...q, rgb: rgbOf(q.color), legs: q.line && range(q.line.length / 2 - 1).map(i => q.line.slice(i * 2, i * 2 + 4)) }));
  // (How far a point is outside of a piece, about: less than 0 is inside.)
  const far = (q, x, y) => {
    if (q.egg) { const [cx, cy, a, b] = q.egg; return (Math.hypot((x - cx) / a, (y - cy) / b) - 1) * Math.min(a, b); }
    if (q.box) { const [x0, y0, x1, y1] = q.box; return Math.max(x0 - x, x - x1, y0 - y, y - y1); }
    return Math.min(...q.legs.map(leg => toLine(leg, x, y))) - q.wide / 2;
  };
  // (Looking at a leg's surroundings first is much faster than measuring how far it is.)
  const close = (leg, x, y, r) => x >= Math.min(leg[0], leg[2]) - r && x <= Math.max(leg[0], leg[2]) + r && y >= Math.min(leg[1], leg[3]) - r && y <= Math.max(leg[1], leg[3]) + r;
  const isIn = (q, x, y) => (q.legs ? q.legs.some(leg => close(leg, x, y, q.wide / 2) && toLine(leg, x, y) <= q.wide / 2) : far(q, x, y) <= 0);
  return drawn(size, size, (px, py) => {
    const x = px * scale, y = py * scale, top = ready.findLast(q => isIn(q, x, y));
    if (top) { const light = shade && !top.flat ? shade(x, y) : 1; return [...top.rgb.map(v => Math.min(255, v * light)), 255]; }
    return rim && ready.some(q => far(q, x, y) <= rim.wide) ? [...rgbOf(rim.color), 255] : behind(px, py);
  }, smooth);
}
const DARK = '#1d1b22', two = (x, y, a, b, color, more) => [{ egg: [50 - x, y, a, b], color, ...more }, { egg: [50 + x, y, a, b], color, ...more }];
const outlined = (pieces, wide, color = DARK) => [...pieces.map(q => ({ ...q, color, ...(q.egg ? { egg: [q.egg[0], q.egg[1], q.egg[2] + wide, q.egg[3] + wide] } : { box: q.box.map((v, i) => v + (i < 2 ? -wide : wide)) }) })), ...pieces];
const cat = color => [{ egg: [28, 22, 9, 16], color }, { egg: [72, 22, 9, 16], color }, { egg: [38, 88, 9, 9], color }, { egg: [62, 88, 9, 9], color }, { egg: [50, 72, 24, 20], color }, { egg: [50, 42, 34, 28], color }];
const face = [...two(14, 42, 4.5, 6, DARK, { flat: true }), { line: [46, 54, 50, 56, 54, 54], wide: 2.4, color: DARK }];
// A wobbly pen line around an egg, open or closed.
const penned = (cx, cy, a, b, wide, color, part = 1) => ({ line: range(41).flatMap(i => { const t = (i / 40) * part * 2 * Math.PI; return [cx + (a + Math.sin(t * 5) * 1.2) * Math.cos(t), cy + (b + Math.cos(t * 3) * 1.2) * Math.sin(t)]; }), wide, color });
const crayon = (color, x0, y0, x1, y1) => ({ line: range(Math.round((y1 - y0) / 2.2)).flatMap(i => [i % 2 ? x1 : x0, y0 + i * 2.2]), wide: 2, color });

// One of each kind: { name, picture, eyes: about where, in hundredths of its box }, all made up.
export function kinds() {
  const all = Object.fromEntries(sprites().map(({ id, rows }) => [id, rows]));
  const table = (x, y) => { const t = 0.75 + 0.25 * Math.sin(x / 90) + y / 1600; return [150 * t, 112 * t, 82 * t + 12 * Math.sin((x + y) / 7), 255]; };
  const light = (x, y) => 1.25 - Math.hypot(x - 36, y - 28) / 110, shadow = (w, h) => (x, y) => { const d = Math.exp(-(((x / w - 0.52) / 0.3) ** 2 + ((y / h - 0.95) / 0.04) ** 2)); const v = 252 - 90 * d; return [v, v, v + 2, 255]; };
  const turned = (() => { const rows = all.fox, c = Math.cos(0.12), s = Math.sin(0.12); return drawn(300, 320, (x, y) => { const dx = x - 150, dy = y - 160, hex = rows[Math.floor((dy * c - dx * s) / 15 + rows.length / 2)]?.[Math.floor((dx * c + dy * s) / 15 + rows[0].length / 2)]; return hex ? rgbOf(hex) : [255, 255, 255]; }); })();
  return [
    { name: 'Sprite, 10 times', picture: pictureOf(all.kitsune, { pitch: 10, margin: [20, 10, 30, 10] }) },
    { name: 'Sprite, 16.4 times, soft, JPEG', picture: pictureOf(all.ziggy, { pitch: 16.4, soft: 1 / 3, ground: groundFor(all.ziggy), margin: [30, 20, 25, 20], quality: 75 }) },
    { name: 'Sprite as it is, on white', picture: pictureOf(all.frog, { ground: '#ffffff', margin: [9, 12, 14, 7] }) },
    { name: 'Sticker with an outline', picture: figure([...outlined(cat('#f2a65a'), 4), ...face], { size: 480, rim: { color: '#ffffff', wide: 3 } }) },
    { name: 'Sticker, thin outline', picture: figure([...outlined(cat('#9ad0c2'), 1.2), ...face], { size: 600 }) },
    { name: 'Logo on white', picture: figure([{ box: [18, 18, 82, 82], color: '#e4572e' }, { egg: [50, 50, 24, 24], color: '#ffc914' }, { box: [46, 10, 54, 90], color: '#17bebb' }], { size: 512, around: '#ffffff' }) },
    { name: 'One eye', picture: figure([{ egg: [50, 55, 34, 36], color: '#7bc950' }, { egg: [50, 44, 13, 13], color: '#ffffff' }, { egg: [50, 45, 5, 5], color: DARK }, { line: [36, 72, 64, 72], wide: 3, color: DARK }], { size: 360, around: '#cfe8ff' }) },
    { name: 'Pen on paper', picture: jpeg(figure([{ egg: [50, 40, 27, 24], color: '#fbfaf5' }, penned(50, 40, 27, 24, 1.1, '#27408b'), penned(50, 75, 15, 14, 1.1, '#27408b'), penned(40, 36, 3, 4, 1.1, '#27408b'), penned(60, 36, 3, 4, 1.1, '#27408b'), { line: [42, 50, 50, 54, 58, 50], wide: 1.1, color: '#27408b' }, { line: [36, 72, 22, 62], wide: 1.1, color: '#27408b' }, { line: [64, 72, 78, 62], wide: 1.1, color: '#27408b' }], { size: 700, around: '#fbfaf5' }), 80) },
    { name: 'Crayon', picture: jpeg(figure([crayon('#e9b44c', 28, 18, 72, 58), crayon('#4f86c6', 34, 60, 66, 88), penned(50, 38, 25, 22, 2.4, '#7a4419'), ...two(9, 34, 3.4, 3.4, '#22223b'), { line: [42, 48, 50, 51, 58, 48], wide: 2.2, color: '#b23a48' }], { size: 640, around: '#ffffff' }), 80) },
    { name: 'Toy on white, a photo', picture: jpeg(figure([...cat('#4f8fdd'), { egg: [50, 74, 14, 13], color: '#dcecff' }, ...face], { size: 640, shade: light, around: shadow(640, 640) }), 85) },
    { name: 'Toy on a table, a photo', picture: jpeg(figure([...cat('#d65a7c'), ...face], { size: 640, shade: light, around: table }), 85) },
    { name: 'Sprite, not upright', picture: turned },
  ];
}
