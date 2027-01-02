// How large the companions stand in the menu's big picture, and where. One alone is as large as it goes. Everybody beside each
// other has the size of the screen for as long as they fit, so that a change of it is seen, else as large as all of them fit
// without covering one another, and in two rows or more where one row would make them too small. The scene in the frame
// (maker/scene-show.js) and the still picture (still.js) both go by this.
//
//   bodyOf(design, look, outfit)   how far one goes from its middle and its feet as it stands there, in its own pixels:
//                                  { left, right, up }
//   sizeAlone(body, view, chute)   how large one alone is, chute: hanging under its parachute. body: { up, side, bare }, side the
//                                  larger one of left and right, bare: how high it is without a hat
//   hangsAt(up, floor, size)       how far down its feet are then: it and its parachute have as much room above them as below
//   lineUp(all, view)              → { size, rows, slots }
//       all    [{ id, left, right, up, more }]: bodies in the order they stand in. more: how many steps larger than the others
//              it is on the screen (or smaller)
//       view   { width, floor, size, unit, by }: how wide the place is and how far down the floor, the size on the screen, all in
//              pixels of the place; unit: how many of those are one step of size (1), by: how fine a step can be (2: halves)
//       size   what they are drawn at. rows: how far down each row above the floor stands, from below
//       slots  id -> { at: its middle, 0..1 along the row, row: 0 (the floor), 1, … }
import { clamp, env } from '../../engine/core.js';
import { drawCompanion, makeCompanion, snapShape } from '../../engine/companion.js';

const HAT = 7;                   // rows kept free over one alone, so that a hat doesn't make it smaller
const CHUTE = 14, SWING = 2;     // how many rows its parachute goes up over its head or its hat (chutePixels in engine/props.js), and what it swings by, above and below
const ALONE = 11, HANGING = 9;   // the page's pixels to one of its own, at most
const SMALL = 3;                 // below that size they rather stand in one more row
const ROWS = 4;                  // that many at most
const GAP = 1.5;                 // between two of them, in their pixels at least
const OVER = 8;                  // free above the heads of a row, in pixels of the place
const SHELF = 5;                 // ... and what a row's own edge takes
const WHOLE = 4;                 // from that size on only whole steps

const bodies = new WeakMap();    // design -> look -> outfit -> its body
export function bodyOf(design, look, outfit) {
  const looks = bodies.get(design) ?? bodies.set(design, new WeakMap()).get(design), outfits = looks.get(look) ?? looks.set(look, new Map()).get(look), key = `${outfit.head}|${outfit.body}`;
  if (!outfits.has(key)) outfits.set(key, measured(design, look, outfit));
  return outfits.get(key);
}
function measured(design, look, outfit) {
  const one = Object.assign(makeCompanion(design, 1), { look, outfit: { ...outfit }, x: 0, y: 0 }), { cycle } = design.body, before = env.ctx;
  snapShape(one);
  env.ctx = document.createElement('canvas').getContext('2d');
  try {
    const boxes = (cycle?.variants ?? [0]).map((_, i) => { drawCompanion(one, i * (cycle?.every ?? 0)); return { ...one.bbox }; }), most = of => Math.max(...boxes.map(of));
    return { left: most(box => -box.l), right: most(box => box.r), up: most(box => -box.t) };
  } finally { env.ctx = before; }
}

// As fine as a size can be: whole pixels of the screen, on one that has several to a pixel of the page. (With a unit of its own
// the canvas has the screen's pixels already.)
export const finest = ({ unit = 1, dpr = 1 }) => (unit === 1 ? Math.max(1, Math.round(dpr)) : 1);
// The largest size at which so many rows and columns of a companion's pixels go into the picture.
export function sizeFor([rows, columns], { width, floor, unit = 1, dpr = 1 }, most) {
  const by = finest({ unit, dpr });
  return clamp(Math.floor(Math.min(floor / rows, width / columns) * by) / by, Math.ceil(env.MIN_S * unit), most * unit);
}
export const sizeAlone = ({ up, side, bare = up }, view, chute = false) => sizeFor([chute ? up + CHUTE + 2 * SWING : Math.max(up, bare + HAT) + 2, 2 * side + 8], view, chute ? HANGING : ALONE);
export const hangsAt = (up, floor, size) => (floor + (up + CHUTE) * size) / 2;

// How large one of them is drawn at a size, as scaleOf in engine/companion.js has it.
const drawnAt = (size, { more = 0 }, unit) => Math.max(Math.min(size, 2), size + Math.round(more * unit));

export function lineUp(all, { width, floor, size, unit = 1, by = 1 }) {
  const least = env.MIN_S * unit, sizes = [];
  for (let one = size >= WHOLE * unit ? Math.floor(size) : Math.floor(size * by) / by; one >= least; one -= one > WHOLE * unit ? 1 : 1 / by) sizes.push(one);
  if (!sizes.length) sizes.push(least);
  const widths = at => all.map(one => { const s = drawnAt(at, one, unit); return { id: one.id, left: one.left * s, wide: (one.left + one.right) * s, high: one.up * s }; });
  const take = (row, gap) => row.reduce((sum, one) => sum + one.wide + gap, gap);
  // Rows of about the same width: the narrowest that lets them fit into so many.
  function inRows(them, count, gap) {
    const total = take(them, gap);
    for (let most = Math.min(width, Math.ceil(total / count)); ; most = Math.min(width, most + 4)) {
      const rows = [[]];
      for (const one of them) { if (rows.at(-1).length && take([...rows.at(-1), one], gap) > most) rows.push([]); rows.at(-1).push(one); }
      if (rows.length <= count && rows.every(row => take(row, gap) <= width)) return rows;
      if (most === width) return null;
    }
  }
  // Those rows from the floor up, the last of them at the bottom, or null when the uppermost would go beyond the top.
  function stand(them, at) {
    const slots = new Map(), rows = [];
    let y = floor;
    them.toReversed().forEach((row, i) => {
      if (i) rows.push(Math.round(y));
      const free = (width - row.reduce((sum, one) => sum + one.wide, 0)) / (row.length + 1);
      let x = free;
      for (const one of row) { slots.set(one.id, { at: (x + one.left) / width, row: i }); x += one.wide + free; }
      y -= Math.max(...row.map(one => one.high)) + OVER * unit;
    });
    return y + SHELF * unit < 0 ? null : { size: at, rows, slots };
  }
  const largest = count => {
    for (const at of sizes) { const them = widths(at), rows = inRows(them, count, GAP * at), found = rows && stand(rows, at); if (found) return found; }
    return null;
  };
  let best = largest(1);
  for (let count = 2; count <= ROWS && (best?.size ?? 0) < Math.min(size, SMALL * unit); count++) { const next = largest(count); if (next && next.size > (best?.size ?? 0)) best = next; }
  return best ?? crammed();
  // More than there is room for: as many rows as go on top of each other at the smallest size, each as full as the others, and
  // they stand before one another.
  function crammed() {
    const at = sizes.at(-1), them = widths(at), high = Math.max(...them.map(one => one.high)) + OVER * unit, count = clamp(Math.floor((floor + SHELF * unit) / high), 1, them.length), each = Math.ceil(them.length / count);
    const rows = Array.from({ length: Math.ceil(them.length / each) }, (_, i) => them.slice(i * each, (i + 1) * each)), slots = new Map();
    rows.toReversed().forEach((row, up) => row.forEach((one, i) => {
      const left = one.left, right = width - (one.wide - one.left);
      slots.set(one.id, { at: (row.length > 1 ? left + (right - left) * i / (row.length - 1) : width / 2) / width, row: up });
    }));
    return { size: at, rows: rows.slice(1).map((_, i) => Math.round(floor - high * (i + 1))), slots };
  }
}
