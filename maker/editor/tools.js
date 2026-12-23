// What each tool does with the places somebody points at: places in, a changed drawing out. Pure, like
// maker/source.js, which does the changing. Everything here gives a new source and leaves the one it got, or gives
// that very one back when nothing changed.
//
// place: [x, y] in squares from the drawing's top left corner, with fractions, also outside it. square: [column, row].
// After every change what is found by itself (legs, arms ...) is looked for once more (maker/guess.js), and a frame in which
// nothing is left goes, whoever put it there: a part of the same change, so one Undo has both back.
//
// Mirroring colors two halves at once: column c and column width - 1 - c.
//   an even width (6):  0-5  1-4  2-3      the middle is the line between two columns
//   an odd width (5):   0-4  1-3  2        the middle column is its own mirror, and is colored once
import { foundAgain } from '../guess.js';
import { changeColor, flip, LARGEST, lay, move, paint, partIn, PARTS, resize, shift, SMALLEST, viewOf } from '../source.js';

export const TIPS = [1, 2, 3];                                 // how many squares wide a pencil is
export const EDGES = ['left', 'top', 'right', 'bottom'];

const sizeOf = art => [art[0].length, art.length];
const again = (before, next, view) => (next === before ? before : foundAgain(withoutEmptied(next, view, before), view, before));
export const isBlank = (art, [c0, r0, c1, r1]) => art.slice(r0, r1 + 1).every(row => !/[^.]/.test(row.slice(c0, c1 + 1)));
// Without the frames that had something in them before and have nothing now. (One that was put where nothing is yet waits
// there for its squares.)
function withoutEmptied(source, view, before) {
  const drawn = viewOf(source, view), was = viewOf(before, view), next = { ...drawn };
  if (drawn.art === was.art) return source;
  const isEmptied = (box, had) => isBlank(drawn.art, box) && !(had && isBlank(was.art, had));     // had: the same one before
  for (const part of PARTS) {
    const { boxes = [], turn } = drawn[part], had = was[part].boxes?.length === boxes.length ? was[part].boxes : [], stays = boxes.map((box, i) => !isEmptied(box, had[i])), kept = (_, i) => stays[i];
    if (stays.every(Boolean)) continue;
    next[part] = drawn[part].how === 'painted' && !stays.some(Boolean) ? { how: 'none' } : { ...drawn[part], boxes: boxes.filter(kept), ...(turn && { turn: turn.filter(kept) }) };
  }
  const [lips, had] = [drawn, was].map(one => partIn(one, 'mouth').boxes?.[0]);
  if (lips && isEmptied(lips, had)) delete next.mouth;
  return [...PARTS, 'mouth'].some(part => next[part] !== drawn[part]) ? { ...source, [view]: next } : source;
}
export const mirrorColumn = (c, width) => width - 1 - c;

// ---------- pencil and eraser ----------
// The top left square under a pencil `tip` squares wide that points at a place: the place is in its middle.
export const tipAt = ([x, y], tip = 1) => [x, y].map(v => Math.floor(v - (tip - 1) / 2));
// The squares from one to another, both included, so that a fast stroke has no gaps.
export function squaresBetween([c0, r0], [c1, r1]) {
  const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0), 1);
  return Array.from({ length: steps + 1 }, (_, i) => [Math.round(c0 + (c1 - c0) * i / steps), Math.round(r0 + (r1 - r0) * i / steps)]);
}
// A stroke on a drawing of width x height. to(place) goes on to there and gives the squares that are new,
// squares() all of them so far. It may leave the drawing and come back: what is outside is only left out.
export function createStroke({ width, height, tip = 1, mirror = false }) {
  const all = new Map();
  let last = null;
  return {
    to(place) {
      const at = tipAt(place, tip), fresh = [];
      const add = (c, r) => {
        const key = r * width + c;
        if (c < 0 || r < 0 || c >= width || r >= height || all.has(key)) return;
        all.set(key, [c, r]); fresh.push([c, r]);
      };
      for (const [c0, r0] of squaresBetween(last ?? at, at)) {
        for (let r = r0; r < r0 + tip; r++) for (let c = c0; c < c0 + tip; c++) { add(c, r); if (mirror) add(mirrorColumn(c, width), r); }
      }
      last = at;
      return fresh;
    },
    squares: () => [...all.values()],
  };
}
// Squares in a color, or empty (null).
export const painted = (source, view, squares, color) => again(source, paint(source, view, squares, color), view);

// ---------- fill and color picker ----------
// All squares of one color that touch a square side by side, itself among them.
export function areaAt(art, [c, r]) {
  const of = art[r]?.[c], [width] = sizeOf(art), area = new Map(), next = of === undefined ? [] : [[c, r]];
  while (next.length) {
    const [x, y] = next.pop(), key = y * width + x;
    if (art[y]?.[x] !== of || area.has(key)) continue;
    area.set(key, [x, y]);
    next.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
  }
  return [...area.values()];
}
// Mirrored, both areas are the ones there were before the fill.
export function filled(source, view, [c, r], color, mirror = false) {
  const { art } = viewOf(source, view), [width] = sizeOf(art);
  return painted(source, view, [...areaAt(art, [c, r]), ...(mirror ? areaAt(art, [mirrorColumn(c, width), r]) : [])], color);
}
// The color of a square, or null where nothing is.
export const colorAt = (source, view, [c, r]) => source.colors[viewOf(source, view)?.art[r]?.[c]] ?? null;

// ---------- a whole use of a tool ----------
// tool: "pencil", "eraser" or "fill". places: where the pointer was, from pressing to letting go. One step of undo.
export function use(source, view, places, { tool, color, tip = 1, mirror = false }) {
  const drawn = viewOf(source, view);
  if (!drawn || !places.length) return source;
  const [width, height] = sizeOf(drawn.art);
  if (tool === 'fill') return filled(source, view, tipAt(places[0]), color, mirror);
  const stroke = createStroke({ width, height, tip, mirror });
  places.forEach(stroke.to);
  return painted(source, view, stroke.squares(), tool === 'eraser' ? null : color);
}

// ---------- a selection ----------
// The box [first column, first row, last column, last row] between two places, or null when it's outside.
export function boxBetween(a, b, [width, height]) {
  const [[c0, r0], [c1, r1]] = [a, b].map(place => tipAt(place)), box = [Math.min(c0, c1), Math.min(r0, r1), Math.max(c0, c1), Math.max(r0, r1)];
  const cut = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(width - 1, box[2]), Math.min(height - 1, box[3])];
  return cut[0] <= cut[2] && cut[1] <= cut[3] ? cut : null;
}
export const isInside = (place, [c0, r0, c1, r1]) => { const [c, r] = tipAt(place); return c >= c0 && c <= c1 && r >= r0 && r <= r1; };
// How far a box can go so that at least a square of it stays on the drawing.
export const within = ([c0, r0, c1, r1], [dx, dy], [width, height]) => [Math.min(width - 1 - c0, Math.max(-c1, dx)), Math.min(height - 1 - r0, Math.max(-r1, dy))];
export const boxMoved = ([c0, r0, c1, r1], [dx, dy], size) => boxBetween([c0 + dx, r0 + dy], [c1 + dx, r1 + dy], size);
export const squaresIn = ([c0, r0, c1, r1]) => { const out = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push([c, r]); return out; };

// Put down that far from where it was picked up, over what is there; empty squares cover nothing.
export const moved = (source, view, box, [dx, dy]) => again(source, move(source, view, box, dx, dy), view);
export const flipped = (source, view, box, way) => again(source, flip(source, view, box, way), view);
export const emptied = (source, view, box) => painted(source, view, squaresIn(box), null);

// ---------- a piece that is copied ----------
// (pieceOf and lay in maker/source.js) As it is with its corner at a place in a drawing of that size: cut to what is on
// it. null when nothing is.
export function pieceAt({ size: [w, h], cells }, [c0, r0], size) {
  const box = boxBetween([c0, r0], [c0 + w - 1, r0 + h - 1], size), left = box ? cells.map(([c, r, color]) => [c + c0 - box[0], r + r0 - box[1], color]).filter(([c, r]) => c >= 0 && r >= 0 && c <= box[2] - box[0] && r <= box[3] - box[1]) : [];
  return left.length ? { at: box.slice(0, 2), size: [box[2] - box[0] + 1, box[3] - box[1] + 1], cells: left } : null;
}
// Where it goes in a drawing of that size: where it was copied from, or in the middle when that isn't all there.
export const placeFor = ({ at, size }, room) => (at.every((v, i) => v + size[i] <= room[i]) ? at : at.map((_, i) => Math.floor((room[i] - size[i]) / 2)));
export const laid = (source, view, piece, place) => { const next = lay(source, view, piece, place); return next && again(source, next, view); };

// ---------- the whole drawing ----------
export const shifted = (source, view, [dx, dy]) => again(source, shift(source, view, dx, dy), view);
// edges: { left, top, right, bottom }: squares more there, or fewer (less than 0).
export const resized = (source, view, edges) => again(source, resize(source, view, edges), view);
export function fitsEdges(source, view, { left = 0, top = 0, right = 0, bottom = 0 }) {
  const [width, height] = sizeOf(viewOf(source, view).art);
  return [width + left + right, height + top + bottom].every(n => n >= SMALLEST && n <= LARGEST);
}
// How many rows or columns with something on them go when an edge loses n of them.
export function linesLost(source, view, edge, n) {
  const { art } = viewOf(source, view), [width, height] = sizeOf(art), colored = ch => ch !== '.';
  const row = r => [...art[r]].some(colored), column = c => art.some(line => colored(line[c]));
  const lines = { left: i => column(i), right: i => column(width - 1 - i), top: i => row(i), bottom: i => row(height - 1 - i) }[edge];
  return Array.from({ length: n }, (_, i) => lines(i)).filter(Boolean).length;
}

// ---------- colors ----------
// All squares of one color get another, in both views.
export function recolored(source, letter, color) {
  const next = changeColor(source, letter, color);
  return ['front', 'side'].reduce((last, view) => (last === source ? last : foundAgain(last, view, source)), next);
}
export const letterOf = (source, color) => Object.keys(source.colors).find(ch => source.colors[ch].toLowerCase() === color?.toLowerCase()) ?? null;
// The colors something is painted in, in the order the drawing got them, as [letter, color].
export function colorsIn(source) {
  const used = new Set();
  for (const view of ['front', 'side']) for (const row of viewOf(source, view)?.art ?? []) for (const ch of row) used.add(ch);
  return Object.entries(source.colors).filter(([ch]) => used.has(ch));
}
