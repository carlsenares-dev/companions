// Where a companion takes clicks: on what can be seen of it, up to ROOM pixels beside that, and in small gaps
// between two such parts. Worked out from the squares it was drawn with just now (drawCompanion in companion.js)
// and from where they were put, never from its design: a drawing somebody made takes no click where nothing of it
// shows.
//
// The squares go into cells of 2 x 2 on a grid around its feet. A cell takes clicks while a square in it can be
// seen, and so do the cells in a small gap between two of those, first along the rows, then along the columns.
// Cells side by side become rectangles, about five for a companion. One that would need more than MOST of them (a
// large X, dots all over) gets them from coarser cells, 4 x 4 squares or 8 x 8, so all that can be seen of it still
// takes clicks, with more beside it.
//
// On the desktop each edge between a part and the rest is a switch of the whole window, so an edge that comes and
// goes under a still cursor would flicker. So while a companion stays put, a cell that took clicks goes on taking them
// for HOLD, as long as it is near something that can be seen now. (That holds whatever made it go: what it does by
// itself, or a change of its look, side or pose.)
//
// Most of the time nothing about it changes from one frame to the next: then what was worked out for the one before is it still.

import { opaque } from './color.js';
import { colorOf } from './pixels.js';

const N = 160;                // cells to a side of the grid: 160 squares from its feet to every side, further out nothing takes clicks
export const SEEN = 64;       // how opaque a square is, of 255, that can be seen
const GAP = 3, GAP_PX = 12;   // the widest gap that is closed: so many cells (8 squares), or so many pixels on the screen if that's more
const MOST = 24;              // rectangles for one companion
const BLOCKS = [1, 2, 4];     // the cells to a side of what they are made of: the first with which they are no more than that
const ROOM = 4;               // pixels on the screen
const HOLD = 12000;           // ms: what one of ours does in its place shows a cell again after 10.5 seconds at the latest
const NEAR = 4;               // a cell that took clicks before takes them no further than so many cells from what is seen now

// Whether a square ([column, row, tag, ink]) can be seen in this look.
export const canSee = (look, now) => square => opaque(colorOf(square[2], square[0], square[1], now, look, square[3])) >= SEEN;

const grid = new Uint8Array(N * N);   // 1: seen now, 2: in a gap, or it took clicks before. Empty between two companions
let i0 = N, i1 = -1, j0 = N, j1 = -1;   // the rows and columns of it that have some
function mark(at, as) {
  const i = Math.floor(at / N), j = at % N;
  grid[at] = as;
  if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
}

// What takes clicks of a companion drawn with these squares ([column, row, tag, ink]) at `place`:
//   x, y    where its own (0, 0) was put on the screen, and `lift` how many squares further down it was drawn than that (its bob)
//   s, rot, pivot   how large its squares are, how far it was turned, and how far down the screen the point is it was turned around (at x)
//   floor   below this nothing of it was painted (dug into the ground)
//   reach   further out than so many squares nothing of it was painted
// `was`: what this gave for the frame before; it stays put while all of the above but `lift` and `reach` is the same. Gives
// { ...place, parts, took, block, needed, ... }: `parts` are rectangles [left, top, right, bottom] in squares from (x, y),
// before it's turned, `took` when each cell last took clicks by itself (seen, or in a gap between two that were), or STILL,
// `block` how many cells to a side the parts are made of, and `needed` when it last had to be that many, or STILL.
//   px, color, seen, until   what it was worked out for (the squares and the look's `color`), the last frame it was right for, and when it
//                            changes by itself, with the same squares in the same place: until then the next frame gets the very same one again
// (One that doesn't stay put needs no `took`: it's null, until the next frame finds it in the same place.)
const STILL = Infinity;       // it was so in the last frame this was right for
export function clickable(px, look, now, place, was) {
  const { x, y, lift, s, rot, pivot, floor, reach } = place;
  const stays = !!was && was.x === x && was.y === y && was.s === s && was.rot === rot && was.pivot === pivot && was.floor === floor;
  // Which of its squares can be seen may change all the time in a moving skin, or in a look that something lies over (a coat, a camouflage): then
  // it's worked out for each frame.
  const { color } = look, steady = look.steady === color, same = steady && !!was && was.px === px && was.color === color && was.s === s && was.lift === lift && was.reach === reach;
  if (same && stays && now >= was.seen && now < was.until) { was.seen = now; return was; }
  // (On its way as it is: the same parts in another place, however far it's turned, unless some of it is in the ground.)
  if (same && !stays && !was.took && floor === Infinity && was.floor === Infinity) return { ...was, ...place, seen: now };
  const took = stays ? was.took ?? tookIn(was) : steady ? null : new Map();
  let until = STILL;
  lay(px, color, now, place);
  if (stays) for (const [at, before] of took) {   // (Now that the gaps are closed: a cell held from before is never the end of one.)
    if (grid[at]) continue;
    const then = before === STILL ? was.seen : before;
    if (!(now >= then && now - then < HOLD)) { took.delete(at); continue; }
    if (before === STILL) took.set(at, then);
    if (nearSeen(at)) { held.push(at); until = Math.min(until, then + HOLD); }
  }
  if (took) remember(took);
  for (const at of held) mark(at, 2);
  held.length = 0;
  let parts, block, needed = STILL;
  for (block of BLOCKS) { parts = rectangles(i0, i1, j0, j1, block); if (parts.length <= MOST) break; }
  // Larger blocks stay as long as a cell does, where they do for this picture as well: with a piece that comes and goes,
  // what is taken around all the others would change too.
  if (stays && block < was.block) {
    const then = was.needed === STILL ? was.seen : was.needed, larger = now >= then && now - then < HOLD ? rectangles(i0, i1, j0, j1, was.block) : null;
    if (larger?.length <= MOST) { parts = larger; block = was.block; needed = then; until = Math.min(until, then + HOLD); }
  }
  if (parts.length > MOST) parts = parts.sort((a, b) => area(b) - area(a)).slice(0, MOST);   // (only a drawing in pieces far apart)
  empty();
  return { ...place, took, parts, block, needed, px, color, seen: now, until };
}
const held = [];              // the cells held from before, while the others are counted
// Puts the cells that take clicks by themselves on the grid: those with a square that can be seen, and small gaps between them.
function lay(px, color, now, { y, lift, s, rot, pivot, floor, reach }) {
  const cos = Math.cos(rot), sin = Math.sin(rot), high = (Math.abs(cos) + Math.abs(sin)) * s / 2, seen = canSee({ color }, now);
  for (const square of px) {
    const c = square[0], r = square[1], i = (r + lift + N) >> 1, j = (c + N) >> 1, at = i * N + j;
    if (i < 0 || i >= N || j < 0 || j >= N || grid[at] || Math.max(-c, c + 1, -r, r + 1) > reach) continue;
    if (pivot + (c + 0.5) * s * sin + (y + (r + lift + 0.5) * s - pivot) * cos - high >= floor) continue;
    if (seen(square)) mark(at, 1);
  }
  const most = Math.max(GAP, Math.ceil(GAP_PX / s / 2) - 1);
  for (let i = i0; i <= i1; i++) closeGaps(i * N + j0, 1, j1 - j0, most);
  for (let j = j0; j <= j1; j++) closeGaps(i0 * N + j, N, i1 - i0, most);
}
function remember(took) {
  for (let i = i0; i <= i1; i++) for (let at = i * N + j0; at <= i * N + j1; at++) if (grid[at]) took.set(at, STILL);
  return took;
}
function empty() {
  for (let i = i0; i <= i1; i++) grid.fill(0, i * N + j0, i * N + j1 + 1);
  i0 = j0 = N; i1 = j1 = -1;
}
// The `took` of one that has none yet.
function tookIn({ px, color, seen, ...place }) {
  lay(px, color, seen, place);
  const took = remember(new Map());
  empty();
  return took;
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
// The blocks of n x n cells with one in them that is set, as rectangles: runs along the rows, one with the run just as
// wide above it.
function rectangles(i0, i1, j0, j1, n) {
  const parts = [];
  let above = [];
  for (let i = i0 - i0 % n; i <= i1; i += n) {
    const here = [];
    for (let j = j0 - j0 % n; j <= j1; j += n) {
      if (!anySet(i, j, n)) continue;
      const left = 2 * j - N;
      while (j + n <= j1 && anySet(i, j + n, n)) j += n;
      const right = 2 * (j + n) - N;
      let part = above.find(q => q[0] === left && q[2] === right);
      if (part) part[3] += 2 * n; else parts.push(part = [left, 2 * i - N, right, 2 * (i + n) - N]);
      here.push(part);
    }
    above = here;
  }
  return parts;
}
function anySet(i, j, n) {
  for (let q = i; q < i + n; q++) for (let k = j; k < j + n; k++) if (grid[q * N + k]) return true;
  return false;
}
const area = ([l, t, r, b]) => (r - l) * (b - t);

const EDGE = 0.01;                           // pixels: a point's place reaches a page as a rounded number
export const insideBoxes = (boxes, p) => !!boxes?.some(b => p.x >= b.x - EDGE && p.x <= b.x + b.width + EDGE && p.y >= b.y - EDGE && p.y <= b.y + b.height + EDGE);

// Whether what clickable() gave takes a click at a point of the screen: turned back as far as it was turned, it lies
// in one of the parts or up to ROOM pixels beside it.
export function takesClick(at, x, y) {
  const { s, rot, pivot } = at, cos = Math.cos(rot), sin = Math.sin(rot), dx = x - at.x, dy = y - pivot;
  const c = dx * cos + dy * sin, r = dy * cos - dx * sin + pivot - at.y;
  return y <= at.floor + ROOM && at.parts.some(q => c >= q[0] * s - ROOM && c <= q[2] * s + ROOM && r >= q[1] * s - ROOM && r <= q[3] * s + ROOM);
}
// How far it is from a point of the screen: the nearest of the parts themselves.
export function distanceFrom(at, x, y) {
  const { s, rot, pivot } = at, cos = Math.cos(rot), sin = Math.sin(rot), dx = x - at.x, dy = y - pivot;
  const c = dx * cos + dy * sin, r = dy * cos - dx * sin + pivot - at.y;
  let least = Infinity;
  for (const [l, t, right, b] of at.parts) least = Math.min(least, Math.hypot(Math.max(l * s - c, 0, c - right * s), Math.max(t * s - r, 0, r - b * s)));
  return least;
}
// Whether something round of that radius at a point of the screen touches it.
export const meetsRound = (at, x, y, radius) => y - radius <= at.floor && distanceFrom(at, x, y) <= radius;
// The same as rectangles on the screen, [{ x, y, width, height }], each with its room. Of a turned one the box
// around each turned part, which takes in a little more. (Worked out once for each, as it's asked for in every frame: the list isn't to be changed.)
const boxes = new WeakMap();
export function clickBoxes(at) {
  if (!boxes.has(at)) boxes.set(at, boxesOf(at));
  return boxes.get(at);
}
function boxesOf(at) {
  const { s, rot, pivot } = at, cos = Math.cos(rot), sin = Math.sin(rot);
  return at.parts.map(part => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (let corner = 0; corner < 4; corner++) {
      const dx = corner < 2 ? part[0] * s - ROOM : part[2] * s + ROOM, dy = at.y - pivot + (corner % 2 ? part[3] * s + ROOM : part[1] * s - ROOM);
      const x = at.x + dx * cos - dy * sin, y = pivot + dx * sin + dy * cos;
      l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x); b = Math.max(b, y);
    }
    return { x: l, y: t, width: r - l, height: Math.min(at.floor + ROOM, b) - t };
  });
}
