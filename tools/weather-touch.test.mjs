// Snow that is touched: taken up, put down and trodden on (engine/weather/field.js, index.js), the prints that companions leave in it (prints.js) and
// what all that costs. With real companions on a made-up desktop (tools/lib/snow-stage.mjs). node --test tools/weather-touch.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { open, close, bring, designOf, runsOf, Cancelled, hooks, world, env, cast, startRun, S, W, H, FLOOR_Y, SECOND, MINUTE } from './lib/snow-stage.mjs';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { lay, evenDrifts } from './lib/snow-lays.mjs';
import { createField, setBottom, melt, sync, advance, heapOn, depthAt, ageAt, press, take, put } from '../engine/weather/field.js';
import { drawHeaps } from '../engine/weather/heaps.js';
import { scoop } from '../engine/abilities/snowball.js';
import { travelTo } from '../engine/travel.js';

const { prints: { deep, most, again, packs, keeps, wide, apart }, melting: { lies, melts }, heights } = SNOW_WEATHER;
const own = SNOW_WEATHER.hills;
await bring('tux', 'fox', 'zeus', 'cow', 'snowman', 'snail', 'chrome', 'ghost', 'terminal', 'duck');
let uneven = () => {};
after(() => { close(); uneven(); });

const sum = list => list.reduce((a, b) => a + b, 0), near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what ?? ''} ${a} is not ${b}`);
const middle = c => (c + 0.5) * S, reach = me => 16 * me.s;              // (no foot is further from its middle)
const A = [100, 300, 700, 700], ON = 'a:top';

// ---------- the field alone ----------
const step = (field, heap, c) => press(field, heap, heap.x0 + middle(c), deep, again);      // (a foot comes down on column c)
const goesTo = lies => Math.max(Math.min(lies, keeps), lies - Math.min(deep, most * lies));   // (so high does it leave what lies there)
// Its heaps full of snow that fell last at `T0`, about 5 units everywhere, and these windows.
const T0 = Date.UTC(2026, 11, 22);
function lying(windows, surfaces = []) {
  close(); uneven();
  uneven = evenDrifts(SNOW_WEATHER, 5);
  let boxes = windows;
  world.initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, ceiling: 0, floor: { x1: 0, x2: W, y: FLOOR_Y, z: 99 },
    occluders: Object.entries(boxes).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l, t, r, b })),
    surfaces: [...Object.entries(boxes).map(([id, [l, t, r]]) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })), ...surfaces] }) });
  Object.assign(env, { S, W, H });
  let now = 100;
  const field = createField(SNOW_WEATHER, S, W, H, T0), look = () => { world.refreshWorld(); return sync(field, world, now += 16); };
  setBottom(field, true); look(); lay(field);
  return { field, heap: id => field.heaps.get(id), to(next) { boxes = next; look(); }, wait(ms) { now += ms; look(); }, ledge: id => world.discoverLedges().find(one => one.id === id) };
}

test('taking gives what is there and no more, putting as much as the column can hold', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), x = a.x0 + 60.5 * S, full = a.h[60];
  assert.ok(full > 2.5, `${full}`);
  near(take(field, a, x, 1), 1); near(depthAt(field, a, x), full - 1);
  near(take(field, a, x, 99), full - 1); assert.equal(depthAt(field, a, x), 0);
  assert.equal(take(field, a, x, 1), 0);
  near(put(field, a, x, 0.5, T0), 0.5); near(put(field, a, x, 99, T0), full - 0.5); near(depthAt(field, a, x), a.cap[60]);
  assert.equal(put(field, a, x, 1, T0), 0);
  for (const beside of [a.x0 - 1, a.x0 + a.n * S + 1]) { assert.equal(take(field, a, beside, 1), 0); assert.equal(put(field, a, beside, 1, T0), 0); assert.equal(depthAt(field, a, beside), 0); }
});

test('a foot leaves a dent in deep snow, a smaller one where less lies, and never less than the last unit', () => {
  for (const lies of [0.4, 1, 1.2, 2, 3, 4, 5]) {
    const { field, heap } = lying({ a: A }), a = heap('a'), c = a.cap.findIndex(cap => cap > 5 - 1e-6), x = a.x0 + middle(c);
    take(field, a, x, a.h[c] - lies);
    assert.equal(step(field, a, c), lies > 1); near(depthAt(field, a, x), goesTo(lies), `${lies}:`);
    assert.ok(depthAt(field, a, x) >= Math.min(1, lies) && lies - depthAt(field, a, x) <= 1);
    for (let i = 0; i < 1000; i++) step(field, a, c);
    assert.ok(depthAt(field, a, x) >= Math.max(Math.min(1, lies), 0.5 * lies), `${depthAt(field, a, x)} of ${lies} after a thousand steps`);
  }
});

test('each step on the same place packs it a little more, up to a point that is not the same everywhere', () => {
  const { field, heap } = lying({ a: A }), a = heap('a');
  for (let c = 0; c < a.n; c++) take(field, a, a.x0 + middle(c), 0.18 * (c * 7 % 10));      // (more in one place than in another)
  const was = [...a.h], inside = was.flatMap((h, c) => (h > 3 ? [c] : [])), down = () => inside.map(c => was[c] - a.h[c]);
  for (const c of inside) step(field, a, c);
  const once = down();
  for (const c of inside) step(field, a, c);
  down().forEach((d, i) => assert.ok(d - once[i] <= again + 1e-6, `${d - once[i]} with the second step`));
  assert.ok(sum(down()) > sum(once) + 0.3 * again * inside.length);
  for (let i = 0; i < 200; i++) for (const c of inside) step(field, a, c);
  const often = down();
  often.forEach((d, i) => assert.ok(d >= once[i] - 1e-6 && d <= Math.max(once[i], packs[1] * was[inside[i]]) + 1e-6, `${d} of ${was[inside[i]]}`));
  const part = often.map((d, i) => d / was[inside[i]]);
  assert.ok(Math.max(...part) > 0.35 && part.filter(p => p < 0.28).length > 0.1 * part.length, 'all of it is down as far');
  for (const c of inside) assert.equal(press(field, a, a.x0 + middle(c), deep), false, 'whoever only stands there does nothing:');
});

test('trodden snow melts as the snow beside it does: no sooner, and it is not there for longer', () => {
  const [walked, still] = [0, 1].map(() => lying({ a: A })), [a, b] = [walked.heap('a'), still.heap('a')];
  for (let c = 40; c < 60; c++) step(walked.field, a, c);
  let faded = 0;
  for (let at = T0 + lies; at < T0 + lies + melts; at += MINUTE / 2) {
    for (const { field } of [walked, still]) melt(field, at, at + MINUTE / 2);
    for (let c = 40; c < 60; c++) { near(a.h[c] + a.trod[c], b.h[c]); if (a.h[c] && !a.trod[c]) faded++; }
  }
  assert.ok(faded > 20, `${faded}`);
  assert.equal(sum(a.h) + sum(a.trod), 0);
});

test('no amount but a real one changes anything', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), before = [...a.h];
  for (const units of [0, -1, NaN, undefined]) for (const c of [3, 60]) { assert.equal(take(field, a, a.x0 + middle(c), units), 0); assert.equal(put(field, a, a.x0 + middle(c), units, T0), 0); }
  assert.deepEqual([...a.h], before);
});

test('what counts is how much a column can hold, not how much of it is drawn in front of a window that reaches down to the floor', () => {
  const { field, heap } = lying({ a: [100, 300, 700, FLOOR_Y] }), floor = heap('floor'), c = Array.from(floor.cap.keys()).find(i => i > 30 && i < 170 && floor.cap[i] > heights.under + 1);
  assert.equal(floor.limit[c], heights.under);
  const all = take(field, floor, middle(c), 99);
  near(all, floor.cap[c]); near(put(field, floor, middle(c), 99, T0), floor.cap[c]);
});

test('only what shows is touched, and what a window covers keeps its snow and its prints', () => {
  const p = lying({ a: A }), a = p.heap('a'), x = a.x0 + 60.5 * S, other = x + 5 * S;
  const was = a.h[60]; step(p.field, a, 60);
  p.to({ a: A, c: [x - 100, 250, x + 100, 600] });
  assert.equal(depthAt(p.field, a, x), 0); assert.equal(take(p.field, a, other, 1), 0); assert.equal(put(p.field, a, x, 1, T0), 0);
  assert.equal(step(p.field, a, 65), false);
  p.to({ a: A });
  near(depthAt(p.field, a, x), goesTo(was)); assert.ok(a.trod[60] > 0);
  assert.ok(depthAt(p.field, a, other) > 2 && !a.trod[65]);
});

test('a print goes along with its window, and stays where it is on the screen when only the width changes', () => {
  const p = lying({ a: A }), a = p.heap('a'), x = a.x0 + 60.5 * S;
  a.movedAt = 1; a.shaken = true;                            // (it has shaken off already what it can)
  const left = goesTo(a.h[60]), pressed = a.h[60] - left; step(p.field, a, 60);
  const seen = what => { near(depthAt(p.field, a, x + 40), left, what); assert.deepEqual([...a.trod].filter(Boolean).map(d => Math.round(d * 1e6)), [Math.round(pressed * 1e6)], what); };
  p.to({ a: [140, 330, 740, 730] }); seen('moved'); assert.equal(a.trod[60] > 0, true);
  p.to({ a: [40, 330, 740, 730] }); seen('wider'); assert.ok(a.trod[a.first < 0 ? 60 - a.first : 60]);
  p.to({ a: [40, 330, 600, 730] }); seen('narrower');
});

test('taking and treading leave the snow as old as it is, and what is put down brings its age only to a bare column', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), at = c => a.x0 + middle(c), later = T0 + 30 * MINUTE;
  field.at = later;
  take(field, a, at(50), 1); step(field, a, 51); put(field, a, at(50), 1, later);
  assert.deepEqual([a.got[50], a.got[51], ageAt(field, a, at(50))], [T0, T0, T0]);
  take(field, a, at(52), 99); assert.equal(ageAt(field, a, at(52)), 0);
  put(field, a, at(52), 1, T0 - MINUTE); assert.equal(ageAt(field, a, at(52)), T0 - MINUTE);
  take(field, a, at(53), 99); put(field, a, at(53), 1, later + MINUTE); assert.equal(ageAt(field, a, at(53)), later, 'nothing is from tomorrow:');
  melt(field, T0, T0 + lies + melts);
  assert.equal(sum(a.h.filter((_, c) => c !== 53)), 0);
});

test('a line of text, a taskbar and a window that is gone have no snow, and the floor has its own', () => {
  const spots = [{ id: 'line', ownerId: 'a', kind: 'text', x1: 150, x2: 400, y: 420 }, { id: 'bar', ownerId: 'a', kind: 'edge', x1: 150, x2: 400, y: 340 }];
  const p = lying({ a: A, b: [800, 300, 1300, 700] }, spots);
  assert.equal(heapOn(p.field, p.ledge('line')), null); assert.equal(heapOn(p.field, p.ledge('bar')), null);
  assert.equal(heapOn(p.field, p.ledge(ON)), p.heap('a')); assert.equal(heapOn(p.field, world.FLOOR), p.heap('floor'));
  const ledge = p.ledge(ON);
  p.to({ b: [800, 300, 1300, 700] });
  assert.equal(heapOn(p.field, ledge), null, 'it hangs in the air:');
});

// ---------- hooks.weather ----------
test('whoever touches the snow between two of its steps finds what lies there at that moment', async () => {
  const page = await open({ a: A });
  page.snow(); await page.pass(3 * SECOND);
  const ledge = page.surface(ON), { weather } = hooks, early = sum(page.depths(ON));
  page.wall += 60 * SECOND;                                  // (nobody drew a frame)
  weather.take(ledge, middle(60), 0.01);
  const now = page.depths(ON), c = now.indexOf(Math.max(...now)), x = middle(c), got = weather.take(ledge, x, 99);
  assert.ok(sum(now) > early + 50, `${early} at the last step, ${sum(now)} a minute later`);
  assert.ok(got > 1); near(got, now[c]);
  assert.equal(weather.depthAt(ledge, x), 0);
  await page.frame(33, 33); assert.ok(weather.depthAt(ledge, x) < 0.1, 'the minute does not count again:');
  page.wall += 3 * 60 * MINUTE;                              // (long melted)
  assert.equal(weather.take(ledge, middle(95), 99), 0);
});

test('without snow, on what has none and when it is switched off nothing is there to be touched', async () => {
  const page = await open({ a: A }, { surfaces: [{ id: 'line', ownerId: 'a', kind: 'text', x1: 150, x2: 400, y: 420 }] }), { weather } = hooks, x = middle(60), all = on => { const ledge = page.surface(on); return [weather.depthAt(ledge, x), weather.take(ledge, x, 1), weather.put(ledge, x, 1)]; };
  assert.deepEqual(all(ON), [0, 0, 0]);
  await page.lie();
  assert.deepEqual(all('line'), [0, 0, 0]);
  assert.ok(all(ON)[0] > 2);
  page.off();
  assert.deepEqual(all(ON), [0, 0, 0]);
});

test('nobody keeps old snow or makes new: with somebody at it every ten seconds it is gone when it would be', async () => {
  const page = await open({ a: A }), { weather } = hooks;
  page.add('fox', ON, 400); page.add('zeus', 'floor', 500, { size: 2 });
  await page.lie();
  const total = () => sum(page.depths(ON)) + sum(page.depths('floor')), until = page.wall + lies + melts;
  let before = total(), held = 0;
  const all = before;
  assert.ok(before > 500, `${before}`);
  for (let i = 0; page.wall < until; i++) {
    const [from, to] = i % 2 ? [ON, 'floor'] : ['floor', ON];
    for (let k = 0; k < 6; k++) held += weather.take(page.surface(from), middle(30 + (i * 7 + k * 13) % 130), 1);
    for (let k = 0; k < 6; k++) held -= weather.put(page.surface(to), middle(30 + (i * 11 + k * 17) % 130), Math.min(1, held));
    await page.pass(10 * SECOND, 5000);
    const after = total() + held;
    // (Some of it slides from one column to the next, also out from under the last bit of an edge that no column of the page has its middle over.)
    assert.ok(after <= before + 0.5 && after <= all + 0.5, `${before} became ${after}, of ${all}`);
    before = after;
  }
  assert.equal(total(), 0);
});

// ---------- footprints ----------
// One companion's way on fresh snow: the columns it pressed down on its way from x1 to x2.
async function trail(id, { on = 'floor', size = 0, from = 200, to = 1000, each = 33, back = 0, windows = { a: [100, 300, 1200, 700] } } = {}) {
  const page = await open(windows);
  await page.lie();
  const before = page.depths(on), me = page.add(id, on, from, { size });
  await page.play(300); await page.walk(me, to, each);
  for (let i = 0; i < back; i++) { await page.walk(me, from, each); await page.walk(me, to, each); }
  return { page, me, columns: page.pressed(on, before), before, now: page.depths(on) };
}

// How many feet it walks on, seen from the side.
const feetOf = id => designOf(id).body.side.legs.length;

test('a walker leaves a row of prints, on a window and on the floor, a small one and a huge one', async () => {
  for (const [id, size] of [['fox', 0], ['zeus', -2], ['zeus', 2], ['cow', 2], ['terminal', 0], ['tux', 0]]) for (const on of ['floor', ON]) {
    const { columns, before, me } = await trail(id, { on, size }), what = `${id} ${size} on ${on}`;
    const all = runsOf(columns);
    const runs = all.filter(([a, b]) => middle(a) > 200 + reach(me) && middle(b) < 1000 - reach(me) && before.slice(a - 1, b + 1).every(h => h > 2));
    assert.ok(runs.length >= 8, `${what}: ${runs.length} prints`);
    for (const [a, b] of runs) assert.ok(b - a >= wide && b - a <= 6, `${what}: a print of ${b - a}`);
    for (let i = 1; i < runs.length; i++) assert.ok(runs[i][0] - runs[i - 1][1] >= apart, `${what}: ${runs[i][0] - runs[i - 1][1]} columns between two`);
    assert.ok(sum(runs.map(([a, b]) => b - a)) < 0.55 * (runs.at(-1)[1] - runs[0][0]), `${what}: more is trodden than is left`);
  }
});

test('a big one leaves bigger prints further apart than a small one', async () => {
  // (One with broad feet: with narrow ones a small one's prints are as wide as the narrowest there are.)
  assert.ok(designOf('tux').body.legs.width > 3);
  const [small, big] = [await trail('tux', { size: -2 }), await trail('tux', { size: 2 })].map(({ columns }) => runsOf(columns).filter(([a]) => a > 100 && a < 200));
  const width = runs => sum(runs.map(([a, b]) => b - a)) / runs.length;
  assert.ok(width(big) > 1.5 * width(small) && small.length > 1.5 * big.length, `${width(small)} and ${width(big)}, ${small.length} and ${big.length}`);
});

test('one without feet leaves a groove, and one that rolls a narrower one than it is wide', async () => {
  for (const id of ['snowman', 'snail', 'chrome', 'duck']) {
    const { columns, me } = await trail(id), runs = runsOf(columns);
    const [a, b] = runs.reduce((one, other) => (other[1] - other[0] > one[1] - one[0] ? other : one));      // (beside it is at most a foot it stood on)
    assert.ok(middle(a) < 200 + reach(me) && middle(b) > 1000 - S, `${id}: ${JSON.stringify(runs)}`);
  }
  const { page, me } = await trail('chrome'), before = page.depths(ON);
  page.stand(me, ON, 500); Object.assign(me, { moving: true, rotAround: 'center', rot: 1 });
  await page.play(100);
  const [[a, b]] = runsOf(page.pressed(ON, before));
  assert.ok((b - a) * S < 0.6 * me.shape.bw * me.s, `${b - a} columns`);
});

test('prints lie where they do however long the frames are, and the snow with them', async () => {
  let first = null;
  for (const each of [16, 33, 66, 100, [16, 90, 33, 200]]) for (const id of ['fox', 'zeus', 'snowman']) {
    const hops = id === 'snowman';                           // (it is on the ground for no more than 110 ms between two hops)
    if (hops && Array.isArray(each)) continue;
    const { columns, now } = await trail(id, { each, size: id === 'zeus' ? 2 : 0, to: 700, back: 1 }), what = `${id} with frames of ${each} ms`;
    first ??= {};
    if (!first[id]) { first[id] = { columns, now }; continue; }
    assert.deepEqual(columns, first[id].columns, what);
    now.forEach((h, c) => assert.ok(Math.abs(h - first[id].now[c]) < (hops && each === 100 ? 0.1 : 1e-6), `${what}: ${h} instead of ${first[id].now[c]} at ${c}`));
  }
});

test('a path that is used a lot is still a row of prints', async () => {
  const once = await trail('fox', { from: 200, to: 1000 }), often = await trail('fox', { from: 200, to: 1000, back: 2 });
  const inside = ({ columns }) => columns.filter(c => middle(c) > 260 && middle(c) < 940);
  assert.deepEqual(inside(often), inside(once));
  const down = ({ before, now, columns }) => sum(columns.map(c => before[c] - now[c])) / columns.length;
  // (All its feet come down on each place, on five ways: twenty steps.)
  assert.ok(down(often) > down(once) + again && down(often) < down(once) + 5 * feetOf('fox') * again, `${down(once)} units deep, and ${down(often)} after five times`);
});

test('whoever stands there for long, or while snow falls, sinks in no further than at first', async () => {
  const empty = await open({ a: A }); await empty.lie();
  const lay = empty.depths(ON), page = await open({ a: A }), all = [page.add('zeus', ON, 250), page.add('snowman', ON, 450), page.add('tux', ON, 600)];
  await page.lie();
  const first = page.depths(ON);
  first.forEach((h, c) => assert.ok(h <= lay[c] + 1e-6 && h >= goesTo(lay[c]) - again - 1e-6, `${h} of ${lay[c]} at ${c}`));
  for (const me of all) assert.ok(first.some((h, c) => h < lay[c] - 0.7 && Math.abs(middle(c) - me.x) < reach(me)), me.id);
  await page.pass(20 * MINUTE); assert.deepEqual(page.depths(ON), first);
});

test('a few minutes after it snowed no picture of the lying snow is made any more while nobody moves, whoever stands or sits in it', async () => {
  const windows = { a: A, b: [900, 420, 1400, 700] }, on = [ON, 'b:top', 'floor'];
  const snowed = async who => {
    const page = await open(windows); SNOW_WEATHER.hills = own;   // (it settles into its hills as ever)
    const all = who.map((id, i) => page.add(id, on[i % 3], [250, 1100, 750][i % 3] + 70 * Math.floor(i / 3), { size: i % 4 - 1 }));
    page.snow(); await page.pass(6 * MINUTE);
    for (const me of all.slice(6)) page.stand(me, me.anchor.ledge.id, me.x, 'sit');
    if (all.length) await page.walk(all[0], 450);            // (its trail fills up meanwhile)
    await page.play(6 * MINUTE, 500);
    return { page, all, lies: on.map(page.depths), pictures: () => page.weather.counts().strips };
  };
  const { lies: full } = await snowed([]), { page, all, lies, pictures } = await snowed(['zeus', 'fox', 'snail', 'chrome', 'cow', 'ghost', 'tux', 'duck', 'terminal']), before = pictures();
  assert.ok(before > 10);
  for (const minutes of [3, 6]) { await page.play(minutes * MINUTE, 250); assert.equal(pictures() - before, 0, `${pictures() - before} pictures in ${minutes} minutes`); }
  on.map(page.depths).forEach((now, i) => now.forEach((h, c) => assert.ok(Math.abs(h - lies[i][c]) < 0.05, `${h}, then ${lies[i][c]} on ${on[i]} at ${c}`)));
  const stand = all.slice(0, 5).filter((me, i) => lies[i % 3].some((h, c) => h < full[i % 3][c] - 0.3 && Math.abs(middle(c) - me.x) < reach(me)));
  assert.ok(stand.length >= 3, `${stand.map(me => me.design.id)} stand in their prints`);
});

test('a trace of snow nobody could see makes no picture of it, the last of it that shows does', () => {
  const { field, heap } = lying({ a: A }), a = heap('a');
  // (The snow goes down to a bare stretch, over which a trace of it creeps on.)
  const after = (left, now) => { a.h.fill(0, 60, 80); a.trod.fill(0, 60, 80); a.h[70] = left; a.dirty = a.waits = false; if (now) take(field, a, a.x0 + 70.5 * S, 1); else put(field, a, a.x0 + 70.5 * S, 1e-12, T0); return a.dirty; };
  assert.deepEqual([[8e-18, true], [0.2, true], [0, false], [8e-18, false]].map(([left, now]) => after(left, now)), [false, true, false, false]);
});

test('a print fills up in a few steps one can see, all of them on a heap at once, and not while somebody stands in it', () => {
  const { field, heap } = lying({ a: A }), a = heap('a'), columns = [20, 21, 50, 51, 80, 81], stood = 65, steps = new Set();
  SNOW_WEATHER.hills = { ...SNOW_WEATHER.hills, fades: own.fades };
  for (const c of columns) step(field, a, c);
  for (let i = 0; i < 40; i++) step(field, a, 110);          // (one that is packed)
  const deepest = a.trod[110], was = columns.map(c => a.trod[c]);
  for (let s = 5; s <= 4 * 60; s += 5) {
    press(field, a, a.x0 + middle(stood), deep, 0);          // (whoever stands there comes down on it anew whenever the snow was brought up to now)
    const [before, under] = [[...a.trod], a.trod[stood]];
    advance(field, T0 + s * SECOND, 'only when asked for', 0);
    const less = columns.filter(c => a.trod[c] < before[c]);
    if (less.length) { steps.add(s); less.forEach(c => assert.ok(before[c] - a.trod[c] > 0.1, `${before[c] - a.trod[c]} at once`)); assert.equal(less.length, columns.filter(c => before[c]).length); }
    assert.equal(a.trod[stood], under, `after ${s} s, under whoever stands there:`);
  }
  assert.ok(was.every(d => d > 0.7) && steps.size >= 2 && steps.size <= 5, `${steps.size} steps, from ${was}`);
  assert.ok([...columns, 110].every(c => a.trod[c] === 0), `gone after four minutes, the one ${deepest} deep, too`);
});

test('a window that companions walk about on all the time keeps its snow', async () => {
  const page = await open({ a: [100, 300, 1000, 700] }), rest = SNOW_WEATHER.melting.lies, share = (d, f) => d.filter(f).length / d.filter(h => h > 0).length;
  await page.lie();
  const before = page.depths(ON), all = [['fox', 0], ['tux', 0], ['zeus', 2], ['snowman', 0], ['zeus', -2]].map(([id, size], i) => ({ me: page.add(id, ON, 180 + 170 * i, { size }), walks: 0, busy: false }));
  await page.play(300);                                      // (from now on nothing has to be drawn)
  page.draw = () => {};
  let turn = 0;
  for (const end = page.now + 10 * MINUTE; page.now < end; await page.frame(100)) for (const one of all) if (!one.busy) {
    one.busy = true; one.walks++;
    const { ledge } = one.me.anchor, x = 150 + 800 * ((turn++ * 0.618) % 1);
    travelTo({ ledge, dx: x - ledge.geom().x1, rest: 'stand' }, startRun(one.me), 'walk').catch(e => { if (!(e instanceof Cancelled)) throw e; }).then(() => { one.busy = false; });
  }
  const after = page.depths(ON), mean = d => sum(d) / d.filter(h => h > 0).length, walks = sum(all.map(one => one.walks));
  if (process.env.SAY) console.log(`${walks} walks: ${mean(before).toFixed(2)} units on average, then ${mean(after).toFixed(2)}; at most 1 unit on ${(100 * share(before, h => h > 0 && h <= 1)).toFixed(1)} % of the columns, then ${(100 * share(after, h => h > 0 && h <= 1)).toFixed(1)} %`);
  assert.ok(rest > 20 * MINUTE && walks > 200, `${walks} walks`);
  assert.ok(share(after, h => h > 0 && h <= 1) <= share(before, h => h > 0 && h <= 1) + 0.01);
  assert.ok(mean(after) > 0.6 * mean(before), `${mean(before)} and ${mean(after)}`);
  after.forEach((h, c) => assert.ok(h >= Math.min(1, before[c]) - 1e-6 && h <= before[c] + 1e-6, `${h} of ${before[c]} at ${c}`));
});

test('every way packs it, there and back', async () => {
  for (const [from, to] of [[200, 1000], [1000, 200]]) {
    const { columns, before, now } = await trail('fox', { from, to }), places = columns.filter(c => middle(c) > 260 && middle(c) < 940 && before[c] > 4);
    assert.ok(places.length >= 6 && places.every(c => Math.abs(before[c] - now[c] - deep - (feetOf('fox') - 1) * again) < 1e-6), `${places.map(c => (before[c] - now[c]).toFixed(3))}`);   // (all its feet on each place)
  }
});

test('whoever is not on its feet leaves none: floating, hanging, sitting, carried, in the air, hardly there', async () => {
  const undersides = [{ id: 'under', ownerId: 'a', kind: 'under', x1: 104, x2: 1196, y: 700 }];
  const cases = { floats: ['ghost', () => {}], sits: ['fox', me => { me.pose.sit = 1; }], carried: ['fox', me => { me.held = true; }], jumps: ['fox', me => { me.jump = 30; }],
    fades: ['fox', me => { me.alpha = 0.3; }], hangs: ['fox', me => { me.rot = Math.PI; }], 'at home': ['fox', me => { me.atHome = true; }], dug: ['fox', me => { me.sink = 5; }] };
  for (const [what, [id, change]] of Object.entries(cases)) {
    const page = await open({ a: [100, 300, 1200, 700] }, { undersides });
    await page.lie();
    const me = page.add(id, 'floor', 300), before = page.depths('floor');
    me.moving = true;
    for (let i = 0; i < 60; i++) { me.x += 5; change(me); await page.frame(); }
    assert.deepEqual(page.pressed('floor', before), [], what);
  }
});

test('one that lands leaves the prints of its feet, and none on its way through the air', async () => {
  const page = await open({ a: A }), me = page.add('fox', ON, 200);
  await page.lie();
  const before = page.depths('floor');
  me.moving = true; me.y = 500; me.x = 900; await page.frame();
  me.y = FLOOR_Y; await page.frame(); me.moving = false; me.held = false; page.stand(me, 'floor', 900); await page.frame();
  const runs = runsOf(page.pressed('floor', before));
  assert.ok(runs.length === 2 && runs.every(([a, b]) => Math.abs(middle((a + b) / 2) - 900) < reach(me)), JSON.stringify(runs));
});

test('no trail where nobody walked: a window that is moved takes its companion along, and one that is put elsewhere was not in between', async () => {
  let page = null, me = null;
  const [empty, walked] = [[], ['fox']].map(who => async () => {
    page = await open({ a: [100, 300, 900, 700] });
    for (const id of who) me = page.add(id, ON, 400);
    await page.lie();
    for (let i = 1; i <= 20; i++) { page.see({ a: [100 + 9 * i, 300, 900 + 9 * i, 700] }); await page.frame(); }
    return page.depths(ON);
  }), without = await empty(), trodden = (await walked()).flatMap((h, c) => (Math.abs(h - without[c]) > 0.05 ? [c] : []));
  assert.ok(trodden.length > 2 && trodden.every(c => Math.abs(middle(c) - me.x) < reach(me)), `${trodden} around ${me.x / S}`);
  const lying = page.depths('floor');
  page.stand(me, 'floor', 300); await page.play(200); page.stand(me, 'floor', 1300); await page.play(200);
  assert.deepEqual(page.pressed('floor', lying).filter(c => middle(c) > 400 && middle(c) < 1200), []);
});

test('little ones leave prints of their own', async () => {
  const empty = await open({ a: A }); await empty.lie();
  const lay = empty.depths('floor'), page = await open({ a: A }), duck = page.add('duck', 'floor', 300), little = page.add('duck', 'floor', 900, { size: -2 });
  await page.frame(); cast.pop(); duck.babies.push({ c: little });      // (as spawnBabies does it: they aren't in the cast)
  await page.lie();
  assert.ok(page.depths('floor').some((h, c) => h < lay[c] - 0.7 && Math.abs(middle(c) - 900) < reach(little)));
});

test('the prints are gone some minutes later, also where it snows, and snow that is put there fills them at once', async () => {
  const { page, before, columns, me } = await trail('fox', { windows: { a: [1200, 300, 1590, 700] } });      // (nothing over its way)
  page.stand(me, ON, 1300);
  assert.ok(columns.length > 30);
  SNOW_WEATHER.hills = { ...SNOW_WEATHER.hills, fades: own.fades };
  page.snow(); await page.pass(20 * SECOND);
  const half = page.depths('floor'); assert.ok(columns.every(c => half[c] < before[c]), 'not at once:');
  await page.pass(4 * MINUTE);
  page.depths('floor').forEach((h, c) => assert.ok(h >= 0.95 * before[c], `${h} instead of ${before[c]} at ${c}`));
  const { field, heap } = lying({ a: A }), a = heap('a'), was = a.h[40];
  step(field, a, 40); const down = a.trod[40]; assert.ok(down > 0.7);
  put(field, a, a.x0 + middle(40), 0.5, T0); near(a.trod[40], down - 0.5); near(a.h[40], was - down + 0.5);
  put(field, a, a.x0 + middle(40), 99, T0); assert.equal(a.trod[40], 0); near(a.h[40], a.cap[40]);
  step(field, a, 41); take(field, a, a.x0 + middle(41), 99); assert.equal(a.trod[41], 0, 'the bare edge is no print:');
});

test('a print is seen as a soft mark in the snow, and its line stays calm', () => {
  const p = lying({ a: A }), { field } = p, a = p.heap('a'), painted = new Map(), { colors, mounds } = SNOW_WEATHER;
  env.ctx = { save() {}, restore() {}, drawImage() {}, fillRect() {} };
  drawHeaps(field, 0, 0);
  const { strip } = a, { ctx, m, rows, lips: [left] } = strip, was = [...strip.fine], fill = ctx.fillRect;
  // (The upper half of the picture: how high which color is on each fine column.)
  ctx.fillRect = (x, y, w) => { if (y < rows) for (let k = x; k < x + w; k++) if (ctx.fillStyle === colors.print) painted.set(k - left, m * a.max - y); };
  const trodden = [];
  for (let c = 20; c < 110; c += 10) for (const k of [0, 1]) { step(field, a, c + k); trodden.push(c + k); }
  drawHeaps(field, 100, 100); assert.deepEqual([...strip.fine], was, 'a tenth of a second later it is the old picture still:');
  drawHeaps(field, 300, 300);
  for (let k = 0; k < was.length; k++) {
    const print = trodden.includes(Math.floor(k / m));
    assert.equal(painted.has(k), print, `a mark at ${k}`);
    if (print) assert.ok(painted.get(k) > 0 && painted.get(k) < strip.fine[k], `inside the snow at ${k}: ${painted.get(k)} of ${strip.fine[k]}`);
    // One long shallow hollow, no row of notches.
    if (k >= 12 * m && k < was.length - 12 * m) assert.ok(was[k] - strip.fine[k] <= m && Math.abs((strip.fine[k + 1] ?? strip.fine[k]) - strip.fine[k]) <= 1, `${was[k]}, then ${strip.fine[k]} at ${k}`);
  }
  for (let from = 0, k = 1; k <= was.length; k++) if (strip.fine[k] !== strip.fine[from]) { if (from && k < was.length) { const [l, is, r] = [strip.fine[from - 1], strip.fine[from], strip.fine[k]]; assert.ok((is - l) * (is - r) <= 0 || k - from >= mounds.least * m, `${l} ${is} ${r} over ${k - from}`); } from = k; }
  ctx.fillRect = fill;
});

test('however much is trodden the picture has no hole and nothing thin that stands up', () => {
  const p = lying({ a: A }), { field } = p, a = p.heap('a'), { mounds } = SNOW_WEATHER;
  env.ctx = { save() {}, restore() {}, drawImage() {}, fillRect() {} };
  drawHeaps(field, 0, 0);
  const { strip } = a, { m } = strip, was = [...strip.fine];
  let now = 0;
  for (let i = 0; i < 400; i++) {                             // (a few hours of it: each step two or three columns, somewhere)
    const c = (i * 53) % (a.n - 3);
    for (let k = 0; k < 2 + i % 2; k++) step(field, a, c + k);
    if (i % 20) continue;
    drawHeaps(field, now += 300, now);
    const { fine } = strip;
    fine.forEach((tall, k) => assert.ok(tall >= Math.min(1, was[k]) && tall <= was[k], `${tall} of ${was[k]} at ${k}`));
    for (let from = 0, k = 1; k < fine.length; k++) if (fine[k] !== fine[from]) { if (from) assert.ok(fine[from] <= Math.max(fine[from - 1], fine[k]) || k - from >= mounds.least * m, `${fine[from]} over ${k - from} at ${from} after ${i} steps`); from = k; }
  }
  const floor = lying({ a: [100, 300, 700, FLOOR_Y] }), low = floor.heap('floor'), front = [...low.h.keys()].filter(c => middle(c) > 100 && middle(c) < 700);
  for (const c of front) step(floor.field, low, c);           // (in front of a window that reaches down)
  drawHeaps(floor.field, 0, 0); assert.ok(front.every(c => Array.from({ length: m }, (_, k) => low.strip.fine[m * c + k]).every(tall => tall >= 1)), 'a hole in front of the window');
});

// ---------- what it costs ----------
test('however many walk on a heap, its picture is made anew at most four times a second, and not at all while they stand', async () => {
  const page = await open({}), walkers = Array.from({ length: 8 }, (_, i) => page.add(['fox', 'zeus', 'cow', 'terminal'][i % 4], 'floor', 100 + 180 * i, { size: i % 3 - 1 }));
  await page.lie();
  // (The floor's picture is the only one of its width: so many fine pixels a column. How often it was wiped to be made anew is counted on it.)
  const strips = new Set(), { ctx } = env;
  ctx.drawImage = from => { if (from.width === SNOW_WEATHER.mounds.fine * W / S) strips.add(from); };
  await page.frame();
  assert.equal(strips.size, 1);
  const [strip] = strips, before = page.depths('floor'), counts = [];
  let going = walkers.length;
  for (const me of walkers) travelTo({ ledge: world.FLOOR, dx: me.x + 160, rest: 'stand' }, startRun(me), 'walk').then(() => { going--; });
  for (; going; counts.push(strip.redrawn)) await page.frame(16);
  const second = Math.round(SECOND / 16), most = Math.max(...counts.map((n, i) => n - counts[Math.max(0, i - second)]));
  if (process.env.SAY) console.log(`${counts.at(-1) - counts[0]} pictures in ${(counts.length * 0.016).toFixed(1)} s with 8 walkers, ${most} in the busiest second`);
  assert.ok(page.pressed('floor', before).length > 60);
  assert.ok(most >= 3 && most <= 4, `${most} in a second`);
  await page.play(SECOND);                                   // (the last touch may have waited)
  const rests = strip.redrawn;
  await page.play(20 * SECOND);
  assert.equal(strip.redrawn, rests);
});

test('while snow only lies and companions stand in it nothing is made that has to be cleaned up', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), page = await open({ a: A });
  page.add('fox', ON, 200); page.add('zeus', 'floor', 300, { size: 2 }); page.add('ghost', 'floor', 700); page.add('snowman', 'floor', 900); page.add('chrome', ON, 500);
  await page.lie();
  assert.equal(page.weather.level(), 'still');
  Object.assign(env.ctx, { save() {}, restore() {}, fillRect() {}, drawImage() {} });
  const { weather } = page, at = page.now, quiet = frames => { for (let i = 0; i < frames; i++) { weather.step(at); weather.drawBehind(at); weather.drawFeet(at); weather.drawFront(at); } };
  quiet(20000);
  let each = Infinity;
  for (let i = 0; i < 40 && each >= 120; i++) { gc(); const before = process.memoryUsage().heapUsed; quiet(2000); each = Math.min(each, (process.memoryUsage().heapUsed - before) / 2000); }
  if (process.env.SAY) console.log(`${each.toFixed(1)} bytes a frame`);
  assert.ok(each < 120, `${each.toFixed(0)} bytes a frame`);
});

// ---------- a snowball ----------
test('a snowball takes a unit of the snow it is made of, and is made as ever where there is none', async () => {
  const took = [];
  for (const snow of [true, false]) {
    const page = await open({ a: A }), me = page.add('fox', ON, 302);
    if (snow) await page.lie(); else await page.play(300);
    const ledge = page.surface(ON), lies = () => hooks.weather.depthAt(ledge, me.x);
    hooks.weather.take(ledge, me.x, 99); hooks.weather.put(ledge, me.x, 2.5);
    const before = lies(), from = page.now;
    let ball = null;
    me.moving = true; me.jump = 0;
    await page.act(me, async g => { ball = await scoop(g); });
    took.push({ less: before - lies(), ms: page.now - from, ball: ball?.held ?? Boolean(ball) });
  }
  assert.ok(Math.abs(took[0].less - 1) < 1e-6, `${took[0].less}`); assert.equal(took[1].less, 0);
  assert.equal(took[0].ms, took[1].ms); assert.ok(took[1].ball);
});

test('without any weather a snowball is made as ever', async () => {
  const page = await open({ a: A }), me = page.add('fox', ON, 302), { weather } = hooks;
  delete hooks.weather;
  try { let ball = null; await page.act(me, async g => { ball = await scoop(g); }); assert.ok(ball); } finally { hooks.weather = weather; }
});
