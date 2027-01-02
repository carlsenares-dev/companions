// The snow that lies (engine/weather/field.js): how it grows and melts by the clock, and what it does when windows move, change size,
// go away and come back. On a made-up desktop, through the real engine/world.js. node --test tools/weather-field.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../engine/core.js';
import * as world from '../engine/world.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { snowedBetween, showerAt } from '../engine/weather/showers.js';
import { createField, advance, grow, melt, sync, land, setBottom, setOverFull, clear, tell, take, put, press, lotsOf, shelteredAt, shakenOff, mayLieAt, comesDownAt, snowMore } from '../engine/weather/field.js';
import { allSunk, brought, lay, lentAt } from './lib/snow-lays.mjs';
import { edgesOf, INSET } from './lib/cut-edges.mjs';

const S = 5, H = 1000, SECOND = 1000, MINUTE = 60 * SECOND, T0 = Date.UTC(2026, 11, 22);
const ASKED = 'only when asked for';                         // (no word for how often, so a slot never has a shower of its own)

// The world of one monitor as the desktop hands it in (to_world_in in desktop/src-tauri/src/system/mod.rs): the windows from the back to the front
// as { id: [left, top, right, bottom] }, clipped to the page; a taskbar at the bottom or none, or a Dock, which only lifts the
// floor; a camera notch [left, bottom, right]. Or that of preview/world.js, which has a castle and says nothing of a floor.
function desk(windows, { W, bar = 0, dock = 0, ceiling = 0, notch = null, spots = [], rest, castle, ahead, off = [] } = {}) {
  const surfaces = [], occluders = [], front = Object.keys(windows).length + 1;
  Object.entries(windows).forEach(([name, [l, t, r, b]], i) => {
    const id = `win:${name}`;
    if (r <= 0 || l >= W || b <= 0 || t >= H) return;
    if (t >= 0 && !off.includes(name)) surfaces.push(...edgesOf({ id, l, t, r }, { W, notch }));
    occluders.push({ id, ...(off.includes(name) && { walkable: false }), z: i + 1, l: Math.max(0, l), t: Math.max(0, t), r: Math.min(W, r), b: Math.min(H, b), ...(ahead?.[id] && { ahead: { id, z: i + 1, ...ahead[id] } }) });
  });
  const y = H - Math.max(bar, dock + 6);
  if (bar) occluders.push({ id: 'taskbar:1', z: front, l: 0, t: y + 2, r: W, b: H });
  surfaces.push(...spots);
  if (spots.some(s => s.ownerId === 'desktop')) occluders.push({ id: 'desktop', z: 0, l: 0, t: 0, r: 0, b: 0 });
  if (castle) return { viewport: { width: W, height: H }, home: { x: castle, y: H - 6, scale: S, doorX: castle + 12 * S }, surfaces, occluders, undersides: [] };
  return { viewport: { width: W, height: H, dpr: 1 }, ceiling, floor: { x1: 0, x2: W, y, z: bar ? front : front + 1, weight: 1.2, ...(rest ? { rest } : {}) }, surfaces, occluders };
}

// A page with these windows and its field, after the first look. to(windows): the next step, `ms` later, with the world as it is then.
let current = null;                                          // (the page whose world is the engine's)
function page(windows, { W = 1600, bottom = true, ...options } = {}) {
  let now = 100, snap = desk(windows, { W, ...options });
  const field = createField(SNOW_WEATHER, S, W, H, T0), look = gap => {
    if (current === field) world.refreshWorld();
    else { current = field; Object.assign(env, { S, W, H }); world.initWorld({ snapshot: () => snap }); }
    return sync(field, world, now, gap);
  };
  setBottom(field, bottom);                                  // (snow at the bottom, too)
  look();
  return { field, windows, floor: field.heaps.get('floor'),
    heap: name => field.heaps.get(`win:${name}`), away: name => field.away.get(`win:${name}`),
    to(next, { ms = 16, gap = false, ...changed } = {}) { now += ms; this.windows = next; Object.assign(options, changed); snap = desk(next, { W, ...options }); return look(gap); },
    wait(ms, gap = false) { now += ms; return look(gap); } };
}
const shift = ([l, t, r, b], x, y = 0) => [l + x, t + y, r + x, b + y];
const sum = list => list.reduce((a, b) => a + b, 0);
const units = lumps => sum(lumps.map(lump => lump.units));
const near = (a, b, by = 1e-6, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} is not ${b}`);
const same = (a, b, what) => { assert.equal(a.length, b.length, what); a.forEach((v, i) => near(v, b[i], 1e-6, `${what ?? ''} [${i}]`)); };
// As much, and the same form: how far it has settled in between differs by less than one can see.
const alike = (a, b, what) => { near(sum(a), sum(b), 0.01 * sum(b) + 0.01, what); a.forEach((v, i) => near(v, b[i], 0.4, `${what} [${i}]`)); };
const shown = heap => sum(heap.h.filter((_, c) => heap.show[c]));
// All the snow the columns can hold, fresh at T0.
const fill = field => lay(field, { at: T0 });
const HEIGHTS = SNOW_WEATHER.heights, MOST = HEIGHTS.window, { lots, units: BRINGS } = SNOW_WEATHER.landing;
const leftAfterShake = h => h * 0.3 < 2 ? 0 : h * 0.3;
const A = [100, 400, 900, 800], B = [1000, 500, 1500, 900], C = [300, 600, 1300, 950];   // (C in front of both, below their tops)
const APART = { a: A, b: B, c: C };

// ---------- growing and melting ----------
test('it comes to lie by the clock: a little after twenty seconds, more every minute, and never more than a column can hold', () => {
  const p = page({ a: [50, 400, 50 + 1500 + 2 * INSET, 700] }), heap = p.heap('a'), mean = () => sum(heap.h) / heap.n;
  assert.equal(heap.n, 300);
  let was = 0;
  for (const [ms, least, most] of [[20 * SECOND, 0.1, 0.8], [MINUTE, 0.6, 2.2], [3 * MINUTE, 1.6, 4], [5 * MINUTE, 2.2, 5.5]]) {
    advance(p.field, T0 + ms, ASKED, T0);
    assert.ok(mean() > was && mean() >= least && mean() <= most, `${mean()} units after ${ms / SECOND} s`);
    assert.ok(heap.h.every((h, c) => h >= 0 && h <= heap.cap[c] + 1e-9));
    was = mean();
  }
});

test('as much comes down whether flakes say where or not, and what they say is where', () => {
  // Of a page that is all one edge every lot comes to lie; where it is half full, half of it.
  const open = () => { const p = page({ a: [-INSET, 400, 1600 + INSET, 700] }), heap = p.heap('a'); grow(p.field, T0 - 1, T0); heap.cap.fill(1e6); heap.h.fill(10); for (const run of heap.runs) run.full = Infinity; return [p, heap]; };
  const [silent, alone] = open(), [spoken, heap] = open(), each = lotsOf(SNOW_WEATHER, S, 1600), more = h => sum(h) - 10 * h.length;
  near(each, lots * 320, 1e-9);
  // (On its own it's up to the clouds how much of that comes down on a page, but over minutes less than all.)
  grow(silent.field, T0, T0 + 60 * SECOND);
  assert.ok(more(alone.h) < 60 * each * BRINGS && more(alone.h) > 0.3 * 60 * each * BRINGS, `${more(alone.h)}`);
  for (let half = 0; half < 120; half++) {
    // (Far more than there is snow for. They say one of two places.)
    for (let i = 0; i < 200; i++) tell(spoken.field, heap, i % 2 ? 402 : 1202);
    grow(spoken.field, T0 + half * 500, T0 + (half + 1) * 500);
  }
  near(more(heap.h), 60 * each * BRINGS, 0.02 * 60 * each * BRINGS, 'all that the clock has, and no more:');
  const beside = [...heap.h].filter((_, c) => Math.abs(c - 80) > 40 && Math.abs(c - 240) > 40);
  assert.ok(beside.every(h => h === 10), 'only there');
});

test('told more than half a second needs, the oldest word goes; one of nothing, or from a window that is gone, brings nothing', () => {
  const p = page({ a: [-INSET, 400, 1600 + INSET, 700], b: [200, 600, 1400, 900] }), heap = p.heap('a'), other = p.heap('b');
  heap.cap.fill(1e6); heap.h.fill(10);
  for (let i = 0; i < 1000; i++) tell(p.field, heap, i < 900 ? 402 : 1202);
  grow(p.field, T0, T0 + 500);
  assert.equal(sum(heap.h.slice(0, 160)), 1600, 'where the old ones were nothing falls any more');
  assert.ok(sum(heap.h.slice(160)) > 1600);
  // (For half a second there are no others, so none falls by itself.)
  const before = sum(heap.h), some = Math.ceil(lotsOf(SNOW_WEATHER, S, 1600) / 2);
  clear(p.field, p.field.at); heap.h.fill(10);
  for (let i = 0; i < some; i++) tell(p.field, null, 0);
  grow(p.field, T0 + SECOND, T0 + 1.5 * SECOND);
  assert.ok(before > 3200 && sum(heap.h) === 3200, 'a flake that came down on nothing');
  p.field.heaps.delete('win:b');
  for (let i = 0; i < some; i++) tell(p.field, other, 800);
  grow(p.field, T0 + 2 * SECOND, T0 + 2.5 * SECOND);
  assert.ok(sum(heap.h) === 3200 && sum(other.h) === 0, 'one that came down on what is no longer there');
});

test('two windows alike are out of step', () => {
  const apart = [];
  for (let i = 0; i < 24; i++) {
    const p = page({ a: [60, 400, 660, 800], b: [900, 400, 1500, 800] }), from = T0 + i * 37 * MINUTE;
    p.field.at = from;
    // (Alike in how much they can hold, too.)
    for (const name of ['a', 'b']) p.heap(name).cap.fill(4);
    grow(p.field, from, from + MINUTE);
    const [a, b] = ['a', 'b'].map(name => sum(p.heap(name).h));
    apart.push(1 - Math.min(a, b) / Math.max(a, b));
  }
  apart.sort((a, b) => a - b);
  // (Each has hills of its own, too: tools/weather-hills.test.mjs.)
  assert.ok(apart[12] >= 0.1, `half of the time by a tenth or more: ${apart.map(v => v.toFixed(2))}`);
});

test('on an edge none lies before a flake could have come down that far, but for a snowfall somebody asked for', () => {
  let from = T0;
  while (!showerAt(from, 'often', 0)) from += MINUTE;
  const { start } = showerAt(from, 'often', 0), { fastest } = SNOW_WEATHER.landing, first = 800 / S / fastest * SECOND;       // (how long one takes to an edge 800 pixels down)
  const seen = (often, started, at, ms) => { const p = page({ a: [-INSET, 800, 1600 + INSET, 900] }); p.field.at = at; advance(p.field, at + ms, often, started); return sum(p.heap('a').h); };
  assert.equal(seen('often', 0, start, first - 50), 0);
  assert.ok(seen('often', 0, start, first + 4 * SECOND) > 0);
  assert.ok(seen(ASKED, T0, T0, 4 * SECOND) > 0, 'that one is all over the page at once');
});

test('prints fill only where something comes down, though all that shows is fresh', () => {
  const p = page({ a: A }), heap = p.heap('a');
  heap.cap.fill(5); heap.h.fill(2); heap.trod.fill(1); heap.got.fill(7);
  // (So much lies there that only a part of what comes down stays.)
  for (const half of [0, 1, 2]) { for (let i = 0; i < 100; i++) tell(p.field, heap, 304); grow(p.field, T0 + half * 500, T0 + (half + 1) * 500); }
  assert.ok(heap.got.every(got => got === T0 + 1.5 * SECOND));
  assert.ok(heap.trod[40] < 0.5);
  for (let c = 0; c < heap.n; c++) if (Math.abs(c - 40) > 12) { assert.equal(heap.trod[c], 1); assert.equal(heap.h[c], 2); }
});

test('without the bottom switched on nothing can lie on the floor, and what lies there is gone in a few seconds', () => {
  const p = page({ a: A }), { field } = p, land1 = { x: 1200, y: 400, units: 40, got: T0, to: 'floor', toY: H - 6 };
  fill(field);
  const window = sum(p.heap('a').h), lay1 = sum(p.floor.h);
  assert.ok(lay1 > 100 && field.landOwner.includes('floor') && field.edges.includes(p.floor));
  setBottom(field, false); p.wait(16);
  assert.ok(!field.landOwner.includes('floor') && !field.edges.includes(p.floor), 'no flake stops there any more');
  assert.ok(sum(p.floor.h) > 0.9 * lay1, 'not at once');
  let last = sum(p.floor.h);
  for (let i = 1; i <= 4 * SNOW_WEATHER.clearing.heaps / SECOND; i++) { advance(field, T0 + i * 250, ASKED, 0); p.wait(250); const now = sum(p.floor.h); assert.ok(now <= last); last = now; }
  near(last, 0);
  near(sum(p.heap('a').h), window, 1e-6, 'the window keeps its own');
  advance(field, T0 + 6 * MINUTE, ASKED, T0 + MINUTE); land(field, land1);
  assert.equal(sum(p.floor.h), 0, 'neither snows it there nor does a lump leave any');
  assert.ok(p.floor.cap.every(cap => cap === 0));
  // On again it begins with nothing.
  setBottom(field, true); p.wait(16);
  assert.equal(sum(p.floor.h), 0);
  advance(field, T0 + 12 * MINUTE, ASKED, T0 + 7 * MINUTE);
  assert.ok(sum(p.floor.h) > 100);
});

test('an app’s taskbar or a page without one: with the bottom off a new field has none there from the start', () => {
  for (const bar of [0, 48]) {
    const p = page({ a: A }, { bar, bottom: false });
    advance(p.field, T0 + 5 * MINUTE, ASKED, T0);
    assert.equal(sum(p.floor.h), 0);
    assert.ok(sum(p.heap('a').h) > 100);
  }
});

test('what lies below more than half under something that catches the snow is sheltered; the floor and a window without room shelter nobody', () => {
  const p = page({ a: A, high: [1000, 10, 1500, 900] }), { field } = p;
  assert.equal(shelteredAt(field, 200, 300, 600), true);
  assert.equal(shelteredAt(field, 200, 300, 400), false, 'on its top');
  assert.equal(shelteredAt(field, 60, 130, 600), false); assert.equal(shelteredAt(field, 60, 160, 600), true);
  assert.equal(shelteredAt(field, 1200, 1300, 600), false, 'no room for snow up there: it falls on in front of it');
  assert.equal(shelteredAt(field, 5, 60, H), false);
  assert.ok(mayLieAt(field, p.heap('a'), 500) > 0);
  p.to({ a: A, front: [450, 300, 550, 900] });
  assert.equal(mayLieAt(field, p.heap('a'), 500), 0);
});

test('one step over a gap gives what steps of a quarter second give', () => {
  // An hour with several showers, one of them asked for, beginning with snow that is old enough to melt in it.
  const started = T0 + 31 * MINUTE;
  let from = T0;
  while (snowedBetween(from, from + 58 * MINUTE, 'often', started).parts.length < 3 || snowedBetween(from, from + 12 * MINUTE, 'often', started).seconds) from += MINUTE;
  const start = () => {
    const p = page(APART);
    grow(p.field, from - 60 * MINUTE, from - 40 * MINUTE);
    p.field.at = from;
    return p;
  };
  const once = start(), often = start(), to = from + 58 * MINUTE;
  advance(once.field, to, 'often', started);
  let least = Infinity;
  for (let t = from; t < to;) { t = Math.min(to, t + 250); advance(often.field, t, 'often', started); least = Math.min(least, shown(often.heap('a'))); }
  assert.equal(least, 0, 'the old snow melted before the first shower');
  for (const [owner, heap] of once.field.heaps) { alike(heap.h, often.field.heaps.get(owner).h, owner); same(heap.got, often.field.heaps.get(owner).got, owner); }
  assert.ok(shown(once.heap('a')) > 100);
});

test('snow that was due to melt before a shower in the gap is gone by then', () => {
  const p = page(APART), fresh = page(APART), started = T0 + 57 * MINUTE;
  fill(p.field);
  advance(p.field, started + MINUTE, ASKED, started);
  fresh.field.at = started; advance(fresh.field, started + MINUTE, ASKED, started);
  same(p.heap('a').h, fresh.heap('a').h);
  assert.ok(shown(p.heap('a')) > 0);
});

test('what lies more than an hour back is only melted', () => {
  const p = page(APART), started = T0 + MINUTE;
  advance(p.field, started + 5 * MINUTE + 61 * MINUTE, ASKED, started);
  assert.equal(shown(p.heap('a')), 0);
  assert.ok(p.heap('a').got.every(got => got === 0), 'and leaves no trace');
});

test('it lies for 45 dry minutes and is gone 10 minutes later, thin places first', () => {
  const p = page(APART), heap = fill(p.field) && p.heap('a'), full = [heap, p.floor].map(({ h }) => sum(h));
  for (let t = T0; t < T0 + 45 * MINUTE;) advance(p.field, t += MINUTE, ASKED, 0);
  [heap, p.floor].forEach(({ h }, i) => near(sum(h), full[i], 1e-6, 'all there after 45 minutes'));
  // (It has settled until then, and melts as it lies there.)
  const [window, floor] = [heap, p.floor].map(({ h }) => h.slice());
  advance(p.field, T0 + 50 * MINUTE, ASKED, 0);
  same(heap.h, window.map(h => Math.max(0, h - MOST / 2)), 'a window after 50');
  same(p.floor.h, floor.map(h => Math.max(0, h - HEIGHTS.floor / 2)), 'the floor after 50');
  for (let t = T0 + 50 * MINUTE; t < T0 + 55 * MINUTE;) advance(p.field, t += 250, ASKED, 0);
  for (const { owner, h } of p.field.heaps.values()) assert.ok(h.every(v => v === 0), owner);
});

test('thawing, clearing and shaking leave the expected heights in a layer', () => {
  const p = page({ a: A }), { field } = p, heap = p.heap('a');
  const heights = [3.99, 4, 5, 6], at = 40, left = () => heap.h.slice(at, at + heights.length);
  const { melting, clearing } = SNOW_WEATHER, thaw = T0 + melting.lies;
  // Both take off three units, preserving the fractional height of the thinnest column.
  heap.h.set(heights, at); heap.got.fill(T0);
  melt(field, thaw, thaw + 3 * melting.melts / heap.most);
  same(left(), [0.99, 1, 2, 3], 'after thawing');
  heap.h.set(heights, at);
  clear(field, T0 + 3 * clearing.heaps / heap.most);
  same(left(), [0.99, 1, 2, 3], 'after clearing');
  // A shake leaves 30 percent, but drops a remainder under 1.2 units.
  heap.h.set(heights, at);
  p.to({ a: shift(A, 10) });
  same(left(), [0, 1.2, 1.5, 1.8], 'after shaking');
});

test('a full column ends the way of a flake like any other, also one that can hold none', () => {
  const p = page({ a: A }), heap = fill(p.field) && p.heap('a');
  for (let c = 0; c < heap.n; c++) {
    const x = heap.x0 + (c + 0.5) * S;
    assert.equal(comesDownAt(p.field, x, heap.y - 60, x, heap.y + 1).heap, heap, `column ${c}, ${heap.h[c]} of ${heap.cap[c]}`);
  }
});

test('a full column that shows is fresh again after a shower, a covered one is not, and grows no higher', () => {
  const windows = { a: A, front: [500, 300, 1200, 700] }, p = page({ a: A });
  fill(p.field); p.to(windows);
  const { h, got, show, cap } = p.heap('a'), before = sum(h), started = T0 + 10 * MINUTE;
  assert.ok(show.includes(0) && show.includes(1));
  const low = show.indexOf(0) + 5, open = 20;                // (one behind the window and one in the open that had less)
  h[low] = h[open] = 1;
  advance(p.field, started + 20 * MINUTE, ASKED, started);
  for (let c = 0; c < h.length; c++) {
    assert.ok(h[c] <= cap[c] + 1e-9, 'never over its cap');
    assert.equal(got[c], show[c] ? started + 5 * MINUTE : T0, `column ${c}`);
    if (!show[c] && c !== low) assert.equal(h[c], cap[c], 'as full as before where it is covered');
  }
  assert.ok(h[open] > 0.8 * cap[open] && Math.abs(before - sum(h) - 2 * (MOST - 1)) < 1e-6, 'the hollow is filled up from beside it, and nothing comes on top');
  assert.equal(h[low], 1);
});

test('while it snows nothing melts, not even old snow behind a window', () => {
  const p = page({ a: A, front: [500, 300, 1200, 700] }), heap = p.heap('a'), covered = heap.show.indexOf(0) + 10, started = T0 + 46 * MINUTE;
  heap.h[covered] = 3; heap.got[covered] = T0;
  advance(p.field, started, ASKED, 0);
  const left = heap.h[covered];
  near(left, 3 - MOST / 10);
  advance(p.field, started + 5 * MINUTE, ASKED, started);
  assert.equal(heap.h[covered], left);
  advance(p.field, started + 6 * MINUTE, ASKED, started);
  near(heap.h[covered], left - MOST / 10, 1e-6, 'and after it goes on where it was');
});

test('in the preview the floor is behind every window and ends at the castle: behind them it stays fresh, and grows only where flakes can get', () => {
  const p = page({ tall: [200, 100, 1200, H] }, { castle: 1450 }), { h, got, show } = p.floor;
  assert.deepEqual([show[10], show[60], show[260]], [1, 0, 1]);
  lay(p.field, { units: 0.5 });
  const before = h.slice(), open = [...h.keys()].filter(c => show[c] && c < 290), behind = [...h.keys()].filter(c => !show[c]);
  grow(p.field, T0, T0 + 2 * MINUTE);
  assert.ok(sum(open.map(c => h[c] - before[c])) > 20);
  assert.ok(behind.length > 150 && sum(behind.map(c => h[c])) > 0 && behind.every(c => h[c] === before[c]));
  assert.ok(got.every(t => t === T0 + 2 * MINUTE));
  assert.equal(sum(h.slice(290)), 0);
  assert.ok(sum(p.heap('tall').h) > 100);
});

test('a clock that is set back lets no time go by', () => {
  const p = page(APART);
  fill(p.field);
  const heap = p.heap('a'), before = sum(heap.h), back = T0 - 90 * MINUTE;
  advance(p.field, back, 'often', T0 - 100 * MINUTE);
  near(sum(heap.h), before);
  assert.ok(heap.got.every(got => got === back || got === 0), 'nothing fell later than now');
  advance(p.field, back + 44 * MINUTE, ASKED, 0);
  near(sum(heap.h), before);
  advance(p.field, back + 55 * MINUTE, ASKED, 0);
  assert.equal(shown(heap), 0);
});

test('its picture is drawn again when an eighth of a unit changed where it shows, else not', () => {
  const p = page({ a: A, front: [500, 300, 700, 700] }), heap = p.heap('a');
  heap.dirty = false;
  heap.h.fill(1.05); heap.cap.fill(5);
  brought(p.field, heap, 300, 0.05);
  assert.ok(sum(heap.h) > 1.05 * heap.n && !heap.dirty, 'a little');
  brought(p.field, heap, 300, 2);
  assert.ok(heap.dirty && heap.waits, 'more, and that may wait a moment');
  heap.h.fill(3.98); heap.got.fill(T0); heap.dirty = false;
  melt(p.field, T0 + 45 * MINUTE, T0 + 45 * MINUTE + 3 * SECOND);
  assert.equal(heap.dirty, false);
  melt(p.field, T0 + 45 * MINUTE + 3 * SECOND, T0 + 48 * MINUTE);
  assert.equal(heap.dirty, true);
  // (One that is as high as it can get is so but for the last digit, now a little more and now a little less.)
  heap.h.fill(5); heap.got.fill(T0); heap.dirty = false;
  for (let i = 0; i < 6; i++) { if (i % 2) put(p.field, heap, 300, 1e-12, T0); else take(p.field, heap, 300, 1e-12); assert.equal(heap.dirty, false); }
});

// ---------- where there is snow ----------
test('snow lies on the tops of windows and on the floor, on nothing else', () => {
  const spot = (id, ownerId, kind, x1, x2, y, extra) => ({ id, ownerId, kind, x1, x2, y, weight: 1, app: 'Editor', ...extra });
  const p = page({ a: A, b: B }, { bar: 48, spots: [
    spot('win:a:search:top', 'win:a', 'edge', 300, 700, A[1]),               // (as high as its window's top, but inside the app)
    { id: 'win:a:box0', ownerId: 'win:a', kind: 'edge', x1: 300, x2: 700, y: A[1] + 40, weight: 4 },   // (the preview's search box says no app)
    spot('win:a:line:t', 'win:a', 'text', 200, 800, A[1] + 90),
    { id: 'win:b:pill', ownerId: 'win:b', kind: 'pill', x1: B[0] + 4, x2: B[2] - 4, y: B[1], weight: 1 },
    spot('desktop:icon:top', 'desktop', 'edge', 1520, 1590, 300),
    { id: 'desktop:top', ownerId: 'desktop', kind: 'edge', x1: 0, x2: 1600, y: 0, weight: 1 },         // (its entry has no area)
    spot('taskbar:1:search:top', 'taskbar:1', 'edge', 300, 600, H - 46),
    { id: 'gone:top', ownerId: 'gone', kind: 'edge', x1: 0, x2: 500, y: 100, weight: 2 },
  ] });
  assert.deepEqual([...p.field.heaps.keys()].sort(), ['floor', 'win:a', 'win:b']);
  assert.deepEqual(p.heap('a').pieces, [{ x1: 104, x2: 896, room: 400 }]);
  assert.equal(p.heap('a').n, Math.floor(792 / S));
  assert.equal(p.heap('a').max, HEIGHTS.window); assert.equal(p.floor.max, HEIGHTS.floor);
});

test('a window beside a camera notch has one heap, with none under the notch', () => {
  const p = page({ a: [100, 40, 1500, 700] }, { notch: [700, 32, 900], ceiling: 0 }), heap = p.heap('a');
  assert.equal(p.field.heaps.size, 2);
  assert.equal(heap.pieces.length, 3);
  assert.equal(heap.n, Math.floor(1392 / S));
  advance(p.field, T0 + 4 * MINUTE, ASKED, T0);
  heap.h.forEach((h, c) => { const x = heap.x0 + (c + 0.5) * S; if (x > 700 && x < 900) assert.equal(h, 0); });
  const at = x => heap.h[Math.floor((x - heap.x0) / S)];
  advance(p.field, T0 + 7 * MINUTE, ASKED, 0);
  assert.ok(at(500) > 1 && at(1100) > 1);
  assert.ok(at(698) < 1 && at(902) < 1, 'and it runs out on both sides of it');
  p.to({ a: [100, 40, 1500, 700] }, { notch: null });        // (only its edge is another one)
  assert.equal(heap.pieces.length, 1); assert.ok(heap.cap[120] > 1);
});

for (const [what, window, options, pace] of [
  ['out over the left side of the screen', [100, 400, 900, 800], {}, -35],
  ['out over the right side', [700, 400, 1500, 800], {}, 35],
  ['so that it begins under a camera notch without room for snow', [660, 32, 1500, 700], { notch: [700, 32, 900] }, 9],
]) test(`the snow goes along with a window that is dragged ${what}`, () => {
  const p = page({ a: window, b: B }, options), of = (heap, k) => heap.h[k - heap.first];
  fill(p.field);
  p.to({ a: shift(window, pace), b: B });                    // (what the first move shakes off is gone now)
  const heap = p.heap('a'), before = { ...heap, h: heap.h.slice() }, place = heap.x0 - heap.first * S;
  for (let k = 2; k < 20; k++) p.to({ a: shift(window, k * pace), b: B });
  assert.equal(p.heap('a'), heap);
  near(heap.x0 - heap.first * S, place + 18 * pace, 1e-6, 'its pattern');
  let seen = 0;
  for (let k = heap.first; k < heap.first + heap.n; k++) if (heap.cap[k - heap.first] > 2 && before.cap[k - before.first] > 2) { near(of(heap, k), of(before, k), 1e-6, `column ${k}`); seen++; }
  assert.ok(seen > 30, `${seen}`);
});

test('no snow without room above the window, nor on a very narrow one', () => {
  const need = (HEIGHTS.least + HEIGHTS.air) * S;
  for (const [ceiling, top, has] of [[0, need, true], [0, need - 1, false], [0, 0, false], [30, 30 + need, true], [30, 29 + need, false], [30, 30, false]]) {
    const p = page({ a: [100, top, 900, 800] }, { ceiling });
    fill(p.field);
    assert.equal(sum(p.heap('a').h) > 0, has, `${top} under ${ceiling}`);
    assert.equal(p.heap('a').limit.some(Boolean), has);
    // Flakes don't stop there but fall on in front of it, a thin veil.
    assert.equal(p.field.veil[100], has ? 0 : 1);
    assert.equal(p.field.landOwner[100], has ? 'win:a' : 'floor');
  }
  for (const [columns, has] of [[12, true], [11, false]]) {
    const p = page({ a: [100, 400, 100 + columns * S + 2 * INSET, 800] });
    fill(p.field);
    assert.equal(sum(p.heap('a').h) > 0, has, `${columns} columns`);
  }
  // Where the screen begins can change by itself (a menu bar that comes out).
  const under = page({ a: [100, 50, 900, 800] });
  fill(under.field); under.to(under.windows, { ceiling: 30 });
  assert.equal(sum(under.heap('a').h), 0);
  // Maximized, a window loses what it had.
  const p = page({ a: A, b: B });
  fill(p.field); p.to({ a: [0, 0, 1600, 950], b: B });
  assert.equal(sum(p.heap('a').h), 0);
});

test('on the floor only a little is drawn before a window that reaches down to it, and more is kept', () => {
  const p = page({ a: A }), before = () => p.floor.limit[60], column = 60, all = HEIGHTS.floor;
  fill(p.field);
  const full = p.floor.h.slice();
  assert.equal(before(), all);
  p.floor.dirty = false;
  p.to({ a: [100, 400, 900, H - 6 - S] });
  assert.equal(before(), HEIGHTS.under);
  assert.equal(p.floor.limit[10], all, 'beside it as always');
  assert.ok(p.floor.dirty);
  same(p.floor.h, full);
  p.to({ a: [100, 400, 900, H - 7 - S] });
  assert.equal(p.floor.limit[column], all, 'more than a unit above the floor');
  p.to({ a: [100, H - 6 - 3 * S, 900, H] });
  assert.equal(p.floor.limit[column], all, 'not a window that is all down there');
  assert.ok(page({ a: A }, { bar: 48 }).floor.limit.every(units => units === all), 'nor the taskbar it lies on');
});

test('the floor has snow where the world lets companions rest, and keeps it when it moves up or down', () => {
  const p = page({ a: A }, { rest: [[200, 500], [900, 1400]] });
  fill(p.field);
  p.floor.h.forEach((h, c) => { const x = (c + 0.5) * S; if (!(x > 200 && x < 500) && !(x > 900 && x < 1400)) assert.equal(h, 0); });
  assert.ok(sum(p.floor.h.slice(40, 100)) > 20 && sum(p.floor.h.slice(180, 280)) > 20);
  const q = page({ a: A });
  fill(q.field);
  const before = q.floor.h.slice();
  assert.equal(q.to({ a: A }, { dock: 54 }).length, 0);
  assert.equal(q.floor.y, H - 60);
  assert.equal(q.field.landY[0], H - 60);
  assert.equal(q.floor.x0, 0);
  same(q.floor.h, before);
});

test('for each column of the page it is known where a flake lands', () => {
  const p = page({ a: A, b: B, c: C }), at = x => [p.field.landY[x / S], p.field.landOwner[x / S]];
  assert.deepEqual([at(0), at(200), at(500), at(950), at(1200), at(1595)], [[H - 6, 'floor'], [400, 'win:a'], [400, 'win:a'], [600, 'win:c'], [500, 'win:b'], [H - 6, 'floor']]);
  p.to({ a: A, b: B, c: [300, 300, 600, 900] });            // (now in front of a part of a's top)
  assert.deepEqual([at(200), at(500), at(800)], [[400, 'win:a'], [300, 'win:c'], [400, 'win:a']]);
  p.to({ a: A, b: B, c: [0, 0, 1600, 900] });                // (maximized: what is behind it can't be landed on)
  assert.deepEqual([at(200), at(1200)], [[H - 6, 'floor'], [H - 6, 'floor']]);
});

test('of two windows at the same height the one in front has the snow where they overlap, and nothing falls there from the one behind', () => {
  const left = [100, 400, 700, 800], right = [500, 400, 1100, 800], covered = (heap, [l, , r]) => [...heap.h.keys()].filter(c => { const x = heap.x0 + (c + 0.5) * S; return x >= l && x < r; });
  for (const [behind, front] of [['a', 'b'], ['b', 'a']]) {
    const boxes = { a: left, b: right }, p = page({ [behind]: boxes[behind], [front]: boxes[front] }), under = p.heap(behind), over = p.heap(front), shared = covered(under, boxes[front]);
    assert.ok(shared.length >= 39 && over.show.every(shows => shows === 1), `${front} in front`);
    assert.ok(shared.every(c => !under.show[c]) && under.show.includes(1));
    for (let x = 510; x < 690; x += S) assert.equal(p.field.landOwner[x / S], `win:${front}`);
    fill(p.field);
    assert.ok(shared.every(c => !under.h[c]) && shown(under) > 100 && shown(over) > 100);
    // The one behind closes: only what lay beside the other one falls.
    const beside = shown(under);
    p.to({ [front]: boxes[front] });
    const lumps = p.wait(250);
    near(units(lumps), beside, 1e-6);
    assert.ok(lumps.length > 5 && lumps.every(({ x }) => x < boxes[front][0] || x >= boxes[front][2]));
  }
  // The other one is brought to the front: what lay there on the one now behind isn't seen, but it is still there when that is in front again.
  const p = page({ a: left, b: right }), before = fill(p.field) && p.heap('b').h.slice(), shared = covered(p.heap('b'), left);
  p.to({ b: right, a: left });
  assert.ok(shared.every(c => !p.heap('b').show[c]) && p.heap('a').show.every(Boolean));
  same(p.heap('b').h, before);
  p.to({ a: left, b: right });
  assert.ok(p.heap('b').show.every(Boolean)); same(p.heap('b').h, before);
  // The one in front only a little higher or lower: each has its snow where it can be seen.
  p.to({ a: left, b: [500, 420, 1100, 800] });
  assert.ok(p.heap('a').show.every(Boolean) && covered(p.heap('b'), left).every(c => p.heap('b').show[c]));
});

// ---------- what happens to the windows ----------
test('while nothing changes a step makes nothing: the same empty list, no garbage', () => {
  const p = page(APART), { field } = p;
  fill(field);
  const nothing = sync(field, world, 1000);
  assert.equal(nothing.length, 0);
  assert.equal(sync(field, world, 1016), nothing);
  // (Numbers on their way take 16 bytes each until the code is warm; looking at the world again would take thousands. The middle one of
  // many short rounds: in a few of them memory is cleaned up.)
  const steps = 300, bytes = step => Array.from({ length: 31 }, () => {
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < steps; i++) step(i);
    return (process.memoryUsage().heapUsed - before) / steps;
  }).sort((a, b) => a - b)[15];
  for (const [what, step] of [['sync', i => sync(field, world, 2000 + i * 16)], ['advance', () => advance(field, field.at, 'often', 0)]]) {
    const each = bytes(step);
    assert.ok(each < 100, `${what}: ${each} bytes a step`);
  }
});

for (const [name, windows] of [['one window', { a: A }], ['three windows', APART]]) {
  test(`${name}: moved, it shakes off most of its snow, once per drag`, () => {
    const p = page(windows), heap = p.heap('a');
    fill(p.field);
    const before = heap.h.slice(), y = heap.y;
    let lumps = p.to({ ...windows, a: shift(A, 4, 0) });
    near(units(lumps), sum(before) - sum(before.map(leftAfterShake)), 1e-6);
    assert.ok(lumps.length > 5 && lumps.length <= 24, `${lumps.length} lumps`);
    for (const lump of lumps) { assert.equal(lump.y, y); assert.ok(lump.x > A[0] && lump.x < A[2]); assert.equal(lump.got, T0); }
    same(heap.h, before.map(leftAfterShake), 'a third of the hills stays where there is enough of it');
    const rest = heap.h.slice();
    // Ten more steps of the same drag: it goes along until it has stood still.
    for (let i = 1; i <= 10; i++) assert.equal(p.to({ ...windows, a: shift(A, 4 + i * 9, i * 7) }, { ms: i % 3 ? 16 : 240 }).length, 0, `step ${i}`);
    same(heap.h, rest);
    assert.equal(heap.x0, A[0] + INSET + 94); assert.equal(heap.y, A[1] + 70);
    assert.equal(p.wait(SNOW_WEATHER.slips.still).length, 0);
    lumps = p.to({ ...windows, a: shift(A, 94, 80) });
    near(units(lumps), sum(rest) - sum(rest.map(leftAfterShake)), 1e-6);
  });

  test(`${name}: a tremble of a pixel shakes nothing, a slow pull does once it has gone further`, () => {
    const p = page(windows);
    fill(p.field);
    for (const x of [1, 0, -1, 0, 1]) assert.equal(p.to({ ...windows, a: shift(A, x, 0) }).length, 0);
    assert.equal(p.to({ ...windows, a: shift(A, 0, 1) }).length, 0);
    assert.ok(p.to({ ...windows, a: shift(A, 2, 0) }).length > 0);
  });

  test(`${name}: resized, its columns stay where they are on the screen and nothing falls`, () => {
    const p = page(windows), heap = p.heap('a');
    fill(p.field);
    const x = c => heap.x0 + c * S, on = new Map([...heap.h].map((h, c) => [x(c), h]));
    const check = (next, what) => {
      assert.equal(p.to({ ...windows, a: next }).length, 0, what);
      assert.ok(heap.x0 >= next[0] + INSET && x(heap.n) <= next[2] - INSET && heap.x0 < next[0] + INSET + S, `${what}: it fills the edge`);
      // (Near its ends it runs out, wherever those are now.)
      for (let c = 0; c < heap.n; c++) near(heap.h[c], Math.min(on.get(x(c)) ?? 0, heap.cap[c]), 1e-6, `${what}, column ${c}`);
      for (let c = 0; c < heap.n; c++) if (heap.h[c]) on.set(x(c), heap.h[c]); else on.delete(x(c));
      for (const at of on.keys()) if (at < heap.x0 || at >= x(heap.n)) on.delete(at);
    };
    const { first, cap } = heap, middle = cap[80];
    check([100, 400, 820, 800], 'narrower on the right');
    check([100, 400, 943, 800], 'wider on the right');
    assert.equal(heap.first, first);
    check([61, 400, 943, 800], 'wider on the left');
    assert.equal(heap.first, first - 7);
    near(heap.cap[87], middle, 1e-6, 'the pattern stays in place, too:');
    check([212, 400, 943, 800], 'narrower on the left');
    for (let i = 1; i <= 7; i++) check([212 + i * 2, 400, 943, 800], 'by less than a column at a time');
    check([200, 400, 960, 800], 'on both sides at once');
    // And dragged after that it shakes like any other, but not by a pixel.
    assert.equal(p.to({ ...windows, a: [201, 400, 961, 800] }).length, 0);
    assert.ok(p.to({ ...windows, a: [204, 400, 964, 800] }).length > 0);
  });

  test(`${name}: back where its snow still hangs or was put away, it has all of it`, () => {
    for (const ms of [100, 5000]) {
      const p = page(windows);
      fill(p.field);
      const before = p.heap('a').h.slice(), { a, ...others } = windows;
      // (One of several hangs for 250 ms; the only one, or one of several gone at once, is put away.)
      assert.equal(p.to(ms === 100 ? others : {}).length, 0);
      if (ms === 5000 || name === 'one window') assert.ok(p.away('a') && !p.heap('a'));
      assert.equal(p.to(windows, { ms }).length, 0);
      same(p.heap('a').h, before);
      assert.equal(p.field.away.size, 0);
      for (let i = 0; i < 40; i++) assert.equal(p.wait(50).length, 0, 'and nothing falls later');
      same(p.heap('a').h, before);
      // Somewhere else and of another width: with its snow, counted from the left.
      p.to(ms === 100 ? others : {});
      assert.equal(p.to({ ...windows, a: [700, 300, 1100, 700] }, { ms: 60 }).length, 0);
      const { h, cap, x0, n } = p.heap('a');
      assert.equal(x0, 704); assert.equal(n, 78);
      same(h, before.slice(0, n).map((v, c) => Math.min(v, cap[c])));
    }
  });
}

test('a shaking window sheds the thin layer alongside the hills, with all the visible snow accounted for', () => {
  const p = page({ a: A }), heap = p.heap('a');
  heap.h.set(heap.h.map((_, c) => c < 40 ? 0.3 : c < 90 ? 4 : 11));
  heap.trod[90] = 0.5;
  const had = sum(heap.h), before = heap.h.slice();
  assert.equal(p.to({ a: shift(A, 0.5) }).length, 0);
  same(heap.h, before, 'a nudge leaves even the thin snow alone');
  const lumps = p.to({ a: shift(A, 20) });
  assert.ok(lumps.length && heap.h.some(h => h >= 3));
  assert.ok(heap.h.every(h => h === 0 || h >= SNOW_WEATHER.windows.remainder));
  near(units(lumps) + sum(heap.h), had);                    // (what feet pressed down isn't counted: it lies as a hollow)
});

test('a film of snow too thin to be seen is gone with the first drag, and nothing falls for it', () => {
  const p = page({ a: A }), heap = p.heap('a');
  heap.h.fill(0.3);
  assert.equal(p.to({ a: shift(A, 10) }).length, 0);
  assert.equal(sum(heap.h), 0);
});

test('snow coming down on a shaken window can lie there again only after it stands still', () => {
  const p = page({ a: A }), { field } = p, heap = p.heap('a'), { still } = SNOW_WEATHER.slips;
  heap.h.fill(4);
  p.to({ a: shift(A, 10) }, { ms: 50 });
  const layer = heap.h.slice();
  near(layer[20], 1.2, 1e-6, 'the shake leaves a layer');
  for (let i = 1; i <= 8; i++) {
    if (i > 1) p.to({ a: shift(A, 10 * i) }, { ms: 50 });
    const x = heap.x0 + 100;
    assert.equal(comesDownAt(field, x, heap.y - 20, x, heap.y + S).heap, null);
    for (let n = 0; n < 20; n++) tell(field, heap, x);
    advance(field, field.at + 1000, ASKED, T0);
    snowMore(field, MINUTE, false, T0, field.at, true);
    brought(field, heap, x, 20);
    land(field, { to: heap.owner, toY: heap.y, x, units: 20, got: field.at });
    same(heap.h, layer, `step ${i}: the layer stays as it was`);
  }
  p.wait(still - 1);
  const x = heap.x0 + 100;
  brought(field, heap, x, 20);
  same(heap.h, layer, 'just before the window counts as still');
  p.wait(1);
  assert.equal(comesDownAt(field, x, heap.y - 20, x, heap.y + S).heap, heap);
  brought(field, heap, x, 20);
  assert.ok(sum(heap.h) > sum(layer), 'the layer grows again');
});

test('of another width its snow stays where it is on the screen, whichever ends moved and however far each', () => {
  const [l, t, r, b] = A;
  for (const [what, next, falls = false] of [
    ['the left end further than the right one, the same way', [l + 80, t, r + 20, b]], ['the right end further, the same way', [l + 20, t, r + 80, b]], ['both to the left', [l - 60, t, r - 25, b]],
    ['the left end', [l + 80, t, r, b]], ['the right end', [l, t, r - 80, b]], ['both outwards', [l - 40, t, r + 90, b]],
    ['the upper left corner', [l + 80, t + 30, r, b], true], ['the upper right corner', [l, t + 30, r + 80, b], true],
  ]) {
    const p = page({ a: A, b: [1000, 700, 1500, 900] }), heap = fill(p.field) && p.heap('a'), at = x => Math.floor((x - heap.x0) / S), xs = [300, 402, 555, 700];
    for (const x of xs) heap.got[at(x)] = T0 - x;          // (each of these columns known by when it snowed there)
    assert.equal(p.to({ a: next, b: [1000, 700, 1500, 900] }).length > 0, falls, what);
    for (const x of xs) assert.equal(heap.got[at(x)], T0 - x, `${what}: the snow at ${x}`);
    assert.ok(heap.x0 >= next[0] + INSET && heap.x0 < next[0] + INSET + S && heap.x0 + heap.n * S <= next[2] - INSET, `${what}: it fills the edge`);
  }
  // One that is pulled down over the page's right edge, where its right end can't be seen to go on, takes its snow along.
  const p = page({ a: [1000, 400, 1700, 800], b: B }), heap = fill(p.field) && p.heap('a');
  heap.got[20] = T0 - 7;
  p.to({ a: [1040, 430, 1740, 830], b: B });
  assert.deepEqual([heap.x0, heap.got[20]], [1044, T0 - 7]);
});

test('moved and of another width at once, it shakes and counts its columns from the left', () => {
  const p = page(APART);
  fill(p.field);
  const before = p.heap('a').h.slice();
  assert.ok(p.to({ ...APART, a: [20, 300, 500, 800] }).length > 0);
  const { h, cap, x0, n } = p.heap('a');
  assert.equal(x0, 24); assert.equal(n, Math.floor(472 / S));
  same(h, before.slice(0, n).map((v, c) => Math.min(leftAfterShake(v), cap[c])));
});

test('put somewhere else at the same height, narrower or wider, it takes its snow along', () => {
  const next = [900, 400, 1500, 800];
  let p = page({ a: A, b: B });
  fill(p.field);
  let before = p.heap('a').h.slice();
  assert.ok(p.to({ a: next, b: B }).length > 0, 'it shakes');
  let { h, cap, x0 } = p.heap('a');
  assert.equal(x0, 904);
  same(h, [...h].map((_, c) => Math.min(leftAfterShake(before[c] ?? 0), cap[c])));
  // Back from another Space it has all of it, wherever it is now.
  p = page({ a: A });
  fill(p.field);
  before = p.heap('a').h.slice();
  p.to({});
  p.to({ a: [300, 400, 1100, 800] }, { ms: 5000 });
  ({ h, cap, x0 } = p.heap('a'));
  assert.equal(x0, 304);
  same(h, [...h].map((_, c) => Math.min(before[c] ?? 0, cap[c])));
});

test('a window half a pixel wider than a whole number only moves, though its width goes up and down by one', () => {
  for (const pace of [0.3, 1, 7.3]) {
    const at = x => [Math.round(x), 400, Math.round(x + 500.5), 800], p = page({ a: at(100), b: [1300, 900, 1500, 1000] }), heap = fill(p.field) && p.heap('a');
    const from = heap.x0, marked = [20, 50, 80];
    for (const c of marked) heap.got[c] = T0 - c;
    let x = 100, fell = 0;
    for (let i = 0; i < 270 / pace; i++) { x += pace; fell += p.to({ a: at(x), b: [1300, 900, 1500, 1000] }).length > 0; }
    assert.equal(fell, 1, `${pace} a step: it shakes once`);
    assert.ok(Math.abs(heap.x0 - from - (at(x)[0] - 100)) < S, `${pace} a step: its first column went along`);
    for (const c of marked) assert.equal(heap.got[c], T0 - c, `${pace} a step: column ${c} too`);
    // And made wider afterwards it leaves its snow where it is, a pixel at a time and at once.
    p.wait(600);
    const there = heap.x0 + 50 * S, [l, t, r, b] = at(x), on = X => heap.got[Math.floor((X - heap.x0) / S)];
    for (let i = 1; i <= 30; i++) p.to({ a: [l - i, t, r, b], b: [1300, 900, 1500, 1000] });
    assert.ok([-S, 0, S].some(d => on(there + d + 1) === T0 - 50), `${pace}: a pixel at a time`);
    p.to({ a: [l + 1, t, r, b], b: [1300, 900, 1500, 1000] });
    assert.ok([-S, 0, S].some(d => on(there + d + 1) === T0 - 50), `${pace}: back in one go`);
  }
});

test('of a covered part nothing is seen to fall: it is simply gone', () => {
  const front = [500, 300, 1200, 700], windows = { a: A, b: B, front };
  for (const next of [{ ...windows, a: shift(A, 0, 50) }, { b: B, front }]) {
    const p = page({ a: A, b: B });
    fill(p.field); p.to(windows);
    const heap = p.heap('a'), seen = shown(heap), stays = sum(heap.h.filter((_, c) => heap.show[c]).map(leftAfterShake));
    assert.ok(seen > 50 && sum(heap.h) - seen > 50);
    const gone = !next.a, lumps = [...p.to(next), ...p.wait(260)];
    near(units(lumps), seen - (gone ? 0 : stays), 1e-6);
    for (const lump of lumps) assert.ok(lump.x < front[0]);
    if (gone) assert.equal(p.heap('a'), undefined);
    else heap.h.forEach((h, c) => { if (!heap.show[c]) assert.ok(h < MOST * 0.3 + 1e-6, 'shaken off there, too'); });
  }
});

test('switching off one, several or all windows treats their snow as if those windows closed', () => {
  for (const off of [['a'], ['a', 'b'], ['a', 'b', 'c']]) {
    const p = page(APART);
    fill(p.field);
    const before = p.heap('a').h.slice();
    assert.deepEqual(p.to(APART, { off }), []);
    assert.equal(p.field.landOwner[40], 'floor');
    const fell = p.wait(250);
    assert.equal(fell.length > 0, off.length === 1);
    for (const name of off) assert.equal(p.heap(name), undefined);
    p.to(APART, { off: [] });
    assert.equal(p.field.landOwner[40], 'win:a');
    if (off.length === 1) assert.equal(sum(p.heap('a').h), 0);
    else same(p.heap('a').h, before);
  }
});

test('one of several gone: its snow hangs for a quarter second, then it falls, though nothing else changes', () => {
  const p = page(APART), heap = p.heap('a');
  fill(p.field);
  const { b, c } = APART, before = shown(heap);
  assert.equal(p.to({ b, c }).length, 0);
  assert.equal(p.heap('a'), heap);
  assert.notEqual(heap.goneAt, null);
  assert.equal(p.field.landOwner[40], 'floor', 'flakes don’t land on it any more');
  assert.equal(p.wait(100).length, 0); assert.equal(p.wait(149).length, 0);
  const lumps = p.wait(1);
  near(units(lumps), before, 1e-6);
  assert.ok(lumps.length <= 24);
  assert.equal(p.heap('a'), undefined); assert.equal(p.away('a'), undefined);
  assert.equal(p.wait(16).length, 0, 'once');
  // The window that comes back now is a new one.
  p.to(APART);
  assert.equal(sum(p.heap('a').h), 0);
});

test('several gone, one while another’s snow still hangs, or the last there was: put away, and nothing falls', () => {
  const { a, b, c } = APART;
  for (const [what, windows, ...steps] of [
    ['two at once', APART, { c }], ['one after the other', APART, { b, c }, { c }], ['all of them', APART, {}], ['the last there was', { a }, {}],
    ['the last there was, as another opens', { a }, { b }],
  ]) {
    const p = page(windows), left = steps.at(-1), gone = Object.keys(windows).filter(name => !(name in left));
    fill(p.field);
    const before = Object.fromEntries(gone.map(name => [name, p.heap(name).h.slice()]));
    for (const name of gone) p.heap(name).strip = 'its picture';
    for (const step of steps) assert.equal(p.to(step, { ms: 100 }).length, 0, what);
    for (let i = 0; i < 10; i++) assert.equal(p.wait(100).length, 0, what);
    for (const name of gone) { assert.ok(p.away(name) && !p.heap(name), `${what}: ${name} is away`); assert.equal(p.away(name).strip, null); }
    // Away it neither grows nor gets fresher, but it melts. And it is still there when they come back.
    grow(p.field, T0, T0 + 5 * MINUTE);
    for (const name of gone) assert.ok(p.away(name).got.every(got => got === T0));
    p.to(windows);
    for (const name of gone) same(p.heap(name).h, before[name], `${what}: ${name}`);
    for (const name of gone) assert.equal(p.away(name), undefined);
  }
});

// (A film, a talk, a window that is zoomed.)
const FULL = [0, 0, 1600, H];
test('one gone as another comes that covers the whole page: nothing falls, and it comes back with its snow; also when it went a moment before', () => {
  const { b, c } = APART;
  for (const [what, options, ...steps] of [
    ['in the same moment', {}, { b, c, full: FULL }], ['a moment before', {}, { b, c }, { b, c, full: FULL }],
    ['zoomed, below a menu bar', { ceiling: 30 }, { b, c, full: [0, 30, 1600, H - 6] }], ['give or take a unit', {}, { b, c, full: [S, S, 1600 - S, H - 6 - S] }],
  ]) {
    const p = page(APART, options);
    fill(p.field);
    const before = p.heap('a').h.slice();
    assert.ok(shown(p.heap('a')) > 50);
    for (const step of steps) assert.equal(p.to(step, { ms: 100 }).length, 0, what);
    for (let i = 0; i < 10; i++) assert.equal(p.wait(100).length, 0, what);
    assert.ok(p.away('a') && !p.heap('a'), `${what}: it is away`);
    p.to(APART);
    same(p.heap('a').h, before, what);
  }
});

test('one that begins to move as another comes that covers the whole page keeps its snow, for as long as it moves', () => {
  const { a, b, c } = APART, p = page(APART);
  fill(p.field);
  const before = sum(p.heap('b').h);
  for (const x of [40, 60, 80]) assert.equal(p.to({ a, b: shift(b, x), c, full: FULL }).length, 0, `${x} pixels further`);
  assert.equal(p.wait(600).length, 0);
  near(sum(p.heap('b').h), before, 0.1 * before);
});

test('a window that comes to cover the whole page itself: nothing falls off it', () => {
  const { b, c } = APART, p = page(APART);
  fill(p.field);
  assert.equal(p.to({ b, c, a: FULL }).length, 0);
  assert.equal(p.wait(1000).length, 0);
  assert.equal(sum(p.heap('a').h), 0, 'there is no room above it');
});

test('a window covers the whole page: nothing of the snow is seen, but with setOverFull it falls in front of the frontmost such window, from the next look on, though no window moved', () => {
  const p = page({ a: A, full: FULL }), is = () => [p.field.open, p.field.fronts.map(({ id }) => id.slice(4)).join()], dialog = [600, 300, 1000, 500];
  assert.deepEqual(is(), [false, 'a,full']);
  setOverFull(p.field, true); p.wait(16);
  assert.deepEqual(is(), [true, '']);
  const { fronts } = p.field;
  setOverFull(p.field, true); p.wait(16);
  assert.equal(p.field.fronts, fronts, 'nothing is worked out again while nothing changes');
  for (const [windows, open, names] of [[{ a: A, full: FULL, dialog }, true, 'dialog'], [{ full: FULL, a: A, other: FULL, b: B }, true, 'b'], [{ a: A, b: B }, true, 'a,b'], [{ left: [0, 0, 800, H], right: [800, 0, 1600, H] }, false, 'left,right'], [{ a: A, full: FULL }, true, '']]) {
    p.to(windows);
    assert.deepEqual(is(), [open, names]);
  }
  setOverFull(p.field, false); p.wait(16);
  assert.deepEqual(is(), [false, 'a,full']);
});

test('one gone in front of a window that covered the whole page before: its snow falls as ever', () => {
  const { a, b } = APART, p = page({ full: FULL, a, b });
  fill(p.field);
  const before = shown(p.heap('a'));
  assert.ok(before > 50);
  assert.equal(p.to({ full: FULL, b }).length, 0);
  near(units(p.wait(250)), before, 1e-6);
  assert.equal(p.away('a'), undefined);
});

test('one whose time to fall is over counts as gone, however late it is looked at', () => {
  // (With no snow on it nobody asks for a frame, and the next one may come a third of a second later.)
  const { b, c } = APART, p = page(APART);
  fill(p.field); p.heap('a').h.fill(0);
  const snow = shown(p.heap('b'));
  assert.equal(p.to({ b, c }).length, 0);
  assert.equal(p.to({ c }, { ms: 330 }).length, 0);
  assert.equal(p.heap('a'), undefined); assert.equal(p.away('b'), undefined, 'the other one is the only one gone now');
  near(units(p.wait(250)), snow, 1e-6);
});

test('a window whose top is pulled off the page counts as gone', () => {
  const p = page(APART);
  fill(p.field);
  p.to({ ...APART, a: [100, -20, 900, 380] });
  assert.notEqual(p.heap('a').goneAt, null);
  assert.ok(p.wait(250).length > 0);
});

test('put away it melts like all snow, and then is forgotten; at most 40 are kept', () => {
  const p = page(APART);
  fill(p.field); p.to({});
  const before = p.away('a').h.slice();
  advance(p.field, T0 + 50 * MINUTE, ASKED, 0);
  same(p.away('a').h, before.map(h => Math.max(0, h - MOST / 2)));
  advance(p.field, T0 + 55 * MINUTE, ASKED, 0);
  assert.equal(p.field.away.size, 0);
  const many = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`w${i}`, [i * 20, 100 + i * 10, i * 20 + 300, 100 + i * 10 + 200]])), q = page(many);
  fill(q.field); q.to({});
  assert.deepEqual([...q.field.away.keys()], Array.from({ length: 40 }, (_, i) => `win:w${i + 5}`));
});

test('two that begin to move at once are being tiled: they keep their snow for all of that movement', () => {
  const p = page(APART);
  fill(p.field);
  const before = p.heap('a').h.slice(), at = x => ({ a: shift(A, x), b: shift(B, x), c: C });
  for (let x = 30; x <= 180; x += 30) assert.equal(p.to(at(x)).length, 0, `${x}`);
  same(p.heap('a').h, before);
  p.wait(500);
  assert.ok(p.to({ ...at(180), a: shift(A, 190) }).length > 0, 'moved by itself later it shakes');
});

// (Lent: what a Show me brings to a place for as long as it lasts, engine/weather/lent.js.)
test('what was only lent to a window falls off it as any other, and nothing of it lies where that comes down; of the snow that was there before as much does as without it', () => {
  const others = { b: B, c: C }, ways = { moved: p => p.to({ ...APART, a: shift(A, 60) }), closed: p => { assert.equal(p.to(others).length, 0); return p.wait(SNOW_WEATHER.windows.hangs); } };
  for (const [how, goes] of Object.entries(ways)) {
    const lies = (own, lent) => {
      const p = page(APART);
      for (let x = 422; x < 580; x += S) put(p.field, p.heap('a'), x, own, T0);
      if (lent) lentAt(p.field, p.heap('a'), 500);
      const all = shown(p.heap('a')), lumps = goes(p);
      near(units(lumps), all, 1e-6, `${how}: all of it falls`);
      for (const lump of lumps) assert.ok(land(p.field, lump), `${how}: it comes down on something`);
      return [all, sum([...p.field.heaps.values()].filter(heap => heap !== p.heap('a')).map(heap => sum(heap.h)))];
    };
    const [all, none] = lies(0, true), [, alone] = lies(1.5, false), [more, both] = lies(1.5, true);
    assert.ok(all > 50 && none === 0, `${how}: ${none} of ${all} units`);
    assert.ok(alone > 20 && more > 32 * 1.5 + 5, `${how}: ${alone} units, ${more} with what was lent`);
    near(both, alone, 1e-6, how);
  }
});

test('of what stays on a window that is moved the same share is lent as before', () => {
  const p = page(APART), heap = p.heap('a');
  lentAt(p.field, heap, 500);
  for (let x = 422; x < 580; x += S) put(p.field, heap, x, 5, T0);
  p.to({ ...APART, a: shift(A, 60) });
  allSunk(p.field);
  near(sum(heap.h), 32 * 5 * 0.3, 1e-6);
});

test('of what was lent no more goes again than lies there: trodden on and taken up meanwhile, nothing lies there afterwards, and not less', () => {
  const p = page(APART), heap = p.heap('a');
  lentAt(p.field, heap, 500);
  for (let x = 442; x < 560; x += S) {
    assert.ok(press(p.field, heap, x, 1), 'a foot');
    assert.ok(take(p.field, heap, x, 99) > 0, 'a hand');
  }
  assert.ok(heap.lent.every((units, c) => units <= heap.h[c] + heap.trod[c]), 'no more is lent than lies there');
  allSunk(p.field);
  const lies = heap.h.map((units, c) => units + heap.trod[c]);
  assert.ok(lies.every(units => units >= 0 && units < 1e-9), `${Math.min(...lies)} to ${Math.max(...lies)} units`);
  assert.equal(put(p.field, heap, 500, 1, T0), 1);
  near(sum(heap.h), 1, 1e-6, 'and what comes next lies on the ground');
});

test('what somebody puts down is lent only as far as it was taken from what is lent there, wherever that comes down: all the rest lies there afterwards', () => {
  const p = page(APART), heap = p.heap('a');
  lentAt(p.field, heap, 500);
  assert.deepEqual([put(p.field, heap, 800, 2, T0), put(p.field, heap, 500, 1, T0)], [2, 1], 'beside it, and there');
  assert.deepEqual([take(p.field, heap, 460, 1), put(p.field, heap, 540, 0.5, T0), put(p.field, heap, 820, 0.5, T0)], [1, 0.5, 0.5], 'some of it, to another place there and to one beside it');
  allSunk(p.field);
  near(sum(heap.h), 3);
  near(heap.h[Math.floor((800 - heap.x0) / S)], 2); near(heap.h[Math.floor((500 - heap.x0) / S)], 1);
});

test('shaken so much that nobody stays on it, a window loses all that was left there, and only once', () => {
  const p = page(APART), heap = p.heap('a');
  fill(p.field);
  const moved = p.to({ ...APART, a: shift(A, 60) }), left = sum(heap.h);
  assert.ok(moved.length > 0 && left > 0, 'moved, it keeps some');
  const shownLeft = shown(heap), lumps = shakenOff(p.field, 'win:a');
  assert.ok(lumps.length > 0 && lumps.every(lump => lump.y === A[1] && lump.toY > lump.y && lump.to !== 'win:a'), 'the rest comes down somewhere below');
  near(units(lumps), shownLeft, 0.5, 'all that showed');
  assert.equal(sum(heap.h), 0);
  assert.equal(shakenOff(p.field, 'win:a').length, 0);
  const others = [sum(p.heap('b').h), sum(p.floor.h)];
  for (const owner of ['floor', 'win:none']) assert.equal(shakenOff(p.field, owner).length, 0, owner);
  p.to({ a: shift(A, 60), c: C });                           // (b is closed: its snow hangs there for a moment)
  assert.equal(shakenOff(p.field, 'win:b').length, 0);
  assert.deepEqual([sum(p.heap('b').h), sum(p.floor.h)], others);
});

test('after a gap nothing is shaken and nothing falls', () => {
  const { a, b, c } = APART;
  const p = page(APART);
  fill(p.field);
  const before = p.heap('b').h.slice();
  assert.equal(p.to({ b: shift(b, 40, 10), c }, { gap: true }).length, 0);
  assert.ok(p.away('a'), 'the only one gone, and still it is put away');
  same(p.heap('b').h, before);
  assert.equal(p.heap('b').x0, b[0] + INSET + 40);
  assert.equal(p.to({ b: shift(b, 41, 10), c }).length, 0, 'it rests where it is now');
  assert.equal(p.wait(1000).length, 0);
  // One whose snow still hung, with nothing else changed since.
  const q = page({ a, b, c });
  fill(q.field); q.to({ b, c });
  assert.equal(q.wait(5000, true).length, 0);
  assert.ok(q.away('a'));
  assert.equal(q.wait(300).length, 0);
});

test('one back, one gone and one moved in the same step: each gets its own', () => {
  const { a, b, c } = APART, p = page(APART);
  fill(p.field);
  const before = p.heap('a').h.slice(), snow = shown(p.heap('b')), moving = p.heap('c').h.filter((_, c) => p.heap('c').show[c]);
  p.to({ b, c });                                            // (a is gone, its snow hangs)
  const lumps = p.to({ a, c: shift(c, 30, 20) }, { ms: 100 });
  same(p.heap('a').h, before, 'back, so nothing of it falls');
  near(units(lumps), sum(moving) - sum(moving.map(leftAfterShake)), 1e-6, 'the one that moved shakes');
  assert.notEqual(p.heap('b').goneAt, null, 'the one that is gone is the only one gone');
  assert.equal(p.wait(240).length, 0);
  near(units(p.wait(10)), snow, 1e-6);
  assert.equal(p.heap('a').goneAt, null);
});

test('a window that comes to stand in front lets the heap behind it be drawn again, others don’t', () => {
  const p = page({ a: A, b: B }), clean = () => { for (const heap of p.field.heaps.values()) heap.dirty = false; };
  fill(p.field); clean();
  p.to({ a: A, b: B, c: [1450, 100, 1590, 300] });
  assert.equal(p.heap('a').dirty || p.heap('b').dirty || p.floor.dirty, false);
  p.to({ a: A, b: B, c: [600, 300, 800, 700] });
  assert.equal(p.heap('a').dirty, true); assert.equal(p.heap('b').dirty, false);
  assert.deepEqual([...new Set([...p.heap('a').h.keys()].filter(c => !p.heap('a').show[c]).map(c => Math.floor((p.heap('a').x0 + c * S) / 100)))], [5, 6, 7]);
  clean();
  p.to({ a: shift(A, 0, 40), b: B, c: [600, 300, 800, 700] });
  p.heap('a').dirty = false;
  p.to({ a: shift(A, 0, 50), b: B, c: [600, 300, 800, 700] });
  assert.equal(p.heap('a').dirty, false, 'going along, its picture is the same');
});

// ---------- where it comes down ----------
test('a lump lands on the next edge below it that shows, never higher, behind a window or on its own window', () => {
  const windows = { a: [100, 200, 900, 300], behind: [150, 500, 500, 800], front: [300, 450, 600, 900], high: [650, 50, 850, 150] };
  const wanted = x => (x > 304 && x < 596 ? 'win:front' : x > 154 && x < 300 ? 'win:behind' : 'floor');
  const seen = lumps => {
    assert.ok(lumps.length > 5);
    for (const { x, y, to, toY } of lumps) {
      assert.equal(to, wanted(x), `at ${x}`);
      assert.ok(toY > y);
      const heap = sceneOf.field.heaps.get(to), c = Math.floor((x - heap.x0) / S);
      assert.equal(toY, heap.y); assert.equal(heap.show[c], 1);
    }
    assert.deepEqual([...new Set(lumps.map(lump => lump.to))].sort(), ['floor', 'win:behind', 'win:front']);
  };
  let sceneOf = page(windows);
  fill(sceneOf.field);
  seen(sceneOf.to({ ...windows, a: shift(windows.a, 0, 60) }));       // (pulled down, its top is the next one below)
  sceneOf = page(windows);
  fill(sceneOf.field);
  const { a, ...others } = windows;
  sceneOf.to(others);
  seen(sceneOf.wait(250));
  // With nothing below, it falls off the page.
  const bare = page({ a: A, b: B }, { rest: [] });
  fill(bare.field);
  for (const lump of bare.to({ a: shift(A, 10), b: B })) { assert.equal(lump.to, null); assert.equal(lump.toY, H); assert.equal(land(bare.field, lump), false); }
});

test('where a lump lands it leaves half of its snow, as much as fits, and only new snow gets its age', () => {
  const p = page({ a: A, b: B });
  lay(p.field, { at: T0 - 10 * MINUTE });                    // (older snow)
  p.floor.h.fill(0); p.floor.got.fill(0); p.floor.cap.fill(5);
  p.floor.h[60] = 0.5; p.floor.got[60] = 7;
  p.floor.dirty = false;
  const lump = { x: 60.5 * S, y: 400, units: 10, got: T0 - 10 * MINUTE, to: 'floor', toY: H - 6 };
  assert.equal(land(p.field, lump), true);
  near(sum(p.floor.h), 5.5, 1e-6);
  assert.ok(p.floor.h[60] > p.floor.h[58] && p.floor.h[58] > 0 && p.floor.dirty);
  assert.equal(p.floor.got[60], 7);
  assert.equal(p.floor.got[59], T0 - 10 * MINUTE);
  land(p.field, { ...lump, units: 1000 });
  assert.ok(p.floor.h.every((h, c) => h <= p.floor.cap[c]));
  // What it was to land on may have gone, or moved: then it is simply gone, as is one over a part that is covered by now.
  const to = { ...lump, x: 1200, to: 'win:b', toY: B[1] };
  p.heap('b').h.fill(0);
  assert.equal(land(p.field, { ...to, toY: B[1] - 20 }), false);
  assert.equal(land(p.field, { ...to, x: 700 }), false);
  p.to({ a: A, b: B, c: [1100, 450, 1300, 700] });
  assert.equal(land(p.field, to), false);
  assert.equal(sum(p.heap('b').h), 0);
  p.to({ a: A, c: [1100, 450, 1300, 700] });                 // (gone, and what lay on it hangs)
  assert.equal(land(p.field, { ...to, x: 1050 }), false);
});

// The desktop says of a window that moves where it will be by the time this is on the screen (`ahead`: desktop/app/ahead.js).
test('snow behind a window that moves is hidden as far as it will be in a moment, and is there again when that one stands still elsewhere', () => {
  const back = [100, 300, 1100, 900], front = [500, 200, 700, 800], p = page({ back, front }), shown = () => { const { show, veiled } = p.heap('back'); return Array.from(show).filter((on, c) => on && !veiled[c]).length; };
  const there = () => Array.from(p.heap('back').show).filter(Boolean).length;
  lay(p.field, { units: 4 });
  const all = sum(Array.from(p.heap('back').h)), before = shown();
  assert.ok(all > 0);
  p.to({ back, front }, { ahead: { 'win:front': { l: 500, t: 200, r: 800, b: 800 } } });
  assert.equal(before - shown(), 100 / S, 'hidden 100 px ahead');
  assert.equal(there(), before, 'but there still, for what lies or stands on it');
  p.to({ back, front }, { ahead: null });
  assert.equal(shown(), before, 'though no window is anywhere else now');
  near(sum(Array.from(p.heap('back').h)), all, 1e-6, 'none of it is gone:');
});
