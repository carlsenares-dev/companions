// A thin sign that is one figure of lines (a rune, a letter of strokes, waves) drawn anew: its lines are found, laid on
// squares and drawn two squares wide. Averaging such a sign into squares loses the slanted lines and closes its loops. Pure.
//   lineFigure(mask, w, h, long, lines) -> { cells, W, H, meets: [[column, row]], whole, loops } or null when there is nothing
//   long: squares on its longer side, before its lines get their second one; loops: how many closed loops the sign has;
//   cells: 1 where the figure is, W by H; meets: where three or more lines meet, the first the most central;
//   whole: it is still one piece and has as many loops as the sign has, each at least two squares large.
// Finding the lines is the slow part: a caller that tries several sizes passes them in (middleLines).
import { boxOf, holesOf, pieces } from './look.js';

// The middle lines of a shape, one pixel wide (thinned from both sides in turn, until nothing more can go).
export function middleLines(mask, w, h) {
  const m = mask.slice(), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]), gone = [];
  for (let changed = true; changed;) {
    changed = false;
    for (const step of [0, 1]) {
      gone.length = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!m[y * w + x]) continue;
        const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        let n = 0, turns = 0; for (let k = 0; k < 8; k++) { n += p[k]; if (!p[k] && p[(k + 1) % 8]) turns++; }
        if (n < 2 || n > 6 || turns !== 1) continue;
        if (step === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue;
        gone.push(y * w + x);
      }
      for (const i of gone) m[i] = 0;
      if (gone.length) changed = true;
    }
  }
  return m;
}

const holesIn = (cells, W, H, least) => holesOf(cells, W, H).list.filter(p => p.list.length >= least).length;

export function lineFigure(mask, w, h, long, lines = middleLines(mask, w, h)) {
  const box = boxOf(lines, w, h); if (!box) return null;
  const [x0, y0, x1, y1] = box, a = x1 - x0 + 1, b = y1 - y0 + 1, cell = Math.max(a, b) / long, C = Math.max(1, Math.round(a / cell)), R = Math.max(1, Math.round(b / cell)), fx = a / C, fy = b / R;
  // A square has a line when enough of one runs through it: a third of its side.
  const count = new Uint16Array(C * R), thin = new Uint8Array(C * R);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (lines[y * w + x]) count[Math.min(R - 1, Math.floor((y - y0) / fy)) * C + Math.min(C - 1, Math.floor((x - x0) / fx))]++;
  for (let i = 0; i < C * R; i++) thin[i] = count[i] >= Math.min(fx, fy) * 0.34 ? 1 : 0;
  // What fell apart is joined again through the square between two ends that has most of the line.
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c; if (thin[i] || !count[i]) continue;
    const on = (x, y) => x >= 0 && y >= 0 && x < C && y < R && thin[y * C + x];
    if ((on(c - 1, r) && on(c + 1, r) && !on(c, r - 1) && !on(c, r + 1)) || (on(c, r - 1) && on(c, r + 1) && !on(c - 1, r) && !on(c + 1, r))) thin[i] = 1;
  }
  const parts = pieces(thin, C, R, true); if (!parts.length) return null;
  for (const p of parts.slice(1)) if (p.list.length < 3) for (const i of p.list) thin[i] = 0;
  // Where lines meet: a square with three or more beside it that aren't beside one another all round.
  const meets = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    if (!thin[r * C + c]) continue;
    const p = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([dx, dy]) => (c + dx >= 0 && r + dy >= 0 && c + dx < C && r + dy < R ? thin[(r + dy) * C + c + dx] : 0));
    let arms = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) arms++;
    if (arms >= 3) meets.push([c, r, arms]);
  }
  meets.sort((p, q) => q[2] - p[2] || Math.hypot(p[0] - C / 2, p[1] - R * 0.4) - Math.hypot(q[0] - C / 2, q[1] - R * 0.4));
  // Two squares wide: each square of a line also fills the three to its right and below.
  const W = C + 1, H = R + 1, cells = new Uint8Array(W * H);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (thin[r * C + c]) { cells[r * W + c] = cells[r * W + c + 1] = cells[(r + 1) * W + c] = cells[(r + 1) * W + c + 1] = 1; }
  const loops = holesIn(mask, w, h, Math.max(a, b) ** 2 * 0.004);
  const whole = pieces(cells, W, H).length === 1 && pieces(mask, w, h, true).filter(p => p.list.length > cell * cell * 0.3).length === 1 && [1, 2].every(least => holesIn(cells, W, H, least) === loops);
  return { cells, W, H, meets: meets.map(([c, r]) => [c, r]), whole, loops };
}
