// Clawd's body is no drawing. It's a block ("kind": "block"): rows of equal width, any size at all. Where its eyes, legs and arms
// go on one of any size is said here and nowhere else (placesOn), and which square of what is painted on it shows where
// (paintOn). The rig draws it by that (blockBody in rig.js). The drawing there is of it all the same: block.js.
//
// Pure, and small on purpose: every website has it, while block.js comes along with what needs that drawing.

// The letter of its color, in that drawing and in a skin.
export const LETTER = 'B';

// ---------- the block ----------
// On one bw wide and bh high: the column and row of each eye, the columns of its legs, the row of its arms. (Its eyes keep their
// distance from the edge, and go down a row on a tall one.)
export function placesOn(bw, bh, side) {
  const row = bh >= 6 ? 2 : 1;
  return { eyes: side ? [[3, row], [bw - 2, row]] : [[2, row], [bw - 3, row]], legs: bw >= 10 ? [1, 3, bw - 4, bw - 2] : [0, 2, bw - 3, bw - 1], arms: Math.round((bh - 1) / 2) };
}

// Which column and row of the paint (a grid as large as the block at rest) each column and row of such a block shows: { cols, rows }.
// What lies outside the eyes keeps its distance from the edge as they do, what lies between them gets wider and narrower, and so do
// the rows down to them and those under them. One too narrow for a face (the little ones) has the paint evenly spread.
const NARROW = 7;
export function paintOn({ length: h, 0: { length: w } }, bw, bh, side) {
  const [[left, row], [right]] = placesOn(bw, bh, side).eyes, [[from, fromRow], [to]] = placesOn(w, h, side).eyes, evenly = (i, n, all) => Math.floor((i + 0.5) * all / n);
  const cols = Array.from({ length: bw }, (_, c) => (bw < NARROW ? evenly(c, bw, w) : c <= left ? c : c >= right ? w - bw + c : from + 1 + evenly(c - left - 1, right - left - 1, to - from - 1)));
  const rows = Array.from({ length: bh }, (_, r) => (r <= row ? evenly(r, row + 1, fromRow + 1) : fromRow + 1 + evenly(r - row - 1, bh - row - 1, h - fromRow - 1)));
  return { cols, rows };
}
