// The ends of a window's edge. Snow that falls runs out toward them by itself (hills.js). What somebody leaves there doesn't: a ball that burst, a lump that came down, what was dug up or kicked aside stands there like a wall. That slides:
// it leans over further and further, and goes over the end in small lumps (clumps.js), down past the window's side, until it slopes down to the end as snow does that fell there.
//
// How steep it can get before it begins to, and how it lies afterwards, are two rows of heights, column by column from the end (slopesOf). Snow that fell is always lower than the first, and what has slid lies well below it, so that it begins
// anew only with a good deal more. Where nobody touched it nothing slides at all (heap.loose).
//
// The same where an end is new: the window was made narrower, or what the snow leant on went away. There it stands as it was cut off, and slides once the window stands still (findsEnds, freesEnds). An end that was free all the while is none of those, wherever
// its window went meanwhile.
//
// A place where the edge doesn't end is no end: where the page does and the window goes on, at the bottom of the screen, where another window is in front, or stands beside it so high that the snow leans on that.
//
// heap.slides: the ends where it does just now, or where something did that hasn't come down yet: null, or a list of { side, at, part, owed, got, n, cut }.
//   side, at   -1: a left end, 1: a right one; and the number of its last column in the heap's pattern
//   part       how far it is: the slope that is left is so steep that this is the share that it will have in the end of its height now, from almost 0 (a wall) to 1 (it lies)
//   owed, got  the units that went over the end and aren't in a lump yet, and when it last snowed on them
//   n          how many lumps there were
//   cut        whether the end is a new one
// What is too much on all of an edge goes over its ends the same way, wherever it lies: that was asked for, and more of it than there is room for (snowMore in field.js, throwsOver).
// heap.free: the ends that are known, as numbers (numberOf), or null: nobody has looked yet. heap.newAt: since when another one is there where it is too steep, and the window stands still, or null.
import { hash } from '../core.js';

const NOTHING = Object.freeze([]), TINY = 1e-6;
let most = new Float64Array(0);                            // (staysIn's, for the heap that it is about just then: how high it can lie on each column)

// { from, fresh, rests }: how high it can be on the d-th column from an end before it slides, the same where the end is a new one, and how high it is then, for as many columns as that is less than an edge can hold.
// Both go by the form that the ends have (hills.js): the highest that any hill has there, however far up it goes further in.
export function slopesOf({ hills: { ends: { least, long } }, heights: { window: most }, slips: { from, fresh, rests } }) {
  const high = d => {
    let all = 0;
    for (let tall = 0.1; tall <= 2 * most; tall += 0.1) { const far = (d + 0.5) / (0.7 * least + long * tall); all = Math.max(all, tall * (far < 1 ? Math.sin(far * Math.PI / 2) ** 1.5 : 1)); }
    return all;
  };
  const its = { from: [], fresh: [], rests: [] };
  for (let d = 0; ; d++) {
    const all = high(d), last = rests[0] * all + rests[1];
    if (last >= most) return its;
    its.from.push(from[0] * all + from[1]); its.fresh.push(fresh[0] * all + fresh[1]); its.rests.push(last);
  }
}

const shows = ({ show, limit }, c) => show[c] !== 0 && limit[c] > 0;
// Whether the edge itself ends beside column c, on that side of it, so that snow can go over it there.
function endsBeside({ n, limit, from, to, pieces, leans }, c, side) {
  const beside = c + side;
  if (beside >= 0 && beside < n) return !limit[beside];      // (beside a camera notch)
  return side < 0 ? !leans[0] && from >= pieces[0].x1 - TINY : !leans[1] && to <= pieces.at(-1).x2 + TINY;
}
// All of them, as [side, column].
function endsOf(heap) {
  const all = [];
  for (let c = 0; c < heap.n; c++) if (shows(heap, c)) for (const side of [-1, 1]) if ((c + side < 0 || c + side >= heap.n || !heap.limit[c + side]) && endsBeside(heap, c, side)) all.push([side, c]);
  return all;
}

// Somebody put snow on column c. (Where that is too much for so near an end it's looked at again at once.)
export function loosens({ slopes: { from } }, heap, c) {
  if (heap.owner === 'floor') return;
  heap.loose = true;
  if (heap.slides) return;
  const tall = heap.h[c] + heap.trod[c];
  for (const side of [-1, 1]) for (let d = 0; d < from.length && tall > from[d]; d++) {
    if (!shows(heap, c + side * d)) break;
    if (endsBeside(heap, c + side * d, side)) { heap.slides = []; return; }
  }
}
// The windows changed (`moved`: this one, too). An end that is free now and wasn't all along is a new one. Where it is too steep it waits until the window stands still: whoever drags it on cuts that off in the next moment.
export function findsEnds({ slopes, kind: { hills: { steep } } }, heap, now, moved) {
  const ends = endsOf(heap), numbers = ends.map(end => numberOf(heap, end));
  if (heap.free === null) { heap.free = numbers; return; }
  heap.free = heap.free.filter(one => numbers.includes(one));
  let waits = false;
  ends.forEach(([side, c], i) => {
    if (heap.free.includes(numbers[i])) return;
    let tall = 0;
    for (let d = 0, k = c; d < 5 * slopes.rests.length && k >= 0 && k < heap.n && shows(heap, k); d++, k -= side) {
      const last = tall;
      tall = heap.h[k] + heap.trod[k];
      if (tall > (slopes.fresh[d] ?? Infinity)) { waits = true; return; }
      // (A wall further in, before bare columns: it slides out over those, and is not to stand at the end then.)
      if (tall > slopes.fresh[0] && tall - last > steep) heap.loose = true;
    }
    heap.free.push(numbers[i]);
  });
  heap.newAt = !waits ? null : moved || heap.newAt === null ? now : heap.newAt;
}
// It stands still: what is too steep at the new ones slides from now on.
export function freesEnds({ slopes: { fresh, rests } }, heap) {
  const ends = endsOf(heap), known = heap.free;
  heap.free = ends.map(end => numberOf(heap, end)); heap.newAt = null; heap.loose = true; heap.slides ??= [];
  for (const [i, [side, c]] of ends.entries()) if (!known.includes(heap.free[i])) { const share = slopeAt(heap, side, c, fresh, rests); if (share < 1) heap.slides.push({ ...begins(heap, side, c, share), cut: true }); }
}
const begins = ({ first }, side, c, part) => ({ side, at: first + c, part, owed: 0, got: 0, n: 0, cut: false });
// Whether it is higher than `from` anywhere near that end: then as which share of its height the slope there would have to be (heap.slides, part), else 1.
function slopeAt(heap, side, c, from, rests) {
  const { h, trod, n } = heap;
  let steep = false, share = 1;
  for (let d = 0, k = c; d < rests.length && k >= 0 && k < n && shows(heap, k); d++, k -= side) {
    const tall = h[k] + trod[k];
    steep ||= tall > from[d]; if (tall > 0) share = Math.min(share, rests[d] / tall);
  }
  return steep ? share : 1;
}
const numberOf = ({ first }, [side, c]) => 2 * (first + c) + (side > 0 ? 1 : 0);

// Where it slides over a new end, that alone says how it lies: `row` gets a 2 there. (What is as steep as that on its way would slide sideways otherwise, too, and there would be more of it further in than before.)
export function leansOver({ slopes: { rests } }, { slides, first, n }, row) {
  if (slides) for (const { side, at, cut } of slides) if (cut) for (let d = 0, k = at - first; d < rests.length && k >= 0 && k < n; d++, k -= side) row[k] = 2;
}
// It has settled to `row`, a height for each column: what would come to lie higher near an end by that than snow does that has slid stays further in, softly spread over the snow there (not over bare columns, and not over what is near
// another end: from there it would go over that one, a little more for ever).
export function staysIn({ slopes: { rests } }, heap, row) {
  const { h, trod, lent, cap, n } = heap, ends = endsOf(heap);
  if (!ends.length) return;
  if (most.length < n) most = new Float64Array(2 * n);
  for (let k = 0; k < n; k++) most[k] = cap[k];
  for (const [side, c] of ends) for (let d = 0, k = c; d < rests.length && k >= 0 && k < n; d++, k -= side) if (rests[d] < most[k]) most[k] = rests[d];
  for (const [side, c] of ends) {
    let over = 0, room = 0, to = 0;
    for (let k = c; to < 5 * rests.length && k >= 0 && k < n && shows(heap, k); to++, k -= side) { const more = row[k] - Math.max(most[k], h[k] + trod[k] - lent[k]); if (more > 0) over += more; else if (row[k] > 0) room -= more; }
    if (!(over > 0) || !(room > 0)) continue;
    const goes = Math.min(1, room / over), comes = Math.min(1, over / room);
    for (let d = 0, k = c; d < to; d++, k -= side) if (row[k] > 0) { const more = row[k] - Math.max(most[k], h[k] + trod[k] - lent[k]); row[k] -= more * (more > 0 ? goes : comes); }
  }
}
// Whether any slides just now, or is about to.
export function slides({ heaps }) { for (const heap of heaps.values()) if ((heap.slides || heap.newAt !== null) && heap.goneAt == null && !heap.whole) return true; return false; }

// So long it goes on doing so. `down(c, units)`: column c is only that high now; `back(c, units, got)`: so much more lies there again, and it gives how much of it there was room for. (However often this is called for a stretch of time, it comes to the same: how steep it is goes by the time, not by the last step.)
export function slip(field, heap, ms, down, back) {
  if (!heap.loose || heap.whole || heap.goneAt != null) return;
  const { slopes: { from, rests }, kind: { slips: { within } } } = field, { h, trod, first, n } = heap, ends = endsOf(heap), was = heap.slides ?? NOTHING, now = [];
  for (const [side, c] of ends) {
    const at = first + c;
    let one = was.find(its => its.side === side && its.at === at);
    if (!one) {
      const share = heap.free?.includes(numberOf(heap, [side, c])) ? slopeAt(heap, side, c, from, rests) : 1;
      if (share === 1) continue;
      one = begins(heap, side, c, share);
    }
    one.part = Math.min(1, one.part + ms / within);
    const high = h[c] + trod[c];                             // (from up there it goes over)
    for (let d = 0, k = c; d < rests.length && k >= 0 && k < n && shows(heap, k); d++, k -= side) {
      const last = rests[d] / one.part, tall = h[k] + trod[k];
      if (tall > last) { one.owed += tall - last; one.got = Math.max(one.got, heap.got[k]); down(k, last); }
      staysDown(heap, k, last);
    }
    lumps(field, heap, one, c, high);
    if (one.part < 1) now.push(one);
  }
  // (Its end is another one by now. Where the window goes on there, what was about to fall stays, softly spread, further in first; else it falls where it was.)
  for (const one of was) if (one.owed > 0 && !now.includes(one)) {
    const c = one.at - first, each = one.owed / 9;
    if (c >= 0 && c < n) for (const [way, from] of [[-one.side, c], [one.side, c + one.side]]) for (let k = from; one.owed > TINY && k >= 0 && k < n; k += way) one.owed -= back(k, Math.min(each, one.owed), one.got);
    lumps(field, heap, Object.assign(one, { part: 1, owed: one.owed > TINY ? one.owed : 0 }), c, 0);
  }
  heap.slides = now.length ? now : null;
}
// It settles no higher there, either.
function staysDown(heap, c, units) {
  heap.line[c] = Math.min(heap.line[c], units);
  for (const run of heap.runs) if (run.base && c >= run.from && c < run.to && run.base[c - run.from] > units) { run.had -= run.base[c - run.from] - units; run.base[c - run.from] = units; }
}

// What has gone over the end, in lumps of about the same size: into field.falls, until somebody takes them (index.js). They come from as high up as it is there, and go down `beside` the window.
function lumps(field, heap, one, c, high) {
  const { lump: [least, most] } = field.kind.slips;
  while (one.owed > 0) {
    const size = least + (most - least) * numberOfLump(one, 90), last = one.part >= 1 && one.owed < size + least;
    if (one.owed < size && !last) return;
    const units = last ? one.owed : size;
    one.owed = last ? 0 : one.owed - size;
    goesOver(field, heap, one, c, high, units);
  }
}
const numberOfLump = ({ side, at, n }, which) => hash(at * 2 + (side > 0 ? 1 : 0), n, which);
// One of them, the next of `one`: { side, at, got, n } as above.
function goesOver(field, heap, one, c, high, units, spare = false) {
  const { S, H, kind: { slips: { beside }, lumps: { most: many } }, falls } = field, { side } = one, edge = heap.x0 + (side < 0 ? c : c + 1) * S;
  const inside = c + side >= 0 && c + side < heap.n, end = edge + (inside ? 0 : side * heap.beyond[side < 0 ? 0 : 1]), out = beside[0] + (beside[1] - beside[0]) * numberOfLump(one, 91);
  one.n++;
  // (Very many at once, or nobody took any for a long time: those of one end are as good as one.)
  const same = falls.length >= many ? falls.findLast(its => its.off === heap.owner && its.side === side && !its.spare === !spare) : null;
  if (same) { same.units += units; return; }
  falls.push({ x: (nextTo(field, heap, end, side) ?? end) + side * out * S, y: heap.y - S * (0.5 + high * (0.35 + 0.4 * numberOfLump(one, 92))), units, got: one.got, to: null, toY: H, off: heap.owner, side,
    from: edge - side * S * (0.5 + 1.5 * numberOfLump(one, 93)), spare });
}
// Of what there is too much of on an edge for a moment (heap.swells, field.js) a lump goes over an end of it, over each of them in turn. Whether one did.
export function throwsOver(field, heap) {
  const { swells, first, seed, h, trod } = heap, { lump: [least, most] } = field.kind.more, ends = heap.owner === 'floor' ? NOTHING : endsOf(heap), units = least + (most - least) * hash(swells.n, seed, 94);
  if (!ends.length || swells.owed < units) return false;
  const [side, c] = ends[swells.n % ends.length];
  goesOver(field, heap, { side, at: first + c, got: swells.got, n: swells.n }, c, h[c] + trod[c], units, true);
  swells.owed -= units; swells.n++;
  return true;
}
// Where the edge of a window that stands close beside this end begins, about as high as this one, or null. (Two windows side by side: nothing falls down between them.)
function nextTo({ S, heaps, kind: { slips: { next: [aside, high] } } }, heap, end, side) {
  for (const { owner, goneAt, x0, y, n, show, limit } of heaps.values()) {
    if (owner === heap.owner || owner === 'floor' || goneAt != null || !n || Math.abs(y - heap.y) > high * S) continue;
    const c = side > 0 ? 0 : n - 1, begins = side > 0 ? x0 : x0 + n * S, gap = (begins - end) * side;
    if (gap > -S && gap <= aside * S && show[c] && limit[c]) return begins;
  }
  return null;
}
