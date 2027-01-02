import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env, hash } from '../engine/core.js';
import * as world from '../engine/world.js';
import { showerAt, snowedBetween } from '../engine/weather/showers.js';
import { createField, advance, grow, melt, sync, setBottom } from '../engine/weather/field.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { lay, evenDrifts } from './lib/snow-lays.mjs';

const MIN = 60_000, SLOT = 20 * MIN, S = 2, W = 600, H = 480;
const NOW = 10_000, RARELY = 'rarely';
const chances = { rarely: 1 / 18, sometimes: 1 / 6, often: 1 / 3 };

function dryStart(slots) {
  for (let slot = 100; ; slot++) {
    if (Array.from({ length: slots }, (_, i) => hash(slot + i, 77, 0)).every(value => value >= chances.rarely)) {
      return slot * SLOT;
    }
  }
}
const DRY = dryStart(6);

function naturalShower(slot, often) {
  for (const minute of [3, 6, 9, 12]) {
    const shower = showerAt(slot * SLOT + minute * MIN, often, 0);
    if (shower) return shower;
  }
  return null;
}

function firstNatural(often) {
  for (let slot = 100; slot < 1_000; slot++) {
    const shower = naturalShower(slot, often);
    if (shower) return shower;
  }
  assert.fail('no automatic shower in 900 slots');
}

test('asking for snow starts a five minute shower, including the first moment and excluding the last', () => {
  const start = DRY + MIN, end = start + 5 * MIN;
  assert.equal(showerAt(start - 1, RARELY, start), null);
  for (const now of [start, start + 1, end - 1]) {
    const shower = showerAt(now, RARELY, start);
    assert.deepEqual([shower.start, shower.end, shower.kind], [start, end, 'snow']);
    assert.ok(shower.wind >= -0.2 && shower.wind <= 0.2);
    assert.deepEqual(shower, showerAt(start, RARELY, start));
  }
  assert.equal(showerAt(end, RARELY, start), null);
});

test('an unset request or one in the future leaves the automatic weather alone', () => {
  assert.equal(showerAt(DRY, RARELY, 0), null);
  assert.equal(showerAt(DRY, RARELY, DRY + MIN), null);
  const natural = firstNatural(RARELY);
  assert.deepEqual(showerAt(natural.start, RARELY, natural.end + MIN), natural);
});

test('automatic showers use the same slots on every page and stay inside their slots', () => {
  for (const often of Object.keys(chances)) {
    let showers = 0;
    for (let slot = 100; slot < 100_100; slot++) {
      const base = slot * SLOT, shower = naturalShower(slot, often);
      assert.equal(Boolean(shower), hash(slot, 77, 0) < chances[often], `${often}, slot ${slot}`);
      if (!shower) continue;
      showers++;
      const { start, end, kind, wind } = shower;
      assert.ok(start >= base && start <= base + 10 * MIN);
      assert.ok(end - start >= 4 * MIN && end - start <= 7 * MIN && end <= base + SLOT);
      assert.equal(kind, 'snow');
      assert.ok(wind >= -0.2 && wind <= 0.2);
      assert.equal(showerAt(start - 1, often, 0), null);
      assert.deepEqual(showerAt(start, often, 0), shower);
      assert.deepEqual(showerAt(end - 1, often, 0), shower);
      assert.equal(showerAt(end, often, 0), null);
    }
    assert.ok(Math.abs(showers / 100_000 - chances[often]) <= 0.01, `${often}: ${showers} showers`);
  }
});

test('a requested shower takes precedence while both showers are falling', () => {
  const natural = firstNatural(RARELY);
  for (const started of [natural.start - 2 * MIN, natural.end - MIN]) {
    const shower = showerAt(Math.max(started, natural.start), RARELY, started);
    assert.deepEqual([shower.start, shower.end], [started, started + 5 * MIN]);
  }
});

test('time spent snowing agrees with looking every second, even across a gap with overlapping showers', () => {
  for (const often of Object.keys(chances)) {
    const natural = firstNatural(often), from = natural.start - SLOT, to = natural.end + 2 * SLOT;
    for (const started of [0, natural.start - 2 * MIN, natural.end - MIN, natural.end + MIN]) {
      let seconds = 0, last = null, parts = 0, wasSnowing = false;
      for (let now = from; now < to; now += 1_000) {
        const shower = showerAt(now, often, started);
        if (shower) {
          seconds++;
          last = Math.min(shower.end, to);
          if (!wasSnowing) parts++;
        }
        wasSnowing = Boolean(shower);
      }
      const counted = snowedBetween(from, to, often, started);
      // Sampling can round each end to a second and miss gaps shorter than a second.
      assert.ok(Math.abs(counted.seconds - seconds) <= counted.parts.length, `${often}, requested at ${started}`);
      assert.ok(Math.abs(counted.last - last) < 1_000);
      assert.ok(counted.parts.length >= parts);
    }
  }
});

test('overlapping showers count their shared time once', () => {
  const { start, end } = firstNatural(RARELY);
  for (const started of [start - 2 * MIN, end - MIN]) {
    const from = Math.min(start, started) + 375, to = Math.max(end, started + 5 * MIN) - 625;
    const counted = snowedBetween(from, to, RARELY, started);
    assert.equal(counted.seconds, (to - from) / 1_000);
    assert.equal(counted.last, to);
    assert.equal(counted.parts.length, 1);
  }
});

test('a dry stretch has no snowfall time or last snowfall', () => {
  const requested = DRY + MIN;
  const dry = snowedBetween(requested + 5 * MIN, requested + 6 * MIN, RARELY, requested);
  assert.deepEqual(dry, { seconds: 0, last: null, parts: [] });
  assert.deepEqual(snowedBetween(requested, requested, RARELY, requested), dry);
});

test('separate stretches of snowfall are reported in time order', () => {
  const { start, end } = firstNatural(RARELY), started = end + MIN;
  const before = snowedBetween(start, end, RARELY, started);
  const after = snowedBetween(started, started + 5 * MIN, RARELY, started);
  const both = snowedBetween(start, started + 5 * MIN, RARELY, started);
  assert.equal(before.parts.length, 1);
  assert.equal(after.parts.length, 1);
  assert.deepEqual(both.parts, [...before.parts, ...after.parts]);
  assert.equal(both.seconds, before.seconds + after.seconds);
  assert.equal(both.last, started + 5 * MIN);
});

function windowAt(id, l, t, { width = 128, height = 72, z = 1, inset = 0, ...edge } = {}) {
  return {
    box: { id, l, t, r: l + width, b: t + height, z },
    surfaces: [{ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + inset, x2: l + width - inset, y: t, ...edge }],
  };
}
const main = windowAt('win:a', 40, 120);
const side = windowAt('win:b', 216, 160);
const far = windowAt('win:c', 392, 200);
const floor = { x1: 0, x2: W, y: H - 12 };

function snapshot(windows, { floor: ground = floor, ceiling = null, extra = [] } = {}) {
  return {
    viewport: { width: W, height: H },
    floor: ground,
    ceiling,
    occluders: windows.map(({ box }) => box),
    surfaces: [...windows.flatMap(({ surfaces }) => surfaces), ...extra],
  };
}

function screen(windows = [], options = {}) {
  let current = snapshot(windows, options);
  Object.assign(env, { S, W, H });
  world.initWorld({ snapshot: () => current });
  const field = createField(SNOW_WEATHER, S, W, H, options.wall ?? DRY);
  setBottom(field, options.bottom ?? true);
  function look(now, windows, changes = options) {
    if (windows) {
      current = snapshot(windows, changes);
      world.refreshWorld();
    }
    sync(field, world, now, Boolean(changes.gap));
  }
  look(NOW);
  return { field, look };
}

function snowy(windows, options) {
  const scene = screen(windows, options);
  lay(scene.field);
  return scene;
}

function heap(field, owner = main.box.id) {
  const result = field.heaps.get(owner);
  assert.ok(result, `missing snow heap for ${owner}`);
  return result;
}

const column = (row, x) => (x - row.x0) / S;
const heights = row => Array.from(row.h);
const snow = row => ({ h: heights(row), got: Array.from(row.got) });
const total = row => heights(row).reduce((sum, h) => sum + h, 0);
const close = (actual, expected, tolerance = 0.0001) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);
};

function quarterSeconds(from, to, step) {
  for (let at = from; at < to;) {
    at = Math.min(at + 250, to);
    step(at);
  }
}

function sameSnow(field, expected, owner) {
  const row = heap(field, owner);
  assert.equal(row.n, expected.h.length);
  assert.deepEqual(Array.from(row.got), expected.got);
  // (As much, and the same form: how far it has settled in between differs by less than one can see.)
  const all = expected.h.reduce((sum, h) => sum + h, 0);
  close(total(row), all, 0.01 * all + 0.01);
  heights(row).forEach((h, c) => close(h, expected.h[c], 0.4));
}

test('an empty field gets one row of columns per owner and one landing entry per page column', () => {
  const { field } = screen([main]);
  const row = heap(field);
  assert.deepEqual([field.kind, field.S, field.W, field.H, field.at], [SNOW_WEATHER, S, W, H, DRY]);
  assert.ok(field.heaps instanceof Map && field.away instanceof Map);
  assert.equal(field.away.size, 0);
  assert.equal(row.owner, main.box.id);
  assert.ok(Number.isInteger(row.seed) && Number.isInteger(row.first));
  assert.deepEqual([row.x0, row.y, row.n], [main.box.l, main.box.t, (main.box.r - main.box.l) / S]);
  for (const key of ['restX', 'restY', 'movedAt', 'goneAt', 'strip', 'dirty']) assert.ok(key in row, key);
  for (const key of ['h', 'cap', 'got', 'show', 'limit']) assert.equal(row[key].length, row.n, key);
  assert.equal(field.landY.length, W / S);
  assert.equal(field.landOwner.length, W / S);
  assert.equal(total(row), 0);
});

test('settled snow runs out at the ends of a window and is never higher than a column can hold', () => {
  for (const seed of [3, 42, 782]) {
    const { field } = screen([main], { wall: DRY + seed * MIN }), row = heap(field), from = DRY + seed * MIN;
    quarterSeconds(from, from + 5 * MIN, at => advance(field, at, RARELY, from));
    const all = heights(row), most = Math.max(...all);
    assert.ok(all.every((h, c) => h >= 0 && h <= row.cap[c] + 0.00001));
    assert.ok(most > 3 && all[0] < most / 2 && all.at(-1) < most / 2 && all[0] < 2 && all.at(-1) < 2, `${all[0]}, ${most}, ${all.at(-1)}`);
  }
});

test('snow builds up on windows and on the floor, the more of it the longer it snows', () => {
  const full = windowAt(main.box.id, 0, 120, { width: W });
  const { field } = screen([full]);
  const rows = [heap(field), heap(field, 'floor')];
  assert.deepEqual(rows.map(row => row.max), [SNOW_WEATHER.heights.window, SNOW_WEATHER.heights.floor]);
  // (The window is above all of the floor: that gets its snow without it.)
  const { field: open } = screen([]);
  for (const [at, row] of [[field, rows[0]], [open, heap(open, 'floor')]]) {
    assert.equal(row.n, 300);
    let last = 0;
    for (const seconds of [20, 60, 180, 300]) {
      advance(at, DRY + seconds * 1_000, RARELY, DRY);
      assert.ok(total(row) > last + 20, `${total(row)} after ${seconds} s`);
      assert.ok(heights(row).every((h, c) => h >= 0 && h <= row.cap[c] + 0.00001));
      last = total(row);
    }
  }
  assert.equal(total(rows[1]), 0, 'under the window nothing comes down');
});

test('snow is evened out as it falls: no column gets far ahead of the ones beside it', () => {
  const { field } = screen([main]);
  const row = heap(field);
  for (let second = 0; second < 300; second++) {
    grow(field, DRY + second * 1_000, DRY + (second + 1) * 1_000);
    heights(row).forEach((h, c, all) => {
      if (c > 1 && c < row.n - 1) assert.ok(Math.abs(h - all[c - 1]) <= 1.6, `${h} beside ${all[c - 1]} after ${second} s`);
    });
  }
});

test('a long step and quarter second steps retain the same snow and age', () => {
  const natural = firstNatural('often');
  for (const [start, duration, started, often] of [
    [DRY, 20 * MIN, DRY + 2 * MIN, RARELY],
    [natural.start - MIN, 47 * MIN, natural.end - MIN, 'often'],
    [DRY, 60 * MIN, DRY + 54 * MIN, RARELY],
  ]) {
    // (On snow that came down before, a shower's worth.)
    const [long, short] = [0, 0].map(() => { const { field } = screen([main], { wall: start - 5 * MIN }); quarterSeconds(start - 5 * MIN, start, at => advance(field, at, RARELY, start - 5 * MIN)); return field; });
    const end = start + duration;
    advance(long, end, often, started);
    quarterSeconds(start, end, at => advance(short, at, often, started));
    assert.equal(long.at, end);
    for (const owner of [main.box.id, 'floor']) sameSnow(long, snow(heap(short, owner)), owner);
    const once = snow(heap(long));
    advance(long, end, often, started);
    sameSnow(long, once);
  }
});

test('snow that melted during a gap is gone before a later shower starts', () => {
  const { field } = snowy([main]);
  const started = DRY + 56 * MIN, end = started + 5_000;
  const { field: fresh } = screen([main], { wall: started });
  assert.ok(total(heap(field)) > 0);
  advance(field, end, RARELY, started);
  advance(fresh, end, RARELY, started);
  assert.ok(total(heap(fresh)) > 0);
  for (const owner of [main.box.id, 'floor']) sameSnow(field, snow(heap(fresh, owner)), owner);
});

test('after a long absence, snowfall older than an hour is skipped', () => {
  const natural = firstNatural(RARELY), end = natural.start + 35 * MIN;
  const cutoff = end - 60 * MIN, start = cutoff - 10 * MIN;
  const { field: oldRequest } = screen([main], { wall: start });
  const { field: automatic } = screen([main], { wall: start });
  advance(oldRequest, end, RARELY, cutoff - 5 * MIN);
  advance(automatic, end, RARELY, 0);
  assert.ok(total(heap(automatic)) > 0);
  for (const owner of [main.box.id, 'floor']) sameSnow(oldRequest, snow(heap(automatic, owner)), owner);
});

test('snow keeps its depth for 45 dry minutes and then loses it within 10 more', () => {
  const { field } = snowy([main]);
  const rows = [...field.heaps.values()], full = rows.map(heights);
  const hold = DRY + 45 * MIN;
  assert.ok(full.every(h => h.some(depth => depth > 1)));
  melt(field, DRY, hold);
  assert.deepEqual(rows.map(heights), full);
  melt(field, hold, hold + 5 * MIN);
  rows.forEach((row, i) => heights(row).forEach((h, c) => close(h, Math.max(0, full[i][c] - row.max / 2))));
  melt(field, hold + 5 * MIN, hold + 10 * MIN);
  for (const row of rows) close(total(row), 0);
});

test('fresh snow renews even full columns, and leaves covered columns at their old age: they melt first, and what lies beside them comes down into the hollow', () => {
  const { field, look } = snowy([main]);
  const cover = windowAt(side.box.id, 80, 90, { width: 40, z: 2 });
  look(NOW + 100, [main, cover]);
  const row = heap(field), hidden = column(row, 100), showing = column(row, 140), old = snow(row);
  assert.ok(!row.show[hidden] && row.show[showing]);
  assert.ok(old.h[showing] > 0 && old.h[hidden] > 0);
  close(old.h[showing], row.cap[showing]);
  const started = DRY + 44 * MIN, end = started + 5 * MIN;
  advance(field, started, RARELY, 0);
  advance(field, end, RARELY, started);
  assert.equal(row.got[hidden], DRY);
  assert.equal(row.got[showing], end);
  assert.equal(row.h[hidden], old.h[hidden]);
  close(row.h[showing], old.h[showing]);
  look(NOW + 200, [main]);
  assert.ok(heap(field).show[hidden]);
  const aged = Array.from(heap(field).h).filter((h, c) => heap(field).got[c] === DRY).reduce((sum, h) => sum + h, 0), before = total(heap(field));
  assert.ok(aged > 10 && aged < before / 2);
  advance(field, end + 10 * MIN, RARELY, started);
  close(total(heap(field)), before - aged);
});

test('a window under cover gets no fresh snow until it shows again', () => {
  const cover = windowAt(side.box.id, 60, 90, { width: 88, z: 2 });
  const { field, look } = screen([main, cover]);
  const x = 100, c = column(heap(field), x);
  const begin = heap(field).got[c];
  advance(field, DRY + 60_000, RARELY, DRY);
  assert.equal(heap(field).h[c], 0);
  assert.equal(heap(field).got[c], begin);
  assert.ok(total(heap(field)) > 0);
  look(NOW + 100, [main]);
  advance(field, DRY + 180_000, RARELY, DRY);
  assert.ok(heap(field).h[c] > 0);
  assert.equal(heap(field).got[c], DRY + 180_000);
});

test('moving the wall clock back keeps the snow and leaves no snowfall timestamp in the future', () => {
  const { field } = screen([main]);
  advance(field, DRY + 20_000, RARELY, DRY);
  const before = heights(heap(field));
  assert.ok(before.some(h => h > 0));
  advance(field, DRY - 1_000, RARELY, DRY);
  assert.deepEqual(heights(heap(field)), before);
  for (const row of field.heaps.values()) assert.ok(Array.from(row.got).every(got => got <= DRY - 1_000));
});

test('a preview window gets snow on its top, above its inset ends', () => {
  const preview = windowAt('notes', 64, 100, { inset: 4 });
  const { field } = snowy([preview], { floor: null });
  const row = heap(field, 'notes');
  assert.deepEqual(row.pieces.map(({ x1, x2 }) => [x1, x2]), [[68, 188]]);
  assert.equal(row.x0, 68);
  assert.ok(total(row) > 0);
});

for (const [label, kind, y, app, id] of [
  ['lines of text', 'text', 120, undefined, 'notes:t0.0'],
  ['search bars', 'edge', 150, undefined, 'notes:box0'],
  ['the insides of search bars', 'pill', 120, undefined, 'notes:box0:inR'],
  ['toolbars', 'edge', 162, undefined, 'notes:tb0'],
  ['app controls at the same height as the window top', 'edge', 120, 'Notes', 'notes:control:top'],
]) {
  test(`${label} stay clear of snow`, () => {
    const preview = windowAt('notes', 64, 120);
    preview.surfaces = [{ id, ownerId: 'notes', kind, x1: 68, x2: 188, y, app }];
    const { field } = snowy([preview]);
    assert.deepEqual([...field.heaps.keys()], ['floor']);
  });
}

test('desktop icons stay clear of snow', () => {
  const desktop = {
    box: { id: 'desktop', z: 0, l: 0, t: 0, r: 0, b: 0 },
    surfaces: [{ id: 'desktop:folder:top', ownerId: 'desktop', kind: 'edge', app: 'Finder', x1: 30, x2: 90, y: 120 }],
  };
  const { field } = snowy([desktop]);
  assert.deepEqual([...field.heaps.keys()], ['floor']);
});

test('a desktop entry without area and a ledge without a window cannot own snow', () => {
  const desktop = {
    box: { id: 'desktop', z: 0, l: 0, t: 0, r: 0, b: 0 },
    surfaces: [{ id: 'desktop:top', ownerId: 'desktop', kind: 'edge', x1: 20, x2: 140, y: 0 }],
  };
  const orphan = { id: 'absent:top', ownerId: 'absent', kind: 'edge', x1: 20, x2: 140, y: 100 };
  const { field } = snowy([desktop], { extra: [orphan] });
  assert.deepEqual([...field.heaps.keys()], ['floor']);
});

test('the taskbar has snow on the floor above it and none on its controls', () => {
  const taskbar = {
    box: { id: 'taskbar:1', z: 20, l: 0, t: 440, r: W, b: H },
    surfaces: [{ id: 'taskbar:1:button:top', ownerId: 'taskbar:1', kind: 'edge', app: 'Explorer', x1: 40, x2: 100, y: 440 }],
  };
  const { field } = snowy([taskbar], { floor: { ...floor, y: 438 } });
  assert.deepEqual([...field.heaps.keys()], ['floor']);
  assert.equal(heap(field, 'floor').y, 438);
  assert.ok(total(heap(field, 'floor')) > 0);
});

test('a notch divides the edge without giving a window two heaps', () => {
  const notched = windowAt('win:d', 40, 100, { width: 200 });
  notched.surfaces = [
    { ...notched.surfaces[0], x2: 104 },
    { ...notched.surfaces[0], id: 'win:d:1:top', x1: 104, x2: 144, room: 4 * S },
    { ...notched.surfaces[0], id: 'win:d:2:top', x1: 144 },
  ];
  const { field } = snowy([notched]);
  assert.deepEqual([...field.heaps.keys()].sort(), ['floor', 'win:d']);
  const row = heap(field, 'win:d');
  const extents = row.pieces.map(({ x1, x2 }) => [x1, x2]).sort(([a], [b]) => a - b);
  assert.deepEqual(extents, [[40, 104], [104, 144], [144, 240]]);
  for (const x of [70, 180]) assert.ok(row.h[column(row, x)] > 0);
  for (let x = 104; x < 144; x += S) {
    const c = column(row, x);
    assert.deepEqual([row.cap[c], row.limit[c], row.h[c]], [0, 0, 0]);
  }
});

test('a window top needs at least twelve art pixels of width to collect snow', () => {
  const narrow = windowAt('narrow', 40, 100, { width: 11 * S });
  const wide = windowAt('wide', 100, 100, { width: 12 * S });
  const { field } = snowy([narrow, wide]);
  const tooNarrow = field.heaps.get('narrow');
  if (tooNarrow) assert.equal(total(tooNarrow), 0);
  assert.ok(total(heap(field, 'wide')) > 0);
});

test('the ceiling leaves room for a low heap at least and two extra art pixels', () => {
  const ceiling = 30, need = (SNOW_WEATHER.heights.least + SNOW_WEATHER.heights.air) * S;
  const closeToTop = windowAt('near', 40, ceiling + need - 1);
  const justFits = windowAt('fits', 220, ceiling + need);
  const { field } = snowy([closeToTop, justFits], { ceiling });
  const near = field.heaps.get('near');
  if (near) {
    assert.ok(Array.from(near.cap).every(cap => cap === 0));
    assert.ok(Array.from(near.limit).every(limit => limit === 0));
    assert.equal(total(near), 0);
  }
  assert.ok(total(heap(field, 'fits')) > 0);
});

test('landing columns follow the highest edge that shows when a window covers it', () => {
  const cover = windowAt('cover', 80, 90, { width: 64, z: 2 });
  const { field, look } = screen([main]);
  const x = 100, pageColumn = x / S;
  const landing = () => [field.landOwner[pageColumn], field.landY[pageColumn]];
  assert.deepEqual(landing(), [main.box.id, main.box.t]);
  look(NOW + 100, [main, cover]);
  assert.ok(!heap(field).show[column(heap(field), x)]);
  assert.deepEqual(landing(), [cover.box.id, cover.box.t]);
  look(NOW + 200, [main]);
  assert.ok(heap(field).show[column(heap(field), x)]);
  assert.deepEqual([field.landOwner[200 / S], field.landY[200 / S]], ['floor', floor.y]);
  look(NOW + 500);
  assert.deepEqual(landing(), [main.box.id, main.box.t]);
});

test('only the floor stretches offered by the world collect snow', () => {
  const ground = { x1: 40, x2: 560, y: 440, rest: [[0, 160], [320, 480], [580, W]] };
  const even = evenDrifts(SNOW_WEATHER), { field } = snowy([], { floor: ground });      // (no bare ground between drifts)
  even();
  const row = heap(field, 'floor');
  assert.equal(row.x0, 0);
  const extents = row.pieces.map(({ x1, x2 }) => [x1, x2]).sort(([a], [b]) => a - b);
  assert.deepEqual(extents, [[40, 160], [320, 480]]);
  for (const x of [100, 420]) assert.ok(row.h[column(row, x)] > 0);
  for (const x of [20, 200, 500, 590]) assert.equal(row.h[column(row, x)] ?? 0, 0);
});

test('snow goes up or down with the floor and keeps its horizontal position', () => {
  const { field, look } = snowy([]);
  const before = snow(heap(field, 'floor'));
  assert.ok(before.h.some(h => h > 0));
  for (const [i, y] of [420, 460, floor.y].entries()) {
    look(NOW + 100 * (i + 1), [], { floor: { ...floor, y } });
    const row = heap(field, 'floor');
    assert.equal(row.y, y);
    assert.equal(row.x0, 0);
    assert.deepEqual(snow(row), before);
    assert.equal(field.landY[100], y);
  }
});

test('the floor keeps its snow fresh underneath a window, but none comes down there', () => {
  const tall = windowAt('tall', 0, 100, { width: W, height: H - 100, z: 2 });
  const { field } = snowy([tall]);
  const row = heap(field, 'floor'), before = heights(row);
  assert.ok(total(row) > 0);
  advance(field, DRY + 5 * MIN, RARELY, DRY);
  assert.deepEqual(heights(row), before);
  assert.equal(row.got[column(row, 200)], DRY + 5 * MIN);
});

for (const windows of [[main], [main, side, far]]) {
  const others = windows.slice(1), count = windows.length;
  const setting = count === 1 ? 'with one window' : 'with three windows';

  test(`${setting}, the last window to disappear takes its snow out of sight`, () => {
    const { field, look } = snowy(windows);
    const before = snow(heap(field));
    if (others.length) look(NOW + 100, [main]);
    look(NOW + 200, []);
    assert.deepEqual([...field.heaps.keys()], ['floor']);
    assert.deepEqual(snow(field.away.get(main.box.id)), before);
    look(NOW + 600);
    assert.deepEqual(snow(field.away.get(main.box.id)), before);
  });

  test(`${setting}, a returning window has the same snow as one that stayed`, () => {
    const { field, look } = snowy(windows);
    const back = windowAt(main.box.id, 56, 136);
    look(NOW + 100, []);
    assert.ok(field.away.has(main.box.id));
    look(NOW + 500, [back, ...others]);
    const restored = heap(field);
    assert.equal(field.away.has(main.box.id), false);
    assert.deepEqual([restored.x0, restored.y], [back.box.l, back.box.t]);
    const { field: stayed } = snowy([back, ...others]);
    assert.deepEqual(snow(restored), snow(heap(stayed)));
  });

  test(`${setting}, resizing keeps the snow at the same screen position`, () => {
    const { field, look } = screen(windows);
    lay(field, { units: 0.8 });
    const before = heap(field), oldFirst = before.first, seed = before.seed;
    const x = 96, oldColumn = column(before, x), oldHeight = before.h[oldColumn], oldGot = before.got[oldColumn];
    assert.ok(oldHeight > 0);
    const wider = windowAt(main.box.id, 20, 120, { width: 148 });
    look(NOW + 100, [wider, ...others]);
    let row = heap(field);
    assert.equal(row.x0, 20);
    assert.equal(row.first, oldFirst - 10);
    assert.equal(row.seed, seed);
    assert.equal(row.h[column(row, 30)], 0);
    close(row.h[column(row, x)], oldHeight);
    assert.equal(row.got[column(row, x)], oldGot);
    const shorter = windowAt(main.box.id, 20, 120, { width: 120 });
    look(NOW + 200, [shorter, ...others]);
    row = heap(field);
    assert.equal(row.n, 60);
    assert.equal(row.first, oldFirst - 10);
    close(row.h[column(row, x)], oldHeight);
    assert.equal(row.got[column(row, x)], oldGot);
  });

  test(`${setting}, a drag shakes snow once and a later drag can shake it again`, () => {
    const { field, look } = snowy(windows);
    const before = snow(heap(field));
    const shifted = dx => windowAt(main.box.id, main.box.l + dx, main.box.t);
    look(NOW + 30, [shifted(1), ...others]);
    assert.deepEqual(snow(heap(field)), before);
    for (let dx = 2; dx <= 11; dx++) {
      look(NOW + dx * 30, [shifted(dx), ...others]);
      heights(heap(field)).forEach((h, c) => {
        const left = 0.3 * before.h[c];
        close(h, left < SNOW_WEATHER.windows.remainder ? 0 : left);
      });
    }
    assert.equal(heap(field).x0, main.box.l + 11);
    look(NOW + 850);
    const left = snow(heap(field));
    look(NOW + 880, [shifted(17), ...others]);
    heights(heap(field)).forEach((h, c) => close(h, 0.3 * left.h[c] < SNOW_WEATHER.windows.remainder ? 0 : 0.3 * left.h[c]));
  });
}

test('one missing window keeps its snow for a quarter second before dropping it', () => {
  const { field, look } = snowy([main, side, far]);
  const before = snow(heap(field)), gone = NOW + 100;
  look(gone, [side, far]);
  look(gone + 249);
  assert.deepEqual(snow(heap(field)), before);
  assert.equal(field.away.has(main.box.id), false);
  look(gone + 250);
  assert.equal(field.heaps.has(main.box.id), false);
  assert.equal(field.away.has(main.box.id), false);
});

test('two windows that disappear together keep their snow out of sight', () => {
  const { field, look } = snowy([main, side, far]);
  const before = [main, side].map(w => snow(heap(field, w.box.id)));
  look(NOW + 100, [far]);
  look(NOW + 500);
  for (const [i, window] of [main, side].entries()) {
    assert.equal(field.heaps.has(window.box.id), false);
    assert.deepEqual(snow(field.away.get(window.box.id)), before[i]);
  }
  assert.ok(total(heap(field, far.box.id)) > 0);
});

test('a second disappearance saves both heaps when the first is still waiting to fall', () => {
  const { field, look } = snowy([main, side, far]);
  const before = [main, side].map(w => snow(heap(field, w.box.id)));
  look(NOW + 100, [side, far]);
  assert.ok(field.heaps.has(main.box.id));
  look(NOW + 200, [far]);
  look(NOW + 600);
  for (const [i, window] of [main, side].entries()) {
    assert.equal(field.heaps.has(window.box.id), false);
    assert.deepEqual(snow(field.away.get(window.box.id)), before[i]);
  }
});

test('a returning window cancels its fall before another disappears and a third moves', () => {
  const { field, look } = snowy([main, side, far]);
  const saved = snow(heap(field)), other = snow(heap(field, side.box.id));
  const back = windowAt(main.box.id, 46, 130), moved = windowAt(far.box.id, 410, 210);
  const beforeMove = total(heap(field, far.box.id));
  look(NOW + 100, [side, far]);
  look(NOW + 200, [back, moved]);
  const restored = heap(field);
  assert.deepEqual([restored.x0, restored.y], [46, 130]);
  assert.deepEqual(snow(restored), saved);
  assert.equal(field.away.size, 0);
  assert.deepEqual(snow(heap(field, side.box.id)), other);
  assert.ok(total(heap(field, far.box.id)) < beforeMove);
  look(NOW + 401);
  assert.deepEqual(snow(heap(field)), saved);
  assert.deepEqual(snow(heap(field, side.box.id)), other);
  look(NOW + 451);
  assert.equal(field.heaps.has(side.box.id), false);
  assert.equal(field.away.size, 0);
});

test('windows that start moving together carry their snow through the whole movement', () => {
  const { field, look } = snowy([main, side, far]);
  const before = [main, side].map(w => snow(heap(field, w.box.id)));
  for (const [i, [dxA, dxB]] of [[6, 6], [12, 6], [18, 20], [30, 20]].entries()) {
    const a = windowAt(main.box.id, main.box.l + dxA, main.box.t);
    const b = windowAt(side.box.id, side.box.l + dxB, side.box.t);
    look(NOW + 50 * (i + 1), [a, b, far]);
    for (const [j, window] of [a, b].entries()) {
      const row = heap(field, window.box.id);
      assert.equal(row.x0, window.box.l);
      assert.deepEqual(snow(row), before[j]);
    }
  }
  look(NOW + 750);
  look(NOW + 800, [windowAt(main.box.id, 76, 120), windowAt(side.box.id, 236, 160), far]);
  assert.ok(total(heap(field)) < before[0].h.reduce((sum, h) => sum + h, 0));
  assert.deepEqual(snow(heap(field, side.box.id)), before[1]);
});

test('a window that moves and widens carries the snow still on it from its left edge', () => {
  const { field, look } = snowy([main]);
  const before = snow(heap(field));
  const snapped = windowAt(main.box.id, 8, 92, { width: 192 });
  look(NOW + 100, [snapped]);
  const row = heap(field);
  assert.deepEqual([row.x0, row.y, row.n], [8, 92, 96]);
  const c = before.h.indexOf(Math.max(...before.h));
  const kept = before.h[c] * 0.3;
  assert.ok(kept >= 0.5);
  close(row.h[c], kept);
  assert.equal(row.got[c], before.got[c]);
  assert.equal(row.h[80], 0);
});

test('a window that returns wider carries its old snow from its new left edge', () => {
  const { field, look } = screen([main]);
  lay(field, { units: 0.8 });
  const before = snow(heap(field));
  look(NOW + 100, []);
  look(NOW + 200, [windowAt(main.box.id, 8, 92, { width: 192 })]);
  const row = heap(field);
  assert.deepEqual([row.x0, row.y, row.n], [8, 92, 96]);
  assert.ok(before.h[32] > 0);
  close(row.h[32], before.h[32]);
  assert.equal(row.got[32], before.got[32]);
  assert.equal(row.h[80], 0);
});

test('after a gap, moved windows keep their snow and missing windows carry theirs away', () => {
  const { field, look } = snowy([main, side, far]);
  const before = new Map([main, side, far].map(w => [w.box.id, snow(heap(field, w.box.id))]));
  look(NOW + 100, [side, far]);
  const moved = windowAt(far.box.id, 420, 220);
  look(NOW + 2_500, [moved], { gap: true });
  assert.deepEqual([...field.heaps.keys()].sort(), ['floor', far.box.id]);
  for (const { box } of [main, side]) assert.deepEqual(snow(field.away.get(box.id)), before.get(box.id));
  const row = heap(field, far.box.id);
  assert.deepEqual([row.x0, row.y], [420, 220]);
  assert.deepEqual(snow(row), before.get(far.box.id));
});

test('snow on an absent window ages in place while other snow gets fresh snowfall', () => {
  const { field, look } = snowy([main]);
  const before = snow(heap(field));
  look(NOW + 100, []);
  const started = DRY + 5 * MIN, end = started + 5 * MIN;
  advance(field, end, RARELY, started);
  assert.deepEqual(snow(field.away.get(main.box.id)), before);
  assert.equal(heap(field, 'floor').got[100], end);
  advance(field, DRY + 55 * MIN, RARELY, started);
  look(NOW + 200);
  assert.equal(field.away.has(main.box.id), false);
});

test('only the forty most recent missing heaps are saved', () => {
  const { field, look } = screen();
  for (let i = 0; i < 44; i++) {
    const window = windowAt(`win:${i}`, 40, 120);
    look(NOW + 100 + i * 100, [window]);
    lay(field);
    look(NOW + 150 + i * 100, []);
    assert.ok(field.away.size <= 40);
  }
  assert.deepEqual([...field.away.keys()].sort(), Array.from({ length: 40 }, (_, i) => `win:${i + 4}`).sort());
});
