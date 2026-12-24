// The long random run for sky windows (tools/soak/sky.mjs) sees a trip that goes wrong. Each test puts a
// broken way to travel in the place of the real one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tryOne, tally, verdict } from './soak/sky.mjs';

const { travelTo } = await import('../engine/travel.js');
const { discoverLedges, FLOOR } = await import('../engine/world.js');
const { Cancelled, wait, tick } = await import('../engine/core.js');
const SCREEN = { s: 4, W: 1440, H: 900, seed: 5, moving: false, ledges: [{ id: 'low', x1: 200, x2: 600, y: 620 }, { id: 'high', x1: 900, x2: 1300, y: 300 }],
  trips: [{ id: 'clawd', from: ['floor', 300], to: ['high', 1100], stopAt: null }] };
const run = (script, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`soak/${script}`, import.meta.url)), ...args], { encoding: 'utf8', timeout: 60000 });

test('a trip by window that arrives is fine, also when its window is moved meanwhile', async () => {
  for (const moving of [false, true]) {
    const count = tally();
    assert.deepEqual(await tryOne({ ...SCREEN, moving }, count), []);
    assert.equal(count.arrived, 1);
    assert.equal(verdict(count, 0, []).ok, true);
  }
});

test('one that ends anywhere else than where it was going is a finding', async () => {
  const wrong = {
    'it stays where it is': async (spot, g) => { await wait(200, g); },
    'on another window': (spot, g, how) => travelTo({ ...spot, ledge: discoverLedges().find(l => l.id === 'low') }, g, how),
    'on the floor': (spot, g, how) => travelTo({ ledge: FLOOR, dx: 700, rest: 'stand' }, g, how),
    'elsewhere on the right window': (spot, g, how) => travelTo({ ...spot, dx: spot.dx - 90 }, g, how),
  };
  for (const [what, go] of Object.entries(wrong)) for (const moving of [false, true]) {
    const findings = await tryOne({ ...SCREEN, moving }, tally(), go);
    assert.equal(findings.length, 1, `${what}: ${findings.join('\n')}`);
    assert.match(findings[0], /^not where it was going clawd/, what);
  }
});

test('one that sets off after its window was moved goes to the same place on it', async () => {
  const count = tally(), late = { ...SCREEN.trips[0], from: ['low', 300], to: ['high', 940], at: 2000 };
  assert.deepEqual(await tryOne({ ...SCREEN, moving: true, trips: [late] }, count), []);
  assert.equal(count.arrived, 1);
});

test('one that gives up by itself is a finding, one that was stopped is not', async () => {
  const [found] = await tryOne(SCREEN, tally(), async () => { throw new Cancelled(); });
  assert.match(found, /^gave up by itself clawd/);
  const count = tally();
  assert.deepEqual(await tryOne({ ...SCREEN, trips: [{ ...SCREEN.trips[0], stopAt: 2500 }] }, count), []);
  assert.deepEqual({ arrived: count.arrived, cut: count.cut }, { arrived: 0, cut: 1 });
});

test('one that can\'t be seen for a moment is a finding, for a single frame it is not', async () => {
  // (Out of sight without a window or a shadow to be seen in, then on by window as always.)
  const hidden = frames => async (to, g, how) => { g.me.alpha = 0; for (let k = 0; k <= frames; k++) await tick(g); g.me.alpha = 1; return travelTo(to, g, how); };
  const trip = { ...SCREEN, trips: [{ id: 'duck', from: ['low', 400], to: ['high', 1100], stopAt: null }] };
  assert.deepEqual(await tryOne(trip, tally(), hidden(1)), []);
  assert.match((await tryOne(trip, tally(), hidden(3))).join('\n'), /nobody can see it \(duck\)/);
  // (Nor so faint that it's as good as gone.)
  const faint = async (to, g, how) => { g.me.alpha = 0.01; for (let k = 0; k < 8; k++) await tick(g); g.me.alpha = 1; return travelTo(to, g, how); };
  assert.match((await tryOne(trip, tally(), faint)).join('\n'), /nobody can see it \(duck\)/);
  // (Nor may it flicker: every other frame out of sight.)
  const flickers = async (to, g, how) => { for (let k = 0; k < 8; k++) { g.me.alpha = k % 2; await tick(g); } g.me.alpha = 1; return travelTo(to, g, how); };
  assert.match((await tryOne(trip, tally(), flickers)).join('\n'), /nobody can see it \(duck\)/);
});

test('one that ends with the right place but stands beside it is a finding', async () => {
  const trip = { ...SCREEN, trips: [{ id: 'duck', from: ['low', 400], to: ['high', 1100], stopAt: null }] };
  const beside = async (to, g, how) => { await travelTo(to, g, how); g.me.x += 40; };
  assert.match((await tryOne(trip, tally(), beside)).join('\n'), /off its place duck by 40/);
  const going = async (to, g, how) => { await beside(to, g, how); g.me.moving = true; };
  const found = (await tryOne(trip, tally(), going)).join('\n');
  assert.match(found, /off its place duck by 40/);
  assert.match(found, /still on its way duck/);
});

test('one that gives up before it was to be stopped gave up by itself', async () => {
  const trip = { ...SCREEN, trips: [{ id: 'duck', from: ['low', 400], to: ['high', 1100], stopAt: 1500 }, { id: 'clawd', from: ['low', 300], to: ['high', 1000], at: 0 }] };
  const quits = async (to, g, how) => { if (g.me.design.id !== 'duck') return travelTo(to, g, how); await wait(300, g); throw new Cancelled(); };
  assert.match((await tryOne(trip, tally(), quits)).join('\n'), /gave up by itself duck/);
});

test('one cut short in the last small hop may be in the air, but not crooked', async () => {
  const trip = { ...SCREEN, trips: [{ id: 'duck', from: ['low', 400], to: ['high', 1100], stopAt: 5200 }] };
  const cut = (rot, jump) => async (to, g, how) => { await travelTo(to, g, how); Object.assign(g.me, { moving: true, jump, rot }); await wait(20000, g); };
  assert.deepEqual(await tryOne(trip, tally(), cut(0, 9)), []);
  assert.match((await tryOne(trip, tally(), cut(0.4, 9))).join('\n'), /left crooked/);
});

test('a run in which no trip by window arrived is red', async () => {
  const count = tally();
  const near = { id: 'duck', from: ['low', 400], to: ['low', 410] };
  for (const trip of [near, { ...near, stopAt: 150 }]) assert.deepEqual(await tryOne({ ...SCREEN, trips: [trip] }, count), []);
  assert.deepEqual(count, { arrived: 0, cut: 0, hops: 1, cutHops: 1, times: [] });
  assert.equal(verdict(count, 0, []).ok, false);
});

test('both soak scripts refuse options they don\'t understand', () => {
  for (const args of [['--for', 'typo'], ['--for', '54o'], ['--for', '0'], ['--for', '-1'], ['--for', ''], ['--seed', 'x'], ['--seed', '1.5'], ['--sede', '3']]) {
    for (const script of ['sky.mjs', 'interrupt.mjs']) assert.equal(run(script, ...args).status, 2, `${script} ${args.join(' ')}`);
  }
  for (const args of [['--times', '0'], ['--times', 'x'], ['--sample', '-3'], ['--sample', 'x'], ['--kinds', 'picked,pikced'], ['--moves', 'near,']]) assert.equal(run('interrupt.mjs', ...args).status, 2, args.join(' '));
});
