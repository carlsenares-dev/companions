// A picture somebody has (a sprite, a sticker, a photo) as the beginning of a drawing in the pixel editor.
// Pure: pixels in, a drawing out, nothing from Node or the browser. The same picture always gives the same drawing.
//
//   const read = readPicture(picture);                     // what was seen in it, worked out once
//   if (read.problem) ...                                  // "broken", "empty", "one-color" or "narrow": there's nothing to draw
//   const { art, colors, kept, cut } = drawingOf(picture, read, { size: 32 });
//
// picture: { width, height, data }, data four bytes a pixel (red, green, blue, opacity), as in a canvas's ImageData.
// art and colors are as in a source (engine/made-source.js). A picture can become three things (kept.as):
//   "sprite"  a sprite drawn larger, read.grid says how: each of its squares becomes one, in its own color
//   "pixels"  a picture that is small enough: each of its pixels becomes a square
//   "small"   anything else, shrunk: a rough beginning
//
// How often a sprite is seen for what it is, on our 134 companions with their limbs and eyes (tools/picture.test.mjs, with
// PICTURES_TABLE=1), each square compared with the original:
//   1, 3 or 10 pixels a square, on nothing or on one color      134 right, in their very colors
//   16.4, 2.5, or 7.7 by 11.2 pixels                            134 right, in their very colors
//   edges blurred over a third of a square, 6 or 16.4 pixels    134 right, in their very colors
//   a JPEG of quality 75, 6, 10 or 16.4 pixels                  134 right; shades closer than its noise become one
//   both, 16.4 pixels                                           134 right, the same
// Under 5.5 pixels a square, soft edges and noise aren't looked at: that is shrunk. Of 2,000 pictures that aren't sprites none was
// taken for one. None of the 134 is itself drawn in larger squares.

import { fromLab, rgbToHex } from '../engine/color.js';
import { LARGEST, MOST, PAINT_LETTERS, SMALLEST } from '../engine/made-source.js';

export const SIZES = { least: 12, most: LARGEST, usual: 24 };        // squares on the longer side of what is shrunk
export const COLORS = { least: 2, most: 32, usual: 16 };              // and its colors

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const range = n => Array.from({ length: n }, (_, i) => i);
const whole = (value, or, { least, most }) => clamp(Math.round(value ?? or) || or, least, most);

// ---------- colors ----------
const LIGHT = Float64Array.from({ length: 256 }, (_, v) => (v <= 0.04045 * 255 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
// OKLab of a color given as light (red, green, blue, 0 to 1), as toLab in engine/color.js has it for a hex color.
function labOf(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
const labAt = (data, i) => labOf(LIGHT[data[i]], LIGHT[data[i + 1]], LIGHT[data[i + 2]]);
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

// ---------- is it a sprite drawn larger? ----------
// Where the color changes from pixel to pixel, summed over a column or a row, a sprite has it only at the lines
// between its squares, and those are evenly far apart. So: which spacing do the changes repeat in (waves), where
// exactly are its lines (latticeOf), and does it hold (fits).
const FAINT = [12, 4];                                         // changes smaller than this are noise: with less only when nothing is found, for wide soft edges
const LEAST_SOFT = 5.5;                                        // the smallest squares, in pixels, that may have soft edges or noise
const NEAR = 0.95;                                             // how much of all change is at the lines
const USED = 1 / 3;                                            // how many of the lines between the first and the last have some
const SURE = { even: 10, uneven: 30 };                         // how unlikely it is by chance (a natural logarithm), for squares and for oblongs

// What changes at each column and row (between it and the one before): `any` at all, and `much` for each of FAINT, squared, so that a
// line of a drawing counts far more than a JPEG's noise.
function changesIn({ width: w, height: h, data }) {
  const all = new Uint32Array(data.buffer, data.byteOffset, w * h), axis = n => ({ any: new Uint8Array(n), much: FAINT.map(() => new Float64Array(n)) }), across = axis(w), down = axis(h);
  const note = ({ any, much }, at, i, j) => {
    const a = data[i + 3], b = data[j + 3];
    if (!a && !b) return;                                      // (the color under nothing doesn't show)
    any[at] = 1;
    const d = Math.max(Math.abs(a - b), Math.abs(data[i] * a - data[j] * b) / 255, Math.abs(data[i + 1] * a - data[j + 1] * b) / 255, Math.abs(data[i + 2] * a - data[j + 2] * b) / 255);
    for (let f = 0; f < FAINT.length; f++) if (d > FAINT[f]) much[f][at] += (d - FAINT[f]) ** 2;
  };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (x && all[i] !== all[i - 1]) note(across, x, i * 4, i * 4 - 4);
    if (y && all[i] !== all[i - w]) note(down, y, i * 4, (i - w) * 4);
  }
  return [across, down];
}

// The spacings the changes repeat in, the largest first: { size: how strongly, 0 to 1, pitch, from: where one of its lines is }.
const REPEATS = 0.6;
function waves(much) {
  const n = much.length, at = [], step = 1 / (4 * n), found = [];
  let sum = 0;
  for (let x = 1; x < n; x++) if (much[x]) { at.push(x); sum += much[x]; }
  if (at.length < 3) return found;
  const strength = f => {
    const c = Math.cos(2 * Math.PI * f), s = Math.sin(2 * Math.PI * f);
    let re = 0, im = 0, a = 1, b = 0, x = 0;
    for (const to of at) { for (; x < to; x++) [a, b] = [a * c - b * s, a * s + b * c]; re += much[to] * a; im += much[to] * b; }
    return { size: Math.hypot(re, im) / sum, pitch: 1 / f, from: Math.atan2(im, re) / (2 * Math.PI * f) };
  };
  let before = strength(7 * step), one = strength(8 * step);   // (from half of the picture down to two pixels)
  for (let k = 9; k <= 2 * n + 1; k++) {
    const next = k <= 2 * n ? strength(k * step) : { size: 0 };
    if (one.size >= REPEATS && one.size >= before.size && one.size > next.size) found.push(one);
    before = one; one = next;
  }
  return found;
}

// The lines of such a spacing: { pitch, from, first, last: the numbers of its first and last one, lines: how many have a change,
// exact: every change is on one, near: how much is, off: how far the farthest one is from its place }, or null.
function latticeOf({ any }, much, { size, pitch, from }) {
  const n = much.length;
  let middles;
  for (let round = 0; round < 4; round++) {                    // the middle of what changes near each, and a straight line through them
    const lines = new Map();
    for (let x = 1; x < n; x++) if (much[x]) { const k = Math.round((x - from) / pitch), line = lines.get(k) ?? { sum: 0, at: 0 }; line.sum += much[x]; line.at += much[x] * x; lines.set(k, line); }
    const most = Math.max(...[...lines.values()].map(line => line.sum));
    middles = [...lines].filter(([, line]) => line.sum > most / 100).map(([k, line]) => [k, line.at / line.sum]);
    if (middles.length < 3) return null;
    const k = middles.reduce((sum, m) => sum + m[0], 0) / middles.length, x = middles.reduce((sum, m) => sum + m[1], 0) / middles.length;
    pitch = middles.reduce((sum, m) => sum + (m[0] - k) * (m[1] - x), 0) / middles.reduce((sum, m) => sum + (m[0] - k) ** 2, 0);
    from = x - k * pitch;
  }
  if (!(pitch > 1.9)) return null;
  const taken = new Set(), fromLine = x => { const k = Math.round((x - from) / pitch); return { k, off: Math.abs(x - from - k * pitch) }; };
  let exact = true, near = 0, sum = 0;
  for (let x = 1; x < n; x++) {
    if (!any[x]) continue;
    const { k, off } = fromLine(x);
    if (taken.has(k) || off > Math.min(0.9, pitch / 3)) exact = false;
    taken.add(k); sum += much[x];
    if (off <= pitch / 6 + 1) near += much[x];
  }
  const numbers = middles.map(m => m[0]);
  return { size, pitch, from, exact, near: near / sum, lines: middles.length, first: Math.min(...numbers), last: Math.max(...numbers), off: Math.max(...middles.map(m => fromLine(m[1]).off)) };
}

// The first and last pixel of the middle half of each square, of n pixels.
function middlesOf({ pitch, from }, n, first = Math.floor(-from / pitch), last = Math.ceil((n - from) / pitch)) {
  const out = [];
  for (let k = first; k <= last; k++) {
    const middle = from + (k + 0.5) * pitch;
    if (middle < 0 || middle >= n) continue;                   // (less than half of it is in the picture)
    const a = Math.max(0, Math.ceil(middle - pitch / 4 - 0.5)), b = Math.min(n - 1, Math.floor(middle + pitch / 4 - 0.5));
    out.push(a <= b ? [a, b] : [Math.floor(middle), Math.floor(middle)]);
  }
  return out;
}
// The color in the middle of a square, [red, green, blue, opacity], the colors times the opacity, as `into`: for each the value half of its
// pixels are below, so a few that are off don't matter, and two colors never mix. seen: the pixels that were looked at, four numbers each.
const LOOKED = 9;                                              // at most so many pixels a side
function middleColor({ width, data }, [x0, x1], [y0, y1], seen) {
  const dx = Math.max(1, Math.floor((x1 - x0 + 1) / (LOOKED - 1))), dy = Math.max(1, Math.floor((y1 - y0 + 1) / (LOOKED - 1)));
  let n = 0;
  for (let y = y0; y <= y1; y += dy) for (let x = x0; x <= x1; x += dx, n++) {
    const i = (y * width + x) * 4, a = data[i + 3];
    for (let c = 0; c < 3; c++) seen[c][n] = (data[i + c] * a) / 255;
    seen[3][n] = a;
  }
  return { n, color: seen.map(values => values.slice(0, n).sort()[n >> 1]) };
}
const room = () => range(4).map(() => new Float64Array((2 * LOOKED) ** 2));

// How much the insides of the squares change, on average, or null when that is more than noise. JPEG's is the larger the smaller the
// squares are.
function noiseIn(picture, across, down) {
  const pitch = Math.min(across.pitch, down.pitch), noise = Math.max(24, 500 / pitch), seen = room(), colors = [];
  const columns = middlesOf(across, picture.width, across.first - 1, across.last), rows = middlesOf(down, picture.height, down.first - 1, down.last);
  let inside = 0;
  for (const row of rows) for (const column of columns) {
    const { n, color } = middleColor(picture, column, row, seen);
    let off = 0, sum = 0;
    for (let i = 0; i < n; i++) { const d = Math.max(...color.map((v, c) => Math.abs(seen[c][i] - v))); sum += d; if (d > noise) off++; }
    if (off > n / 10) return null;                             // something smaller than a square is in it
    colors.push(color); inside += sum / n;
  }
  // What changes in them has to be little beside what changes from one to the next.
  let between = 0, pairs = 0;
  const gap = (i, j) => { between += Math.max(...colors[i].map((v, c) => Math.abs(v - colors[j][c]))); pairs++; };
  colors.forEach((_, i) => { if (i % columns.length) gap(i, i - 1); if (i >= columns.length) gap(i, i - columns.length); });
  return inside / colors.length <= ((1.2 / pitch) * between) / pairs ? inside / colors.length : null;
}

function gridOf(picture) {
  const axes = changesIn(picture);
  for (let f = 0; f < FAINT.length; f++) {
    const [across, down] = axes.map(axis => waves(axis.much[f]).map(wave => latticeOf(axis, axis.much[f], wave)).filter(Boolean));
    // The largest squares that hold: every sprite is also one of squares half as large.
    const pairs = across.flatMap(a => down.map(d => [a, d])).sort((p, q) => q[0].pitch * q[1].pitch - p[0].pitch * p[1].pitch);
    for (const [a, d] of pairs) {
      const noise = fits(picture, a, d);
      if (noise !== null) return { across: { pitch: a.pitch, from: a.from }, down: { pitch: d.pitch, from: d.from }, exact: a.exact && d.exact, noisy: noise > 0.1 };
    }
  }
  return null;
}
// The noise in the squares of these two spacings (0 where every change is on a line), or null when they aren't a sprite's.
function fits(picture, ...axes) {
  const exact = axes.every(axis => axis.exact), [a, d] = axes;
  if (axes.some(axis => axis.last - axis.first > LARGEST || (axis.lines - 1) / (axis.last - axis.first) < USED)) return null;
  if (!exact && axes.some(axis => axis.pitch < LEAST_SOFT || axis.near < NEAR || axis.size < 0.75)) return null;
  // How unlikely it is that this many lines are so close to their places. (Two are always: they give the spacing.)
  const sure = axes.reduce((sum, axis) => sum + (axis.lines - 2) * Math.log(Math.max(1, axis.pitch / (exact ? 1 : 1 + 2 * axis.off))), 0);
  if (sure < (Math.abs(a.pitch / d.pitch - 1) < 0.02 ? SURE.even : SURE.uneven)) return null;
  return exact ? 0 : noiseIn(picture, a, d);
}

// The sprite itself: a picture with a pixel for each of its squares.
function squaresOf(picture, { across, down, exact }) {
  const columns = middlesOf(across, picture.width), rows = middlesOf(down, picture.height), data = new Uint8ClampedArray(columns.length * rows.length * 4), seen = room();
  rows.forEach((row, r) => columns.forEach((column, c) => {
    const at = (r * columns.length + c) * 4;
    if (exact) { const i = (((row[0] + row[1]) >> 1) * picture.width + ((column[0] + column[1]) >> 1)) * 4; for (let k = 0; k < 4; k++) data[at + k] = picture.data[i + k]; return; }
    const { color } = middleColor(picture, column, row, seen), a = color[3];
    if (a) for (let k = 0; k < 4; k++) data[at + k] = k === 3 ? a : (color[k] * 255) / a;
  }));
  return { width: columns.length, height: rows.length, data };
}

// ---------- what is behind it ----------
const CLEAR = 128;                                             // less opaque than this is nothing, in a square
const PAPER = [0.03, 0.06];                                    // how far a pixel of the paper may be from its color, where the edge is all of one color and where it has noise
const EDGE = 0.85;                                             // how much of the edge has to be of that color
const LEFT = 1 / 8;                                            // how much of its own box has to be left without it

// { kind, color: [red, green, blue], gone: 1 for each pixel that goes, box: around what stays, or null when nothing does }
// kind: "clear"  there is nothing behind it already      "gone"  one color, joined to the edge: it goes
//       "mixed"  more than one color at the edge         "kept"  one color, but too little would be left
// sprite: true when each pixel is one of its squares, then only the very color goes. wanted: true when a person says it has to go.
// known: what knownIn says, or null.
function groundOf(picture, { sprite = false, wanted = false, known = null, cropped = false } = {}) {
  const { width: w, height: h, data } = picture, gone = new Uint8Array(w * h), edge = [];
  const all = kind => ({ kind, color: null, gone, box: boxOf(picture, gone) });
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  if (edge.filter(i => data[i * 4 + 3] < CLEAR).length > edge.length / 100) return all('clear');
  // Its color is the one it has most of. With noise that can be any: then the one half of the edge is below in each channel.
  let color = commonColor(data, edge), near = 0;
  const share = () => edge.filter(likeColor(data, color, near)).length / edge.length;
  if (!sprite) {
    near = PAPER[0];
    if (share() < EDGE) { near = PAPER[1]; color = [0, 1, 2].map(c => edge.map(i => data[i * 4 + c]).sort((a, b) => a - b)[edge.length >> 1]); }
  }
  if (share() < EDGE) {
    if (!known && !wanted && !cropped) return all('mixed');
    color = known ? closest(data, edge, known) ?? known.color : commonColor(data, edge);
    if (cropped) {
      near = 0.015;
      const corners = [0, w - 1, (h - 1) * w, w * h - 1];
      // Much less of the edge, but nearly one exact color. Two solid bands are ambiguous.
      const same = likeColor(data, color, near), other = corners.filter(i => !same(i));
      if (share() < 0.4 || other.length > 2 || (other.length === 2 && apart(labAt(data, other[0] * 4), labAt(data, other[1] * 4)) < PAPER[1])) return all('mixed');
    }
  }
  const like = likeColor(data, color, near);
  const next = edge.filter(like);                              // from the edge over all that touch side by side
  for (const i of next) gone[i] = 1;
  while (next.length) {
    const i = next.pop(), x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < gone.length && !gone[j] && like(j)) { gone[j] = 1; next.push(j); }
  }
  const box = boxOf(picture, gone);
  let left = 0;
  for (let i = 0; i < gone.length; i++) left += 1 - gone[i];
  const found = { kind: 'gone', color, gone, box };
  if (box && (wanted || left >= LEFT * (box[2] - box[0] + 1) * (box[3] - box[1] + 1))) return found;
  gone.fill(0);
  return { ...found, kind: 'kept', box: boxOf(picture, gone), nothing: !box };
}
function commonColor(data, at) {
  const count = new Map();
  for (const i of at) { const key = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2]; count.set(key, (count.get(key) || 0) + 1); }
  const key = [...count].reduce((best, one) => (one[1] > best[1] ? one : best))[0];
  return [key >> 16, (key >> 8) & 255, key & 255];
}
// The color among those pixels that is closest to one and not further away than `near`, or null.
function closest(data, at, { color, near }) {
  const lab = labOf(...color.map(v => LIGHT[v]));
  let best = null, least = near;
  for (const i of at) {
    const far = data[i * 4 + 3] < CLEAR ? Infinity : apart(labAt(data, i * 4), lab);
    if (far <= least && (best === null || far < least)) { least = far; best = [...data.subarray(i * 4, i * 4 + 3)]; }
  }
  return best;
}
// Whether pixel i has that color, or nearly.
function likeColor(data, [r, g, b], near) {
  const lab = labOf(LIGHT[r], LIGHT[g], LIGHT[b]), known = new Map();
  return i => {
    const at = i * 4;
    if (data[at + 3] < CLEAR) return false;
    if (data[at] === r && data[at + 1] === g && data[at + 2] === b) return true;
    if (!near || Math.abs(data[at] - r) + Math.abs(data[at + 1] - g) + Math.abs(data[at + 2] - b) > 200) return false;
    const key = (data[at] << 16) | (data[at + 1] << 8) | data[at + 2];
    let is = known.get(key);
    if (is === undefined) known.set(key, (is = apart(labAt(data, at), lab) <= near));
    return is;
  };
}
// [first column, first row, last column, last row] of what is there and isn't gone, or null.
function boxOf({ width: w, height: h, data }, gone) {
  const box = [w, h, -1, -1];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (gone[i] || data[i * 4 + 3] < CLEAR) continue;
    if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y;
  }
  return box[2] < 0 ? null : box;
}

// ---------- made smaller ----------
// The inner loops compare millions of color pairs. Only their order matters.
const squared = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
const JOIN = 0.1;                                              // colors closer than this are one to a square
const LINE = { least: 0.32, darker: 0.25 };                   // how much of a square a dark line has at least, and how much darker it is
const FULL = 0.7;                                              // with more than this in the square beside it, it's the edge of something thick
const THIN = 1 / 10;                                           // less than this is nothing of a line
const SHADES = 256;                                            // how many of a square's colors are looked at, the ones it has most of
const COVERED = 1 / 2;                                         // how much of a square is covered at least

// The part `box` of a picture as squares, `size` on its longer side: { width, height, cells, pitch, from }, for each square
// { covered: how much of it is, cut: how much of it went, groups: its colors, the largest first, { share, light, lab } }.
function cellsOf({ width: W, data }, gone, [x0, y0, x1, y1], size) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, pitch = Math.max(w, h) / size;
  // (In the middle, so that what is alike left and right stays it.)
  const axis = (start, n) => { const count = Math.max(1, Math.ceil(n / pitch - 1e-6)); return { count, from: start + n / 2 - (count * pitch) / 2 }; };
  const across = axis(x0, w), down = axis(y0, h), width = across.count, height = down.count;
  // For each square, its pixels in order and how much of each. One on a line belongs to both sides.
  const parts = ({ from, count }, start, n) => {
    const all = range(count).map(() => []);
    for (let at = start; at < start + n; at++) {
      const k = clamp(Math.floor((at - from) / pitch), 0, count - 1), end = from + (k + 1) * pitch;
      all[k].push([at, Math.min(1, end - at)]);
      if (at + 1 > end && k + 1 < count) all[k + 1].push([at, at + 1 - end]);
    }
    return all;
  };
  const columns = parts(across, x0, w), rows = parts(down, y0, h), cells = [];
  // One square's counters for all of them. For equal sums the color seen first still comes first.
  const bins = new Float64Array(4096 * 4), used = [];
  for (const row of rows) for (const column of columns) {
    const cell = { covered: 0, cut: 0, groups: [] };
    for (const [y, high] of row) for (const [x, wide] of column) {
      const i = (y * W + x) * 4, part = wide * high;
      if (gone[i >> 2]) { cell.cut += part; continue; }
      const weight = (part * data[i + 3]) / 255;
      if (!weight) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2], at = 4 * (((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      if (!bins[at]) used.push(at);
      bins[at] += weight; bins[at + 1] += LIGHT[r] * weight; bins[at + 2] += LIGHT[g] * weight; bins[at + 3] += LIGHT[b] * weight;
      cell.covered += weight;
    }
    used.sort((a, b) => bins[b] - bins[a]);
    for (const at of used.slice(0, SHADES)) {
      const sum = bins[at], light = [bins[at + 1], bins[at + 2], bins[at + 3]];
      const lab = labOf(...light.map(v => v / sum)), group = cell.groups.find(one => squared(one.lab, lab) < JOIN ** 2);
      if (group) { group.sum += sum; light.forEach((v, c) => { group.light[c] += v; }); } else cell.groups.push({ sum, light, lab });
    }
    bins.fill(0);
    used.length = 0;
    for (const group of cell.groups) { group.share = group.sum / pitch ** 2; group.light = group.light.map(v => v / group.sum); group.lab = labOf(...group.light); }
    cell.groups.sort((a, b) => b.sum - a.sum);
    cell.covered /= pitch ** 2; cell.cut /= pitch ** 2;
    cells.push(cell);
  }
  return { width, height, cells, pitch, from: [across.from, down.from] };
}
const gammaOf = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

// The squares around one, those side by side with it first.
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const beside = (k, w, h, most = 8) => AROUND.slice(0, most).map(([dx, dy]) => [(k % w) + dx, Math.floor(k / w) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h).map(([x, y]) => y * w + x);

// Those squares as a picture, a pixel for each, and which of them went with the background.
function smaller(picture, { gone, color }, box, size) {
  const { width, height, cells, pitch, from } = cellsOf(picture, gone, box, size === 'auto' ? SIZES.usual : size), paper = color ? labOf(...color.map(v => LIGHT[v]))[0] : 1;
  // In a busy drawing many squares have two clearly different colors competing for them.
  if (size === 'auto') {
    const divided = ({ groups, covered }) => groups.some(a => a.share > 0.12
      && (covered < 0.88 || groups.some(b => b.share > 0.12 && apart(a.lab, b.lab) > 0.2)));
    const busy = cells.filter(divided).length / cells.length;
    if (busy > 0.14) return smaller(picture, { gone, color }, box, busy > 0.28 ? SIZES.most : 36);
    size = SIZES.usual;
  }
  const shareOf = (k, lab) => cells[k].groups.reduce((most, group) => (group.share > most && apart(group.lab, lab) < 1.5 * JOIN ? group.share : most), 0);
  const lines = cells.map((cell, k) => {
    const groups = cell.groups.filter(group => group.share >= THIN).sort((a, b) => a.lab[0] - b.lab[0]);
    let dark = groups[0];
    const light = groups.at(-1), space = 1 - cell.covered;
    if (!dark || Math.max(space > THIN ? paper : 0, light.lab[0]) - dark.lab[0] < LINE.darker) return null;
    // At a soft edge the intermediate shade can cover more of this square than the ink.
    // Trust a smaller patch of ink when exactly that color fills a neighboring square.
    const around = beside(k, width, height);
    if (dark.share < LINE.least && cell.groups.some(g => g.lab[0] > dark.lab[0] + JOIN)) {
      const solid = around.map(j => cells[j].groups[0]).filter(g => g?.share > FULL);
      dark = cell.groups.find(g => g.share >= THIN / 2 && g.lab[0] < dark.lab[0] - JOIN && solid.some(a => squared(a.lab, g.lab) < 1e-6)) ?? dark;
    }
    const near = beside(k, width, height, 4), full = near.some(j => shareOf(j, dark.lab) > FULL);
    // When a square with both ink and fill borders empty space, use its ink to close the outline.
    if (light.lab[0] - dark.lab[0] > LINE.darker && near.some(j => cells[j].covered < COVERED)) return dark;
    // Look for a peak across a thin stroke, or a dip across a light line cut into a dark mass.
    const across = (dx, dy) => {
      const [a, b] = [-1, 1].map(way => {
        const x = (k % width) + way * dx, y = Math.floor(k / width) + way * dy;
        return x < 0 || y < 0 || x >= width || y >= height ? 0 : shareOf(y * width + x, dark.lab);
      });
      return full ? dark.share < Math.min(a, b) - 0.015 : dark.share >= Math.max(a, b) * 0.95 && dark.share > Math.min(a, b) + 0.02;
    };
    if (!full) {
      if (dark.share < LINE.least && !across(1, 0) && !across(0, 1)) return null;
      return around.some(j => shareOf(j, dark.lab) >= THIN) ? dark : null;
    }
    // Require ink on several sides so a bend in an outline doesn't become a hole.
    // At exactly half ink, favor a cut through to the background. A colored fill already wins below half.
    const gap = dark === light || space >= light.share;
    if (dark.share < COVERED || (dark.share === COVERED && !gap) || dark.share >= 0.84 || !(across(1, 0) || across(0, 1))) return null;
    if (around.filter(j => shareOf(j, dark.lab) > COVERED).length < 4) return null;
    return gap ? { gap: true } : light;
  });
  // When most of what is there would be lost because no square is half covered, it's thin and light: then less is enough. (And of what
  // is thinner still, or tiny, something is left in any case.)
  const all = cells.reduce((sum, cell) => sum + cell.covered, 0);
  const lost = cells.reduce((sum, cell, k) => sum + (cell.covered < COVERED && !lines[k] ? cell.covered : 0), 0);
  const most = Math.max(...cells.map(cell => cell.covered));
  const enough = lost > all / 2 ? Math.min(0.4, most / 2) : most < COVERED ? most / 2 : COVERED;
  const data = new Uint8ClampedArray(cells.length * 4), cut = new Uint8Array(cells.length);
  cells.forEach((cell, k) => {
    if (lines[k]?.gap || (cell.covered < enough && !lines[k])) { cut[k] = cell.cut >= (lines[k]?.gap ? THIN : COVERED) ? 1 : 0; return; }
    data.set([...(lines[k] ?? cell.groups[0]).light.map(gammaOf), 255], k * 4);
  });
  return { small: { width, height, data }, cut, pitch, from, size };
}
// The same once more when much of the box had only specks in it, so that the figure gets all of the squares.
function shrunk(picture, ground, size) {
  const { box } = ground, made = smaller(picture, ground, box, size);
  size = made.size;
  const there = boxOf(made.small, new Uint8Array(made.cut.length));
  if (!there || Math.max(there[2] - there[0], there[3] - there[1]) + 1 >= size - 1) return made;
  const { pitch, from } = made, tight = [Math.floor(from[0] + there[0] * pitch), Math.floor(from[1] + there[1] * pitch), Math.ceil(from[0] + (there[2] + 1) * pitch) - 1, Math.ceil(from[1] + (there[3] + 1) * pitch) - 1];
  return smaller(picture, ground, [Math.max(box[0], tight[0]), Math.max(box[1], tight[1]), Math.min(box[2], tight[2]), Math.min(box[3], tight[3])], size);
}

// ---------- fewer colors ----------
const EYE = { most: 9, like: 0.08, stands: 0.18, twin: 0.12 }; // a small patch: its squares, how alike they are, how far from what is around, how alike two are
const FIRST = 1e6;                                             // (more than any other joining costs)

// Joins groups of squares, { lab, n, own: numbers of colors, eye }, two at a time, the pair that costs least first, until `done`.
function joined(groups, cost, done) {
  const all = groups.filter(Boolean), best = all.map(() => null);
  const look = i => { best[i] = null; for (let j = 0; j < all.length; j++) if (j !== i && all[j]) { const c = cost(all[i], all[j]); if (!best[i] || c < best[i].c) best[i] = { j, c }; } };
  all.forEach((_, i) => look(i));
  for (let left = all.length; left > 1; left--) {
    let i = -1;
    for (let k = 0; k < all.length; k++) if (all[k] && (i < 0 || best[k].c < best[i].c)) i = k;
    if (done(left, best[i].c)) break;
    const { j } = best[i], a = all[i], b = all[j], n = a.n + b.n;
    all[i] = { lab: a.lab.map((v, c) => (v * a.n + b.lab[c] * b.n) / n), n, own: [...a.own, ...b.own], eye: a.eye || b.eye };
    all[j] = null; best[j] = null;
    if (left === 2) break;
    look(i);
    for (let k = 0; k < all.length; k++) {
      if (!all[k] || k === i) continue;
      if (best[k].j === i || best[k].j === j) look(k);
      else { const c = cost(all[k], all[i]); if (c < best[k].c) best[k] = { j: i, c }; }
    }
  }
  return all.filter(Boolean);
}

// The colors of a small picture: { of: the number of each square's color or -1, groups: one for each color, with its hex code }.
function colorsIn({ width, height, data }) {
  const known = new Map(), groups = [], of = new Int32Array(width * height).fill(-1);
  for (let k = 0; k < of.length; k++) {
    const i = k * 4;
    if (data[i + 3] < CLEAR) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let c = known.get(key);
    if (c === undefined) { known.set(key, (c = groups.length)); groups.push({ lab: labAt(data, i), n: 0, own: [c], eye: false, hex: rgbToHex([data[i], data[i + 1], data[i + 2]]).toLowerCase() }); }
    groups[c].n++; of[k] = c;
  }
  return { width, height, of, groups };
}
// The same with those groups instead: a group of one keeps its very color.
function withGroups({ of, groups, ...size }, next) {
  const to = new Int32Array(groups.length);
  next.forEach((group, c) => { for (const own of group.own) to[own] = c; });
  return { ...size, of: of.map(c => (c < 0 ? c : to[c])), groups: next.map((group, c) => ({ ...group, own: [c], hex: group.own.length === 1 ? groups[group.own[0]].hex : fromLab(group.lab).toLowerCase() })) };
}
// At most so many colors: the pair whose joining changes the picture least goes first.
function atMost(drawing, most, smaller) {
  if (drawing.groups.length <= most) return drawing;
  // A pair of flecks on a soft edge can look like eyes. When shrinking, protect them only up to the
  // cost of losing a black spot on white covering one percent of the grid.
  const eye = smaller ? Math.sqrt(drawing.of.length / 100) : FIRST;
  // For a reduction, use the increase in squared error (Ward's method) so small accents can beat common shades.
  const cost = (a, b) => {
    const d = apart(a.lab, b.lab), weight = smaller ? Math.sqrt(a.n * b.n / (a.n + b.n)) : Math.min(a.n, b.n);
    return d * weight + ((a.eye || b.eye) && !(a.eye && b.eye && d < EYE.twin) ? eye : 0);
  };
  return withGroups(drawing, joined(drawing.groups, cost, left => left <= most));
}

// Marks what may be eyes: a patch of a few squares that stands out from all that is around it, with one like it beside it at the
// same height, or the only one in the upper half. Their colors are the last to go, and none of them is a stray square.
function eyesIn({ width: w, height: h, of, groups }) {
  const seen = new Uint8Array(of.length), patches = [], marked = new Uint8Array(of.length);
  for (let k = 0; k < of.length; k++) {
    if (of[k] < 0 || seen[k]) continue;
    const { lab } = groups[of[k]], squares = [k], around = new Set();
    seen[k] = 1;
    for (const at of squares) for (const j of beside(at, w, h)) {
      if (of[j] < 0) continue;
      if (apart(groups[of[j]].lab, lab) >= EYE.like) around.add(j); else if (!seen[j]) { seen[j] = 1; squares.push(j); }
    }
    if (squares.length > EYE.most || around.size < 3 || [...around].some(j => apart(groups[of[j]].lab, lab) < EYE.stands)) continue;
    const rows = squares.map(j => Math.floor(j / w)), columns = squares.map(j => j % w);
    patches.push({ squares, lab, top: Math.min(...rows), left: Math.min(...columns), right: Math.max(...columns) });
  }
  const twin = (a, b) => a !== b && Math.abs(a.top - b.top) <= 1 && Math.abs(a.squares.length - b.squares.length) <= 2
    && (a.right < b.left || b.right < a.left) && apart(a.lab, b.lab) < EYE.twin;
  const upper = patches.filter(patch => patch.top < h / 2), found = patches.filter(patch => patches.some(other => twin(patch, other)) || (upper.length === 1 && upper[0] === patch));
  for (const { squares } of found) for (const k of squares) { marked[k] = 1; groups[of[k]].eye = true; }
  return marked;
}
// Keep a single high-contrast accent (a pupil or a glint). Smooth stray half-tones and drop isolated squares.
function withoutStrays({ width: w, height: h, of, groups }, eyes) {
  const next = of.map((c, k) => {
    if (c < 0 || eyes[k]) return c;
    const count = new Map();
    for (const j of beside(k, w, h)) {
      if (of[j] < 0) continue;
      if (of[j] === c || apart(groups[of[j]].lab, groups[c].lab) < JOIN) return c;
      count.set(of[j], (count.get(of[j]) || 0) + 1);
    }
    if (count.size && [...count.keys()].every(other => apart(groups[c].lab, groups[other].lab) > 0.25)) return c;
    return [...count].reduce((best, one) => (one[1] > best[1] ? one : best), [-1, 0])[0];
  });
  return next.some(c => c >= 0) ? { width: w, height: h, of: next, groups } : { width: w, height: h, of, groups };
}
// A JPEG's noise makes many colors of one: those that are closer than it can be are joined.
const quiet = (drawing, pitch) => withGroups(drawing, joined(drawing.groups, (a, b) => apart(a.lab, b.lab), (_, cost) => cost > clamp(2.2 / pitch ** 2, 0.02, 0.06)));

// Beside a strong color a JPEG can tint a square of the paper by more than that. A color that only one square has and that is as close
// to the paper as its pixels may be is the paper's. (One that more squares have can be the figure's own.)
function untinted(drawing, ground) {
  if (ground.kind !== 'gone') return drawing;
  const { groups } = drawing, paper = labOf(...ground.color.map(v => LIGHT[v])), off = groups.map(({ lab }) => apart(lab, paper));
  const to = off.reduce((best, far, c) => (groups[c].n > 1 && far <= PAPER[0] && (best < 0 || far < off[best]) ? c : best), -1);
  if (to < 0) return drawing;
  return { ...drawing, of: drawing.of.map(c => (c >= 0 && groups[c].n === 1 && off[c] <= PAPER[0] ? to : c)) };
}

// ---------- both together ----------
// What was seen in a picture: { problem: null or why there's nothing to draw, background: groundOf's kind, ground,
// grid: null or { across, down: { pitch, from }, exact, others } }. others: the same with squares half, a third or a quarter as large,
// each a grid itself: { ...read, grid: read.grid.others[0] } draws it in finer squares, { ...read, grid: null } as if it weren't a sprite.
export function readPicture(picture) {
  const { width: w, height: h, data } = picture ?? {}, no = problem => ({ problem, grid: null, background: null, ground: null });
  if (![w, h].every(n => Number.isInteger(n) && n > 0) || !(data instanceof Uint8Array || data instanceof Uint8ClampedArray) || data.length !== w * h * 4) return no('broken');
  // (Changes are looked for four bytes at a time.)
  if (data.byteOffset % 4) return readPicture({ width: w, height: h, data: new Uint8ClampedArray(data) });
  if (Math.max(w, h) > LARGEST * Math.min(w, h)) return no('narrow');
  const ground = groundOf(picture);
  if (!ground.box) return no('empty');
  if (ground.nothing) return no('one-color');
  const grid = gridOf(picture), seen = grid && groundOf(spriteOf(picture, grid, ground), { sprite: true, known: knownIn(picture, grid, ground) }), [a, b, c, d] = seen?.box ?? [0, 0, LARGEST, 0];
  const count = Math.max(c - a, d - b) + 1;
  if (count > LARGEST) {
    // A close crop can leave only the corners of a plain background. Try it only for pictures we shrink.
    const back = ground.kind === 'mixed' && Math.max(w, h) > LARGEST ? groundOf(picture, { cropped: true }) : ground;
    return { problem: null, grid: null, background: back.kind, ground: back };
  }
  const part = ({ pitch, from }, n) => ({ pitch: pitch / n, from }), finer = n => ({ ...grid, across: part(grid.across, n), down: part(grid.down, n), others: [] });
  const least = grid.exact ? 2 : LEAST_SOFT;
  const fine = n => [grid.across.pitch, grid.down.pitch].every(pitch => pitch / n >= least || (grid.exact && Number.isInteger(pitch / n)));
  return { problem: null, grid: { ...grid, others: [2, 3, 4].filter(n => n * count <= LARGEST && fine(n)).map(finer) }, background: seen.kind, ground };
}
function spriteOf(picture, grid, ground) {
  const small = squaresOf(picture, grid);
  if (!grid.noisy) return small;
  const { of, groups } = untinted(quiet(colorsIn(small), Math.min(grid.across.pitch, grid.down.pitch)), ground);
  of.forEach((c, k) => small.data.set(c < 0 ? [0, 0, 0, 0] : [...rgbOf(groups[c].hex), 255], k * 4));
  return small;
}
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// A margin that is narrower than half a square is no square of the sprite, whose edge has the figure's own colors then. So the
// picture has to say what color is behind it: { color, near }, near: how far off that may be in the sprite. Null without such a margin.
function knownIn({ width, height }, { across, down, noisy }, ground) {
  const cutOff = ({ pitch, from }, n) => {
    const first = Math.ceil(-from / pitch - 0.5), end = Math.ceil((n - from) / pitch - 0.5);   // (the squares middlesOf has)
    return Math.max(from + first * pitch, n - (from + end * pitch)) >= 1;
  };
  return ground.kind === 'gone' && (cutOff(across, width) || cutOff(down, height)) ? { color: ground.color, near: noisy ? PAPER[0] : 0.01 } : null;
}

// The drawing: { art, colors, kept, cut }, or null when there's nothing to draw (read.problem).
//   size        squares on its longer side, 12 to 48: only for what is shrunk (24), or to shrink a small picture anyway.
//               'auto' gives more squares to fine detail. kept.size is the chosen number for a shrunk drawing.
//   colors      at most so many, 2 to 32. Without it 16 for what is shrunk; else all it has, up to 64
//   background  false: it stays, true: it goes even when little would be left or the edge has more than one color
//   kept        { as, width, height, painted: squares, colors, background: "clear", "gone", "mixed", "kept", or "back" when it was given back }
//   cut         the squares of the drawing that went with the background: { color, squares: [[column, row], ...] }, so that a white eye
//               at a white edge can be painted back
export function drawingOf(picture, read, { size, colors, background } = {}) {
  if (!read || read.problem) return null;
  const sprite = read.grid ? spriteOf(picture, read.grid, read.ground) : null, from = sprite ?? picture, wanted = background === true;
  let ground = sprite || (wanted && read.ground.kind !== 'gone') ? groundOf(from, { sprite: sprite !== null, wanted, known: sprite && knownIn(picture, read.grid, read.ground) }) : read.ground;
  const figure = ground.box;                                   // (before the background is given back)
  if (!figure) return null;
  if (background === false && ground.kind === 'gone') { const gone = new Uint8Array(ground.gone.length); ground = { kind: 'back', color: null, gone, box: boxOf(from, gone) }; }
  const longest = Math.max(figure[2] - figure[0], figure[3] - figure[1]) + 1;
  const asItIs = sprite || (longest <= LARGEST && !(size < longest));
  let small, cut;
  if (asItIs) ({ small, cut } = croppedTo(from, ground, figure));
  else ({ small, cut, size } = shrunk(picture, ground, size === 'auto' ? size : whole(size, SIZES.usual, SIZES)));

  let drawing = colorsIn(small);
  if (!asItIs) drawing = withGroups(drawing, joined(drawing.groups, (a, b) => squared(a.lab, b.lab), (_, cost) => cost > (JOIN / 2) ** 2));
  const eyes = eyesIn(drawing), most = colors === undefined ? (asItIs ? MOST.colors : COLORS.usual) : whole(colors, COLORS.usual, COLORS);
  drawing = atMost(drawing, most, !asItIs);
  if (!asItIs) drawing = withoutStrays(drawing, eyes);
  return written(drawing, { as: sprite ? 'sprite' : asItIs ? 'pixels' : 'small', ...(!asItIs && { size }), background: ground.kind }, cut, ground.color);
}

// The part of a picture its figure is in, a pixel a square, at most 48 of them a side: of a larger one (its background was given
// back) what is around the figure.
function croppedTo({ width: w, data }, { gone, box }, figure) {
  const [first, count] = [0, 1].map(k => {
    const n = Math.min(LARGEST, box[k + 2] - box[k] + 1), middle = (figure[k] + figure[k + 2] + 1) / 2;
    return [clamp(Math.floor(middle - n / 2), box[k], box[k + 2] + 1 - n), n];
  }).reduce(([a, b], [from, n]) => [[...a, from], [...b, n]], [[], []]);
  const [width, height] = count, small = { width, height, data: new Uint8ClampedArray(width * height * 4) }, cut = new Uint8Array(width * height);
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const i = (first[1] + r) * w + first[0] + c, k = r * width + c;
    if (gone[i]) cut[k] = 1; else small.data.set(data.subarray(i * 4, i * 4 + 4), k * 4);
  }
  return { small, cut };
}

// As a source has it: cut to what is painted, but at least 4 by 4, with the color it has most of first.
function written({ width: w, height: h, of, groups }, kept, cut, color) {
  const there = [...of.keys()].filter(k => of[k] >= 0), columns = there.map(k => k % w), rows = there.map(k => Math.floor(k / w)), count = groups.map(() => 0);
  if (!there.length) return null;
  for (const k of there) count[of[k]]++;
  const order = groups.map((_, c) => c).filter(c => count[c]).sort((a, b) => count[b] - count[a] || a - b), letters = groups.map(() => '.');
  // (Two groups can have become the same color.)
  const byHex = new Map(), colors = {};
  for (const c of order) { const { hex } = groups[c]; if (!byHex.has(hex)) { byHex.set(hex, PAINT_LETTERS[byHex.size]); colors[byHex.get(hex)] = hex; } letters[c] = byHex.get(hex); }
  const [c0, c1, r0, r1] = [Math.min(...columns), Math.max(...columns), Math.min(...rows), Math.max(...rows)], width = Math.max(SMALLEST, c1 - c0 + 1), height = Math.max(SMALLEST, r1 - r0 + 1);
  const left = c0 - ((width - (c1 - c0 + 1)) >> 1), top = r1 + 1 - height, inside = (c, r) => c >= 0 && r >= 0 && c < w && r < h;   // (a low one stands on the ground)
  const art = range(height).map(r => range(width).map(c => { const x = left + c, y = top + r; return inside(x, y) && of[y * w + x] >= 0 ? letters[of[y * w + x]] : '.'; }).join(''));
  const squares = range(height).flatMap(r => range(width).map(c => [c, r])).filter(([c, r]) => inside(left + c, top + r) && cut[(top + r) * w + left + c] && art[r][c] === '.');
  return { art, colors, kept: { ...kept, width, height, painted: there.length, colors: byHex.size }, cut: { color: color ? rgbToHex(color).toLowerCase() : null, squares } };
}
