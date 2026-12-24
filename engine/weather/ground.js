// The snow a snowman is made of and stands in, as its builders and the snowman need it: how much lies somewhere, taking some, putting some down, and how high its
// surface is. With weather that is the field's snow on an edge (field.js); whoever builds one where it doesn't snow gives snowman.js another object with these.
// A place is a heap of the field and an x on the page; units are the field's.
import { clamp } from '../core.js';
import { columnAt, take, put, ageAt, shareOf, tallAt } from './field.js';

// The columns under the middle half of a ball that is r units large, as [first, last]: those carry it. (There can be none, last < first.)
export function columnsUnder({ S }, heap, x, r) {
  const c = Math.floor((x - heap.x0) / S), half = Math.round(r / 2);
  return [Math.max(0, c - half), Math.min(heap.n - 1, c + half)];
}
// How far above the edge such a ball lies in the snow at x: a little below its top, and in a hill, where whoever stands there is in it too, no higher than `rides` (units). Where none shows: `none`.
export function seatOf(field, heap, x, r, { sits, rides }, none = 0) {
  if (!heap || !heap.n) return none;
  const [from, to] = columnsUnder(field, heap, x, r);
  let sum = 0, n = 0;
  for (let c = from; c <= to; c++) if (heap.show[c]) { sum += heap.h[c]; n++; }
  return n ? clamp(sum / n - sits, 0, rides) : none;
}

// `sits`: how far into the snow a thing stands (units).
export const fieldGround = (field, { sits, rides }) => ({
  // How much lies at x, or -1 where no snow shows; `key` names that column for whoever counts what it took there.
  deep(heap, x) { const c = columnAt(field, heap, x); return c < 0 ? { units: -1, key: null } : { units: heap.h[c], key: heap.first + c }; },
  // So many units from there, or what there is: how many that were, and when it last snowed on them (to be kept for put()).
  take(heap, x, units) { const got = ageAt(field, heap, x); return { units: take(field, heap, x, units), got }; },
  // So many units down at x, over `wide` page pixels, most of it in the middle. What can't lie there is gone.
  put(heap, x, units, got, wide) {
    const n = Math.max(1, Math.round(wide / field.S));
    for (let i = 0; i < n; i++) put(field, heap, x + (i - (n - 1) / 2) * field.S, units * shareOf(i, n), got);
  },
  // How many units above the edge something stands that is `half` wide to each side of x: in the snow there as that is drawn, but a little. `none`: where no snow shows.
  top(heap, x, half, none = 0) {
    const { S } = field, drawn = heap.strip?.fine.length === heap.strip?.m * heap.n, from = Math.max(0, Math.floor((x - half) / S - heap.x0 / S)), to = Math.min(heap.n - 1, Math.floor((x + half) / S - heap.x0 / S));
    let sum = 0, n = 0;
    for (let c = from; c <= to; c++) if (heap.show[c]) { sum += drawn ? tallAt(heap, c) : heap.h[c]; n++; }
    return n ? Math.max(0, Math.round(sum / n) - sits) : none;
  },
  // And one that is round and r units large, as the person's ball lies there.
  bed: (heap, x, r, none) => seatOf(field, heap, x, r, { sits, rides }, none),
});
