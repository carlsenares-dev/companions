// A picture of a few colors (a map of numbers) as a few squares. Pure.
//   squaresOf({ map, w, lab }, box, cols, rows, { mirror, around, even }) -> { cells: Uint8Array of the same numbers, cols, rows,
//     missed: how far it is from the picture, 0 the same; bentAway: the same beside the picture before any line was moved;
//     topo: what its lost and added pieces cost; turns: how many corners its outlines have; moved: how uneven its squares are }
// lab: the color of each number. mirror: its halves are alike. around: the color outside of it (number 255), else it lies on the
// ground (0). even: all squares are as large as each other.
// The box is laid exactly on cols by rows squares, so straight edges stay straight. Each square first gets the color it has most
// of; then single squares are changed as long as the drawing, seen from a little further away, gets closer to the picture, and
// as it keeps as many pieces, gaps and holes as the picture has.
import { pieces } from './look.js';

const Q = 6, SOFT = 0.55;                                      // so many points a square, and how soft it is looked at (in squares)
const KEEP = 1.1, STRAY = 0.35, CORNER = 0.07;                                // what a lost or added piece costs, and a square with none like it beside it

const kernel = (() => { const r = Math.ceil(SOFT * Q * 2.5), k = []; for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * (SOFT * Q) ** 2))); const s = k.reduce((a, b) => a + b); return { r, k: k.map(v => v / s) }; })();
function blurred(src, W, H) {
  const { r, k } = kernel, mid = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * src[(y * W + Math.min(W - 1, Math.max(0, x + i))) * 3 + c]; mid[(y * W + x) * 3 + c] = s; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * mid[(Math.min(H - 1, Math.max(0, y + i)) * W + x) * 3 + c]; out[(y * W + x) * 3 + c] = s; }
  return out;
}
// What one square looks like from there: its weight at each point around it.
const spot = (() => { const { r, k } = kernel, n = Q + 2 * r, line = new Float32Array(n); for (let i = 0; i < Q; i++) for (let j = -r; j <= r; j++) line[i + r + j] += k[j + r]; return { r, n, line }; })();

// How many pieces of each number there are, and (of number 0 and the outside) gaps: a list of counts. least: smaller ones don't count.
function counts(cells, w, h, numbers, least) {
  const mask = new Uint8Array(w * h);
  return numbers.map(n => { for (let i = 0; i < w * h; i++) mask[i] = cells[i] === n ? 1 : 0; return pieces(mask, w, h, n !== 0).filter(p => p.list.length >= least).length; });
}

// Where the lines between the squares go: not evenly, but moved a little so that what is alike comes into one square (as letters are
// fitted to a screen's pixels). For each of cols or rows + 1 lines its place, in points of the picture from the box's first one.
const EVEN = 0.5, LEAST = 0.6, WIDEST = 1.55;                  // how much even squares are worth, and how narrow and wide one can be
function linesOf(at, long, across, n, mirror = false) {
  // spread(a, b): how much the colors change inside of the points a to b - 1, over all of the other direction.
  const sums = new Float64Array((long + 1) * across * 3), squares = new Float64Array(long + 1);
  for (let i = 0; i < long; i++) { let s = 0; for (let j = 0; j < across; j++) { const c = at(i, j); for (let k = 0; k < 3; k++) { sums[((i + 1) * across + j) * 3 + k] = sums[(i * across + j) * 3 + k] + c[k]; s += c[k] ** 2; } } squares[i + 1] = squares[i] + s; }
  const spread = (a, b) => { let s = squares[b] - squares[a]; for (let q = 0; q < across * 3; q++) s -= (sums[b * across * 3 + q] - sums[a * across * 3 + q]) ** 2 / (b - a); return Math.max(0, s); };
  const wide = long / n, lo = Math.max(1, Math.ceil(wide * LEAST)), hi = Math.max(lo, Math.floor(wide * WIDEST)), all = spread(0, long) / n, cost = new Map(), of = (a, b) => { const key = a * 1000 + b; let v = cost.get(key); if (v === undefined) cost.set(key, v = spread(a, b) + EVEN * all * ((b - a) / wide - 1) ** 2); return v; };
  let best = [new Map([[0, { v: 0 }]])];
  for (let k = 1; k <= n; k++) { const next = new Map(); for (const [a, one] of best[k - 1]) for (let b = a + lo; b <= Math.min(long, a + hi); b++) { if (long - b < (n - k) * lo || long - b > (n - k) * hi) continue; const v = one.v + of(a, b), had = next.get(b); if (!had || v < had.v) next.set(b, { v, a }); } best.push(next); }
  const lines = [long]; if (!best[n].has(long)) return Array.from({ length: n + 1 }, (_, i) => i * wide);
  for (let k = n, b = long; k > 0; k--) { b = best[k].get(b).a; lines.unshift(b); }
  return mirror ? lines.map((v, i) => (v + long - lines[n - i]) / 2) : lines;
}

// Bays: ground between two parts of the sign, left and right of it or above and below (what makes a camera of a block). How many, of
// at least so many squares.
function baysOf(cells, w, h, ground, least) {
  const mask = new Uint8Array(w * h), on = i => cells[i] !== ground && cells[i] !== 255;
  for (let y = 0; y < h; y++) { let a = -1; for (let x = 0; x < w; x++) if (on(y * w + x)) { if (a >= 0) for (let k = a + 1; k < x; k++) mask[y * w + k] = 1; a = x; } }
  for (let x = 0; x < w; x++) { let a = -1; for (let y = 0; y < h; y++) if (on(y * w + x)) { if (a >= 0) for (let k = a + 1; k < y; k++) mask[k * w + x] = 1; a = y; } }
  return pieces(mask, w, h).filter(p => p.list.length >= least).length;
}

export function squaresOf({ map, w, lab }, [x0, y0, x1, y1], cols, rows, { mirror = false, around = null, even = false } = {}) {
  const M = 1, C = cols + 2 * M, R = rows + 2 * M, W = C * Q, H = R * Q, fx = (x1 - x0 + 1) / cols, fy = (y1 - y0 + 1) / rows, h = map.length / w;
  const look = n => (n === 255 ? around ?? lab[0] ?? [0.95, 0, 0] : lab[n]), color = n => { const c = look(n); return [c[0], 1.2 * c[1], 1.2 * c[2]]; }, known = Array.from({ length: 256 }, (_, n) => (lab[n] || n === 255 ? color(n) : null)), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const xs = even ? null : linesOf((i, j) => known[map[(y0 + j) * w + x0 + i]], bw, bh, cols, mirror), ys = even ? null : linesOf((i, j) => known[map[(y0 + i) * w + x0 + j]], bh, bw, rows);
  const placeOf = (lines, v, f) => { if (!lines || v < 0 || v >= lines.length - 1) return v * f; const k = Math.floor(v); return lines[k] + (v - k) * (lines[k + 1] - lines[k]); };
  // The picture at Q points a square, with a margin of what is around it. 255 (nothing) looks like `around` or like the ground.
  const straight = xs || ys ? new Float32Array(W * H * 3) : null, fine = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.floor(x0 + placeOf(xs, (x + 0.5) / Q - M, fx)), v = Math.floor(y0 + placeOf(ys, (y + 0.5) / Q - M, fy));
    const out = u < x0 || v < y0 || u > x1 || v > y1;
    fine[y * W + x] = u < 0 || v < 0 || u >= w || v >= h ? (around ? 255 : 0) : out && around ? 255 : map[v * w + u];
  }
  if (mirror) for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) fine[y * W + W - 1 - x] = fine[y * W + x];
  const numbers = [...new Set(fine)].sort((a, b) => a - b), src = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { const c = look(fine[i]); src[i * 3] = c[0]; src[i * 3 + 1] = 1.2 * c[1]; src[i * 3 + 2] = 1.2 * c[2]; }
  if (straight) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = Math.floor(x0 + ((x + 0.5) / Q - M) * fx), v = Math.floor(y0 + ((y + 0.5) / Q - M) * fy), out = u < x0 || v < y0 || u > x1 || v > y1, c = look(u < 0 || v < 0 || u >= w || v >= h ? (around ? 255 : 0) : out && around ? 255 : map[v * w + u]), i = (y * W + x) * 3; straight[i] = c[0]; straight[i + 1] = 1.2 * c[1]; straight[i + 2] = 1.2 * c[2]; }
  const want = blurred(src, W, H), true_ = straight && blurred(straight, W, H), cells = new Uint8Array(C * R), share = new Float32Array(numbers.length);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    share.fill(0); for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) share[numbers.indexOf(fine[(r * Q + y) * W + c * Q + x])]++;
    let best = 0; share.forEach((v, k) => { if (v > share[best]) best = k; }); cells[r * C + c] = numbers[best];
  }
  const wanted = counts(fine, W, H, numbers, Q * Q * 0.45);
  const plain = !around && wanted.reduce((a, b) => a + b, 0) <= 2;   // (one piece on the ground, without holes)
  const bays = !plain ? 0 : baysOf(fine, W, H, 0, Q * Q * 0.3);
  const now = new Float32Array(W * H * 3);
  { const s = new Float32Array(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = look(cells[((y / Q) | 0) * C + ((x / Q) | 0)]), i = (y * W + x) * 3; s[i] = c[0]; s[i + 1] = 1.2 * c[1]; s[i + 2] = 1.2 * c[2]; } now.set(blurred(s, W, H)); }
  const shape = () => counts(cells, C, R, numbers, 1).reduce((s, n, k) => s + Math.min(3, Math.abs(n - wanted[k])), 0) * KEEP + (!bays || bays > 6 ? 0 : Math.min(3, Math.max(0, bays - baysOf(cells, C, R, 0, 1))) * KEEP * 0.6);
  const stray = (c, r) => { const n = cells[r * C + c]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if ((x || y) && cells[(r + y) * C + c + x] === n) return 0; return STRAY; };
  // Every corner of an outline costs a little, so edges and lines are straight where they can be.
  const corners = (c, r) => {
    let sum = 0;
    for (const [x, y] of [[c - 1, r - 1], [c, r - 1], [c - 1, r], [c, r]]) {
      if (x < 0 || y < 0 || x + 1 >= C || y + 1 >= R) continue;
      const a = cells[y * C + x], b = cells[y * C + x + 1], d = cells[(y + 1) * C + x], e = cells[(y + 1) * C + x + 1], n = (a !== b) + (d !== e) + (a !== d) + (b !== e);
      if (n === 4) sum += a === e || b === d ? 1.6 : 1.5; else if (n === 3) sum += 1; else if (n === 2 && !((a === b && d === e) || (a === d && b === e))) sum += 1;
    }
    return sum * CORNER;
  };
  // What changing square (c, r) to n does to the difference.
  const change = (c, r, n, apply) => {
    const p = look(cells[r * C + c]), q = look(n), d = [q[0] - p[0], 1.2 * (q[1] - p[1]), 1.2 * (q[2] - p[2])], X = c * Q - spot.r, Y = r * Q - spot.r; let sum = 0;
    for (let j = 0; j < spot.n; j++) { const y = Y + j; if (y < 0 || y >= H) continue; for (let i = 0; i < spot.n; i++) { const x = X + i; if (x < 0 || x >= W) continue; const s = spot.line[i] * spot.line[j], at = (y * W + x) * 3; for (let k = 0; k < 3; k++) { const e = now[at + k] - want[at + k], f = s * d[k]; if (apply) now[at + k] += f; else sum += f * (2 * e + f); } } }
    return sum / (Q * Q) / UNIT;
  };
  const free = []; for (let r = M; r < R - M; r++) for (let c = M; c < (mirror ? M + Math.ceil(cols / 2) : C - M); c++) free.push([c, r]);
  let topo = shape();
  for (let round = 0; round < 12; round++) {
    let better = false;
    for (const [c, r] of free) {
      const was = cells[r * C + c], twin = mirror && C - 1 - c !== c ? C - 1 - c : -1; let best = null;
      const near = new Set(); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) near.add(cells[(r + y) * C + c + x]);
      for (const k of numbers) if (fine[(r * Q + (Q >> 1)) * W + c * Q + (Q >> 1)] === k) near.add(k);
      const s0 = stray(c, r) + corners(c, r);
      for (const n of near) {
        if (n === was) continue;
        const gain = change(c, r, n) * (twin >= 0 ? 2 : 1); if (gain > KEEP * 3 + STRAY) continue;
        cells[r * C + c] = n; if (twin >= 0) cells[r * C + twin] = n;
        const t = shape(), total = gain + t - topo + stray(c, r) + corners(c, r) - s0;
        cells[r * C + c] = was; if (twin >= 0) cells[r * C + twin] = was;
        if (total < -0.02 && (!best || total < best.total)) best = { n, total, t };
      }
      if (best) { change(c, r, best.n, true); cells[r * C + c] = best.n; if (twin >= 0) { cells[r * C + twin] = was; change(twin, r, best.n, true); cells[r * C + twin] = best.n; } topo = best.t; better = true; }
    }
    if (!better) break;
  }
  let turns = 0; for (let r = M; r < R; r++) for (let c = M; c < C; c++) turns += corners(c, r) / CORNER / 4;     // how many corners all of it has
  let error = 0; for (let i = 0; i < now.length; i++) error += (now[i] - want[i]) ** 2;
  // ... beside how much there is to see at all: how far the picture is from an empty ground (or, without one, from its own mean).
  let all = 0; { const m = [0, 0, 0]; if (around) { let n = 0; for (let i = 0; i < W * H; i++) if (fine[i] !== 255) { n++; for (let k = 0; k < 3; k++) m[k] += src[i * 3 + k]; } for (let k = 0; k < 3; k++) m[k] /= Math.max(1, n); } else { const c = look(0); m[0] = c[0]; m[1] = 1.2 * c[1]; m[2] = 1.2 * c[2]; } for (let i = 0; i < W * H; i++) if (fine[i] !== 255) for (let k = 0; k < 3; k++) all += (want[i * 3 + k] - m[k]) ** 2; }
  const missed = error / Math.max(1e-6, all);
  let off = error; if (true_) { off = 0; for (let i = 0; i < now.length; i++) off += (now[i] - true_[i]) ** 2; }
  const bentAway = off / Math.max(1e-6, all);                  // ... beside the picture itself, before any line was moved
  const out = new Uint8Array(cols * rows); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[r * cols + c] = cells[(r + M) * C + c + M];
  return { cells: out, cols, rows, missed, bentAway, turns, moved: moved(xs, cols, bw) + moved(ys, rows, bh), topo };
}
const moved = (lines, n, long) => (lines ? Math.sqrt(lines.slice(1).reduce((s, v, i) => s + ((v - lines[i]) * n / long - 1) ** 2, 0) / n) : 0);
const UNIT = 0.09;                                             // the difference of one square that is wrong by a clear step

// Whether the left half is the right one's mirror image: nearly all of it, and what isn't is only thin (a bubble's little tail is more).
export function isMirrored({ map, w }, [x0, y0, x1, y1]) {
  const W = x1 - x0 + 1, H = y1 - y0 + 1, off = new Uint8Array(W * H); let same = 0, all = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = map[(y0 + y) * w + x0 + x], b = map[(y0 + y) * w + x1 - x]; if (a === b && (a === 0 || a === 255)) continue; all++; if (a === b) same++; else off[y * W + x] = 1; }
  if (same / Math.max(1, all) < 0.9) return false;
  // (Thin: nothing of it is left when its edge is taken off twice.)
  const core = (i, x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H || !off[i + dy * W + dx]) return false; return true; };
  let thick = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (off[y * W + x] && core(y * W + x, x, y)) thick++;
  return thick < W * H * 0.0006;
}
