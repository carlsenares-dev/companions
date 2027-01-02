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

// ---------- what only a painted one needs ----------
// Its paint and its drawing come from skins and animations that somebody made, and most pages that show him have none of either (no
// website has): so what draws those comes with block.js, which says here that it is there when it loads.
export let painted = null;
export const bringPainted = functions => { painted = functions; };
