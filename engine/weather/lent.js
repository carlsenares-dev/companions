// Snow that lies somewhere only for a while. A Show me lends the place where somebody is to play as much as that needs (above.js brings it down). It lies there in one soft hill, on top of what lies there anyway; feet, hands and balls find it as
// any other. Once that is over (`over`) it sinks away again, and with it what they threw about of it there. What falls off with a window that is moved or closed is gone where it comes down. What lay there before is as it was, and what falls or settles there meanwhile does so as if it weren't there (hills.js).
//
// It can be lent to the bottom of the screen, too, where none may lie (setBottom in field.js): then that stretch of it is open to snow for so long, and nothing else there.
//
//   field.lends   all that are on: [{ owner, from, to, deep, over }], from which to which number of the heap's pattern, and how high in the middle
//   heap.lent     how much of what lies on each column is lent
//   heap.carried  how much of it was taken up there and isn't down again: that much of what is put on this edge is lent again (lentAgain in field.js)
import { clamp } from '../core.js';
import { columnAt, goesDown, lends, mayLieAt, looksAgain, setHeight, shareOf, wave } from './field.js';

const FLOOR = 'floor';

// From now on that much is lent there, from x1 to x2 (page pixels); none of it lies there yet.
export function lend(field, heap, x1, x2, deep) {
  const at = x => heap.first + Math.round((x - heap.x0) / field.S), its = { owner: heap.owner, from: at(x1), to: at(x2), deep, over: false };
  if (!field.lends.some(({ owner }) => owner === heap.owner)) heap.carried = 0;
  field.lends.push(its);
  opens(field, its);
  return its;
}
export function ends(field, its, over = true) {
  its.over = over;
  opens(field, its);
}
// (Which stretch of the bottom is open to snow is another one now.)
function opens(field, { owner }) { if (owner === FLOOR && !field.bottom) looksAgain(field); }

// How high it may lie at x, where a Show me could lend some: at the bottom of the screen also where none may lie, but nowhere under an edge that catches the snow, nor in a gap so narrow that hardly any would come down there.
export function mayComeAt(field, heap, x) {
  const c = columnAt(field, heap, x), k = Math.floor(x / field.S), { gap } = field.kind.above;
  return c >= 0 && heap.owner === FLOOR && !field.bottom && [-gap, 0, gap].every(by => (field.landOwner[k + by] ?? null) === null) ? Math.min(heap.usual, heap.room[c]) : mayLieAt(field, heap, x);
}

// How high it is to be on a column: toward its sides, and toward an end of the edge, it goes down softly. And how much of that is still missing there.
function goal({ kind: { above: { sides, ends, waves } } }, { from, to, deep }, { n, first, seed, owner }, c) {
  const k = first + c, slope = (far, wide) => Math.sin(clamp((far + 0.5) / wide, 0, 1) * Math.PI / 2) ** 1.5, end = owner === FLOOR ? 1 : slope(Math.min(c, n - 1 - c), ends);
  return deep * (1 - waves * wave(seed, k / 7, 71)) * end * slope(Math.min(k - from, to - 1 - k), sides);
}
const missing = (field, its, heap, c) => (c >= 0 && c < heap.n && heap.show[c] && heap.limit[c] ? Math.max(0, Math.min(heap.cap[c], goal(field, its, heap, c)) - heap.h[c] - heap.trod[c]) : 0);
function adds(field, heap, c, units) {
  if (!(units > 0)) return;
  if (!heap.h[c]) heap.got[c] = field.at;
  setHeight(heap, c, heap.h[c] + units, heap.trod[c]);
  heap.lent[c] += units;
}
const heapOf = ({ heaps }, { owner }) => { const heap = heaps.get(owner); return heap && heap.goneAt == null && !heap.shedding ? heap : null; };
// So many units come down on that heap at x: a soft mound of them, as far as they are still missing there.
export function brings(field, its, heap, x, units) {
  const { wide } = field.kind.landing, c = columnAt(field, heap, x);
  if (c >= 0 && !its.over && heap === heapOf(field, its)) for (let i = 0, k = c - (wide >> 1); i < wide; i++, k++) adds(field, heap, k, Math.min(units * shareOf(i, wide), missing(field, its, heap, k)));
}
// Or all of it is there at once.
export function fills(field, its) {
  const heap = heapOf(field, its);
  if (heap) for (let k = its.from; k < its.to; k++) adds(field, heap, k - heap.first, missing(field, its, heap, k - heap.first));
}
// Whether as good as all of it is there, or none can be.
export function isThere(field, its) {
  const heap = heapOf(field, its);
  let all = 0, lacks = 0;
  if (heap) for (let c = Math.max(0, its.from - heap.first); c < Math.min(heap.n, its.to - heap.first); c++) { all += Math.min(heap.limit[c], goal(field, its, heap, c)); lacks += missing(field, its, heap, c); }
  return lacks <= field.kind.above.lacks * all;
}

// What is over sinks away, so many ms further.
export function sinksBack(field, ms) {
  if (!field.lends.some(({ over }) => over)) return;
  const goes = 1 - Math.exp(-ms / field.kind.above.sinks), left = new Set();
  for (const heaps of [field.heaps, field.away]) for (const heap of heaps.values()) if (field.lends.some(({ owner }) => owner === heap.owner)) for (let c = 0; c < heap.n; c++) {
    // (Where none may lie all there is was only lent.)
    if (heap.owner === FLOOR && !field.bottom) heap.lent[c] = heap.h[c] + heap.trod[c];
    if (!heap.lent[c] || lends(field, heap, c, true)) continue;
    const less = heaps === field.away || heap.lent[c] < 0.05 ? heap.lent[c] : heap.lent[c] * goes, stays = heap.lent[c] - less;
    goesDown(heap, c, Math.max(0, heap.h[c] + heap.trod[c] - less), true);
    if ((heap.lent[c] = stays)) left.add(heap.owner);
  }
  for (const its of field.lends.filter(({ owner, over }) => over && !left.has(owner))) { field.lends.splice(field.lends.indexOf(its), 1); opens(field, its); }
}
