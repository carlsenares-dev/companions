// The hills that lying snow settles into (engine/weather/hills.js, field.js, heaps.js): nothing is lost on the way, no single point stands up from them, every edge has its own, and
// they stay under what is above them. node --test tools/weather-hills.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { lands, field as snow, SNOW, heaps, env, forSeeds, between, beginning, someWindows, SECOND, MINUTE, ASKED, S } from './lib/snow-lands.mjs';
import { bumps, largestStep } from './lib/calm-line.mjs';
import { hillAt, hillsOf, unlikeness } from '../engine/weather/hills.js';
import { slopesOf } from '../engine/weather/ends.js';

const { hills: own, heights, mounds } = SNOW, DESK = { a: [40, 150, 560, 260] }, WIDE = { w: 1500, h: 700 };
const liesOn = heap => Array.from({ length: heap.n }, (_, c) => heap.h[c] + heap.trod[c]), sum = list => list.reduce((all, v) => all + v, 0), most = list => Math.max(...list);
// On from there without any snow coming down: nothing but settling.
const dry = (page, ms, each = 250) => { for (let left = ms; left > 0; left -= each) snow.advance(page.field, page.field.at + Math.min(each, left), ASKED, 0); return page; };
// It has snowed for so long, seen to every quarter of a second.
function snowed(windows, ms, { at = beginning(1), ...more } = {}) {
  const page = lands(windows, { ...WIDE, at, ...more });
  for (let t = at; t < at + ms;) snow.advance(page.field, t += 250, ASKED, at);
  return page;
}
// How high a heap is drawn at each of its places, in units; and what stands up from that or is missing in it over less than five units, by more than a quarter of one.
const drawnOf = ({ strip: { fine, m } }) => Array.from(fine, tall => tall / m), bumpsIn = heap => bumps(drawnOf(heap), 5 * mounds.fine, 0.25);

// How many hills an edge of n columns has at most.
const hillsOn = n => 1 + own.more.filter(wide => n >= 0.9 * wide).length;

test('settling moves snow and neither makes nor loses any, whatever was done to it (but for what goes over the end of an edge in lumps)', () => forSeeds('kept', 25, (random, seed) => {
  const page = snowed({ a: [40, 150, 560, 260], b: [600, 200, 1400, 400] }, between(random, 20, 200) * SECOND, { at: beginning(seed), bottom: true });
  for (const heap of page.field.heaps.values()) {
    // Trodden on, dug in and heaped up, anywhere.
    for (let i = 0; i < 30; i++) {
      const x = heap.x0 + (0.5 + Math.floor(random() * heap.n)) * S, what = random();
      if (what < 0.4) snow.press(page.field, heap, x, 1); else if (what < 0.7) snow.take(page.field, heap, x, between(random, 0, 5)); else snow.put(page.field, heap, x, between(random, 0, 4), page.field.at);
    }
  }
  const before = new Map([...page.field.heaps].map(([owner, heap]) => [owner, sum(liesOn(heap))]));
  for (const each of [16, 250, 5000, 60000]) {
    dry(page, 3 * each, each);
    for (const { off, units } of snow.goneOver(page.field)) before.set(off, before.get(off) - units);
    for (const [owner, heap] of page.field.heaps) {
      const now = sum(liesOn(heap)) + sum((heap.slides ?? []).map(({ owed }) => owed)), was = before.get(owner);
      assert.ok(Math.abs(now - was) <= 1e-9 * (1 + was), `${owner}: ${was} units, and ${now} after steps of ${each} ms`);
      for (let c = 0; c < heap.n; c++) assert.ok(heap.h[c] >= 0 && heap.trod[c] >= 0 && (heap.show[c] || heap.h[c] === 0), `${owner}, column ${c}: ${heap.h[c]} and ${heap.trod[c]}`);
    }
  }
}));

test('settled its line is one calm curve: no single point, no step, and one hill, or two where it is wide, three only on a very wide edge', () => forSeeds('calm', 20, (random, seed) => {
  const wide = Math.round(between(random, 90, 1300)), page = snowed({ a: [40, 150, 40 + wide, 300] }, between(random, 100, 420) * SECOND, { at: beginning(seed) });
  dry(page, 3 * MINUTE);
  const heap = page.heap('a'), line = liesOn(heap), tops = [];
  for (let c = 1; c < line.length; c++) assert.ok(Math.abs(line[c] - line[c - 1]) <= own.steep + 0.05, `${line[c - 1]} beside ${line[c]}`);
  // (A top is what stands a unit above the lowest place on the way to the next one.)
  let up = true, high = 0, low = Infinity;
  for (const h of line) { if (up) { high = Math.max(high, h); if (h < high - 1) { tops.push(high); up = false; low = h; } } else { low = Math.min(low, h); if (h > low + 1) { up = true; high = h; } } }
  const hills = tops.filter(high => high > most(tops) / 3);      // (else it is only the layer)
  assert.ok(hills.length <= hillsOn(heap.n), `${hills.length} hills on ${heap.n} columns: ${tops}`);
  // And as it is drawn: no narrow bump or dent, and no step.
  page.draw();
  const { m } = heap.strip, drawn = drawnOf(heap);
  assert.deepEqual(bumpsIn(heap), [], 'in the picture');
  assert.ok(largestStep(drawn) <= own.steep / m, `a step of ${largestStep(drawn)} units`);
  // Snow on all of it but the ends, where it runs out: at most some columns of them are bare, and it gets there step by step.
  const [first, last] = [drawn.findIndex(Boolean), drawn.findLastIndex(Boolean)], end = 1.6 * own.ends.least * m;
  assert.ok(first <= end && drawn.length - 1 - last <= end && drawn.slice(first, last).every(units => units > 0), `snow from ${first} to ${last} of ${drawn.length}`);
  assert.ok(drawn[first] <= 0.75 && drawn[last] <= 0.75, `it ends ${drawn[first]} and ${drawn[last]} units high`);
}));

test('while it still comes down nothing stands up from the picture either', () => {
  const page = lands(DESK, { ...WIDE, at: beginning(3) }), t0 = page.field.at;
  for (let t = t0; t < t0 + 4 * MINUTE;) {
    snow.advance(page.field, t += 250, ASKED, t0);
    if ((t - t0) % (5 * SECOND)) continue;
    page.now += 5 * SECOND; page.wall = t; page.draw();
    assert.deepEqual(bumpsIn(page.heap('a')), [], `after ${(t - t0) / SECOND} s`);
  }
});

test('a thin uneven layer after a minute, hills after three, and after ten one of about ten units on a wide window', () => {
  const at = {};
  forSeeds('grows', 12, (random, seed) => {
    const page = lands({ a: [40, 150, 700, 300] }, { ...WIDE, at: beginning(seed) }), heap = page.heap('a');
    // (Asked for once more as it goes, so that it snows for all of that time.)
    let t = page.field.at, started = t;
    for (const minutes of [1, 3, 10]) {
      for (const end = beginning(seed) + minutes * MINUTE; t < end;) { if (t - started > 4 * MINUTE) started = t; snow.advance(page.field, t += 250, ASKED, started); }
      const line = liesOn(heap); (at[minutes] ??= []).push({ high: most(line), low: Math.min(...line.slice(30, -30)), mean: sum(line) / heap.n });
    }
  });
  const mean = (minutes, which) => sum(at[minutes].map(one => one[which])) / at[minutes].length;
  assert.ok(mean(1, 'high') < 3 && at[1].every(({ high, low }) => high < 5 && low < 0.6 * high), `after 1: ${JSON.stringify(at[1])}`);
  assert.ok(mean(3, 'high') > 4 && mean(3, 'high') < 9 && mean(3, 'high') > 2 * mean(3, 'low'), `after 3: ${mean(3, 'low')} to ${mean(3, 'high')}`);
  assert.ok(mean(10, 'high') > 8 && at[10].every(({ high, low }) => high <= heights.window && low < 0.5 * high), `after 10: ${mean(10, 'low')} to ${mean(10, 'high')}`);
});

test('side by side no two edges look alike, and the same edge has other hills in the next snowfall', () => {
  let alike = 0, again = 0, all = 0;
  forSeeds('own', 40, (random, seed) => {
    // Three windows of the same size and form, at the same height.
    const windows = { a: [20, 200, 480, 300], b: [510, 200, 970, 300], c: [1000, 200, 1460, 300] }, page = snowed(windows, 2 * SECOND, { at: beginning(seed) }), other = snowed(windows, 2 * SECOND, { at: beginning(seed + 1000) });
    const [a, b, c] = ['a', 'b', 'c'].map(page.heap);
    for (const [one, two] of [[a, b], [b, c], [a, c]]) { all++; if (unlikeness(one, two) < 0.15) alike++; }
    if (unlikeness(a, other.heap('a')) < 0.05) again++;
  });
  assert.ok(alike <= 0.04 * all, `${alike} of ${all} pairs are alike`);
  assert.ok(again <= 0.25 * 40, `${again} of 40 windows have the same hills again`);
});

test('its hills stay where they are as long as something lies there, also in the next shower', () => {
  const page = snowed(DESK, 3 * MINUTE), { seed } = page.heap('a'), later = page.field.at + 5 * MINUTE;
  dry(page, 5 * MINUTE);
  for (let t = later; t < later + MINUTE;) snow.advance(page.field, t += 250, ASKED, later);
  assert.equal(page.heap('a').seed, seed);
});

test('hills stay where they are while another window passes in front, and when the window gets wider', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 4 * MINUTE), heap = page.heap('a');
  dry(page, 3 * MINUTE);
  const top = () => { const line = liesOn(heap); return heap.x0 + line.indexOf(most(line)) * S; }, before = top();
  for (const windows of [{ a: [40, 150, 700, 300], front: [before + 120, 100, before + 200, 400] }, { a: [40, 150, 700, 300] }, { a: [40, 150, 820, 300] }, { a: [40, 150, 700, 300] }]) {
    page.see(windows); page.now += 100; page.sync();
    for (let i = 0; i < 40; i++) { page.now += SECOND; page.sync(); dry(page, SECOND); }
    assert.ok(Math.abs(top() - before) <= 12 * S, `from ${before} to ${top()}: ${JSON.stringify(windows)}`);
  }
});

test('where it snows on and on a window that is moved and resized over and over gathers no hills it can’t show again; made narrow and wide again it has the ones it had', () => {
  const at = beginning(3), page = lands({ a: [400, 150, 960, 300] }, { ...WIDE, at }), heap = page.heap('a'), places = () => heap.hills.map(hill => hill.at), most = { early: 0, late: 0 };
  const sees = (l, r) => { page.see({ a: [l, 150, r, 300] }); page.sync(); for (let i = 0; i < 12; i++) page.step(500); };
  page.snow(at, 'always'); sees(400, 960); page.play(5 * MINUTE, 500);
  const had = places();
  for (const [l, r] of [[400, 480], [400, 960], [900, 960], [400, 960]]) sees(l, r);
  assert.deepEqual(places().slice(0, had.length), had);
  const { first } = heap;
  for (let turn = 0; turn < 60; turn++) {
    for (const [l, r] of [[600, 960], [400, 760], [400, 960]]) sees(l, r);
    const when = turn < 30 ? 'early' : 'late';
    most[when] = Math.max(most[when], heap.hills.length);
  }
  assert.ok(heap.first > first + 30 * 60, 'its place in the pattern went on all the while');
  assert.ok(most.late <= most.early && most.late < 30, `${most.early} hills, then ${most.late}`);
});

// How much lower any column gets within `ms` than it is now. (Its snow stays with the edge: the numbers of its columns in the heap's pattern.)
// (`but(heap, c)`: not on that column.)
function sinks(page, ms, but = () => false) {
  const lines = () => new Map([...page.field.heaps.values()].filter(heap => heap.goneAt == null).flatMap(heap => liesOn(heap).flatMap((high, c) => (but(heap, c) ? [] : [[`column ${heap.first + c} of ${heap.owner}`, high]])))), was = lines(), worst = { by: 0, says: '' };
  page.play(ms, 250, () => { for (const [at, high] of lines()) { const by = (was.get(at) ?? 0) - high; if (by > worst.by) Object.assign(worst, { by, says: `${at} had ${was.get(at).toFixed(2)} units, and has ${high.toFixed(2)}` }); } });
  return worst;
}
const changes = ({ w0: [l, t, r, b], ...others }) => ({
  closed: others, narrower: { ...others, w0: [l, t, l + Math.round((r - l) * 0.7), b] }, wider: { ...others, w0: [l, t, r + 90, b] }, 'behind another one': { ...others, w0: [l, t, r, b], front: [l + 40, t - 40, l + 160, t + 60] }, moved: { ...others, w0: [l + 40, t + 25, r + 40, b + 25] }, 'as it was': { w0: [l, t, r, b], ...others },
});
test('as it begins to snow again what lies there gets no lower for it, whatever windows did meanwhile, nor when some of it has melted', () => forSeeds('again', 12, (random, seed) => {
  const size = { w: 900, h: 500 }, windows = someWindows(random, 3, size), at = beginning(seed), minutes = between(random, 1, 5);
  for (const [what, then] of Object.entries(changes(windows))) {
    const page = lands(windows, { ...size, at, bottom: seed % 2 === 0 }).snow(at);
    page.play(minutes * MINUTE, 250); page.play(what === 'as it was' ? 53 * MINUTE : 8 * MINUTE, 1000);
    page.see(then); page.play(10 * SECOND, 250);
    page.snow(page.wall);
    // (Half a unit: where a window above catches the snow from now on what stands up steeply slides down softly.)
    const { by, says } = sinks(page, MINUTE);
    assert.ok(by < 0.6, `the window ${what}: ${says}`);
  }
}));
test('nor does it sink when a window is closed or gets another size while it snows', () => forSeeds('meanwhile', 25, (random, seed) => {
  const windows = someWindows(random, 3), at = beginning(seed), ms = between(random, 40, 240) * SECOND, all = changes(windows);
  for (const what of ['closed', 'narrower', 'wider', 'behind another one']) {
    const page = lands(windows, { at, bottom: seed % 2 === 0 }).snow(at);
    page.play(ms, 250); page.see(all[what]); page.step(16);
    // (About a unit of it was on its way to its hills yet. And where the window was cut off it slides over the end: tools/weather-ends.test.mjs.)
    const slope = slopesOf(SNOW).rests.length, { by, says } = sinks(page, 40 * SECOND, ({ owner, n }, c) => what === 'narrower' && owner === 'w0' && c >= n - slope);
    assert.ok(by < 1.3, `the window ${what}: ${says}`);
  }
}));

test('it never gets higher than there is room for, and a narrow window has a small hill', () => forSeeds('room', 20, (random, seed) => {
  const room = Math.round(between(random, 4, 60)), top = 100 + room, narrow = Math.round(between(random, 60, 150));
  // (The upper one covers only a part of it, so that snow comes down beside that.)
  const page = snowed({ lower: [100, top, 700, 400], upper: [40, 20, 300, 100], narrow: [800, 300, 800 + narrow, 400] }, 6 * MINUTE, { at: beginning(seed) }), lower = page.heap('lower'), small = page.heap('narrow');
  for (let c = 0; c < lower.n; c++) assert.ok(liesOn(lower)[c] <= lower.limit[c] + 0.75, `${liesOn(lower)[c]} of ${lower.limit[c]}, column ${c}`);
  page.draw();
  drawnOf(lower).forEach((units, k) => { const x = lower.x0 + k * S / mounds.fine; if (x > 100 && x < 300) assert.ok(top - units * S >= 100, `${units * S} pixels high, ${room} under the window above`); });
  assert.ok(most(liesOn(small)) <= own.narrow.from + small.n / own.narrow.window + 0.5, `${most(liesOn(small))} on ${small.n} columns`);
}));

test('a hollow somebody makes has soft slopes a moment later, and is gone after some minutes', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 5 * MINUTE), heap = page.heap('a'), top = liesOn(heap).indexOf(most(liesOn(heap))), before = liesOn(heap);
  for (let c = top - 6; c < top + 6; c++) snow.take(page.field, heap, heap.x0 + (c + 0.5) * S, 99);
  assert.equal(heap.h[top], 0);
  dry(page, 2 * SECOND);
  const steps = liesOn(heap).slice(1).map((h, c) => Math.abs(h - heap.h[c]));
  assert.ok(most(steps) <= own.steep + 0.05 && heap.h[top] > 0.5 && heap.h[top] < 0.8 * before[top], `up to ${most(steps)} from one column to the next, ${heap.h[top]} of ${before[top]} at the bottom of it`);
  assert.ok(snow.moves(page.field), 'and it is still on its way');
  dry(page, 6 * MINUTE);
  assert.ok(heap.h[top] > 0.8 * most(liesOn(heap)) && !snow.moves(page.field), `${heap.h[top]} of ${most(liesOn(heap))}`);
});

test('what melts gets lower everywhere and stays where it is: nothing moves any more and no picture is made more often than the clock steps', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 5 * MINUTE), heap = page.heap('a'), { lies, melts } = SNOW.melting;
  dry(page, lies, 5 * SECOND);
  const was = liesOn(heap), { drawn } = page.field;
  for (let t = 0; t < melts / 2; t += 5 * SECOND) { dry(page, 5 * SECOND, 5 * SECOND); page.now += 5 * SECOND; page.wall = page.field.at; page.draw(); assert.ok(!snow.moves(page.field), `after ${t / SECOND} s`); }
  const goes = most(was) - most(liesOn(heap));
  assert.ok(goes > 4 && most(liesOn(heap)) > 1, `${most(was)}, then ${most(liesOn(heap))}`);
  liesOn(heap).forEach((h, c) => assert.ok(Math.abs(h - Math.max(0, was[c] - goes)) < 1e-6, `${was[c]}, then ${h} on ${c}`));
  assert.ok(page.field.drawn - drawn <= melts / 2 / (5 * SECOND) + 1, `${page.field.drawn - drawn} pictures`);
});

test('a hill that a window comes to stand in front of is drawn low there, and is there again when that has gone', () => {
  const page = snowed({}, 5 * MINUTE, { bottom: true, w: 1500 }), heap = page.heap('floor'), all = sum(liesOn(heap)), { y } = heap;
  dry(page, 3 * MINUTE);
  const top = heap.x0 + liesOn(heap).indexOf(most(liesOn(heap))) * S, high = most(liesOn(heap));
  page.see({ low: [Math.max(0, top - 90), 200, top + 90, y - 2] }); page.now += 100; page.sync();
  assert.ok(Math.abs(sum(liesOn(heap)) - all) < 1e-6, 'nothing is gone as it comes');
  for (let i = 0; i < 90; i++) { page.now += SECOND; page.sync(); dry(page, SECOND); }
  page.draw();
  const before = drawnOf(heap)[Math.round(mounds.fine * (top - heap.x0) / S)];
  assert.ok(Math.abs(sum(liesOn(heap)) - all) < 1e-6 && before > 0 && before <= heights.under + 0.5, `${before} units drawn in front of it`);
  page.see({}); page.now += 100; page.sync();
  for (let i = 0; i < 180; i++) { page.now += SECOND; page.sync(); dry(page, SECOND); }
  assert.ok(Math.abs(sum(liesOn(heap)) - all) < 1e-6 && Math.abs(most(liesOn(heap)) - high) < 0.5, `${high}, then ${most(liesOn(heap))}`);
});

test('what comes off a window that moves is all in the lumps that fall, also the thin layer', () => forSeeds('off', 15, (random, seed) => {
  const page = snowed(DESK, between(random, 40, 300) * SECOND, { at: beginning(seed) }), heap = page.heap('a'), had = sum(heap.h);
  page.see({ a: [90, 190, 610, 300] }); page.now += 50;
  const fell = sum(page.sync().map(({ units }) => units));
  assert.ok(fell > 0.6 * had && Math.abs(had - sum(heap.h) - fell) < 1e-6, `${had} before, ${sum(heap.h)} after, and ${fell} fell`);
}));

test('a hollow down to the ground in a hill beside a thin layer takes no more than there is', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 5 * MINUTE), heap = page.heap('a'), line = liesOn(heap), top = line.indexOf(most(line));
  for (let c = 0; c < heap.n; c++) if (Math.abs(c - top) < 25) snow.take(page.field, heap, heap.x0 + (c + 0.5) * S, 99); else snow.take(page.field, heap, heap.x0 + (c + 0.5) * S, 0.8 * line[c]);
  const left = sum(liesOn(heap));
  for (const each of [250, 250, 1000, 20000]) { dry(page, each, each); assert.ok(Math.abs(sum(liesOn(heap)) - left) < 1e-6, `${left} units, then ${sum(liesOn(heap))}`); }
});

test('a print goes with time, and the snow it was pressed out of is there again', () => {
  const page = snowed(DESK, 4 * MINUTE), heap = page.heap('a');
  dry(page, 3 * MINUTE);
  const x = heap.x0 + (liesOn(heap).indexOf(most(liesOn(heap))) + 0.5) * S;
  const before = sum(liesOn(heap));
  for (const by of [-1, 0, 1]) snow.press(page.field, heap, x + by * S, 1);
  const pressed = most(heap.trod);
  assert.ok(pressed > 0.5);
  dry(page, 20 * SECOND);
  assert.ok(most(heap.trod) < pressed && most(heap.trod) > 0.4 * pressed);
  dry(page, 10 * MINUTE);
  assert.ok(most(heap.trod) < 1e-3 && Math.abs(sum(liesOn(heap)) - before) < 1e-6);
});

test('at the bottom of the screen there are long low hills with nothing between them, also after a minute: no thin line all along it', () => forSeeds('bottom', 15, (random, seed) => {
  for (const minutes of [1, 4]) {
    const page = snowed({}, minutes * MINUTE, { at: beginning(seed), bottom: true, w: 1800 }), heap = page.heap('floor');
    page.draw();
    const { fine, m } = heap.strip, runs = [];
    for (const rows of fine) { const on = rows > 0; if (runs.at(-1)?.on === on) { runs.at(-1).n++; runs.at(-1).high = Math.max(runs.at(-1).high, rows); } else runs.push({ on, n: 1, high: rows }); }
    const lying = runs.filter(run => run.on), bare = runs.filter(run => !run.on);
    assert.ok(lying.length >= 1 && lying.length <= 8 && sum(bare.map(({ n }) => n)) >= 0.1 * fine.length, `after ${minutes}: ${runs.map(run => (run.on ? run.n : -run.n))}`);
    assert.ok(most(lying.map(({ high }) => high)) >= (minutes === 1 ? 1 : 3) * m, `the highest ${most(lying.map(({ high }) => high)) / m} units`);
    for (const { n, high } of lying) assert.ok(n >= 3 * high, `${n} wide and ${high} high`);
  }
}));

test('somebody low that stands in a high hill is in the snow only up to its belly', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 5 * MINUTE), heap = page.heap('a'), x = heap.x0 + (liesOn(heap).indexOf(most(liesOn(heap))) + 0.5) * S;
  const high = 10 * S, me = { y: heap.y, rot: 0, bbox: { l: x - 8 * S, r: x + 8 * S, t: heap.y - high, b: heap.y } }, before = env.ctx, drawn = [];
  page.draw();
  // (What is laid over it there is cut out along a line: how far up over the edge that is.)
  env.ctx = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo: (x, y) => drawn.push(heap.y - y), closePath() {}, clip() {}, drawImage() {} };
  try { heaps.drawFeetRow(page.field, [me]); } finally { env.ctx = before; }
  assert.ok(drawn.length > 0 && most(drawn) <= (mounds.hides + 0.05) * high + mounds.bowl * S && drawn[drawn.length >> 1] <= mounds.hides * high + S / 2, `${drawn} of ${high}`);
});

test('a print shows after a moment, also where snow only lands and settles just then', () => {
  const page = snowed({ a: [40, 150, 700, 300] }, 3 * MINUTE), { field } = page, heap = page.heap('a'), x = heap.x0 + 60 * S;
  let at = field.at;
  const looks = () => heaps.drawHeaps(field, at, at), drawn = () => { const { drawn } = field; looks(); return field.drawn > drawn; };
  heap.dirty = true; heap.waits = false; looks();
  Object.assign(heap, { dirty: true, waits: true, calm: true });
  at += mounds.pause; assert.ok(!drawn(), 'nobody did anything');
  assert.ok(snow.press(field, heap, x, 1)); assert.ok(drawn(), 'a foot');
  Object.assign(heap, { dirty: true, waits: true, calm: true });
  at += mounds.calm; assert.ok(drawn(), 'and what settles, too, after a while');
});

test('settled, nothing is drawn again and nothing moves; while it snows no picture is made more often than its pause allows, and it costs next to nothing', () => {
  const windows = { a: [40, 150, 560, 300], b: [600, 200, 1400, 400], c: [100, 450, 700, 600] }, page = lands(windows, { ...WIDE, at: beginning(9), bottom: true }), t0 = page.field.at, took = [];
  const go = (ms, started) => { for (const end = page.field.at + ms; page.field.at < end;) { const at = performance.now(); snow.advance(page.field, page.field.at + 250, ASKED, started); took.push(performance.now() - at); page.now += 250; page.wall = page.field.at; page.draw(); } };
  go(MINUTE, t0);
  const { drawn } = page.field;
  assert.ok(drawn <= page.field.heaps.size * (MINUTE / mounds.calm + 1), `${drawn} pictures in a minute`);
  go(5 * MINUTE, t0); go(6 * MINUTE, 0);
  const settled = page.field.drawn;
  go(5 * MINUTE, 0);
  assert.equal(page.field.drawn, settled); assert.ok(!snow.moves(page.field));
  // (Half of all steps, four a second: far below a frame of 16 ms even on a busy computer.)
  took.sort((a, b) => a - b);
  assert.ok(took[took.length >> 1] < 1, `${took[took.length >> 1]} ms a step`);
});

test('where its hills are is worked out from numbers alone, inside the edge and as wide as they should be', () => forSeeds('hills', 60, (random, seed) => {
  for (const ground of [false, true]) {
    const n = Math.round(between(random, 20, 600)), all = hillsOf(SNOW, seed, n, ground), again = hillsOf(SNOW, seed, n, ground);
    assert.deepEqual(all, again);
    assert.ok(all.length >= 1 && (ground || all.length <= hillsOn(n)) && (ground || n < 1.1 * own.more[0] || all.length > 1) && all.some(({ tall }) => tall === 1));
    for (const { at, left, right, tall } of all) assert.ok(at >= 0 && at <= n && left >= own.least && right >= own.least && tall > 0 && tall <= 1);
    for (let c = 0; c < n; c++) { const part = hillAt(all, c); assert.ok(part >= 0 && part <= 1); }
  }
}));

test('a window that stands in front of the bottom has only a little snow drawn before it', () => {
  const page = snowed({ low: [300, 200, 700, 690] }, 5 * MINUTE, { bottom: true, w: 1500 }), heap = page.heap('floor'), y = heap.y;
  page.see({ low: [300, 200, 700, y - 2] });
  for (let i = 0; i < 40; i++) page.step(250);
  page.draw();
  drawnOf(heap).forEach((units, k) => { const x = heap.x0 + (k + 0.5) * S / mounds.fine; if (x > 301 && x < 699) assert.ok(units <= heights.under, `${units} units at ${x}`); });
});
