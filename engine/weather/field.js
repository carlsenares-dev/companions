// The snow that lies on this page: how high, on which column of which window's top edge and of the floor. It grows and
// melts by the wall clock (advance), and follows the windows as they move, change size, go away and come back (sync). No canvas, no
// clock of its own: whoever draws reads the heaps, and hands the time in. And it is touched: trodden down, taken up in a hand, put down again.
//
//   field = { kind, S, W, H, at, fell, heaps: Map(owner -> heap), away: Map(owner -> heap), landY, landOwner, veil, drawn }
//   heap  = { owner, seed, max, y, x0, n, first, pieces, h, cap, got, show, limit, trod, restX, restY, wide, movedAt, shaken, goneAt, strip, dirty, waits, stands }
//
// A field is made for one size (S page pixels per unit, a page of W by H): when that changes, make a new one. `at` is how far it was brought by
// advance(), `fell` when it last snowed until then (0: not yet). A heap belongs to a window (its id in windowList()) or to the floor ('floor').
// Column c begins at x0 + c * S and has h units of snow, of which at most `limit` are drawn; trod is by how many units feet have pressed it down.
// Without them it would be h + trod high, at most cap: as that it grows and melts, and that much lies beside the print. got is when it last snowed
// on it, show whether it can be seen. `dirty`:
// its picture has to be drawn again (the drawer clears it, and may keep the picture in `strip`); `waits`: that may wait a moment, since only
// how high it lies changed. `pieces` [{ x1, x2, room }] are the edge itself, from its left
// end to its right; `first` is column 0's number in the heap's pattern, which stays in place when columns come or go on the left. While
// `goneAt` is set, the window is gone and its snow still hangs in the air. `away` isn't drawn. For each column of the page, landY is the y
// of the highest edge that shows there and has room for snow (H: none), landOwner whose it is; veil is 1 where a window without that room shows.
// `stands` is what stands in it (snowman.js), or null: { from, to, thaws }, from which to which of the pattern's numbers, and when the first of the snow there began to
// melt (null: not yet). Such a heap is kept while its window is away, also with no snow left on it.
// `drawn` is how many pictures of heaps the drawer has made.
//
// sync() returns what falls in this step, for whoever draws that: a list, mostly the same empty one, of lumps { x, y, units, got, to, toY }.
//   x, y   where it starts, in page pixels: the middle of a column that showed, at the height of the edge it lay on
//   units  how much snow it is, in columns times units
//   got    when it last snowed on it (wall clock)
//   to     the owner of the heap it comes down on, and toY that edge's height; null and H when there is nothing below
// A lump that has come down to toY is handed to land(), which leaves some of it there, and is gone.
import { hash } from '../core.js';
import { nextSnow, snowsUntil } from './showers.js';

const FLOOR = 'floor', NOTHING = Object.freeze([]);
const TINY = 1e-6;                                       // (sums of fractions of a pixel aren't exact)

export function createField(kind, S, W, H, wall) {
  const cols = Math.ceil(W / S);
  return { kind, S, W, H, at: wall, fell: 0, heaps: new Map(), away: new Map(),
    landY: new Float64Array(cols).fill(H), landOwner: new Array(cols).fill(null), veil: new Uint8Array(cols),
    seen: null, mark: -1, due: Infinity, drawn: 0 };               // (sync's: the list of windows it saw last, a number made from the world, when something is due)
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

// How high snow may get on column c of n: long soft waves between a quarter and all of `max`, running out to nothing at both ends.
export function moundCap(seed, c, n, max, first = 0) {
  const at = first + c, wave = 0.5 + 0.3 * Math.sin(at / 14 + seed % 7) + 0.2 * Math.sin(at / 5.3 + seed % 5);
  return Math.max(0, Math.min(max, max * (0.25 + 0.75 * wave) + 0.5, Math.min(c + 1, n - c) * 0.8));
}

// ---------- growing and melting ----------
// Brings the snow from field.at up to `wall`, shower by shower: one call over a gap gives what many small ones give. As
// often as somebody wants to see it change; and once before `often` or `started` change, so that what fell until then counts as it was.
export function advance(field, wall, often, started) {
  if (wall < field.at) {                                 // the clock was set back: no time went by, and nothing fell later than now
    for (const heaps of [field.heaps, field.away]) for (const { got } of heaps.values()) for (let c = 0; c < got.length; c++) got[c] = Math.min(got[c], wall);
    field.fell = Math.min(field.fell, wall);
  }
  let t = field.at;
  const replay = wall - field.kind.melting.replay;
  if (t < replay) { melt(field, t, replay); t = replay; }
  while (t < wall) {
    const wet = Math.min(wall, snowsUntil(t, often, started));
    if (wet > t) { grow(field, t, wet); t = wet; continue; }
    const next = nextSnow(t, wall, often, started);
    melt(field, t, next); t = next;
  }
  field.at = wall;
}

function setHeight(heap, c, units, trod = heap.trod[c]) {
  if (!units) trod = 0;
  const { h, trod: pressed, show } = heap, was = h[c] + pressed[c], is = units + trod;
  if (!heap.dirty && show[c] && (Math.floor(is) !== Math.floor(was) || !is !== !was || Math.round(trod * 8) !== Math.round(pressed[c] * 8))) heap.dirty = heap.waits = true;   // (the last bit of it, too)
  h[c] = units; pressed[c] = trod;
}
// It is only `units` high now, without its prints: they are flat before any of the rest goes.
function goesDown(heap, c, units) { const h = Math.min(heap.h[c], units); setHeight(heap, c, h, units - h); }
// Its picture is wrong as it is: it can't wait.
function redraw(heap) { heap.dirty = true; heap.waits = false; }

// It snows from `from` to `to`: on every column that shows, and on all of the floor. A full one doesn't get higher, but what lies there is fresh again.
// Prints fill up while it does.
export function grow(field, from, to) {
  const { growing: { soon, soonIn, slow, pace: [least, most] }, prints: { fills } } = field.kind, seconds = (to - from) / 1000;
  if (seconds <= 0) return;
  field.fell = to;
  for (const heap of field.heaps.values()) {
    if (heap.goneAt != null) continue;
    const { seed, first, n, h, trod, cap, got, show } = heap, all = heap.owner === FLOOR;
    for (let c = 0; c < n; c++) {
      if (!all && !show[c]) continue;
      got[c] = to;
      const lies = h[c] + trod[c];
      if (lies >= cap[c] && !trod[c]) continue;
      const pace = least + (most - least) * hash(seed, first + c, 1), fast = soon / (soonIn / 1000) * pace;
      const quick = Math.min(seconds, Math.max(0, soon - lies) / fast), left = Math.max(0, trod[c] - seconds * fills * pace);
      setHeight(heap, c, Math.max(h[c], Math.min(cap[c], lies + quick * fast + (seconds - quick) * slow * pace) - left), left);
    }
  }
}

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
  field.at = wall;
  return left;
}
function lower(heap, units) {
  let left = false;
  for (let c = 0; c < heap.n; c++) if (heap.h[c]) { goesDown(heap, c, Math.max(0, heap.h[c] + heap.trod[c] - units)); left ||= heap.h[c] > 0; }
  return left;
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
  const { S, W, landY, landOwner, veil, kind: { heights } } = field, { owner, seed, max, y, x0, n, first, pieces, h, trod, cap, show, limit } = heap;
  const all = world.windowList(), need = (max + heights.air) * S, narrow = owner !== FLOOR && n < heights.narrow;
  // An edge shows where no window is in front of the rows of pixels right above and below it. (Below: one at the same height hides nothing above it.)
  const above = y - 1, below = y + 0.5, over = all.filter(w => w.t <= below && w.b > above);
  const low = owner === FLOOR ? all.filter(w => w.t < y - heights.under * S && w.b >= y - heights.near * S) : NOTHING;
  for (let c = 0; c < n; c++) {
    const x = x0 + (c + 0.5) * S, k = x >= 0 && x < W ? Math.floor(x / S) : -1, piece = pieceAt(pieces, x), roomy = piece !== null && piece.room >= need;
    const shows = piece && world.showsAt(ledge, x, above, over) && world.showsAt(ledge, x, below, over) ? 1 : 0;
    let units = roomy && !narrow ? max : 0;
    if (units) for (const w of low) if (x >= w.l && x < w.r) units = heights.under;
    if (shows !== show[c] || units !== limit[c]) { show[c] = shows; limit[c] = units; redraw(heap); }
    if (k < 0) continue;
    if (roomy && shows && y < landY[k]) { landY[k] = y; landOwner[k] = owner; }
    if (piece && !roomy && world.showsAt(ledge, x, y + 1, all)) veil[k] = 1;
  }
  // Every stretch with room gets a mound of its own, so that the snow runs out beside a notch, too.
  for (let from = 0, c = 0; c <= n; c++) if (c === n || !limit[c]) {
    for (let i = from; i < c; i++) cap[i] = moundCap(seed, i - from, c - from, max, first + from);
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
// How much of that is drawn at most: on the floor in front of a window that reaches down to it, less than lies there.
export function seenAt(field, heap, x) {
  const c = columnAt(field, heap, x);
  return c < 0 ? 0 : Math.min(heap.h[c], heap.limit[c]);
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
