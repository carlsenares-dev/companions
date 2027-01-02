// The snow that lies on this page: how high, on which column of which window's top edge and of the floor. It grows and melts by the wall clock (advance), and follows
// the windows as they move, change size, go away and come back (sync). No canvas, no clock of its own: whoever draws reads the heaps, and hands the time in. And it is
// touched: trodden down, taken up in a hand, put down again.
//
// The clock says how much comes down, the flakes say where. While it snows, advance() lets lots of snow fall, as many every second for each column of the page, whether
// anybody makes flakes or not. A flake that ends its way tells where that was (tell): the next lot that is due falls there. Without a word from a flake a lot
// falls where its own number says. So nothing about the flakes changes how much snow there is, and where somebody sees one land, some lies. From there it settles into the
// hills that this edge has in this snowfall (hills.js). Where they are is decided only while it snows: under a dry sky windows come, go, move and change size, and no snow grows for it anywhere (hold).
//
//   field = { kind, S, W, H, at, fell, heaps: Map(owner -> heap), away: Map(owner -> heap), edges, landY, landOwner, veil, open, full, fronts, overFull, bottom, beneath, sinks, swells, lends, drawn, slopes, falls, told }
//   heap  = { owner, seed, usual, most, max, asked, y, from, to, x0, n, first, pieces, sides, h, cap, got, show, limit, trod, feet, line, room, below, swell, lent, runs, held, hills, fall, busy, restX, restY, wide, movedAt, shaken, shedding, whole, goneAt, strip, dirty, waits, calm, stands, leans, beyond, loose, slides, swells, free, newAt }
//
// A field is made for one size (S page pixels per unit, a page of W by H): when that changes, make a new one. `at` is how far it was brought by
// advance(), `fell` when it last snowed until then (0: not yet). A heap belongs to a window (its id in windowList()) or to the floor ('floor').
// Column c begins at x0 + c * S and has h units of snow, at most `cap`: what there is room for above it, and `limit` of that are drawn (less before a window that stands at the bottom, and close under another one); trod is by how many units feet have pressed it down, `feet` when the last ones were there (as field.at was then).
// Without them it would be h + trod high, at most cap: as that it melts, and that much lies beside the print. got is when it last snowed
// on it, show whether it can be seen. `dirty`:
// its picture has to be drawn again (the drawer clears it, and may keep the picture in `strip`); `waits`: that may wait a moment, since only
// how high it lies changed, and longer when that was nobody's doing (`calm`). `pieces` [{ x1, x2, room }] are the edge itself, from its left
// end to its right, `from` and `to` where the whole edge begins and ends, also beside the page, `sides` how many page pixels further the window goes at either end of it (under its round corners); `first` is column 0's number in the heap's pattern, which stays in place when columns come or go on the left. While
// `goneAt` is set, the window is gone and its snow still hangs in the air. `away` isn't drawn. `edges` are the heaps with room for snow
// somewhere, the highest first: a flake looks there for the first it comes down on (comesDownAt). For each column of the page, landY is the y
// of the highest edge that shows there and has room for snow (H: none), landOwner whose it is; veil is 1 where a window without that room shows.
// `open` is whether there is anywhere to see it snow: some sky between the windows, or an edge that snow comes down on (isOpen). Where there is neither, nothing comes down.
// `full` are the windows that cover the whole page (coversAll in world.js; their ids), as sync() last saw them, and `fronts` the windows that flakes meet on their way: all of them. With `overFull` (setOverFull)
// it also snows in front of one that covers the whole page: that one and whatever is behind it are like the wallpaper then, and `fronts` those before it.
// `runs` are the stretches of it that snow comes down on, each with its share of the `hills`, `fall` when the snowfall began that those are for, and `busy` that some of it is still on its way to where it will lie:
// `line`, how high it is there. `held`: windows changed since it last snowed, so that line stays what it was then (hills.js), and the next snow finds runs of its own, on top of what lies there. `whole` is all that a window had that comes back just now, or null: { until: when that is over, ... }; what is cut off of it meanwhile isn't gone, but set aside there (restores).
// `stands` is what stands in it (snowman.js), a list or null: { from, to, thaws } each, from which to which of the pattern's numbers, and when the first of the snow there began to
// melt (null: not yet). Such a heap is kept while its window is away, also with no snow left on it.
// `bottom` is whether any may lie on the floor, which is the bottom of the screen or its taskbar (setBottom), `beneath` that some was laid there in front of windows, too, which catch what falls (snowMore): it lies as if under the open sky then, and `sinks` that what lies there is on its way out since it may not. `swells` is whether there is too much on any edge just now, which goes again in a moment (swellSinks).
// `usual` is how high what falls by itself can get there, `most` how high anything can now: the same, until somebody asked for more (snowMore), then higher, as long as any of it lies there; `asked`: how much that was by now, in units on each bare column. `max`: so high is its picture, which gets higher only when the snow does. `room` and `below` are what
// `cap` and `limit` would be if it could get as high as it ever can. `swell` is how much of what lies on a column goes again in a moment, and `swells` whether any does: { owed, got, waits, n }, the units that have still to go over an end, when it last snowed on them, how long the next lump of
// them waits, and how many there were (swellSinks).
// `lends`, `lent` and `carried`: snow that lies there only for a while (lent.js).
// `drawn` is how many pictures of heaps the drawer has made, `told` where the last flakes came down, for the lots to come.
// `beyond` is `sides` in full: how far it is from either end of the edge to the window's side; `leans` whether another window stands in front right beside that end, so high that snow leans on it. `loose` is set when somebody put snow on it, until all of it lies
// still: only such a heap can have too much of it at an end, which slides off there then (`slides`). How high it can lie there says `slopes`, and what went over an end waits in `falls` until somebody asks for it (goneOver): lumps as below, each with
// `off`, the owner of the edge it came off, and `from`, where on that it began to slide. `free` are the ends it is known to have, `newAt` since when the window stands as it does with a new one where snow was cut off. All of that: ends.js.
//
// sync() returns what falls in this step, for whoever draws that: a list, mostly the same empty one, of lumps { x, y, units, lent, got, to, toY }.
//   x, y   where it starts, in page pixels: the middle of a column that showed, at the height of the edge it lay on
//   units  how much snow it is, in columns times units, and `lent` how much of that was only lent to where it fell off: that is gone where it comes down
//   got    when it last snowed on it (wall clock)
//   to     the owner of the heap it comes down on, and toY that edge's height; null and H when there is nothing below
//   spare  true for one of what there was too much of (snowMore): it bursts where it comes down and leaves nothing, for how much lies there after so many helpings is the same on every page, whoever saw them come
// A lump that has come down to toY is handed to land(), which leaves some of it there, and is gone.
import { clamp, hash, lerp } from '../core.js';
import { nextSnow, snowsUntil, beganAt, strengthAt } from './showers.js';
import { fill, hold, holdsMore, liesOn, moreOn, raise, roomOn, runAt, shape, slump, unlikeness } from './hills.js';
import { findsEnds, freesEnds, loosens, slip, slopesOf, throwsOver } from './ends.js';

const FLOOR = 'floor', NOTHING = Object.freeze([]), NONE = Object.freeze([0, 0]);
const TINY = 1e-6;                                       // (sums of fractions of a pixel aren't exact)

export function createField(kind, S, W, H, wall) {
  const cols = Math.ceil(W / S), room = Math.ceil(lotsOf(kind, S, W) / 2) + 8;            // (what comes down within half a second: older than that it's no longer where one saw it land)
  return { kind, S, W, H, at: wall, fell: 0, heaps: new Map(), away: new Map(), edges: [],
    landY: new Float64Array(cols).fill(H), landOwner: new Array(cols).fill(null), veil: new Uint8Array(cols), open: true, full: NOTHING, fronts: NOTHING, overFull: false, bottom: false, beneath: false, sinks: false, swells: false, lends: [],
    seen: null, mark: -1, due: Infinity, drawn: 0,                                         // (sync's: the list of windows it saw last, a number made from the world, when something is due)
    slopes: slopesOf(kind), falls: [],                                                     // (how steep it can be at the end of an edge, and what went over one: ends.js)
    told: { heaps: new Array(room).fill(null), spots: new Int32Array(room), from: 0, n: 0 } };
}

const seedOf = owner => { let n = 7; for (let i = 0; i < owner.length; i++) n = (Math.imul(n, 31) + owner.charCodeAt(i)) | 0; return Math.abs(n); };
const row = () => new Float64Array(0);
function createHeap({ S, kind: { heights } }, top) {
  const { owner, x1, y } = top, usual = owner === FLOOR ? heights.floor : heights.window, heap = { owner, seed: seedOf(owner), usual, most: usual, max: usual, asked: 0,
    y, from: top.from, to: top.to, x0: x1, n: 0, first: 0, pieces: NOTHING, h: row(), cap: row(), got: row(), show: new Uint8Array(0), limit: new Uint8Array(0), veiled: new Uint8Array(0), trod: row(), feet: row(), line: row(), room: new Uint8Array(0), below: new Uint8Array(0), swell: row(), lent: row(), carried: 0,
    runs: [], held: true, hills: [], fall: null, busy: false, restX: top.from, restY: y, wide: top.to - top.from, movedAt: null, shaken: false, shedding: false, whole: null, goneAt: null, strip: null, dirty: true, waits: false, calm: false, stands: null, leans: NONE, beyond: NONE, loose: false, slides: null, swells: null, free: null, newAt: null };
  place(heap, top, S, 0);
  return heap;
}

// A soft wave from 0 to 1 through numbers that only depend on the place.
export function wave(seed, at, which) {
  const i = Math.floor(at), t = at - i, soft = t * t * (3 - 2 * t);
  return hash(seed, i, which) * (1 - soft) + hash(seed, i + 1, which) * soft;
}
// ---------- growing and melting ----------
// Brings the snow from field.at up to `wall`, shower by shower: one call over a gap gives what many small ones give. As
// often as somebody wants to see it change; and once before the choice changes, so that what fell until then counts as it was.
// (`times`: how many times the units each lot brings.)
export function advance(field, wall, often, started, times = 1, ended = 0) {
  if (wall < field.at) {                                 // the clock was set back: no time went by, and nothing fell later than now
    for (const heaps of [field.heaps, field.away]) for (const { got } of heaps.values()) for (let c = 0; c < got.length; c++) got[c] = Math.min(got[c], wall);
    field.fell = Math.min(field.fell, wall);
  }
  if (field.sinks) sink(field, wall - field.at);
  let t = field.at;
  const { replay: back, lies } = field.kind.melting, replay = wall - back;
  if (t < replay) {
    if (snowsUntil(t, often, started, ended) >= replay) { freshens(field, replay); field.fell = replay; }      // (it has snowed all that time: nothing of what it fell on is any older)
    melt(field, t, replay); settles(field, t, replay); t = replay;
  }
  while (t < wall) {
    const wet = Math.min(wall, snowsUntil(t, often, started, ended)), next = wet > t ? Math.min(wet, t + field.kind.hills.pieces) : Math.min(nextSnow(t, wall, often, started, ended), t < field.fell + lies ? field.fell + lies : wall);      // (until it melts it settles)
    if (wet > t) grow(field, t, next, often, started, null, times, ended); else { forget(field); melt(field, t, next); }
    settles(field, t, next); t = next;
  }
  field.at = wall;
}
// From now on no less lies on any edge than on the same one of `other`, a field of the same size: what is missing comes where its own hills lack the most.
export function atLeast(field, other) {
  const all = heap => liesOn(heap, { from: 0, to: heap.n });
  field.beneath ||= other.beneath;
  for (const heap of field.heaps.values()) {
    if (heap.shedding) continue;
    const its = other.heaps.get(heap.owner);
    if (heap.goneAt == null) { shape(field, heap, skyOver(field, heap)); if (its?.asked > heap.asked) getsHigher(field, heap, its.asked); }      // (to where snow comes down now, whatever the windows did since it last snowed)
    const missing = its && heap.goneAt == null ? all(its) - all(heap) : 0;
    if (!(missing > 0)) continue;
    // (Where nothing lies, or its hills can't hold that much, it takes the other's.)
    if (heap.fall !== its.fall && (!heap.h.some(Boolean) || heap.runs.reduce((sum, run) => sum + roomOn(heap, run), 0) < all(its))) {
      const aside = heap.first - its.first + Math.round((its.x0 - heap.x0) / field.S);
      Object.assign(heap, { seed: its.seed, fall: its.fall, runs: [], hills: its.hills.map(hill => ({ ...hill, at: hill.at + aside })) });
      shape(field, heap, skyOver(field, heap));
    }
    fill(heap, missing, (c, units) => {
      if (!heap.h[c]) heap.got[c] = Math.min(other.fell, field.at);
      setHeight(heap, c, heap.h[c] + units, heap.trod[c], true);
    });
  }
}
// So long all of it moves on toward its hills. (A heap whose snow is on its way there is looked at more often: `busy`.)
function settles(field, from, to) {
  const { lies } = field.kind.melting, thaws = got => got + lies < to;
  field.swells = false;
  for (const heap of field.heaps.values()) if (heap.goneAt == null && !heap.shedding) {
    if (heap.swells) { swellSinks(field, heap, to - from); field.swells ||= heap.swells !== null; }
    heap.busy = slump(field, heap, from, to, (c, units, trod, calm) => setHeight(heap, c, units, trod, calm), thaws);
    if (heap.max > heap.usual) fitsPicture(heap);
    if (!heap.loose) continue;
    slidesOff(field, heap, to - from);
    heap.loose = heap.busy || heap.slides !== null;          // (once it lies still nothing slides there until somebody puts more on it)
  }
}
const slidesOff = (field, heap, ms) => slip(field, heap, ms, (c, units) => goesDown(heap, c, units), (c, units, got) => comesBack(field, heap, c, units, got));
// (It lies there for good, as the rest does, and a print stays what it is.)
function comesBack(field, heap, c, units, got) {
  const { h, trod, cap, line } = heap, stays = Math.min(units, cap[c] - h[c] - trod[c]);
  if (!(stays > 0)) return 0;
  if (!h[c]) heap.got[c] = Math.min(got, field.at);
  setHeight(heap, c, h[c] + stays, trod[c]);
  line[c] += stays;
  return stays;
}
// More was asked for than there is room for (snowMore): that goes again, wherever it came to lie, so that what stays is as high as if it had never been there. Some of it slides over the ends of the edge, in lumps, as many on the whole page whatever is on that; where the edge has none it
// only sinks.
function swellSinks(field, heap, ms) {
  const { swell, swells, h, trod, got, n } = heap, { sinks: soon, every } = field.kind.more, goes = 1 - Math.exp(-ms / soon);
  let left = 0;
  for (let c = 0; c < n; c++) if (swell[c]) {
    const lies = h[c] + trod[c], its = Math.min(swell[c], lies), less = its > 0.02 ? its * goes : its;
    swell[c] = its - less; left += swell[c];
    if (!(less > 0)) continue;
    swells.owed += less; swells.got = Math.max(swells.got, got[c]);
    goesDown(heap, c, lies - less, true);
  }
  swells.waits -= ms;
  if (swells.waits <= 0 && throwsOver(field, heap)) { let all = 0; for (const one of field.heaps.values()) if (one.swells) all++; swells.waits = every * all; }
  if (!(left > 0)) heap.swells = null;
}
// Whether some of it still is.
export function moves({ heaps }) { for (const { busy } of heaps.values()) if (busy) return true; return false; }

const eighths = units => Math.floor(8 * units + TINY);         // (what is as high as it can get is so but for the last digit)
const isSeen = units => units > 0.01;                          // (less than that is nowhere to be seen, and a trace of what settles creeps on over bare columns for long)
// (`calm`: nobody did that, it only lands, settles or melts.)
export function setHeight(heap, c, units, trod = heap.trod[c], calm = false) {
  if (!units) trod = 0;
  const { h, trod: pressed, show } = heap, was = h[c] + pressed[c], is = units + trod;
  if ((!heap.dirty || (heap.waits && heap.calm && !calm)) && show[c] && (eighths(is) !== eighths(was) || isSeen(is) !== isSeen(was) || Math.round(trod * 8) !== Math.round(pressed[c] * 8))) { heap.dirty = heap.waits = true; heap.calm = calm; }   // (half a pixel of the page, or less; the last bit of it, too)
  if (is > heap.max + TINY && heap.max < heap.most) { heap.max = highEnough(heap, is); redraw(heap); }
  h[c] = units; pressed[c] = trod;
  if (heap.lent[c] > is) heap.lent[c] = is;
}
// How high a picture has to be for so much snow: as high as snow gets that falls by itself, and where more was asked for a few units more at a time.
const STEP = 3, highEnough = ({ usual, most }, units) => Math.max(usual, Math.min(most, usual + STEP * Math.ceil((units - usual) / STEP - TINY)));
function fitsPicture(heap) {
  let highest = 0;
  for (let c = 0; c < heap.n; c++) highest = Math.max(highest, heap.h[c] + heap.trod[c]);
  const max = highEnough(heap, Math.min(highest + 1, heap.max));      // (not down and up again for a little of it)
  if (max < heap.max) { heap.max = max; redraw(heap); }
}
// It is only `units` high now, without its prints: they are flat before any of the rest goes.
export function goesDown(heap, c, units, calm = false) { const h = Math.min(heap.h[c], units); setHeight(heap, c, h, units - h, calm); }
// What is left after a window or a switch took from all of it lies as it is: until it snows it goes nowhere from there (hold in hills.js).
function staysSo({ n, h, trod, lent, line }) { for (let c = 0; c < n; c++) line[c] = h[c] + trod[c] - lent[c]; }
// Its picture is wrong as it is: it can't wait.
function redraw(heap) { heap.dirty = true; heap.waits = false; }

// It snows from `from` to `to`: what lies there is fresh again, on every column that shows and on all of the floor, and the lots of that time come down. Each has its
// moment, so that the same ones fall however often this is called for a stretch of time. (`often`, `started`: which showers there are; without those it has snowed for ever. `only`: just those that
// come down on that owner's edge, on top of all there are anyway: nothing changes anywhere else. `times`: so many times the units in each.)
export function grow(field, from, to, often = null, started = 0, only = null, times = 1, ended = 0) {
  if (to <= from) return;
  const { kind, S, W } = field, told = only === null ? field.told : NO_WORD, { landing: { more } } = kind, exact = lotsOf(kind, S, W), n = Math.ceil(exact), heavy = Math.ceil(exact * more), units = kind.landing.units * times * exact / n;
  const since = often === null ? null : beganAt(from, often, started, ended), whole = since === null || since === started;
  if (only === null) { again(field, from); field.fell = to; }
  snows(field, since);
  if (field.open) for (let second = Math.floor(from / 1000); second * 1000 < to; second++) {
    const strength = often === null ? 0 : strengthAt(second * 1000, often, started, ended), all = n + (strength > 0 ? heavy : 0);
    for (let i = 0; i < n; i++) {
      const at = (second + (i + hash(second, i, 40)) / n) * 1000;
      if (at < from || at >= to) continue;
      lot(field, told, second, i, at, units, since, whole, only);
      // (Of a big snowfall there are more, spread among the others.)
      if (all > n) for (let k = Math.floor(i * heavy / n); k < Math.floor((i + 1) * heavy / n); k++) if (hash(second, k, 41) < strength) lot(field, told, second, n + k, at, units, since, whole, only);
    }
  }
  if (only === null) freshens(field, to);
}
// It has snowed until then, on every column that shows and on all of the floor.
function freshens(field, to) {
  for (const { owner, goneAt, shedding, n, got, show } of field.heaps.values()) if (goneAt == null && !shedding) for (let c = 0; c < n; c++) if (show[c] || owner === FLOOR) got[c] = to;
}
const NO_WORD = Object.freeze({ n: 0 });
// It begins to snow again at `from`: on whatever lies there by now, also where no window changed and some of it melted.
function again(field, from) { if (field.fell && field.fell < from) for (const heap of field.heaps.values()) heap.held = true; }
// It snows, in a snowfall that began at `since`: each edge has the runs and the hills for that, and what lay there stays as high as it was (hills.js, stays).
function snows(field, since) {
  for (const heap of field.heaps.values()) if (heap.held && heap.goneAt == null) shape(field, heap, skyOver(field, heap));      // (it begins to, or the windows changed since it last snowed)
  for (const heap of field.heaps.values()) if (heap.fall !== since && heap.goneAt == null && !heap.h.some((units, c) => units + heap.trod[c] > heap.lent[c] + TINY)) begins(field, heap, since);
}
// As much more as falls within `ms` of an ordinary snowfall, on every window's edge, or (`bottom`) at the bottom of the screen: there on all of it that shows, though windows catch what falls. Nothing falls for it, no lot and no flake: it lies where the hills
// of each edge lack it the most, so that no column sinks. The nearer an edge is to holding as much as it can, the less of it stays, as of what falls; but with each time this can be more (getsHigher), and what lies there gets more by the same share. So it makes no difference in how many goes it comes, nor how much falls before
// it or after it: a page that hears of all of it at the end has the same snow. `since`: when that snowfall began,
// `got`: when it snowed on what lies there first by this. `seen`: somebody sees it come. Then what there is no room for lies there for a moment, too, before it goes again (swellSinks).
export function snowMore(field, ms, bottom, since, got, seen = false) {
  const { kind: { landing: { lots, units }, flakes: { thin }, more: { from } }, heaps } = field, each = lots * units * (1 + thin) / 2 * ms / 1000, floor = heaps.get(FLOOR);      // (each: on a bare column under the sky; how thick it comes down is between `thin` and 1)
  if (!(ms > 0)) return;
  // (On a page that slept until now that snowfall begins with this: what falls in it comes after.)
  if (field.fell < since) { again(field, since); field.fell = since; }
  if (bottom && !field.beneath && floor) { field.beneath = true; if (!floor.held) shape(field, floor, skyOver(field, floor)); }
  snows(field, since);
  for (const heap of heaps.values()) {
    if (heap.goneAt != null || heap.shedding || (heap === floor) !== bottom) continue;
    const were = heap.runs.map(run => run.more);
    getsHigher(field, heap, heap.asked + each);
    // (Into the prints first, as what falls.)
    const lays = (c, more) => { const { h, trod } = heap, print = Math.min(trod[c], more); if (!h[c]) heap.got[c] = got; setHeight(heap, c, h[c] + more + print, trod[c] - print, true); };
    for (const [i, run] of heap.runs.entries()) {
      let swell = 0;
      for (let c = run.from; c < run.to; c++) swell += heap.swell[c];
      const { full, more, tops, stays, wide } = run, brings = each * wide, lies = liesOn(heap, run) - swell, holds = more * full, comes = Math.max(0, holds - (holds - lies * more / were[i]) * Math.exp(-brings / full) - lies);
      if (comes > 0) raise(heap, run, comes, lays);
      // (Where something above leaves its hills no room to get higher nothing swells, either.)
      if (!seen || !(tops > stays)) continue;
      const room = (tops - stays) * clamp(((lies + comes) / stays - from) / (1 - from), 0, 1), goes = Math.max(0, room - swell) * (1 - Math.exp(-(brings - comes) / room));
      if (!(goes > 0)) continue;
      heap.swells ??= { owed: 0, got: 0, waits: 0, n: 0 }; field.swells = true;
      raise(heap, run, goes, (c, more) => { lays(c, more); heap.swell[c] += more; });
    }
  }
}
// So much was asked for on this edge by now (heap.asked): the more, the more its hills hold.
function getsHigher(field, heap, asked) {
  const highest = highestOf(field.kind, heap);
  heap.asked = asked;
  if (heap.most !== highest) { heap.most = highest; holdsMost(heap, field); for (const run of heap.runs) holdsMore(field.kind, heap, run); }
  for (const run of heap.runs) run.more = moreOn(field.kind, heap, run);
}
const highestOf = ({ more: { high } }, { usual }) => Math.max(usual, Math.min(255, Math.floor(usual * high)));
function holdsMost({ owner, n, most, cap, limit, room, below }, { bottom }) { if (owner !== FLOOR || bottom) for (let c = 0; c < n; c++) { cap[c] = Math.min(most, room[c]); limit[c] = Math.min(most, below[c]); } }
// Another snowfall, and nothing lies there any more: other hills, and of a few that there could be some that aren't like those of another edge.
function begins(field, heap, since) {
  const { tries, unlike } = field.kind.hills, second = Math.floor((since ?? 0) / 1000), grows = seed => { Object.assign(heap, { seed, runs: [], hills: [] }); shape(field, heap, sky); }, sky = skyOver(field, heap), own = seedOf(heap.owner), others = [...field.heaps.values()].filter(one => one !== heap && one.fall === since && one.runs.length);
  let best = null;
  if (heap.asked) { heap.asked = 0; heap.most = heap.usual; holdsMost(heap, field); heap.swell.fill(0); heap.swells = null; }      // (nobody has asked for more in this one yet)
  for (let i = 0; i < tries && !(best?.apart >= unlike); i++) {
    const seed = Math.floor(hash(own + i, second, 58) * 1e9);
    grows(seed);
    const apart = others.reduce((least, one) => Math.min(least, unlikeness(heap, one)), 1);
    if (!best || apart > best.apart) best = { seed, apart };
  }
  if (heap.seed !== best.seed) grows(best.seed);
  heap.fall = since;
}
// Whether it snows on a column of it: no edge above that one catches it. (What is beside the page is as if it went on.)
const skyOver = ({ S, landOwner }, { owner, x0 }) => c => { const k = Math.floor((x0 + (c + 0.5) * S) / S); return k < 0 || k >= landOwner.length || landOwner[k] === owner; };
// How many lots come down on a page in a second.
export const lotsOf = ({ landing: { lots } }, S, W) => lots * W / S;

// One lot: where the oldest word from a flake says, else straight down on a column of its own, if it was thick enough there when a flake that comes down now was at the top, and if one could
// have been there since it began to snow.
function lot(field, told, second, i, at, units, since, whole, only) {
  let heap = null, c = 0;
  if (told.n) {
    heap = told.heaps[told.from];
    if (heap) c = told.spots[told.from] - heap.first;
    told.heaps[told.from] = null; told.from = (told.from + 1) % told.heaps.length; told.n--;
  } else {
    const { kind, S, landY, landOwner } = field, k = Math.floor(hash(second, i, 42) * landY.length), owner = landOwner[k];
    if (owner === null || hash(second, i, 43) >= thickAt(kind, k, at - landY[k] / S / kind.landing.typical * 1000) || (!whole && at < since + landY[k] / S / kind.landing.fastest * 1000)) return;
    heap = field.heaps.get(owner); c = Math.floor(((k + 0.5) * S - heap.x0) / S);
  }
  if (only !== null && heap?.owner !== only) return;
  if (heap && heap.goneAt == null && field.heaps.get(heap.owner) === heap && c >= 0 && c < heap.n && heap.show[c] && heap.limit[c]) leave(field, heap, c, units, at, hash(second, i, 44));
}
// It lies there, softly spread over the columns around, and settles with the rest (hills.js). The nearer an edge is to holding as much as it can, the less of it stays.
//
// On the floor there is bare ground between the hills: what comes down there is blown on to the nearest of them, and a little way into it.
function leave(field, heap, c, units, at, which) {
  if (heap.shedding) return;
  const { landing: { wide, ground }, hills: { layer: { deep } } } = field.kind, run = runAt(heap, c);
  // (Blown in further under what is above it than any snow comes down: a thin layer at most.)
  if (!run) { for (let i = 0, k = c - (wide >> 1); i < wide; i++, k++) if (k >= 0 && k < heap.n && heap.show[k] && heap.limit[k]) heapUp(field, heap, k, units * shareOf(i, wide) * Math.max(0, 1 - heap.h[k] / deep), at); return; }
  if (heap.owner === FLOOR) {
    const { from, goal, high } = run, on = k => k >= 0 && k < run.n && goal[k] > ground.bare * high;
    if (!on(c - from)) {
      let far = 1;
      while (far < run.n && !on(c - from - far) && !on(c - from + far)) far++;
      if (far === run.n) return;
      const to = on(c - from - far) ? -1 : 1;
      c += to * far;
      for (let k = Math.floor(which * ground.blown); k > 0 && on(c - from + to); k--) c += to;
    }
  }
  const stays = units * Math.max(0, run.more - run.units / run.full);
  for (let i = 0, k = c - (wide >> 1); i < wide; i++, k++) if (k >= run.from && k < run.to) run.units += heapUp(field, heap, k, stays * shareOf(i, wide), at, true);
}

// How thick it comes down on a column of the page at a time: from `thin` to 1. Large clouds of it that pass slowly, and small ones in them. It is what takes the windows out of step.
export function thickAt({ flakes: { cloud, lasts, thin } }, column, at) {
  const place = column / cloud, time = at / lasts;
  return thin + (1 - thin) * clamp(0.5 + 1.5 * (cloudy(place, time, 31) - 0.5) + 0.6 * (cloudy(4 * place, 4 * time, 32) - 0.5), 0, 1);
}
function cloudy(place, time, which) {
  const row = Math.floor(time), t = time - row, soft = t * t * (3 - 2 * t);
  return wave(row, place, which) * (1 - soft) + wave(row + 1, place, which) * soft;
}

// A flake has ended its way at x on that heap (null: where nothing can lie): the lots hear of it, the oldest word first. Told more than they need, they forget the oldest.
export function tell({ told, S }, heap, x) {
  if (heap?.shedding) heap = null;
  const { heaps, spots } = told;
  if (told.n === heaps.length) { told.from = (told.from + 1) % heaps.length; told.n--; }
  const k = (told.from + told.n++) % heaps.length;
  heaps[k] = heap; spots[k] = heap ? Math.floor((x - heap.x0) / S) + heap.first : 0;
}
// What the flakes told is out of date.
export function forget({ told }) { told.heaps.fill(null); told.n = 0; }

// It is dry from `from` to `to`: each column melts for the part of that time in which its snow has lain long enough. Where it was trodden down it gets no
// lower before the snow beside it is as low: a print fades, and is gone when that is.
export function melt(field, from, to) {
  for (const heap of field.heaps.values()) thaw(field, heap, from, to);
  for (const heap of field.away.values()) if (!thaw(field, heap, from, to) && !heap.stands) field.away.delete(heap.owner);
}
// (Whether any is left.)
function thaw({ kind: { melting: { lies, melts } } }, heap, from, to) {
  const { n, h, trod, got, first, stands } = heap;
  let left = false;
  for (const one of stands ?? []) if (one.thaws === null) {
    let begins = Infinity;
    for (let c = Math.max(0, one.from - first); c <= Math.min(n - 1, one.to - first); c++) if (h[c]) begins = Math.min(begins, Math.max(from, got[c] + lies));
    if (begins < to) one.thaws = begins;
  }
  for (let c = 0; c < n; c++) {
    if (!h[c]) continue;
    const since = Math.max(from, got[c] + lies);
    if (to > since) {
      goesDown(heap, c, to >= got[c] + lies + melts ? 0 : Math.max(0, h[c] + trod[c] - (to - since) * heap.most / melts), true);
    }
    left ||= h[c] > 0;
  }
  return left;
}

// It was switched off: up to `wall` all of it melts quickly, wherever it lies and however fresh it is. Whether any is left.
export function clear(field, wall) {
  const { heaps, away, kind: { clearing } } = field, ms = Math.max(0, wall - field.at);
  let left = false;
  for (const heap of heaps.values()) left = lower(field, heap, ms * heap.most / clearing.heaps) || left;
  for (const heap of away.values()) if (lower(field, heap, ms * heap.most / clearing.heaps)) left = true; else if (!heap.stands) away.delete(heap.owner);
  if (field.sinks) sink(field, 0);                         // (what sinks at the bottom went with it)
  field.at = wall; field.swells = false;
  forget(field);
  return left;
}
function lower(field, heap, units, stays = () => false) {
  let left = false;
  hold(field, heap);
  heap.slides = heap.swells = heap.newAt = null; heap.swell.fill(0);      // (what slides or sinks goes with the rest)
  for (let c = 0; c < heap.n; c++) if (heap.h[c] && !stays(c)) { goesDown(heap, c, Math.max(0, heap.h[c] + heap.trod[c] - units)); left ||= heap.h[c] > 0; }
  staysSo(heap);
  return left;
}

// Whether snow may lie on the floor. When it may no longer, what lies there is gone as quickly as when the weather is switched off, and nothing comes on top. (Brought up to now before, and looked
// at again with the next step.)
export function setBottom(field, on) {
  const floor = field.heaps.get(FLOOR);
  if (field.bottom === on) return;
  Object.assign(field, { bottom: on, sinks: !on && !!floor && floor.h.some(units => units > 0) });
  looksAgain(field);
}
// The next step looks at all the windows again, as if they had changed.
export function looksAgain(field) { field.seen = null; field.mark = -1; }
function sink(field, ms) {
  const floor = field.heaps.get(FLOOR);
  if (floor && lower(field, floor, Math.max(0, ms) * floor.most / field.kind.clearing.heaps, c => lends(field, floor, c))) return;
  field.sinks = false; looksAgain(field);                  // (from now on nothing is drawn there)
}

// Whether it also snows in front of a window that covers the whole page. (What that changes is seen with the next step.)
export function setOverFull(field, on) { if (field.overFull !== on) { field.overFull = on; looksAgain(field); } }

// Whether any may lie on that edge: not at the bottom of the screen with that switched off, unless some is lent to it.
export const mayLieOn = ({ bottom, lends: all }, { owner }) => owner !== FLOOR || bottom || all.some(one => one.owner === FLOOR && !one.over);
// Whether some is lent to that column (lent.js), or was and sinks away again. (`on`: only the first.)
export const lends = ({ lends: all }, { owner, first }, c, on = false) => { for (const one of all) if (one.owner === owner && first + c >= one.from && first + c < one.to && !(on && one.over)) return true; return false; };

// ---------- the windows ----------
// Once per step, after the world was read. `world` is engine/world.js, `now` the runtime's clock; `gap` says that the last step is
// a while ago (the computer slept, everything was paused): then nobody knows how things went, and nothing is shaken off or falls.
export function sync(field, world, now, gap = false) {
  const { heaps, kind: { windows, slips } } = field;
  let changed = null;
  if (gap || world.windowList() !== field.seen) {        // (the desktop makes a new list when something changed, the preview every time)
    const here = world.surfacesNow(), mark = markOf(world, here);
    if (gap || mark !== field.mark) changed = here;
    field.seen = world.windowList(); field.mark = mark;
  }
  if (!changed && now < field.due) return NOTHING;

  for (const heap of heaps.values()) if (now >= settlesAt(heap, windows, slips)) {
    const { whole } = heap;
    settle(heap);
    if (whole && heap.goneAt == null) findsEnds(field, heap, now, true);      // (back, it has its size only now)
  }
  const fell = changed ? follow(field, world, changed, now, gap) : [];
  for (const heap of heaps.values()) if (heap.goneAt != null && now - heap.goneAt >= windows.hangs) {
    heaps.delete(heap.owner);
    fell.push(...aim(field, lumpsOff(field, heap, 1), heap.owner));
  }
  field.due = Infinity;
  for (const heap of heaps.values()) {
    if (heap.goneAt != null) field.due = Math.min(field.due, heap.goneAt + windows.hangs);
    else if (heap.newAt !== null && !heap.whole) { if (now >= heap.newAt + slips.still) freesEnds(field, heap); else field.due = Math.min(field.due, heap.newAt + slips.still); }
    field.due = Math.min(field.due, settlesAt(heap, windows, slips));
  }
  return fell.length ? fell : NOTHING;
}

// Whether snow that can be seen hangs in the air, its window gone: until it falls, frames are needed. (Not for a window that had none, or
// all of it behind another one: there is nothing to see.)
export function hangs({ heaps, due }) {
  if (due === Infinity) return false;
  for (const { goneAt, n, h, show } of heaps.values()) if (goneAt != null) for (let c = 0; c < n; c++) if (h[c] && show[c]) return true;
  return false;
}

// One number from everything about the world that matters to the snow: the windows in their order, the edges that may be a window's top,
// the floor and where the screen begins.
const mix = (mark, value) => hash(mark * 4294967296, value * 64, 0);      // (64ths of a pixel)
const mixId = (mark, id) => { for (let i = 0; i < id.length; i++) mark = mix(mark, id.charCodeAt(i)); return mix(mark, id.length); };
const mayBeTop = surface => surface.kind === 'edge' && !surface.app;      // (a spot inside an app, on an icon or a taskbar says whose it is)
function markOf(world, { surfaces, floor: { x1, x2, y } }) {
  let mark = mix(0, world.ceiling() ?? 0);
  for (const w of world.windowList()) {
    mark = mix(mixId(mark, w.id), w.z);
    for (const { l, t, r, b } of w.ahead ? [w, w.ahead] : [w]) mark = mix(mix(mix(mix(mark, l), t), r), b);
  }
  for (const one of surfaces) if (mayBeTop(one)) mark = mix(mix(mix(mix(mix(mix(mixId(mark, one.ownerId), one.x1), one.x2), one.y), one.room ?? -1), one.from ?? one.x1), one.to ?? one.x2);
  mark = mix(mix(mix(mark, x1), x2), y);
  for (const [a, b] of world.floorRest() ?? NOTHING) mark = mix(mix(mark, a), b);
  return mark;
}

// The windows' top edges: owner -> { owner, ledge (its surface), y, from, to, x1, x2, pieces }. An edge is its window's top when it lies as high as the window
// begins (a search box or a toolbar lies lower); beside a camera notch it comes in pieces, which make one row of columns. `from` and `to` are where
// the whole edge begins and ends, also beside the page (world.js), and by those its snow goes along.
function topsOf(field, world, surfaces) {
  const tops = new Map(), sky = world.ceiling() ?? 0;
  for (const ledge of surfaces) {
    const { ownerId: owner, x1, x2, y, room } = ledge, win = mayBeTop(ledge) && world.windowList().find(w => w.id === owner);
    if (!win || win.t !== y || win.r <= win.l || win.b <= win.t) continue;
    const piece = { x1, x2, room: Math.min(y - sky, room ?? Infinity) };
    const to = ledge.to ?? x2, top = tops.get(owner);          // (where the whole edge ends: its last piece knows)
    if (top) { top.pieces.push(piece); top.to = Math.max(top.to, to); }
    else tops.set(owner, { owner, ledge, y, from: ledge.from ?? x1, to, pieces: [piece], win });
  }
  for (const top of tops.values()) {
    top.pieces.sort((a, b) => a.x1 - b.x1);
    top.x1 = top.pieces[0].x1; top.x2 = top.pieces.at(-1).x2;
    top.beyond = [Math.max(0, top.x1 - top.win.l), Math.max(0, top.win.r - top.x2)];
    top.sides = top.beyond.map(px => Math.min(px, 2 * field.S));
  }
  return tops;
}
// The floor counts its columns from the page's left edge, so its snow stays where it is when the floor gets narrower, and goes along up and down.
function floorOf(field, world, { x1, x2, y }) {
  const room = y - (world.ceiling() ?? 0), W = field.landY.length * field.S;
  const pieces = (world.floorRest() ?? [[x1, x2]]).map(([a, b]) => ({ x1: Math.max(a, x1), x2: Math.min(b, x2), room })).filter(piece => piece.x2 > piece.x1);
  return { owner: FLOOR, ledge: world.FLOOR, y, from: 0, to: W, x1: 0, x2: W, pieces };
}

// The world is another one than at the last step. The page never learns why a window isn't there any more, so how many are gone
// at once decides: a single one was closed (or minimized), several mean another Space or everything put away. And with one that comes and covers the whole
// page the others went behind it or gave way to it: nobody closed them, and there is nothing to see of what would fall. Returns what falls.
function follow(field, world, { surfaces, floor: ground }, now, gap) {
  const { heaps, away, S, kind: { windows } } = field, tops = topsOf(field, world, surfaces), floor = floorOf(field, world, ground);
  const stayed = [], gone = [], hanging = [], back = [], went = new Set(), snows = field.fell === field.at;      // (it does until now)
  const all = world.windowList(), full = all.filter(world.coversAll), fills = full.some(({ id }) => !field.full.includes(id)), last = field.overFull ? Math.max(...full.map(({ z }) => z)) : -Infinity;      // (last: how far in front the frontmost of those is)
  field.full = full.map(({ id }) => id);
  field.fronts = last === -Infinity ? all : all.filter(({ z }) => z > last);
  if (!snows) for (const heap of heaps.values()) hold(field, heap);
  for (const heap of heaps.values()) {
    if (heap.owner === FLOOR) continue;
    const here = tops.has(heap.owner);
    if (heap.goneAt == null) (here ? stayed : gone).push(heap);
    else if (here) back.push(heap);
    else if (gap || now - heap.goneAt < windows.hangs) hanging.push(heap);      // (else it is due to fall, whoever else is gone by now)
  }
  for (const owner of tops.keys()) if (away.has(owner)) back.push(away.get(owner));

  // Back again: with its snow, wherever the window is now. (Out of the strip at the side of the screen, macOS's Stage Manager, one comes small, and is of its size and in its place only some frames later:
  // for a moment what an edge on the way has no room for is set aside, and nothing is shaken off.)
  for (const heap of back) {
    const top = tops.get(heap.owner);
    away.delete(heap.owner); heaps.set(heap.owner, heap);
    heap.goneAt = null; redraw(heap);
    restores(heap, S); heap.whole = null;      // (gone once more on its way: what is set aside comes first)
    const whole = { ...heap, strip: null, hills: [...heap.hills], until: now + windows.back };
    place(heap, top, S, wentBy(heap, top)[0]);
    settle(heap);
    if (!gap) Object.assign(heap, { whole, movedAt: now });
  }
  // Gone: the only one's snow hangs a moment, then it falls. Several, or the last there was (but for one that comes back just now), or any as one comes that covers all: kept for when they come back.
  if (gap || fills || (gone.length && (gone.length + hanging.length > 1 || stayed.every(({ whole }) => whole)))) for (const heap of [...hanging, ...gone]) putAway(field, heap);
  else for (const heap of gone) heap.goneAt = now;

  // Still there, but moved or of another size. Several that begin to move at once are being tiled or slide with their Space: they keep their snow. So does one that begins to as another comes that covers all.
  const starts = gap ? [] : stayed.filter(heap => !heap.shaken && !heap.whole && moved(heap, tops.get(heap.owner)) && isFar(heap, tops.get(heap.owner), windows.nudge));
  for (const heap of starts) heap.shaken = true;
  const lumps = starts.length === 1 && !fills ? shakeOff(field, starts[0], windows.shaken, now) : [];
  for (const heap of stayed) {
    const top = tops.get(heap.owner), [left, right] = wentBy(heap, top), moves = moved(heap, top);
    if (left || right || top.y !== heap.y) went.add(heap);
    restores(heap, S);
    place(heap, top, S, heap.whole ? left : carried(field, heap, top));
    if (gap) { settle(heap); continue; }
    if (moves || !heap.shedding) heap.movedAt = now;
    if (!moves) heap.restX += left;
  }

  for (const top of [...tops.values(), floor]) if (!heaps.has(top.owner)) heaps.set(top.owner, createHeap(field, top));
  place(heaps.get(FLOOR), floor, S, 0);

  field.landY.fill(field.H); field.landOwner.fill(null); field.veil.fill(0);
  for (const heap of heaps.values()) if (heap.goneAt == null) survey(field, heap, heap.owner === FLOOR ? floor.ledge : tops.get(heap.owner).ledge, world);
  // Where an end of an edge is a new one now. (After a gap whatever slid there has long come down.)
  for (const heap of heaps.values()) if (heap.goneAt == null && heap.owner !== FLOOR && !heap.whole) {
    findsEnds(field, heap, now, went.has(heap));
    if (gap && heap.newAt !== null) { freesEnds(field, heap); slidesOff(field, heap, field.kind.slips.within); }
  }
  field.open = isOpen(field, world);
  if (snows) for (const heap of heaps.values()) if (heap.goneAt == null) shape(field, heap, skyOver(field, heap));
  field.edges = [...heaps.values()].filter(heap => heap.goneAt == null && heap.limit.some(Boolean) && mayLieOn(field, heap)).sort((a, b) => a.y - b.y);
  return aim(field, lumps, starts[0]?.owner);
}

// How far its left and its right end went; whether that, or its height, makes it a move; and how far sideways its snow goes along with it. Of
// another width only, its columns stay where they are on the screen, whichever ends moved, also when it was made larger or smaller by its
// upper left corner (the right end stayed, and not because the page ends there and nobody says how far it goes on). Moved and of another width at once, they count from the left:
// that is when it went up or down, or to where nothing of it was before. A window whose width isn't a whole number is a pixel wider or
// narrower with every step of a drag, since each end is rounded by itself: as long as it is about as wide as when it last stood still (`wide`),
// it only moves.
const wentBy = (heap, top) => [top.from - heap.from, top.to - heap.to];
const asWide = (heap, top, [left, right]) => Math.abs(right - left) < TINY || (Math.abs(right - left) <= 1 && Math.abs(top.to - top.from - heap.wide) <= 1);
function moved(heap, top) {
  if (top.y !== heap.y || top.x1 >= heap.pieces.at(-1).x2 || top.x2 <= heap.pieces[0].x1) return true;
  const went = wentBy(heap, top);
  return went[0] !== 0 && asWide(heap, top, went);
}
function carried({ W }, heap, top) {
  const went = wentBy(heap, top), [left, right] = went;
  return moved(heap, top) && (asWide(heap, top, went) || Math.abs(right) >= TINY || (top.x2 >= W && top.to === top.x2)) ? left : 0;
}
const isFar = (heap, top, nudge) => Math.abs(top.from - heap.restX) > nudge || Math.abs(top.y - heap.restY) > nudge;
// When it has stood still for long enough, or, just back, has had its time to get to its size.
const settlesAt = ({ whole, movedAt, shedding }, windows, slips) => whole?.until ?? (movedAt == null ? Infinity : movedAt + (shedding ? slips.still : windows.still));
// It stands still here: the next move is a new one.
function settle(heap) { heap.movedAt = heap.whole = null; heap.shaken = heap.shedding = false; heap.restX = heap.from; heap.restY = heap.y; heap.wide = heap.to - heap.from; }
function putAway(field, heap) {
  const { heaps, away, kind: { windows } } = field;
  restores(heap, field.S); hold(field, heap); heaps.delete(heap.owner);
  Object.assign(heap, { goneAt: null, whole: null, strip: null });
  away.set(heap.owner, heap);
  if (away.size > windows.away) away.delete(away.keys().next().value);
}

const ROWS = ['h', 'cap', 'got', 'show', 'limit', 'veiled', 'trod', 'feet', 'line', 'room', 'below', 'swell', 'lent'];
// A window that came back just now has all its columns again: what it has now, and what was cut off of it since then.
function restores(heap, S) {
  const { whole } = heap;
  if (!whole) return;
  const first = Math.min(heap.first, whole.first), n = Math.max(heap.first + heap.n, whole.first + whole.n) - first, left = heap.first - first, more = whole.first - first, all = n === heap.n;
  for (const key of ROWS) {
    const next = new heap[key].constructor(n);
    next.set(whole[key], more); next.set(heap[key], left);
    heap[key] = whole[key] = next;
  }
  Object.assign(whole, { n, first, runs: whole.runs.map(run => ({ ...run, from: run.from + more, to: run.to + more })) });
  if (all) return;
  const { runs, held, seed, fall } = whole;
  Object.assign(heap, { n, first, x0: heap.x0 - left * S, runs, held, seed, fall, hills: [...whole.hills] });
  redraw(heap);
}
// Puts a heap where its edge is now. Its columns go along by `dx`, then the row is cut off or gets empty columns at both ends until it
// fills the edge.
function place(heap, top, S, dx) {
  const x0 = heap.x0 + dx, more = Math.floor((x0 - top.x1) / S + TINY), start = x0 - more * S, n = Math.max(0, Math.floor((top.x2 - start) / S + TINY));
  if (more || n !== heap.n) {
    for (const key of ROWS) {
      const old = heap[key], next = new old.constructor(n);
      for (let c = Math.max(0, more); c < Math.min(n, old.length + more); c++) next[c] = old[c - more];
      heap[key] = next;
    }
    // (The runs go along, less what is cut off: such a one ends with the edge now, and by its `mark` is never taken for one of the next snow's.)
    heap.runs = heap.runs.map(run => {
      const from = run.from + more, to = run.to + more, cut = [from < 0, to > n];
      return { ...run, from: Math.max(0, from), to: Math.min(n, to), ...((cut[0] || cut[1]) && { mark: -1, over: [run.over[0] || cut[0], run.over[1] || cut[1]] }) };
    }).filter(({ from, to }) => to > from);
    redraw(heap);
  }
  Object.assign(heap, { x0: start, n, first: heap.first - more, y: top.y, from: top.from, to: top.to, pieces: top.pieces, sides: top.sides ?? NONE, beyond: top.beyond ?? NONE });
}

// Whether it could be seen to snow anywhere: on `share` of the page's columns snow comes down on a window's edge that shows, or `free` of the column has no
// window in front of it. (Not so with one window over all of it, but for `overFull`, or two side by side; a menu bar, a taskbar or a gap of a few pixels between them doesn't count.)
function isOpen({ S, W, H, landY, landOwner, fronts, kind: { open: { share, free } } }, world) {
  const sky = world.ceiling() ?? 0, windows = [...fronts].sort((a, b) => a.t - b.t), least = share * landY.length;
  let columns = 0;
  for (let k = 0; k < landY.length; k++) {
    if (landOwner[k] === null || landOwner[k] === FLOOR) {
      const x = Math.min((k + 0.5) * S, W);
      let to = sky, air = 0;
      for (const { l, t, r, b } of windows) if (x >= l && x < r) { air += Math.max(0, t - to); to = Math.max(to, b); }
      if (air + Math.max(0, H - to) < free * (H - sky)) continue;
    }
    if (++columns >= least) return true;
  }
  return false;
}

const pieceAt = (pieces, x) => { for (const piece of pieces) if (x >= piece.x1 && x < piece.x2) return piece; return null; };

// Works out again what shows of a heap, how high it may get and how much of it is drawn, and which columns of the page it is the highest on.
function survey(field, heap, ledge, world) {
  const { S, W, landY, landOwner, veil, bottom, sinks, kind: { heights } } = field, { owner, usual, most, y, x0, n, pieces, h, trod, cap, show, limit, veiled, room, below: holdsBelow } = heap, highest = highestOf(field.kind, heap);
  const all = world.windowList(), need = (heights.least + heights.air) * S, narrow = owner !== FLOOR && n < heights.narrow;
  // An edge shows where no window is in front of the rows of pixels right above and below it. (Below: one at the same height hides nothing above it.)
  // Behind one that moves nothing is drawn where it will be by the time this is on the screen, either (`ahead`, from the host). It is there still: a ball lies on it, a snowman stands on it.
  const above = y - 1, below = y + 0.5, inFront = windows => windows.filter(w => w.t <= below && w.b > above), over = inFront(all), soon = inFront(all.flatMap(w => w.ahead ?? []));
  // What stands or hangs in front of it, close above the edge: under a window only what fits there is drawn, before one that reaches down to the floor a little.
  const front = all.find(w => w.id === owner)?.z ?? -Infinity, fitsUnder = w => (owner === FLOOR ? heights.under : Math.max(1, Math.floor((y - w.b) / S - heights.air)));
  const low = all.filter(w => (owner === FLOOR ? w.t < y - heights.under * S && w.b >= y - heights.near * S : w.z > front && w.b <= y && w.b > y - (highest + heights.air) * S));
  // Whether a window stands in front right beside an end of it, so high that snow leans on that there (ends.js).
  const stands = x => over.some(w => w.z > front && w.t <= y - usual * S / 2 && x >= w.l && x < w.r);
  if (owner !== FLOOR && pieces.length) heap.leans = [stands(pieces[0].x1 - heap.beyond[0] - S), stands(pieces.at(-1).x2 + heap.beyond[1] + S)];
  let lower = false;
  for (let c = 0; c < n; c++) {
    const x = x0 + (c + 0.5) * S, k = x >= 0 && x < W ? Math.floor(x / S) : -1, piece = pieceAt(pieces, x), roomy = piece !== null && piece.room >= need;
    // (May any lie there, and may what lies there still be seen? At the bottom of the screen `room` and `below` say how much could, if any might.)
    const may = owner !== FLOOR || bottom || lends(field, heap, c, true), stays = may || sinks || lends(field, heap, c), holds = roomy && may;
    const shows = piece && world.showsAt(ledge, x, above, over) && world.showsAt(ledge, x, below, over) ? 1 : 0;
    let units = roomy && !narrow ? Math.min(highest, Math.floor(piece.room / S - heights.air)) : 0;
    room[c] = units; units = may ? Math.min(most, units) : 0;
    lower ||= units < cap[c]; cap[c] = units;                                        // (more than is drawn there: what another window leaves no room for lies there still)
    units = room[c];
    if (units) for (const w of low) if (x >= w.l && x < w.r) units = Math.min(units, fitsUnder(w));
    holdsBelow[c] = units; units = stays ? Math.min(most, units) : 0;
    const hidden = soon.length && !(world.showsAt(ledge, x, above, soon) && world.showsAt(ledge, x, below, soon)) ? 1 : 0;
    if (shows !== show[c] || units !== limit[c] || hidden !== veiled[c]) { show[c] = shows; limit[c] = units; veiled[c] = hidden; redraw(heap); }
    if (k < 0) continue;
    if (holds && shows && (y < landY[k] || (y === field.H && landOwner[k] === null))) { landY[k] = y; landOwner[k] = owner; }   // (the floor can be the very edge)
    if (piece && !roomy && owner !== FLOOR && world.showsAt(ledge, x, y + 1, all)) veil[k] = 1;
  }
  if (owner === FLOOR && !bottom) return;                  // (what lies there sinks: advance, and lent.js)
  if (lower) for (let c = 0; c < n; c++) { if (h[c] + trod[c] > cap[c]) goesDown(heap, c, cap[c]); heap.line[c] = Math.min(heap.line[c], cap[c]); }
}

// ---------- what falls ----------
// `share` of each column's snow comes off, and all of one that would keep too little: what showed as lumps, what was covered is simply gone. (What is too little for a lump of its own falls with the next one.)
function lumpsOff({ S, H, kind: { lumps: { most, wide }, windows: { least, remainder } } }, heap, share, shaking = false) {
  const { n, h, got, show, x0, y } = heap, step = Math.max(wide, Math.ceil(n / most)), lumps = [], shows = x => show[Math.floor((x - x0) / S)] !== 0;
  const keeps = c => h[c] * (1 - share) < (shaking ? remainder : least) ? 0 : h[c] * (1 - share);
  let units = 0, lent = 0;
  // (With all of it goes what was sliding over an end just then.)
  if (share === 1 && heap.slides) { for (const { owed } of heap.slides) units += owed; heap.slides = null; }
  heap.swells = null; heap.swell.fill(0);
  for (let from = 0; from < n; from += step) {
    let last = 0, tallest = -1;
    for (let c = from; c < Math.min(n, from + step); c++) if (show[c] && h[c]) {
      const goes = h[c] - keeps(c);
      units += goes; lent += goes * heap.lent[c] / (h[c] + heap.trod[c]); last = Math.max(last, got[c]);
      if (tallest < 0 || h[c] > h[tallest]) tallest = c;
    }
    if (tallest >= 0 && h[tallest] >= least) { lumps.push({ x: x0 + (tallest + 0.5) * S, y, units, lent, got: last, to: null, toY: H, shows }); units = lent = 0; }
  }
  if (lumps.length) { lumps.at(-1).units += units; lumps.at(-1).lent += lent; }
  // (Of what stays the same share is lent as before.)
  for (let c = 0; c < n; c++) {
    const lies = h[c] + heap.trod[c], its = heap.lent[c];
    setHeight(heap, c, keeps(c), heap.trod[c] * (1 - share));
    if (its) heap.lent[c] = its * (h[c] + heap.trod[c]) / lies;
  }
  staysSo(heap);
  if (heap.dirty) redraw(heap);                            // (what falls isn't seen lying there any more)
  return lumps;
}

function shakeOff(field, heap, share, now) {
  heap.shaken = heap.shedding = true; heap.movedAt = now; heap.busy = false;
  field.due = Math.min(field.due, settlesAt(heap, field.kind.windows, field.kind.slips));
  return lumpsOff(field, heap, share, true);
}

// All that still lies on a window comes off at once: it was shaken so much that nobody could stand on it (runtime/shake.js). (One that
// has just come back gets all of its own first.)
export function shakenOff(field, owner, now) {
  const heap = field.heaps.get(owner);
  return heap && owner !== FLOOR && heap.goneAt == null && !heap.whole ? aim(field, shakeOff(field, heap, 1, now ?? heap.movedAt ?? 0), owner) : NOTHING;
}

// Where each one comes down: on the next edge below that shows there, never on the one it fell off (a window pulled down would catch its own).
function aim(field, lumps, from = null) {
  for (const lump of lumps) for (const heap of field.heaps.values()) {
    if (heap.owner === (lump.off ?? from) || heap.goneAt != null || heap.y <= lump.y || heap.y > lump.toY || (heap.y === lump.toY && lump.to !== null) || columnAt(field, heap, lump.x) < 0) continue;
    lump.to = heap.owner; lump.toY = heap.y;
  }
  return lumps;
}
// The lumps that went over the ends of edges since somebody asked last (ends.js).
export function goneOver(field) {
  const { falls } = field;
  if (!falls.length) return NOTHING;
  field.falls = [];
  return aim(field, falls);
}
// The heap's column at x, when it shows; else -1.
export function columnAt({ S }, heap, x) {
  const c = Math.floor((x - heap.x0) / S);
  return c >= 0 && c < heap.n && heap.show[c] ? c : -1;
}

// Where something comes down that went from (x1, y1) to (x2, y2), its lowest point: the first edge that it reaches from above, as high as what is drawn there. The answer is
// one that is used again and again: { heap, x }, the edge's heap (null: none) and where on it. A full column stops it like any other. (What is below the edge already came
// in from the side, or the window was moved over it.)
const landed = { heap: null, x: 0 };
export function comesDownAt({ edges, S }, x1, y1, x2, y2) {
  landed.heap = null;
  const pieces = Math.max(1, Math.ceil((y2 - y1) / S));      // (looked at every unit of the way: a fast one goes past several between two frames)
  for (let i = 0; i < edges.length; i++) {
    const heap = edges[i], { x0, y, n, max, show, limit } = heap;
    if (heap.shedding || y1 >= y || y2 < y - max * S) continue;
    for (let k = 1; k <= pieces; k++) {
      const x = x1 + (x2 - x1) * k / pieces, low = y1 + (y2 - y1) * k / pieces, c = Math.floor((x - x0) / S);
      if (c < 0 || c >= n || !show[c] || !limit[c] || low < y - tallAt(heap, c) * S) continue;
      landed.heap = heap; landed.x = x;
      return landed;
    }
  }
  return landed;
}
// How much is drawn (heaps.js): of column c in units, and of a half one in halves of a unit.
export function tallAt({ strip }, c) {
  if (!strip || c < 0 || strip.m * c >= strip.fine.length) return 0;
  const { m, fine } = strip;
  let sum = 0;
  for (let k = m * c; k < m * (c + 1); k++) sum += fine[k];
  return sum / (m * m);
}
export const fineAt = ({ strip }, k) => strip?.fine[k] ?? 0;

// A lump has come down: it leaves some of its snow around there, up to what the columns can hold (nothing, if it was too much: `spare`, and nothing of what was only lent). False when there is nothing any more
// where it should have landed (its window moved or is gone).
export function land(field, { x, units, lent = 0, got, to, toY, spare }) {
  const heap = field.heaps.get(to), { leaves, spread } = field.kind.lumps;
  const at = heap && heap.goneAt == null && heap.y === toY ? columnAt(field, heap, x) : -1, own = units - lent;
  if (at < 0) return false;
  if (!spare && own > TINY) for (let i = 0; i < spread.length; i++) {
    const c = at + i - (spread.length >> 1);
    if (c >= 0 && c < heap.n && heap.show[c]) puts(field, heap, c, own * leaves * spread[i], got);
  }
  return true;
}
// So many units more on column c, as far as it can hold them; how many that were. Where nothing lay it is as old as what comes, but
// never newer than now; snow that was there already gets no fresher by it.
function heapUp(field, heap, c, units, got, calm = false) {
  if (heap.shedding) return 0;
  const was = heap.h[c], more = Math.min(units, heap.cap[c] - was);
  if (!(more > 0)) return 0;
  if (!was) heap.got[c] = Math.min(got, field.at);
  setHeight(heap, c, was + more, Math.max(0, heap.trod[c] - more), calm);      // (into a print, if there is one)
  return more;
}

// ---------- touched ----------
// What a hand, a foot or a ball does with the snow at x (page pixels) on the edge of `owner`: with that one column, as it lies there now, and only
// where it shows. Whoever touches it brings the field up to that moment first (advance), or what fell or melted since would come
// on top of the touch. Nobody makes it any newer by that: what is taken or trodden on is as old as before.

// The heap that lies on a surface of engine/world.js, or null: a line of text, a taskbar or a search box has none, though its window may have.
export function heapOn({ heaps }, { id, ownerId, geom }) {
  const heap = heaps.get(id === FLOOR ? FLOOR : ownerId);
  return heap && geom()?.y === heap.y ? heap : null;             // (a window that is gone has no edge any more)
}

export function depthAt(field, heap, x) {
  const c = columnAt(field, heap, x);
  return c < 0 ? 0 : heap.h[c];
}
// And how high it can get there at most: nowhere above 0 where an edge above that one catches the snow.
export function mayLieAt(field, heap, x) {
  const c = columnAt(field, heap, x);
  return c < 0 || field.landOwner[Math.floor(x / field.S)] !== heap.owner ? 0 : heap.cap[c];
}
// How much of that is drawn at most: on the floor in front of a window that reaches down to it, less than lies there.
export function seenAt(field, heap, x) {
  const c = columnAt(field, heap, x);
  return c < 0 ? 0 : Math.min(heap.h[c], heap.limit[c]);
}
// Whether something with its top between these two at that height (page pixels) is in the dry: above more than half of it a window's edge catches the snow (the floor is over nobody).
export function shelteredAt({ landY, landOwner, S }, l, r, top) {
  const from = Math.max(0, Math.floor(l / S)), to = Math.min(landY.length, Math.ceil(r / S));
  let under = 0;
  for (let k = from; k < to; k++) if (landOwner[k] !== null && landOwner[k] !== FLOOR && landY[k] < top) under++;
  return under > (to - from) / 2;
}
// When it last snowed on what lies there (0: nothing does). Whoever takes snow away and puts it down elsewhere keeps that for put().
export function ageAt(field, heap, x) {
  const c = columnAt(field, heap, x);
  return c < 0 || !heap.h[c] ? 0 : heap.got[c];
}
// Feet press it down by `units`, and where it is down as far already by `more`: but only so far as snow of its height can be packed, and never to less
// than `keeps`. (How far it can be packed is not the same everywhere, so that a path which is used a lot is uneven and not a flat bar.) Whether
// that did anything.
export function press(field, heap, x, units, more = 0) {
  const c = columnAt(field, heap, x), { most, packs: [least, much, wide], keeps } = field.kind.prints;
  if (c < 0) return false;
  heap.feet[c] = field.at;
  const was = heap.trod[c], lies = heap.h[c] + was, stands = Math.min(units, lies * most);
  const goal = was < stands - TINY ? stands : Math.min(was + more, lies * (least + (much - least) * hash(heap.seed, Math.floor((heap.first + c) / wide), 6)));
  const trod = Math.min(goal, lies - keeps);
  if (!(trod > was + TINY)) return false;
  setHeight(heap, c, lies - trod, trod);
  return true;
}
// So many units of it, or what there is. Gives how many that were.
export function take(field, heap, x, units) {
  const c = columnAt(field, heap, x), taken = c < 0 ? 0 : Math.min(units, heap.h[c]);
  if (!(taken > 0)) return 0;
  const its = Math.min(taken, heap.lent[c]);               // (what was only lent there first; and no more than still lies there is lent: setHeight)
  heap.lent[c] -= its; heap.carried += its;
  setHeight(heap, c, heap.h[c] - taken);
  return taken;
}
// What comes down over `n` columns, most of it in the middle: the share of the i-th of them (all together 1).
export const shareOf = (i, n) => 3 * n / (2 * n * n + 1) * (1 - ((2 * i + 1) / n - 1) ** 2);
// So many units more, as far as the column can hold them; `got`: when it last snowed on what is put there. Gives how many stay.
export function put(field, heap, x, units, got) {
  const c = columnAt(field, heap, x);
  if (c < 0) return 0;
  const was = heap.h[c] + heap.trod[c], stays = puts(field, heap, c, units, got);
  lentAgain(field, heap, c, heap.h[c] + heap.trod[c] - was);
  return stays;
}
// So much was put on that column. As long as some is lent on this edge, what was taken up of that is lent again, wherever it comes down there; whatever is more than that (somebody else's ball) lies there as any other snow.
function lentAgain(field, heap, c, units) {
  const its = Math.min(heap.carried, units);
  if (its > 0 && field.lends.some(({ owner }) => owner === heap.owner)) { heap.lent[c] += its; heap.carried -= its; }
}
// (Whatever doesn't fall from the sky can end up too steep at an end of the edge: ends.js.)
function puts(field, heap, c, units, got) {
  const more = heapUp(field, heap, c, units, got);
  if (more) loosens(field, heap, c);
  return more;
}
// So many units again that were only taken away for a while: that is no new snow, and a print there stays what it is.
export function putBack(field, heap, x, units, got) {
  if (heap.shedding) return 0;
  const c = columnAt(field, heap, x), more = c < 0 ? 0 : Math.min(units, heap.cap[c] - heap.h[c] - heap.trod[c]);
  if (!(more > 0)) return 0;
  if (!heap.h[c]) heap.got[c] = Math.min(got, field.at);
  setHeight(heap, c, heap.h[c] + more, heap.trod[c]);
  lentAgain(field, heap, c, more);
  loosens(field, heap, c);
  return more;
}
