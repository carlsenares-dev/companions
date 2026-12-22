// Where a companion takes clicks: on what can be seen of it, up to ROOM pixels beside that, and in small gaps
// between two such parts. Worked out from the squares it was drawn with just now (drawCompanion in companion.js)
// and from where they were put, never from its design: a drawing somebody made takes no click where nothing of it
// shows.
//
// The squares go into cells of 2 x 2 on a grid around its feet. A cell takes clicks while a square in it can be
// seen, and so do the cells in a small gap between two of those, first along the rows, then along the columns.
// Cells side by side become rectangles, about five for a companion.
//
// On the desktop each edge between a part and the rest is a switch of the whole window, so an edge that comes and
// goes under a still cursor would flicker. While a companion stays in its place, a cell goes on taking clicks for a
// while after it was last seen (`hold`), unless nothing near it shows any more.

import { colorOf } from './pixels.js';

const N = 160;                // cells to a side of the grid: 160 squares from its feet to every side, further out nothing takes clicks
const SEEN = 64;              // how opaque a square is, of 255, that can be seen
const GAP = 3, GAP_PX = 12;   // the widest gap that is closed: so many cells (8 squares), or so many pixels on the screen if that's more
const MOST = 24;              // rectangles for one companion: the largest stay
const ROOM = 4;               // pixels on the screen
const NEAR = 4;               // a cell seen a moment ago takes clicks no further than so many cells from what is seen now

const grid = new Uint8Array(N * N);   // 1: seen now, 2: a little ago, or in a gap. Empty between two companions
// (All colors a companion is drawn in are hex.)
const opaque = color => (color.length === 9 ? parseInt(color.slice(7), 16) : 255);

// What takes clicks of a companion drawn with these squares ([column, row, tag]) at `place`:
//   x, y    where its own (0, 0) was put on the screen, and `lift` how many squares further down it was drawn than that (its bob)
//   s, rot, pivot   how large its squares are, how far it was turned, and how far down the screen the point is it was turned around (at x)
//   floor   below this nothing of it was painted (dug into the ground)
//   reach   further out than so many squares nothing of it was painted
//   hold    how long (ms) a cell goes on taking clicks after it was last seen, while all of the above but `lift` stays as it is
// `was`: what this gave for the frame before. Gives { ...place, parts, seen }: `parts` are rectangles
// [left, top, right, bottom] in squares from (x, y), before it's turned, `seen` when each cell was seen last.
export function clickable(px, look, now, place, was) {
  const { x, y, lift, s, rot, pivot, floor, reach, hold } = place, cos = Math.cos(rot), sin = Math.sin(rot), high = (Math.abs(cos) + Math.abs(sin)) * s / 2;
  const stays = was && ['x', 'y', 's', 'rot', 'pivot', 'floor'].every(key => was[key] === place[key]), seen = stays ? was.seen : new Map();
  let i0 = N, i1 = -1, j0 = N, j1 = -1;
  const mark = (at, as) => {
    const i = Math.floor(at / N), j = at % N;
    grid[at] = as; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
  };
  for (const [c, r, tag] of px) {
    const i = (r + lift + N) >> 1, j = (c + N) >> 1, at = i * N + j;
    if (i < 0 || i >= N || j < 0 || j >= N || grid[at] || Math.max(-c, c + 1, -r, r + 1) > reach) continue;
    if (pivot + (c + 0.5) * s * sin + (y + (r + lift + 0.5) * s - pivot) * cos - high >= floor) continue;
    if (opaque(colorOf(tag, c, r, now, look)) >= SEEN) { mark(at, 1); seen.set(at, now); }
  }
  for (const [at, then] of seen) {
    if (grid[at]) continue;
    if (!(now >= then && now - then < hold)) seen.delete(at); else if (nearSeen(at)) mark(at, 2);
  }
  const most = Math.max(GAP, Math.ceil(GAP_PX / s / 2) - 1);
  for (let i = i0; i <= i1; i++) closeGaps(i * N + j0, 1, j1 - j0, most);
  for (let j = j0; j <= j1; j++) closeGaps(i0 * N + j, N, i1 - i0, most);
  const parts = rectangles(i0, i1, j0, j1);
  for (let i = i0; i <= i1; i++) grid.fill(0, i * N + j0, i * N + j1 + 1);
  return { ...place, seen, parts };
}
function nearSeen(at) {
  const i = Math.floor(at / N), j = at % N;
  for (let q = Math.max(0, i - NEAR); q <= Math.min(N - 1, i + NEAR); q++) for (let k = Math.max(0, j - NEAR); k <= Math.min(N - 1, j + NEAR); k++) if (grid[q * N + k] === 1) return true;
  return false;
}
// Fills the gaps of up to `most` cells in one line of the grid: `n` cells after the one at `from`, `step` apart.
function closeGaps(from, step, n, most) {
  for (let k = 0, last = n; k <= n; k++) {
    if (!grid[from + k * step]) continue;
    if (k - last - 1 <= most) for (let gap = last + 1; gap < k; gap++) grid[from + gap * step] = 2;
    last = k;
  }
}
// The cells that are set, as rectangles: runs along the rows, one with the run just as wide above it.
function rectangles(i0, i1, j0, j1) {
  const parts = [];
  let above = [];
  for (let i = i0; i <= i1; i++) {
    const here = [];
    for (let j = j0; j <= j1; j++) {
      if (!grid[i * N + j]) continue;
      const left = j;
      while (j < j1 && grid[i * N + j + 1]) j++;
      let part = above.find(q => q[0] === 2 * left - N && q[2] === 2 * j + 2 - N);
      if (part) part[3] += 2; else parts.push(part = [2 * left - N, 2 * i - N, 2 * j + 2 - N, 2 * i + 2 - N]);
      here.push(part);
    }
    above = here;
  }
  const area = ([l, t, r, b]) => (r - l) * (b - t);
  return parts.length > MOST ? parts.sort((a, b) => area(b) - area(a)).slice(0, MOST) : parts;
}

// Whether what clickable() gave takes a click at a point of the screen: turned back as far as it was turned, it lies
// in one of the parts or up to ROOM pixels beside it.
export function takesClick(at, x, y) {
  const { s, rot, pivot } = at, cos = Math.cos(rot), sin = Math.sin(rot), dx = x - at.x, dy = y - pivot;
  const c = dx * cos + dy * sin, r = dy * cos - dx * sin + pivot - at.y;
  return y <= at.floor + ROOM && at.parts.some(q => c >= q[0] * s - ROOM && c <= q[2] * s + ROOM && r >= q[1] * s - ROOM && r <= q[3] * s + ROOM);
}
// The same as rectangles on the screen, [{ x, y, width, height }], each with its room. Of a turned one the box
// around each turned part, which takes in a little more.
export function clickBoxes(at) {
  const { s, rot, pivot } = at, cos = Math.cos(rot), sin = Math.sin(rot);
  return at.parts.map(([l, t, r, b]) => {
    const xs = [], ys = [];
    for (const dx of [l * s - ROOM, r * s + ROOM]) for (const dy of [at.y - pivot + t * s - ROOM, at.y - pivot + b * s + ROOM]) { xs.push(at.x + dx * cos - dy * sin); ys.push(pivot + dx * sin + dy * cos); }
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.min(at.floor + ROOM, Math.max(...ys)) - y };
  });
}
