// The snow that lies on this page: how high, on which column of which window's top edge and of the floor. It grows and melts by the wall clock (advance), and follows
// the windows as they move, change size, go away and come back (sync). No canvas, no clock of its own: whoever draws reads the heaps, and hands the time in. And it is
// touched: trodden down, taken up in a hand, put down again.
//
// The clock says how much comes down, the flakes say where. While it snows, advance() lets lots of snow fall, as many every second for each column of the page, whether
// anybody makes flakes or not. A flake that ends its way tells where that was (tell): the next lot that is due falls there. Without a word from a flake a lot
// falls where its own number says. So nothing about the flakes changes how much snow there is, and where somebody sees one land, some lies.
//
//   field = { kind, S, W, H, at, fell, heaps: Map(owner -> heap), away: Map(owner -> heap), edges, landY, landOwner, veil, bottom, sinks, drawn, told }
//   heap  = { owner, seed, max, y, x0, n, first, pieces, h, cap, got, show, limit, trod, restX, restY, wide, movedAt, shaken, goneAt, strip, dirty, waits, stands }
//
// A field is made for one size (S page pixels per unit, a page of W by H): when that changes, make a new one. `at` is how far it was brought by
// advance(), `fell` when it last snowed until then (0: not yet). A heap belongs to a window (its id in windowList()) or to the floor ('floor').
// Column c begins at x0 + c * S and has h units of snow, of which at most `limit` are drawn; trod is by how many units feet have pressed it down.
// Without them it would be h + trod high, at most cap: as that it melts, and that much lies beside the print. got is when it last snowed
// on it, show whether it can be seen. `dirty`:
// its picture has to be drawn again (the drawer clears it, and may keep the picture in `strip`); `waits`: that may wait a moment, since only
// how high it lies changed. `pieces` [{ x1, x2, room }] are the edge itself, from its left
// end to its right; `first` is column 0's number in the heap's pattern, which stays in place when columns come or go on the left. While
// `goneAt` is set, the window is gone and its snow still hangs in the air. `away` isn't drawn. `edges` are the heaps with room for snow
// somewhere, the highest first: a flake looks there for the first it comes down on (comesDownAt). For each column of the page, landY is the y
// of the highest edge that shows there and has room for snow (H: none), landOwner whose it is; veil is 1 where a window without that room shows.
// `stands` is what stands in it (snowman.js), or null: { from, to, thaws }, from which to which of the pattern's numbers, and when the first of the snow there began to
// melt (null: not yet). Such a heap is kept while its window is away, also with no snow left on it.
// `bottom` is whether any may lie on the floor, which is the bottom of the screen or its taskbar (setBottom), and `sinks` that what lies there is on its way out since it may not.
// `drawn` is how many pictures of heaps the drawer has made, `told` where the last flakes came down, for the lots to come.
//
// sync() returns what falls in this step, for whoever draws that: a list, mostly the same empty one, of lumps { x, y, units, got, to, toY }.
//   x, y   where it starts, in page pixels: the middle of a column that showed, at the height of the edge it lay on
//   units  how much snow it is, in columns times units
//   got    when it last snowed on it (wall clock)
//   to     the owner of the heap it comes down on, and toY that edge's height; null and H when there is nothing below
// A lump that has come down to toY is handed to land(), which leaves some of it there, and is gone.
import { clamp, hash, lerp } from '../core.js';
import { nextSnow, snowsUntil, beganAt, strengthAt } from './showers.js';

const FLOOR = 'floor', NOTHING = Object.freeze([]);
const TINY = 1e-6;                                       // (sums of fractions of a pixel aren't exact)

export function createField(kind, S, W, H, wall) {
  const cols = Math.ceil(W / S), room = Math.ceil(lotsOf(kind, S, W) / 2) + 8;            // (what comes down within half a second: older than that it's no longer where one saw it land)
  return { kind, S, W, H, at: wall, fell: 0, heaps: new Map(), away: new Map(), edges: [],
    landY: new Float64Array(cols).fill(H), landOwner: new Array(cols).fill(null), veil: new Uint8Array(cols), bottom: false, sinks: false,
    seen: null, mark: -1, due: Infinity, drawn: 0,                                         // (sync's: the list of windows it saw last, a number made from the world, when something is due)
    told: { heaps: new Array(room).fill(null), spots: new Int32Array(room), from: 0, n: 0 } };
}

const seedOf = owner => { let n = 7; for (let i = 0; i < owner.length; i++) n = (Math.imul(n, 31) + owner.charCodeAt(i)) | 0; return Math.abs(n); };
const row = () => new Float64Array(0);
function createHeap({ S, kind: { heights } }, top) {
  const { owner, x1, x2, y } = top, heap = { owner, seed: seedOf(owner), max: owner === FLOOR ? heights.floor : heights.window,
    y, x0: x1, n: 0, first: 0, pieces: NOTHING, h: row(), cap: row(), got: row(), show: new Uint8Array(0), limit: new Uint8Array(0), trod: row(),
    restX: x1, restY: y, wide: x2 - x1, movedAt: null, shaken: false, goneAt: null, strip: null, dirty: true, waits: false, stands: null };
  place(heap, top, S, 0);
  return heap;
}

// A soft wave from 0 to 1 through numbers that only depend on the place.
export function wave(seed, at, which) {
  const i = Math.floor(at), t = at - i, soft = t * t * (3 - 2 * t);
  return hash(seed, i, which) * (1 - soft) + hash(seed, i + 1, which) * soft;
}
// Mounds of one sort side by side, each where, as wide and as high as its own numbers say, and some `gone`: how high they are together at a place.
function mounds({ apart, half: [narrow, broad], tall: [low, high], gone = 0 }, seed, at, which) {
  const cell = Math.floor(at / apart), reach = Math.ceil(broad / apart);
  let units = 0;
  for (let k = cell - reach; k <= cell + reach; k++) {
    if (hash(seed, k, which) < gone) continue;
    const half = narrow + (broad - narrow) * hash(seed, k, which + 1), d = (at - (k + hash(seed, k, which + 2)) * apart) / half;
    if (d > -1 && d < 1) units += (low + (high - low) * hash(seed, k, which + 3)) * (1 - d * d) ** 2;
  }
  return units;
}
// How high snow may get on column c of n: long drifts and smaller mounds on them, no two alike, round at both ends. On the floor (`gaps`) drifts with nothing between them.
export function moundCap({ drifts: { least, long, short, ends, bare } }, seed, c, n, max, first = 0, gaps = false) {
  const at = first + c, high = (gaps && bare ? bare.least : least) + mounds(long, seed, at, 20) + mounds(short, seed, at, 24);
  let part = high / (1 + high ** 4) ** 0.25;                 // (softly up to 1: no top is cut off flat)
  if (gaps && bare) {
    const { apart, half: [narrow, broad], between, crumb } = bare, k = Math.floor(at / apart), half = narrow + (broad - narrow) * hash(seed, k, 29);
    const middle = (k + 0.5) * apart + (hash(seed, k, 30) - 0.5) * (apart - 2 * half - between), d = (at - middle) / half;
    part *= Math.min(first + n, middle + half) - Math.max(first, middle - half) < crumb ? 0 : Math.sqrt(Math.max(0, 1 - d * d));
  }
  const round = (to, which) => ends * (0.75 + 0.5 * hash(seed, which, 28)) * Math.sqrt(to + 0.3);
  return Math.max(0, Math.min(max, max * part, round(c, 0), round(n - 1 - c, 1)));
}

// ---------- growing and melting ----------
// Brings the snow from field.at up to `wall`, shower by shower: one call over a gap gives what many small ones give. As
// often as somebody wants to see it change; and once before `often` or `started` change, so that what fell until then counts as it was.
export function advance(field, wall, often, started) {
  if (wall < field.at) {                                 // the clock was set back: no time went by, and nothing fell later than now
    for (const heaps of [field.heaps, field.away]) for (const { got } of heaps.values()) for (let c = 0; c < got.length; c++) got[c] = Math.min(got[c], wall);
    field.fell = Math.min(field.fell, wall);
  }
  if (field.sinks) sink(field, wall - field.at);
  let t = field.at;
  const replay = wall - field.kind.melting.replay;
  if (t < replay) { melt(field, t, replay); t = replay; }
  while (t < wall) {
    const wet = Math.min(wall, snowsUntil(t, often, started));
    if (wet > t) { grow(field, t, wet, often, started); t = wet; continue; }
    const next = nextSnow(t, wall, often, started);
    forget(field); melt(field, t, next); t = next;
  }
  field.at = wall;
}

function setHeight(heap, c, units, trod = heap.trod[c]) {
  if (!units) trod = 0;
  const { h, trod: pressed, show } = heap, was = h[c] + pressed[c], is = units + trod;
  if (!heap.dirty && show[c] && (Math.floor(4 * is) !== Math.floor(4 * was) || !is !== !was || Math.round(trod * 8) !== Math.round(pressed[c] * 8))) heap.dirty = heap.waits = true;   // (half of what one pixel of it is; the last bit of it, too)
  h[c] = units; pressed[c] = trod;
}
// It is only `units` high now, without its prints: they are flat before any of the rest goes.
function goesDown(heap, c, units) { const h = Math.min(heap.h[c], units); setHeight(heap, c, h, units - h); }
// Its picture is wrong as it is: it can't wait.
function redraw(heap) { heap.dirty = true; heap.waits = false; }

// It snows from `from` to `to`: what lies there is fresh again, on every column that shows and on all of the floor, and the lots of that time come down. Each has its
// moment, so that the same ones fall however often this is called for a stretch of time. (`often`, `started`: which showers there are; without those it has snowed for ever. `only`: just those that
// come down on that owner's edge, on top of all there are anyway: nothing changes anywhere else.)
export function grow(field, from, to, often = null, started = 0, only = null) {
  if (to <= from) return;
  const { kind, S, W } = field, told = only === null ? field.told : NO_WORD, { landing: { more } } = kind, exact = lotsOf(kind, S, W), n = Math.ceil(exact), heavy = Math.ceil(exact * more), units = kind.landing.units * exact / n;
  const since = often === null ? null : beganAt(from, often, started), whole = since === null || since === started;
  if (only === null) field.fell = to;
  for (let second = Math.floor(from / 1000); second * 1000 < to; second++) {
    const strength = often === null ? 0 : strengthAt(second * 1000, often, started), all = n + (strength > 0 ? heavy : 0);
    for (let i = 0; i < n; i++) {
      const at = (second + (i + hash(second, i, 40)) / n) * 1000;
      if (at < from || at >= to) continue;
      lot(field, told, second, i, at, units, since, whole, only);
      // (Of a big snowfall there are more, spread among the others.)
      if (all > n) for (let k = Math.floor(i * heavy / n); k < Math.floor((i + 1) * heavy / n); k++) if (hash(second, k, 41) < strength) lot(field, told, second, n + k, at, units, since, whole, only);
    }
  }
  if (only !== null) return;
  for (const { owner, goneAt, n: wide, got, show } of field.heaps.values()) if (goneAt == null) for (let c = 0; c < wide; c++) if (show[c] || owner === FLOOR) got[c] = to;
}
const NO_WORD = Object.freeze({ n: 0 });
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
// It rolls down to where the snow is lower, and there it stays: on a bare edge only a part of it, the more the more lies there already (so the first heaps come where several fell
// together), and less and less of it where the drift is about as high as it gets. On a bare edge it's a speck, narrow or wide, on snow a soft mound. (`which`: a number of its own.)
//
// On the floor there is bare ground between the drifts: what comes down there is blown on to the nearest of them that shows, and a little way into it. And more of it stays there than on a window's edge.
function leave(field, heap, c, units, at, which) {
  const side = which < 0.5 ? 1 : -1, part = 2 * which % 1, { h, cap, n, show, limit } = heap, { rolls, stays, patchy, holds, specks, mound } = field.kind.landing, open = k => k >= 0 && k < n && show[k] && limit[k], ground = heap.owner === FLOOR ? field.kind.landing.ground : null;
  if (ground && !(cap[c] > 0)) {
    c = driftBy(heap, c);
    if (c < 0) return;
    for (let k = Math.floor(part * ground.blown), to = heap.cap[c - 1] > 0 ? -1 : 1; k > 0 && open(c + to) && cap[c + to] > 0; k--) c += to;
  }
  for (let k = 0; k < mound; k++) {
    const a = open(c + side) ? h[c + side] : Infinity, b = open(c - side) ? h[c - side] : Infinity;
    if (Math.min(a, b) >= h[c] - rolls) break;
    c += a <= b ? side : -side;
  }
  const lies = Math.max(h[c], open(c - 1) ? h[c - 1] : 0, open(c + 1) ? h[c + 1] : 0), speck = lies < specks, wide = speck ? 1 + (part > 0.45) + (part > 0.8) : lies < holds ? 3 : mound;
  const patch = wave(heap.seed, (heap.first + c) / patchy, 12), bare = ground ? ground.stays * (0.5 + patch) : 3 * stays * patch ** 2, stay = lerp(bare, 1, Math.min(1, lies / holds));      // (on average about `stays`)
  for (let i = 0, k = c - (wide >> 1); i < wide; i++, k++) if (open(k) && cap[k] > 0) heapUp(field, heap, k, units * stay * (speck ? 1 : shareOf(i, wide)) * Math.max(0, 1 - h[k] / cap[k]), at);
}

// The nearest column of a drift that shows, on either side of a bare one; -1: there is none, or something is in front of the way there.
function driftBy({ n, cap, show, limit }, c) {
  for (let far = 1, left = true, right = true; left || right; far++) {
    left &&= c - far >= 0 && show[c - far] > 0 && limit[c - far] > 0;
    right &&= c + far < n && show[c + far] > 0 && limit[c + far] > 0;
    if (left && cap[c - far] > 0) return c - far;
    if (right && cap[c + far] > 0) return c + far;
  }
  return -1;
}

// So many units more, at x on that heap: a soft mound, as from a lot that falls on snow.
export function bring(field, heap, x, units) {
  const c = columnAt(field, heap, x), { cap, n, show, limit } = heap, { mound } = field.kind.landing;
  if (c >= 0) for (let i = 0, k = c - (mound >> 1); i < mound; i++, k++) if (k >= 0 && k < n && show[k] && limit[k] && cap[k] > 0) heapUp(field, heap, k, units * shareOf(i, mound) * Math.max(0, 1 - heap.h[k] / cap[k]), field.at);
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
  let left = false, begins = Infinity;
  for (let c = 0; c < n; c++) {
    if (!h[c]) continue;
    const since = Math.max(from, got[c] + lies);
    if (to > since) {
      if (stands && first + c >= stands.from && first + c <= stands.to) begins = Math.min(begins, since);
      goesDown(heap, c, to >= got[c] + lies + melts ? 0 : Math.max(0, h[c] + trod[c] - (to - since) * heap.max / melts));
    }
    left ||= h[c] > 0;
  }
  if (begins < Infinity) stands.thaws ??= begins;
  return left;
}

// It was switched off: up to `wall` all of it melts quickly, wherever it lies and however fresh it is. Whether any is left.
export function clear(field, wall) {
  const { heaps, away, kind: { clearing } } = field, ms = Math.max(0, wall - field.at);
  let left = false;
  for (const heap of heaps.values()) left = lower(heap, ms * heap.max / clearing.heaps) || left;
  for (const heap of away.values()) if (lower(heap, ms * heap.max / clearing.heaps)) left = true; else if (!heap.stands) away.delete(heap.owner);
  if (field.sinks) sink(field, 0);                         // (what sinks at the bottom went with it)
  field.at = wall;
  forget(field);
  return left;
}
function lower(heap, units) {
  let left = false;
  for (let c = 0; c < heap.n; c++) if (heap.h[c]) { goesDown(heap, c, Math.max(0, heap.h[c] + heap.trod[c] - units)); left ||= heap.h[c] > 0; }
  return left;
}

// Whether snow may lie on the floor. When it may no longer, what lies there is gone as quickly as when the weather is switched off, and nothing comes on top. (Brought up to now before, and looked
// at again with the next step.)
export function setBottom(field, on) {
  const floor = field.heaps.get(FLOOR);
  if (field.bottom === on) return;
  Object.assign(field, { bottom: on, sinks: !on && !!floor && floor.h.some(units => units > 0), seen: null, mark: -1 });
}
function sink(field, ms) {
  const floor = field.heaps.get(FLOOR);
  if (floor && lower(floor, Math.max(0, ms) * floor.max / field.kind.clearing.heaps)) return;
  Object.assign(field, { sinks: false, seen: null, mark: -1 });      // (looked at again: from now on nothing is drawn there)
}

// ---------- the windows ----------
// Once per step, after the world was read. `world` is engine/world.js, `now` the runtime's clock; `gap` says that the last step is
// a while ago (the computer slept, everything was paused): then nobody knows how things went, and nothing is shaken off or falls.
export function sync(field, world, now, gap = false) {
  const { heaps, kind: { windows } } = field;
  let changed = null;
  if (gap || world.windowList() !== field.seen) {        // (the desktop makes a new list when something changed, the preview every time)
    const here = world.surfacesNow(), mark = markOf(world, here);
    if (gap || mark !== field.mark) changed = here;
    field.seen = world.windowList(); field.mark = mark;
  }
  if (!changed && now < field.due) return NOTHING;

  for (const heap of heaps.values()) if (heap.movedAt != null && now - heap.movedAt >= windows.still) settle(heap);
  const fell = changed ? follow(field, world, changed, now, gap) : [];
  for (const heap of heaps.values()) if (heap.goneAt != null && now - heap.goneAt >= windows.hangs) {
    heaps.delete(heap.owner);
    fell.push(...aim(field, lumpsOff(field, heap, 1), heap.owner));
  }
  field.due = Infinity;
  for (const heap of heaps.values()) {
    if (heap.goneAt != null) field.due = Math.min(field.due, heap.goneAt + windows.hangs);
    if (heap.movedAt != null) field.due = Math.min(field.due, heap.movedAt + windows.still);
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
  for (const { id, z, l, t, r, b } of world.windowList()) mark = mix(mix(mix(mix(mix(mixId(mark, id), z), l), t), r), b);
  for (const one of surfaces) if (mayBeTop(one)) mark = mix(mix(mix(mix(mixId(mark, one.ownerId), one.x1), one.x2), one.y), one.room ?? -1);
  mark = mix(mix(mix(mark, x1), x2), y);
  for (const [a, b] of world.floorRest() ?? NOTHING) mark = mix(mix(mark, a), b);
  return mark;
}

// The windows' top edges: owner -> { owner, ledge (its surface), y, x1, x2, pieces }. An edge is its window's top when it lies as high as the window
// begins (a search box or a toolbar lies lower); beside a camera notch it comes in pieces, which make one row of columns.
function topsOf(world, surfaces) {
  const tops = new Map(), sky = world.ceiling() ?? 0;
  for (const ledge of surfaces) {
    const { ownerId: owner, x1, x2, y, room } = ledge, win = mayBeTop(ledge) && world.windowList().find(w => w.id === owner);
    if (!win || win.t !== y || win.r <= win.l || win.b <= win.t) continue;
    const piece = { x1, x2, room: Math.min(y - sky, room ?? Infinity) };
    if (tops.has(owner)) tops.get(owner).pieces.push(piece);
    else tops.set(owner, { owner, ledge, y, pieces: [piece] });
  }
  for (const top of tops.values()) {
    top.pieces.sort((a, b) => a.x1 - b.x1);
    top.x1 = top.pieces[0].x1; top.x2 = top.pieces.at(-1).x2;
  }
  return tops;
}
// The floor counts its columns from the page's left edge, so its snow stays where it is when the floor gets narrower, and goes along up and down.
function floorOf(field, world, { x1, x2, y }) {
  const room = y - (world.ceiling() ?? 0);
  const pieces = (world.floorRest() ?? [[x1, x2]]).map(([a, b]) => ({ x1: Math.max(a, x1), x2: Math.min(b, x2), room })).filter(piece => piece.x2 > piece.x1);
  return { owner: FLOOR, ledge: world.FLOOR, y, x1: 0, x2: field.landY.length * field.S, pieces };
}

// The world is another one than at the last step. The page never learns why a window isn't there any more, so how many are gone
// at once decides: a single one was closed (or minimized), several mean another Space or everything put away. Returns what falls.
function follow(field, world, { surfaces, floor: ground }, now, gap) {
  const { heaps, away, S, kind: { windows } } = field, tops = topsOf(world, surfaces), floor = floorOf(field, world, ground);
  const stayed = [], gone = [], hanging = [], back = [];
  for (const heap of heaps.values()) {
    if (heap.owner === FLOOR) continue;
    const here = tops.has(heap.owner);
    if (heap.goneAt == null) (here ? stayed : gone).push(heap);
    else if (here) back.push(heap);
    else if (gap || now - heap.goneAt < windows.hangs) hanging.push(heap);      // (else it is due to fall, whoever else is gone by now)
  }
  for (const owner of tops.keys()) if (away.has(owner)) back.push(away.get(owner));

  // Back again: with its snow, wherever the window is now.
  for (const heap of back) {
    const top = tops.get(heap.owner);
    away.delete(heap.owner); heaps.set(heap.owner, heap);
    heap.goneAt = null; redraw(heap);
    place(heap, top, S, wentBy(heap, top)[0]);
    settle(heap);
  }
  // Gone: the only one's snow hangs a moment, then it falls. Several, or the last there was: kept for when they come back.
  if (gap || (gone.length && (gone.length + hanging.length > 1 || !stayed.length))) for (const heap of [...hanging, ...gone]) putAway(field, heap);
  else for (const heap of gone) heap.goneAt = now;

  // Still there, but moved or of another size. Several that begin to move at once are being tiled or slide with their Space: they keep their snow.
  const starts = gap ? [] : stayed.filter(heap => !heap.shaken && moved(heap, tops.get(heap.owner)) && isFar(heap, tops.get(heap.owner), windows.nudge));
  for (const heap of starts) heap.shaken = true;
  const lumps = starts.length === 1 ? lumpsOff(field, starts[0], windows.shaken) : [];
  for (const heap of stayed) {
    const top = tops.get(heap.owner), [left] = wentBy(heap, top), moves = moved(heap, top);
    place(heap, top, S, carried(field, heap, top));
    if (gap) { settle(heap); continue; }
    heap.movedAt = now;
    if (!moves) heap.restX += left;
  }

  for (const top of [...tops.values(), floor]) if (!heaps.has(top.owner)) heaps.set(top.owner, createHeap(field, top));
  place(heaps.get(FLOOR), floor, S, 0);

  field.landY.fill(field.H); field.landOwner.fill(null); field.veil.fill(0);
  for (const heap of heaps.values()) if (heap.goneAt == null) survey(field, heap, heap.owner === FLOOR ? floor.ledge : tops.get(heap.owner).ledge, world);
  field.edges = [...heaps.values()].filter(heap => heap.goneAt == null && heap.limit.some(Boolean) && (heap.owner !== FLOOR || field.bottom)).sort((a, b) => a.y - b.y);
  return aim(field, lumps, starts[0]?.owner);
}

// How far its left and its right end went; whether that, or its height, makes it a move; and how far sideways its snow goes along with it. Of
// another width only, its columns stay where they are on the screen, whichever ends moved, also when it was made larger or smaller by its
// upper left corner (the right end stayed, and not because the page ends there). Moved and of another width at once, they count from the left:
// that is when it went up or down, or to where nothing of it was before. A window whose width isn't a whole number is a pixel wider or
// narrower with every step of a drag, since each end is rounded by itself: as long as it is about as wide as when it last stood still (`wide`),
// it only moves.
const wentBy = (heap, top) => [top.x1 - heap.pieces[0].x1, top.x2 - heap.pieces.at(-1).x2];
const asWide = (heap, top, [left, right]) => Math.abs(right - left) < TINY || (Math.abs(right - left) <= 1 && Math.abs(top.x2 - top.x1 - heap.wide) <= 1);
function moved(heap, top) {
  if (top.y !== heap.y || top.x1 >= heap.pieces.at(-1).x2 || top.x2 <= heap.pieces[0].x1) return true;
  const went = wentBy(heap, top);
  return went[0] !== 0 && asWide(heap, top, went);
}
function carried({ W }, heap, top) {
  const went = wentBy(heap, top), [left, right] = went;
  return moved(heap, top) && (asWide(heap, top, went) || Math.abs(right) >= TINY || top.x2 >= W) ? left : 0;
}
const isFar = (heap, top, nudge) => Math.abs(top.x1 - heap.restX) > nudge || Math.abs(top.y - heap.restY) > nudge;
// It stands still here: the next move is a new one.
function settle(heap) { heap.movedAt = null; heap.shaken = false; heap.restX = heap.pieces[0].x1; heap.restY = heap.y; heap.wide = heap.pieces.at(-1).x2 - heap.restX; }
function putAway({ heaps, away, kind: { windows } }, heap) {
  heaps.delete(heap.owner);
  Object.assign(heap, { goneAt: null, strip: null });
  away.set(heap.owner, heap);
  if (away.size > windows.away) away.delete(away.keys().next().value);
}

// Puts a heap where its edge is now. Its columns go along by `dx`, then the row is cut off or gets empty columns at both ends until it
// fills the edge.
function place(heap, top, S, dx) {
  const x0 = heap.x0 + dx, more = Math.floor((x0 - top.x1) / S + TINY), start = x0 - more * S, n = Math.max(0, Math.floor((top.x2 - start) / S + TINY));
  if (more || n !== heap.n) {
    for (const key of ['h', 'cap', 'got', 'show', 'limit', 'trod']) {
      const old = heap[key], next = new old.constructor(n);
      for (let c = Math.max(0, more); c < Math.min(n, old.length + more); c++) next[c] = old[c - more];
      heap[key] = next;
    }
    redraw(heap);
  }
  Object.assign(heap, { x0: start, n, first: heap.first - more, y: top.y, pieces: top.pieces });
}

const pieceAt = (pieces, x) => { for (const piece of pieces) if (x >= piece.x1 && x < piece.x2) return piece; return null; };

// Works out again what shows of a heap, how high it may get and how much of it is drawn, and which columns of the page it is the highest on.
function survey(field, heap, ledge, world) {
  const { S, W, landY, landOwner, veil, bottom, sinks, kind: { heights } } = field, { owner, seed, max, y, x0, n, first, pieces, h, trod, cap, show, limit } = heap;
  const all = world.windowList(), need = (max + heights.air) * S, narrow = owner !== FLOOR && n < heights.narrow;
  // An edge shows where no window is in front of the rows of pixels right above and below it. (Below: one at the same height hides nothing above it.)
  const above = y - 1, below = y + 0.5, over = all.filter(w => w.t <= below && w.b > above);
  const low = owner === FLOOR ? all.filter(w => w.t < y - heights.under * S && w.b >= y - heights.near * S) : NOTHING;
  for (let c = 0; c < n; c++) {
    const x = x0 + (c + 0.5) * S, k = x >= 0 && x < W ? Math.floor(x / S) : -1, piece = pieceAt(pieces, x), roomy = piece !== null && piece.room >= need && (owner !== FLOOR || bottom || sinks), holds = roomy && (owner !== FLOOR || bottom);
    const shows = piece && world.showsAt(ledge, x, above, over) && world.showsAt(ledge, x, below, over) ? 1 : 0;
    let units = roomy && !narrow ? max : 0;
    if (units) for (const w of low) if (x >= w.l && x < w.r) units = heights.under;
    if (shows !== show[c] || units !== limit[c]) { show[c] = shows; limit[c] = units; redraw(heap); }
    if (k < 0) continue;
    if (holds && shows && y < landY[k]) { landY[k] = y; landOwner[k] = owner; }
    if (piece && !roomy && owner !== FLOOR && world.showsAt(ledge, x, y + 1, all)) veil[k] = 1;
  }
  if (owner === FLOOR && !bottom) { cap.fill(0); return; }  // (what lies there sinks: advance)
  // Every stretch with room gets a mound of its own, so that the snow runs out beside a notch, too.
  for (let from = 0, c = 0; c <= n; c++) if (c === n || !limit[c]) {
    for (let i = from; i < c; i++) cap[i] = moundCap(field.kind, seed, i - from, c - from, max, first + from, owner === FLOOR);
    if (c < n) cap[c] = 0;
    from = c + 1;
  }
  for (let c = 0; c < n; c++) if (h[c] + trod[c] > cap[c]) goesDown(heap, c, cap[c]);
}

// ---------- what falls ----------
// `share` of each column's snow comes off: what showed as lumps, what was covered is simply gone. Too little to see is gone, too.
function lumpsOff({ S, H, kind: { lumps: { most, wide }, windows: { least } } }, heap, share) {
  const { n, h, got, show, x0, y } = heap, step = Math.max(wide, Math.ceil(n / most)), lumps = [];
  for (let from = 0; from < n; from += step) {
    let units = 0, last = 0, tallest = -1;
    for (let c = from; c < Math.min(n, from + step); c++) if (show[c] && h[c]) {
      units += h[c] * share; last = Math.max(last, got[c]);
      if (tallest < 0 || h[c] > h[tallest]) tallest = c;
    }
    if (tallest >= 0 && h[tallest] >= least) lumps.push({ x: x0 + (tallest + 0.5) * S, y, units, got: last, to: null, toY: H });
  }
  for (let c = 0; c < n; c++) setHeight(heap, c, h[c] * (1 - share) < least ? 0 : h[c] * (1 - share), heap.trod[c] * (1 - share));
  if (heap.dirty) redraw(heap);                            // (what falls isn't seen lying there any more)
  return lumps;
}

// Where each one comes down: on the next edge below that shows there, never on the one it fell off (a window pulled down would catch its own).
function aim(field, lumps, from) {
  for (const lump of lumps) for (const heap of field.heaps.values()) {
    if (heap.owner === from || heap.goneAt != null || heap.y <= lump.y || heap.y >= lump.toY || columnAt(field, heap, lump.x) < 0) continue;
    lump.to = heap.owner; lump.toY = heap.y;
  }
  return lumps;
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
    if (y1 >= y || y2 < y - max * S) continue;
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
export const tallAt = ({ strip }, c) => (strip && c >= 0 && 2 * c < strip.fine.length ? (strip.fine[2 * c] + strip.fine[2 * c + 1]) / 4 : 0);
export const fineAt = ({ strip }, k) => strip?.fine[k] ?? 0;

// A lump has come down: it leaves some of its snow around there, up to what the columns can hold. False when there is nothing any more
// where it should have landed (its window moved or is gone).
export function land(field, { x, units, got, to, toY }) {
  const heap = field.heaps.get(to), { leaves, spread } = field.kind.lumps;
  const at = heap && heap.goneAt == null && heap.y === toY ? columnAt(field, heap, x) : -1;
  if (at < 0) return false;
  for (let i = 0; i < spread.length; i++) {
    const c = at + i - (spread.length >> 1);
    if (c >= 0 && c < heap.n && heap.show[c]) heapUp(field, heap, c, units * leaves * spread[i], got);
  }
  return true;
}
// So many units more on column c, as far as it can hold them; how many that were. Where nothing lay it is as old as what comes, but
// never newer than now; snow that was there already gets no fresher by it.
function heapUp(field, heap, c, units, got) {
  const was = heap.h[c], more = Math.min(units, heap.cap[c] - was);
  if (!(more > 0)) return 0;
  if (!was) heap.got[c] = Math.min(got, field.at);
  setHeight(heap, c, was + more, Math.max(0, heap.trod[c] - more));      // (into a print, if there is one)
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
  const was = heap.trod[c], lies = heap.h[c] + was, stands = Math.min(units, lies * most);
  const goal = was < stands - TINY ? stands : Math.min(was + more, lies * (least + (much - least) * hash(heap.seed, Math.floor((heap.first + c) / wide), 6)));
  const trod = Math.min(goal, lies - keeps);
  if (trod <= was + TINY) return false;
  setHeight(heap, c, lies - trod, trod);
  return true;
}
// So many units of it, or what there is. Gives how many that were.
export function take(field, heap, x, units) {
  const c = columnAt(field, heap, x), taken = c < 0 ? 0 : Math.min(units, heap.h[c]);
  if (!(taken > 0)) return 0;
  setHeight(heap, c, heap.h[c] - taken);
  return taken;
}
// What comes down over `n` columns, most of it in the middle: the share of the i-th of them (all together 1).
export const shareOf = (i, n) => 3 * n / (2 * n * n + 1) * (1 - ((2 * i + 1) / n - 1) ** 2);
// So many units more, as far as the column can hold them; `got`: when it last snowed on what is put there. Gives how many stay.
export function put(field, heap, x, units, got) {
  const c = columnAt(field, heap, x);
  return c < 0 ? 0 : heapUp(field, heap, c, units, got);
}
