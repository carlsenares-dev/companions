// What is on an app's icon. Pure: pixels in, plain data out. The colors are points in OKLab ([lightness, a, b]).
//   lookAt(picture) -> null when there is nothing to see, else { w, h, as, mask: 1 where its body is, box: around that, ground: does
//     it have one (a color or a soft gradient around the sign), bg: the ground's mean color or null, frame: how wide its rim is,
//     map: for each pixel 0 the ground, 1.. a color, 255 outside, colors: [{ lab, n: its pixels, ground: is it a band of the
//     ground }], sign: 1 where something is on the ground, under: which band of a ground of several colors is there, or null,
//     accent: the one strong color it has somewhere, or null, why: what "as" was decided by }
//   as "tile": the rounded tile is the body and its sign is on it. "sign": the tile is only paper, what is on it is the body.
//   "shape": an icon that has its own shape already.
// What the other files here need of shapes and colors is in this one, too.
import { fromLab, linearToLab, toLinear } from '../../engine/color.js';

export const range = n => Array.from({ length: n }, (_, i) => i);

// ---------- colors ----------
const LIN = Float64Array.from({ length: 256 }, (_, v) => toLinear(v / 255));
export const hex = lab => fromLab(lab).toLowerCase();
// A color as it's drawn: nearly white is white, nearly black one black.
export const clean = lab => (lab[0] > 0.9 && chroma(lab) < 0.035 ? [1, 0, 0] : lab[0] < 0.24 && chroma(lab) < 0.03 ? [0.19, 0, 0] : lab);
// A lighter or darker shade of a color.
export const toned = ([L, a, b], by) => [Math.max(0.12, Math.min(1, L + by)), a * 0.95, b * 0.95];
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
export const chroma = p => Math.hypot(p[1], p[2]);
// How different two colors look as parts of one drawing: a shade of the same color counts less than another color.
export const unlike = (p, q) => Math.hypot(0.65 * (p[0] - q[0]), 1.25 * (p[1] - q[1]), 1.25 * (p[2] - q[2]));

// ... and how much one stands out from the ground: a color on white does it as well as gray does.
const stands = (p, q) => Math.hypot(p[0] - q[0], 1.6 * (p[1] - q[1]), 1.6 * (p[2] - q[2]));

export const SIDE = 168;                                       // the icon is looked at with so many pixels a side

const FAINT = 0.2;                                             // a picture that is nowhere more opaque than this shows nothing
// The part of the picture that is really there (its shadow isn't), with SIDE pixels on the longer side. Null when nothing is.
function cropped({ width: W, height: H, data }) {
  // (An icon can be see-through all over: what is there is measured beside its most opaque place.)
  let strongest = 0; for (let i = 3; i < W * H * 4; i += 4) strongest = Math.max(strongest, data[i]);
  const full = strongest / 255; if (full < FAINT) return null;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  // (a row or column counts when a good part of it is there: a shine or a shadow at the edge isn't)
  const rows = new Float64Array(H), cols = new Float64Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 200 * full) { rows[y]++; cols[x]++; }
  const enough = lines => { const need = Math.max(...lines) * 0.02; return n => n > need; }, ofRow = enough(rows), ofCol = enough(cols);
  rows.forEach((n, y) => { if (ofRow(n)) { y0 = Math.min(y0, y); y1 = y; } }); cols.forEach((n, x) => { if (ofCol(n)) { x0 = Math.min(x0, x); x1 = x; } });
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, f = Math.max(bw, bh) / SIDE, w = Math.max(1, Math.round(bw / f)), h = Math.max(1, Math.round(bh / f));
  const there = new Uint8Array(w * h), L = new Float64Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    const v0 = y0 + y * f, u0 = x0 + x * f;
    for (let v = Math.floor(v0); v < v0 + f && v < H; v++) for (let u = Math.floor(u0); u < u0 + f && u < W; u++) { const k = (v * W + u) * 4, q = data[k + 3] / 255; r += LIN[data[k]] * q; g += LIN[data[k + 1]] * q; b += LIN[data[k + 2]] * q; a += q; n++; }
    const i = y * w + x;
    if (a / n > 0.6 * full) {
      there[i] = 1; L.set(linearToLab([r / a, g / a, b / a]), i * 3);
    }
  }
  return { w, h, there, L };
}

// How far each pixel is inside (a chamfer distance, in pixels).
export function inside(mask, w, h, edges = true) {
  const d = new Float64Array(w * h).fill(1e6), D = Math.SQRT2;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? (edges ? 0 : 1e6) : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; d[i] = mask[i] ? Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D) : 0; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (mask[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D); }
  return d;
}

// Pieces of a mask that hang together: [{ list: their pixels, box }], the largest first.
export function pieces(mask, w, h, corners = false) {
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const list = [s], box = [w, h, -1, -1]; seen[s] = 1;
    for (const i of list) {
      const x = i % w, y = (i / w) | 0;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!corners && dx && dy)) continue;
        const X = x + dx, Y = y + dy, j = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && mask[j] && !seen[j]) { seen[j] = 1; list.push(j); }
      }
    }
    out.push({ list, box });
  }
  return out.sort((a, b) => b.list.length - a.list.length);
}

// A soft gradient through some pixels: for each of L, a, b a + b x + c y + d x^2 + e y^2 + f xy.
const terms = (x, y, full) => (full ? [1, x, y, x * x, y * y, x * y] : [1, x, y]);
function fit(points, full) {
  const n = full ? 6 : 3, A = Array.from({ length: n }, () => new Float64Array(n + 3));
  for (const { x, y, c } of points) { const t = terms(x, y, full); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += t[i] * t[j]; for (let k = 0; k < 3; k++) A[i][n + k] += t[i] * c[k]; } }
  for (let i = 0; i < n; i++) A[i][i] += 1e-6 * points.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const q = A[r][i] / A[i][i]; for (let c = i; c < n + 3; c++) A[r][c] -= q * A[i][c]; }
  }
  const K = [0, 1, 2].map(k => A.map((row, i) => row[n + k] / row[i]));
  return (x, y) => { const t = terms(x, y, full); return K.map(q => q.reduce((s, v, i) => s + v * t[i], 0)); };
}

// Within a mask: its ground, what stands out from it, and the few colors of that.
//   { ground, bg, map, colors, sign, frame, under } of lookAt's answer
function partsIn({ w, h, L }, mask, { rim = 0, framed = false } = {}) {
  const ENOUGH = framed ? 0.62 : 0.75;
  const color = i => [L[i * 3], L[i * 3 + 1], L[i * 3 + 2]], depth = inside(mask, w, h), point = i => ({ x: (i % w) / w - 0.5, y: ((i / w) | 0) / h - 0.5, c: color(i) });
  // Its ground: a color or a soft gradient that most of the band along the edge has. (A tile can have a frame: then further in.)
  let ground = null, plain = 0, frame = 0;
  for (const from of framed ? [rim, rim + SIDE * 0.05, rim + SIDE * 0.09] : [rim]) {   // (a shape of its own has no frame)
    const band = []; for (let i = 0; i < w * h; i++) if (depth[i] > from && depth[i] < from + SIDE * 0.05) band.push(point(i));
    if (band.length < 50) break;
    const middle = k => { const v = band.map(p => p.c[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, mid = [0, 1, 2].map(middle);
    let own = band.filter(p => far(p.c, mid) < 0.25), at = fit(own.length ? own : band, false);
    for (let k = 0; k < 6; k++) { const near = band.filter(p => far(p.c, at(p.x, p.y)) < (k < 3 ? 0.12 : 0.06)); if (near.length < band.length * 0.2) break; own = near; at = fit(own, false); }
    const share = band.filter(p => far(p.c, at(p.x, p.y)) < 0.06).length / band.length;
    if (share > plain) { plain = share; if (share > ENOUGH) { ground = at; frame = from - rim; } }
    if (plain > ENOUGH) break;
  }
  const edge = rim + frame;
  if (ground) for (let round = 0; round < 4; round++) {          // ... and all that goes on in the same way
    const points = []; for (let i = 0; i < w * h; i += 3) if (depth[i] > edge) { const p = point(i); if (far(p.c, ground(p.x, p.y)) < 0.055) points.push(p); }
    ground = fit(points, round > 0);
  }
  const map = new Uint8Array(w * h).fill(255), sign = new Uint8Array(w * h), off = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    map[i] = 0;
    if (ground && depth[i] <= edge) continue;
    if (!ground) { sign[i] = 1; continue; }
    const p = point(i); off[i] = stands(p.c, ground(p.x, p.y)); if (off[i] > 0.1) sign[i] = 1;
  }
  // What is faint next to the strongest part of the sign isn't drawn: fine lines on the ground, soft shadows.
  let bg = null;
  if (ground) {
    const all = [...off].filter((_, i) => sign[i]).sort((a, b) => a - b), strong = all.length ? all[Math.floor(all.length * 0.8)] : 0;
    for (let i = 0; i < w * h; i++) if (sign[i] && off[i] < Math.min(0.2, strong * 0.3)) sign[i] = 0;
    for (const { list } of pieces(sign, w, h, true)) if (list.length < SIDE * SIDE * 0.0012) for (const i of list) sign[i] = 0;
    withoutText(sign, w, h);
    const s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < w * h; i++) if (map[i] === 0 && !sign[i] && depth[i] > edge) { color(i).forEach((v, k) => { s[k] += v; }); n++; }
    bg = s.map(v => v / Math.max(1, n));
  }
  // A ground that goes from one color to quite another is drawn as a few bands.
  let bands = [], under = null;
  if (ground) {
    const seen = []; for (let i = 0; i < w * h; i++) if (mask[i] && depth[i] > edge) { const p = point(i); seen.push(ground(p.x, p.y)); }
    let widest = 0; for (let i = 0; i < seen.length; i += 97) for (let j = 0; j < i; j += 97) widest = Math.max(widest, unlike(seen[i], seen[j]));
    if (widest > BANDS) bands = grouped(seen, BANDS * 0.75, 4);
  }
  // The colors of the sign, from the pixels that have no edge beside them (a soft edge has colors of its own).
  const calm = []; for (let i = 0; i < w * h; i++) {
    if (!sign[i]) continue;
    const x = i % w, y = (i / w) | 0; let d = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; d = Math.max(d, mask[j] ? far(color(i), color(j)) : 0.5); }
    calm.push({ i, c: color(i), d });
  }
  let from = calm.filter(p => p.d < 0.05);
  if (from.length < calm.length * 0.15) from = [...calm].sort((a, b) => a.d - b.d).slice(0, Math.ceil(calm.length * 0.4));
  let colors = from.length ? grouped(from.map(p => p.c)) : [];
  const nearest = c => { let best = 0, least = Infinity; colors.forEach((g, k) => { const d = unlike(g.lab, c); if (d < least) { least = d; best = k; } }); return best; };
  // Two that go over into each other without an edge are one gradient: one color, when they aren't far apart.
  for (let again = true; again && colors.length > 1;) {
    again = false;
    const n = colors.length, of = new Int8Array(w * h).fill(-1), soft = new Float64Array(n * n), all = new Float64Array(n * n);
    for (const { i, c } of calm) of[i] = nearest(c);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x; if (of[i] < 0) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const j = i + dx + dy * w; if (of[j] < 0 || of[j] === of[i]) continue;
        const a = Math.min(of[i], of[j]), b = Math.max(of[i], of[j]), before = i - dx * 2 - dy * w * 2, after = j + dx + dy * w;
        if (of[before] < 0 || of[after] < 0) continue;            // (the edge of a thin line says nothing)
        all[a * n + b]++; if (far(color(before), color(after)) < 0.09) soft[a * n + b]++;
      }
    }
    let best = null;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const k = a * n + b, d = unlike(colors[a].lab, colors[b].lab); if (all[k] > 12 && soft[k] > all[k] * 0.6 && d < GRADIENT && (!best || d < best.d)) best = { a, b, d }; }
    if (best) { const { a, b } = best, p = colors[a], q = colors[b], m = p.n + q.n; colors[a] = { n: m, lab: p.lab.map((v, k) => (v * p.n + q.lab[k] * q.n) / m) }; colors.splice(b, 1); again = true; }
  }
  // A little of a shade of another one (a shine, a reflection) isn't worth a color.
  { let all = colors.reduce((n, g) => n + g.n, 0);
    for (let k = colors.length - 1; k > 0; k--) { colors.sort((a, b) => b.n - a.n); const g = colors[k], near = colors.slice(0, k).sort((a, b) => unlike(a.lab, g.lab) - unlike(b.lab, g.lab))[0]; if (g.n < all * 0.12 && unlike(near.lab, g.lab) < 0.2) { near.n += g.n; colors.splice(k, 1); } } }
  colors.sort((a, b) => b.n - a.n);
  for (const { i, c } of calm) map[i] = nearest(c) + 1;
  smoothed(map, w, h, colors.length + 1);
  for (let i = 0; i < w * h; i++) sign[i] = map[i] !== 255 && map[i] !== 0 ? 1 : 0;
  if (ground) colors = oneTone(colors, bg, map, sign, w, h);
  colors = colors.map(({ lab }) => ({ lab }));
  if (bands.length > 1) {
    const first = colors.length + 1; for (const { lab } of bands) colors.push({ lab, ground: true });
    under = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (map[i] !== 255) { const p = point(i), c = ground(p.x, p.y); let best = 0; bands.forEach((g, k) => { if (unlike(g.lab, c) < unlike(bands[best].lab, c)) best = k; }); under[i] = first + best; if (map[i] === 0) map[i] = first + best; }
  }
  colors.forEach((g, k) => { g.n = 0; for (const m of map) if (m === k + 1) g.n++; });
  return { ground: !!ground, bg, map, colors, sign, frame, under };
}
// What is thinner than two pixels is only an edge between two others, or too fine to be drawn: it gets the color most around it have.
function smoothed(map, w, h, n) {
  for (let round = 0; round < 2; round++) {
    const was = map.slice(), count = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (was[i] === 255) continue;
      count.fill(0);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { const m = was[Y * w + X]; if (m !== 255) count[m]++; } }
      if (count[was[i]] >= 10) continue;
      let best = was[i]; for (let k = 0; k < n; k++) if (count[k] > count[best]) best = k;
      map[i] = best;
    }
  }
}

// A sign of glass or with a gradient has its color and tints of it, between that and the ground. When its outline alone says what it is (a
// note, a letter) it's drawn in the one color; a plain block (an envelope) keeps them, they are all there is to see on it.
function oneTone(colors, bg, map, sign, w, h) {
  if (colors.length < 2) return colors;
  const n = colors.map((_, k) => { let c = 0; for (const m of map) if (m === k + 1) c++; return c; }), all = n.reduce((a, b) => a + b, 0);
  const strong = colors.map((g, k) => ({ k, d: far(g.lab, bg), n: n[k] })).filter(q => q.n > all * 0.2).sort((a, b) => b.d - a.d)[0]; if (!strong) return colors;
  const s = colors[strong.k].lab, v = s.map((x, i) => x - bg[i]), vv = v.reduce((a, x) => a + x * x, 0);
  const tint = colors.map(({ lab }, k) => { if (k === strong.k) return 1; const u = lab.map((x, i) => x - bg[i]), t = u.reduce((a, x, i) => a + x * v[i], 0) / vv, off = Math.hypot(...u.map((x, i) => x - t * v[i])); return off < 0.075 && t < 1.15 ? t : null; });
  if (tint.filter(t => t !== null).length < 2) return colors;
  const joined = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (sign[i]) { const t = tint[map[i] - 1]; joined[i] = t === null || t > 0.4 ? 1 : 0; }
  let on = 0, whole = 0; const full = filled(joined, w, h); for (let i = 0; i < w * h; i++) { on += joined[i]; whole += full[i]; }
  if (n[strong.k] < on * 0.45 || solidity(joined, w, h) > 0.85 || on < all * 0.5) return colors;
  // The numbers of the colors that stay, one after the other.
  const stay = colors.map((_, k) => k).filter(k => k === strong.k || tint[k] === null), to = colors.map((_, k) => (tint[k] === null || k === strong.k ? stay.indexOf(k) + 1 : tint[k] > 0.4 ? stay.indexOf(strong.k) + 1 : 0));
  for (let i = 0; i < w * h; i++) if (sign[i]) { map[i] = to[map[i] - 1]; if (!map[i]) sign[i] = 0; }
  return stay.map(k => colors[k]);
}

// A name under a sign can't be read in a dozen squares: four or more small pieces side by side go when something else is left.
function withoutText(sign, w, h) {
  const all = pieces(sign, w, h, true), small = all.filter(({ box }) => box[3] - box[1] < SIDE * 0.22 && box[2] - box[0] < SIDE * 0.3);
  for (const one of small) {
    const mid = (one.box[1] + one.box[3]) / 2, high = one.box[3] - one.box[1] + 1, row = small.filter(({ box }) => box[1] <= mid && box[3] >= mid && box[3] - box[1] + 1 < high * 2 && box[3] - box[1] + 1 > high / 2.2);
    const wide = Math.max(...row.map(q => q.box[2])) - Math.min(...row.map(q => q.box[0])), sum = list => list.reduce((s, q) => s + q.list.length, 0), rest = sum(all.filter(q => !row.includes(q)));
    if (row.length >= 4 && wide > high * 2.5 && rest > sum(row) * 0.4) { for (const { list } of row) for (const i of list) sign[i] = 0; return; }
  }
}

// The box around a mask: its first column and row and its last ones. Null when nothing is in it.
export const boxOf = (mask, w, h) => { const b = [w, h, -1, -1]; for (let i = 0; i < w * h; i++) if (mask[i]) { const x = i % w, y = (i / w) | 0; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b[2] < 0 ? null : b; };
// The same mask with its holes filled.
export function filled(mask, w, h) {
  const out = new Uint8Array(w * h).fill(1), next = [];
  const go = (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h && out[y * w + x] && !mask[y * w + x]) { out[y * w + x] = 0; next.push(y * w + x); } };
  for (let x = 0; x < w; x++) { go(x, 0); go(x, h - 1); } for (let y = 0; y < h; y++) { go(0, y); go(w - 1, y); }
  while (next.length) { const i = next.pop(), x = i % w, y = (i / w) | 0; go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1); }
  return out;
}
// The holes in a mask: { mask: 1 in them, list: each one, as pieces }.
export const holesOf = (mask, w, h) => { const full = filled(mask, w, h), holes = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) holes[i] = full[i] && !mask[i] ? 1 : 0; return { mask: holes, list: pieces(holes, w, h) }; };
// How much of the shape a rubber band around it would have is really there.
export function solidity(mask, w, h) {
  const pts = []; let area = 0;
  for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (a < 0) a = x; b = x; area++; } if (a >= 0) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]); }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = list => { const o = []; for (const p of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } return o.slice(0, -1); };
  const hull = [...half(pts), ...half([...pts].reverse())];
  let two = 0; hull.forEach(([x, y], i) => { const [X, Y] = hull[(i + 1) % hull.length]; two += x * Y - X * y; });
  return area / Math.max(1, Math.abs(two) / 2);
}

// How strong the colors of a sign are, each by how much there is of it.
const strength = colors => { let n = 0, s = 0; for (const c of colors) { if (c.ground) continue; n += c.n; s += chroma(c.lab) * c.n; } return n ? s / n : 0; };

// The one strong color a gray icon has somewhere (a lamp, a dot, a ribbon): the hue most of its strong pixels have, when
// that is more than a speck. Null where nothing is strong.
function accentOf({ w, h, there, L }) {
  const HUES = 12, sums = Array.from({ length: HUES }, () => [0, 0, 0, 0]); let all = 0;
  for (let i = 0; i < w * h; i++) {
    if (!there[i]) continue; all++;
    const a = L[i * 3 + 1], b = L[i * 3 + 2]; if (Math.hypot(a, b) < 0.09 || L[i * 3] < 0.3) continue;
    const g = sums[Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * HUES) % HUES]; g[0] += L[i * 3]; g[1] += a; g[2] += b; g[3]++;
  }
  const [most] = sums.sort((p, q) => q[3] - p[3]);
  return most[3] > all * 0.004 ? [most[0] / most[3], most[1] / most[3], most[2] / most[3]] : null;
}

export function lookAt(picture) {
  const got = cropped(picture);
  if (!got) return null;
  const { w, h, there } = got; let area = 0; for (const v of there) area += v;
  // A tile: as wide as high, all of its box but the corners.
  const tile = Math.abs(w / h - 1) < 0.06 && area / (w * h) > 0.9, first = partsIn(got, there, { rim: tile ? SIDE * 0.045 : 0, framed: tile });
  const accent = accentOf(got), done = (as, mask, parts, why) => ({ w, h, as, mask, box: boxOf(mask, w, h), ...parts, accent, why });
  if (!tile) return done('shape', there, first, {});
  const why = {};
  if (first.ground && first.sign.includes(1)) {                  // (of lines too fine to be drawn only the colors are left)
    // Is what is on it one solid thing, large enough, and does it have the color, not the tile?
    const all = filled(first.sign, w, h), [main] = pieces(all, w, h, true), body = new Uint8Array(w * h); for (const i of main.list) body[i] = 1;
    let on = 0; for (const v of all) on += v;
    const [a, b, c, d] = main.box; why.size = Math.max(c - a, d - b) / SIDE; why.solid = solidity(body, w, h); why.whole = main.list.length / on; why.sign = strength(first.colors); why.tile = chroma(first.bg); why.light = first.bg[0];
    const paper = why.tile < 0.045 || (first.bg[0] < 0.35 && why.sign > why.tile * 2);
    if (paper && why.sign > 0.06 && why.solid > 0.86 && why.size > 0.5 && why.whole > 0.9) return done('sign', body, partsIn(got, body, { rim: SIDE * 0.02 }), why);
  }
  return done('tile', there, first, why);
}

// The few colors in many: first a fine sort into bins, then the two that are most alike become one, until what is left differs.
const APART = 0.1, MOST = 6, GRADIENT = 0.17, BANDS = 0.2;
function grouped(list, apart = APART, most = MOST) {
  const bins = new Map();
  for (const c of list) { const key = c.map((v, k) => Math.round(v / [0.04, 0.03, 0.03][k])).join(); const b = bins.get(key); if (b) { b.n++; c.forEach((v, k) => { b.s[k] += v; }); } else bins.set(key, { n: 1, s: [...c] }); }
  let all = [...bins.values()].map(({ n, s }) => ({ n, lab: s.map(v => v / n) })), total = list.length;
  const cost = (a, b) => unlike(a.lab, b.lab) * (a.n < total * 0.012 || b.n < total * 0.012 ? 0.5 : 1);
  // (Each remembers the one before it that it is most like, and only what a new one changes is looked at again: noise has
  // thousands of bins.)
  const n0 = all.length, gone = new Uint8Array(n0), near = new Int32Array(n0), least = new Float64Array(n0); let left = n0;
  const seek = i => { near[i] = -1; least[i] = Infinity; for (let j = 0; j < i; j++) if (!gone[j]) { const c = cost(all[i], all[j]); if (c < least[i]) { least[i] = c; near[i] = j; } } };
  for (let i = 0; i < n0; i++) seek(i);
  while (left > 1) {
    let c = Infinity, bi = -1;
    for (let i = 1; i < n0; i++) if (!gone[i] && least[i] < c) { c = least[i]; bi = i; }
    if (bi < 0 || (c > apart && (left <= most || c > apart * 2.2))) break;
    const bj = near[bi], a = all[bi], b = all[bj], n = a.n + b.n;
    all[bj] = { n, lab: a.lab.map((v, k) => (v * a.n + b.lab[k] * b.n) / n) }; gone[bi] = 1; left--;
    seek(bj);
    for (let i = bj + 1; i < n0; i++) {
      if (gone[i]) continue;
      if (near[i] === bi || near[i] === bj) { seek(i); continue; }
      const d = cost(all[i], all[bj]); if (d < least[i] || (d === least[i] && bj < near[i])) { least[i] = d; near[i] = bj; }
    }
  }
  all = all.filter((g, k) => !gone[k]);
  // (A little of something is kept when it's nothing like the rest: a white letter on a green shield.)
  all = all.filter(g => g.n > total * 0.012 || all.length === 1 || (g.n > total * 0.0035 && all.every(o => o === g || unlike(o.lab, g.lab) > 0.25))).sort((a, b) => b.n - a.n);
  return all;
}
