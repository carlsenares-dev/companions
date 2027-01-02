// A tile's move in the big picture while somebody is on it (ui/menu/tile-plays.js), and from when on its time counts (ui/menu/move-starts.js).
//   node --test tools/tile-plays.test.mjs
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileFor, startsOf } from './move-starts.mjs';
import { createPlace } from '../ui/menu/place.js';
const { designOf, hovers, pressed } = await import('../ui/menu/tile-plays.js'), { STARTS } = await import('../ui/menu/move-starts.js');

mock.timers.enable({ apis: ['setTimeout'] });
const soon = async () => { for (let i = 0; i < 6; i++) await null; }, pass = async ms => { await soon(); for (; ms > 0; ms -= 50) { mock.timers.tick(Math.min(50, ms)); await soon(); } };
// A page with one tile. Each thing it plays is over when `over` says so, or when something stops it.
function page({ key = 'trick', row = {}, options = {}, lives = true, cannot = false } = {}) {
  const at = { played: [], stops: 0, now: null, tile: { isConnected: true }, seen: true }, place = createPlace();
  const end = answer => { const { done } = at.now; at.now = null; done(answer); };
  const does = { lives, cannotShow: () => cannot, pageVisible: () => at.seen, runtime: { getOptions: () => options }, isPlaying: (id, key) => at.now?.key === key,
    play(id, key, how, design, picture) { if (at.now) end({ played: false, reason: 'replaced' }); at.played.push({ id, key, design, picture }); return new Promise(done => { at.now = { key, done }; }); }, stop() { at.stops++; if (at.now) end({ played: false, reason: 'replaced' }); } };
  const on = (key, more = row) => hovers(place, does, { id: 'bit', key, how: {}, row: more }), its = on(key);
  return { at, place, does, on, over: (answer = { played: true, reason: null }) => end(answer), comes: (pointerType = 'mouse') => its.onpointerenter({ pointerType, currentTarget: at.tile }), goes: () => its.onpointerleave(), its };
}

test('it begins after a moment, alone in the picture, and stops when the pointer leaves', async () => {
  const it = page();
  it.comes(); await pass(200);
  assert.equal(it.at.played.length, 0);
  await pass(100);
  assert.deepEqual(it.at.played, [{ id: 'bit', key: 'trick', design: null, picture: { scene: 'wide', cast: ['bit'] } }]);
  it.goes(); await pass(20000);
  assert.deepEqual([it.at.played.length, it.at.stops, it.at.now], [1, 1, null]);
});

test('a pointer that only passes starts nothing; nor does a finger, less motion, a page that isn’t seen or a tile that is gone', async () => {
  const passes = page(); passes.comes(); await pass(200); passes.goes(); await pass(5000);
  const finger = page(); finger.comes('touch'); await pass(5000);
  const less = page({ options: { reducedMotion: true } }); less.comes(); await pass(5000);
  const still = page({ lives: false }); still.comes(); await pass(5000);
  const cannot = page({ cannot: true }); cannot.comes(); await pass(5000);
  const unseen = page(); unseen.at.seen = false; unseen.comes(); await pass(5000);
  const gone = page(); gone.at.tile.isConnected = false; gone.comes(); await pass(5000);
  for (const it of [passes, finger, less, still, cannot, unseen, gone]) assert.deepEqual([it.at.played, it.at.stops], [[], 0]);
});

test('one without an end stops nine seconds after its own thing began, rests, and begins anew; six times at most', async () => {
  const [late, from] = Object.entries(STARTS).find(([name]) => !name.includes(' ')), it = page({ key: late });
  it.comes(); await pass(250 + 1000 * from + 8900);
  assert.deepEqual([it.at.played.length, it.at.stops, !!it.at.now], [1, 0, true]);
  await pass(200);
  assert.deepEqual([it.at.stops, it.at.now], [1, null]);
  await pass(1000);
  assert.equal(it.at.played.length, 2);
  await pass(10 * (1000 * from + 11000));
  assert.deepEqual([it.at.played.length, it.at.now], [6, null]);
});

test('one that ends by itself begins anew after a second; one that can’t be shown there doesn’t', async () => {
  const it = page(); it.comes(); await pass(1300); it.over(); await pass(900);
  assert.equal(it.at.played.length, 1);
  await pass(200);
  assert.equal(it.at.played.length, 2);
  const no = page(); no.comes(); await pass(300); no.over({ played: false, reason: 'room' }); await pass(20000);
  assert.equal(no.at.played.length, 1);
});

test('a click takes it over: nothing begins anew and nobody stops it, also when the pointer leaves', async () => {
  const it = page(); it.comes(); await pass(300);
  pressed(it.place);
  await pass(30000); it.goes(); await pass(5000);
  assert.deepEqual([it.at.played.length, it.at.stops, !!it.at.now], [1, 0, true]);
});

test('from one tile to the next, the first is over', async () => {
  const it = page(); it.comes(); await pass(300); it.goes();
  const next = it.on('other'); next.onpointerenter({ pointerType: 'mouse', currentTarget: it.at.tile }); await pass(300);
  assert.deepEqual([it.at.played.map(({ key }) => key), it.at.now.key], [['trick', 'other'], 'other']);
  await pass(8000);
  assert.ok(it.at.now, 'the time of the first doesn’t count for it');
  next.onpointerleave();
});

test('with the keyboard it is the same, and another button of the same tile isn’t another tile', async () => {
  const it = page(), inside = {}, tile = { isConnected: true, contains: one => one === inside };
  it.its.onfocusin({ target: { matches: () => false }, currentTarget: tile }); await pass(500);
  assert.equal(it.at.played.length, 0);
  it.its.onfocusin({ target: { matches: () => true }, currentTarget: tile }); await pass(300);
  it.its.onfocusout({ currentTarget: tile, relatedTarget: inside }); await pass(100);
  assert.deepEqual([it.at.played.length, it.at.stops], [1, 0]);
  it.its.onfocusout({ currentTarget: tile, relatedTarget: {} });
  assert.equal(it.at.stops, 1);
});

test('one that somebody drew plays from its own design, and not at all when that can’t be', () => {
  const design = {};
  assert.deepEqual([designOf({ row: {} }), designOf({}), designOf({ row: { show: () => ({ design }) } }), designOf({ row: { show: () => ({ design, text: 'no' }) } }), designOf({ row: { show: () => ({ design: null }) } })], [null, null, design, undefined, undefined]);
});

test('what begins late is written down: once for a move many have, and for who is another way; the file is as the table has it', () => {
  const many = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((id, i) => [id, { nap: { from: 2 + i / 10 }, trick: { from: 0.2 } }]));
  assert.deepEqual(startsOf({ ...many, f: { nap: { from: 6.2 }, trick: { from: 1.4 }, own: { from: 0.6 }, late: { from: 3.3 } } }), { nap: 2.5, 'f nap': 6, 'f trick': 1.5, 'f late': 3.5 });
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(read('../ui/menu/move-starts.js'), fileFor(startsOf(JSON.parse(read('./move-times.json')))), 'node tools/move-starts.mjs');
});
